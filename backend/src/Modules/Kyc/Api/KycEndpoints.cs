using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Onboarding.Kyc.Domain;
using Onboarding.Kyc.Infrastructure;
using Onboarding.Platform.Contracts;
using Onboarding.Platform.Infrastructure;
using Onboarding.Shared.Contracts;
using Onboarding.Shared.Security;

namespace Onboarding.Kyc.Api;

internal sealed record InitiateKycUploadRequest(
    KycDocumentType DocumentType,
    string FileName,
    string ContentType,
    long SizeBytes);

internal sealed record KycDecisionRequest(string Reason);

internal static class KycEndpoints
{
    private const long MaxDocumentBytes = 10 * 1024 * 1024;

    public static void Map(WebApplication app)
    {
        var documents = app.MapGroup("/api/applications/{applicationId:guid}/documents").RequireAuthorization("Customer");
        documents.MapPost("/upload", InitiateUpload);
        documents.MapGet("", GetCustomerDocuments);
        documents.MapPost("/{documentId:guid}/confirm", ConfirmUpload);
        documents.MapGet("/{documentId:guid}/download", DownloadDocument);
        documents.MapDelete("/{documentId:guid}", CancelUpload);

        var reviewer = app.MapGroup("/api/reviewer/kyc/documents").RequireAuthorization("Reviewer");
        reviewer.MapGet("", GetReviewerQueue);
        reviewer.MapGet("/{documentId:guid}", GetReviewerDocument);
        reviewer.MapPost("/{documentId:guid}/verify", VerifyDocument);
        reviewer.MapPost("/{documentId:guid}/reject", RejectDocument);
    }

    private static async Task<IResult> InitiateUpload(
        Guid applicationId,
        [FromBody] InitiateKycUploadRequest request,
        ICurrentUser currentUser,
        IApplicationDirectory applications,
        KycDbContext db,
        IObjectStorage storage,
        CancellationToken cancellationToken)
    {
        var application = await applications.FindOwnedAsync(applicationId, currentUser.UserId, cancellationToken);
        if (application is null)
            return Results.NotFound();
        if (!AcceptsDocuments(application.Status))
            return Results.Conflict(new ProblemDetails
            {
                Status = 409,
                Title = "kyc.application_not_accepting_documents",
                Detail = "Documents can only be uploaded for submitted, KYC-pending, or information-required applications."
            });
        if (request.SizeBytes is < 1 or > MaxDocumentBytes)
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = "kyc.invalid_size",
                Detail = "The file must be greater than zero and no larger than 10 MB."
            });

        var contentType = request.ContentType?.Trim().ToLowerInvariant() ?? string.Empty;
        if (contentType is not ("application/pdf" or "image/jpeg" or "image/png"))
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = "kyc.invalid_content_type",
                Detail = "Only PDF, JPEG, and PNG documents are allowed."
            });

        var documentId = Guid.CreateVersion7();
        var extension = contentType switch
        {
            "application/pdf" => "pdf",
            "image/jpeg" => "jpg",
            "image/png" => "png",
            _ => "bin"
        };
        var objectKey = $"kyc/{currentUser.UserId:N}/{applicationId:N}/{documentId:N}.{extension}";
        var document = KycDocument.Create(
            applicationId,
            currentUser.UserId,
            request.DocumentType,
            request.FileName,
            contentType,
            request.SizeBytes,
            objectKey);

        await db.Documents.AddAsync(document, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        var uploadUrl = storage.CreateUploadUrl(objectKey, contentType, TimeSpan.FromMinutes(10));
        return Results.Created($"/api/applications/{applicationId}/documents/{document.Id}", new
        {
            document.Id,
            document.Status,
            document.ObjectKey,
            UploadUrl = uploadUrl,
            UploadMethod = "PUT",
            UploadExpiresInSeconds = 600
        });
    }

    private static async Task<IResult> GetCustomerDocuments(
        Guid applicationId,
        ICurrentUser currentUser,
        IApplicationDirectory applications,
        KycDbContext db,
        CancellationToken cancellationToken)
    {
        var application = await applications.FindOwnedAsync(applicationId, currentUser.UserId, cancellationToken);
        if (application is null)
            return Results.NotFound();

        var documents = await db.Documents
            .AsNoTracking()
            .Where(x => x.ApplicationId == applicationId
                && x.CustomerUserId == currentUser.UserId
                && x.Status != KycDocumentStatus.Pending)
            .OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.DocumentType,
                x.FileName,
                x.ContentType,
                x.SizeBytes,
                x.Status,
                x.RejectionReason,
                x.CreatedAtUtc,
                x.UpdatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(documents);
    }

    private static async Task<IResult> ConfirmUpload(
        Guid applicationId,
        Guid documentId,
        ICurrentUser currentUser,
        IApplicationDirectory applications,
        KycDbContext db,
        IObjectStorage storage,
        IKycScanner scanner,
        IAuditLog audit,
        IOutboxStore outbox,
        PlatformDbContext platformDb,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var document = await db.Documents
            .SingleOrDefaultAsync(x => x.Id == documentId
                && x.ApplicationId == applicationId
                && x.CustomerUserId == currentUser.UserId
                && x.Status == KycDocumentStatus.Pending,
                cancellationToken);
        if (document is null)
            return Results.NotFound();

        var (sizeBytes, _, prefix) = await storage.ReadMetadataAndPrefixAsync(document.ObjectKey, 16, cancellationToken);
        if (sizeBytes < 1 || sizeBytes > MaxDocumentBytes)
        {
            var rejected = document.Reject("File size is outside the allowed range.");
            if (rejected.IsFailure)
                return Problem(rejected.Error);
            await db.SaveChangesAsync(cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = "kyc.invalid_size",
                Detail = "The uploaded file size is invalid."
            });
        }

        if (!HasValidMagicBytes(document.ContentType, prefix))
        {
            var rejected = document.Reject("File contents do not match the declared document type.");
            if (rejected.IsFailure)
                return Problem(rejected.Error);
            await db.SaveChangesAsync(cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = "kyc.invalid_file_signature",
                Detail = "The uploaded file signature does not match the declared type."
            });
        }

        var quarantined = document.MarkQuarantined(sizeBytes);
        if (quarantined.IsFailure)
            return Problem(quarantined.Error);

        await db.SaveChangesAsync(cancellationToken);

        var safe = await scanner.IsSafeAsync(document.ObjectKey, cancellationToken);
        if (!safe)
        {
            var rejected = document.Reject("The malware scan failed.");
            if (rejected.IsFailure)
                return Problem(rejected.Error);
            await db.SaveChangesAsync(cancellationToken);
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = "kyc.scan_failed",
                Detail = "The document did not pass the security scan."
            });
        }

        var scanPassed = document.MarkScanPassed();
        if (scanPassed.IsFailure)
            return Problem(scanPassed.Error);

        var applicationBefore = await applications.FindOwnedAsync(applicationId, currentUser.UserId, cancellationToken);
        var isResubmission = applicationBefore?.Status == "InfoRequired";

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        // A Conflict here only means the application is already KycPending (later documents); that is fine.
        var applicationResult = await applications.MoveToKycPendingAsync(applicationId, currentUser.UserId, cancellationToken);
        if (applicationResult.IsFailure && applicationResult.Error.Type != Onboarding.Shared.Results.ErrorType.Conflict)
            return Problem(applicationResult.Error);

        if (isResubmission && applicationResult.IsSuccess)
            audit.Append(new AuditEvent(
                "applications.application.kyc_resubmitted",
                "success",
                currentUser.UserId,
                CorrelationId(http),
                new Dictionary<string, string>
                {
                    ["applicationId"] = applicationId.ToString(),
                    ["documentId"] = documentId.ToString()
                }));

        audit.Append(new AuditEvent(
            "kyc.document.scan_passed",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = applicationId.ToString(),
                ["documentId"] = documentId.ToString()
            }));
        outbox.Enqueue(new OutboxEvent(
            "kyc.document.scan_passed",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = applicationId.ToString(),
                ["documentId"] = documentId.ToString(),
                ["status"] = KycDocumentStatus.ScanPassed.ToString()
            }));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Ok(new
        {
            document.Id,
            document.Status,
            document.SizeBytes,
            document.FileName
        });
    }

    private static async Task<IResult> DownloadDocument(
        Guid applicationId,
        Guid documentId,
        ICurrentUser currentUser,
        KycDbContext db,
        IObjectStorage storage,
        IAuditLog audit,
        PlatformDbContext platformDb,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var document = await db.Documents
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == documentId
                && x.ApplicationId == applicationId
                && x.CustomerUserId == currentUser.UserId,
                cancellationToken);
        if (document is null)
            return Results.NotFound();

        audit.Append(new AuditEvent(
            "kyc.document.viewed",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = document.ApplicationId.ToString(),
                ["documentId"] = document.Id.ToString()
            }));

        var downloadUrl = await storage.CreateDownloadUrlAsync(document.ObjectKey, TimeSpan.FromMinutes(5), cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        return Results.Ok(new { DownloadUrl = downloadUrl, ExpiresInSeconds = 300 });
    }

    private static async Task<IResult> GetReviewerQueue(KycDbContext db, CancellationToken cancellationToken)
    {
        var items = await db.Documents
            .AsNoTracking()
            .OrderByDescending(x => x.UpdatedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.ApplicationId,
                x.CustomerUserId,
                x.DocumentType,
                x.FileName,
                x.Status,
                x.CreatedAtUtc,
                x.UpdatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(items);
    }

    private static async Task<IResult> GetReviewerDocument(
        Guid documentId,
        KycDbContext db,
        IObjectStorage storage,
        IAuditLog audit,
        ICurrentUser currentUser,
        PlatformDbContext platformDb,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var document = await db.Documents.AsNoTracking().SingleOrDefaultAsync(x => x.Id == documentId, cancellationToken);
        if (document is null)
            return Results.NotFound();

        audit.Append(new AuditEvent(
            "kyc.document.viewed",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = document.ApplicationId.ToString(),
                ["documentId"] = document.Id.ToString()
            }));

        var downloadUrl = await storage.CreateDownloadUrlAsync(document.ObjectKey, TimeSpan.FromMinutes(5), cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        return Results.Ok(new
        {
            document.Id,
            document.ApplicationId,
            document.CustomerUserId,
            document.DocumentType,
            document.FileName,
            document.ContentType,
            document.SizeBytes,
            document.Status,
            document.RejectionReason,
            DownloadUrl = downloadUrl
        });
    }

    private static async Task<IResult> VerifyDocument(
        Guid documentId,
        ICurrentUser currentUser,
        KycDbContext db,
        IApplicationDirectory applications,
        IAuditLog audit,
        IOutboxStore outbox,
        PlatformDbContext platformDb,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var document = await db.Documents.SingleOrDefaultAsync(x => x.Id == documentId, cancellationToken);
        if (document is null)
            return Results.NotFound();

        var result = document.Verify();
        if (result.IsFailure)
            return Problem(result.Error);

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        var applicationResult = await applications.MoveToUnderReviewAsync(document.ApplicationId, cancellationToken);
        if (applicationResult.IsFailure)
            return Problem(applicationResult.Error);

        audit.Append(new AuditEvent(
            "kyc.document.verified",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = document.ApplicationId.ToString(),
                ["documentId"] = document.Id.ToString()
            }));
        outbox.Enqueue(new OutboxEvent(
            "kyc.document.verified",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = document.ApplicationId.ToString(),
                ["documentId"] = document.Id.ToString(),
                ["status"] = KycDocumentStatus.Verified.ToString()
            }));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Ok(new { document.Id, document.Status });
    }

    private static async Task<IResult> RejectDocument(
        Guid documentId,
        [FromBody] KycDecisionRequest request,
        ICurrentUser currentUser,
        KycDbContext db,
        IApplicationDirectory applications,
        IAuditLog audit,
        IOutboxStore outbox,
        PlatformDbContext platformDb,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var document = await db.Documents.SingleOrDefaultAsync(x => x.Id == documentId, cancellationToken);
        if (document is null)
            return Results.NotFound();

        var result = document.Reject(request.Reason);
        if (result.IsFailure)
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = result.Error.Code,
                Detail = result.Error.Message
            });

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        var applicationResult = await applications.MoveToInfoRequiredAsync(
            document.ApplicationId,
            request.Reason,
            cancellationToken);
        if (applicationResult.IsFailure)
            return Problem(applicationResult.Error);

        audit.Append(new AuditEvent(
            "kyc.document.rejected",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = document.ApplicationId.ToString(),
                ["documentId"] = document.Id.ToString()
            }));
        outbox.Enqueue(new OutboxEvent(
            "kyc.document.rejected",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = document.ApplicationId.ToString(),
                ["documentId"] = document.Id.ToString(),
                ["status"] = KycDocumentStatus.Rejected.ToString()
            }));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Ok(new { document.Id, document.Status, document.RejectionReason });
    }

    private static async Task<IResult> CancelUpload(
        Guid applicationId,
        Guid documentId,
        ICurrentUser currentUser,
        KycDbContext db,
        CancellationToken cancellationToken)
    {
        var document = await db.Documents
            .SingleOrDefaultAsync(x => x.Id == documentId
                && x.ApplicationId == applicationId
                && x.CustomerUserId == currentUser.UserId
                && x.Status == KycDocumentStatus.Pending,
                cancellationToken);

        if (document is null)
            return Results.NotFound();

        db.Documents.Remove(document);
        await db.SaveChangesAsync(cancellationToken);
        return Results.NoContent();
    }

    private static bool AcceptsDocuments(string applicationStatus) =>
        applicationStatus is "Submitted" or "KycPending" or "InfoRequired";

    /// <summary>Maps a domain error to a ProblemDetails response so clients always get a consistent error body.</summary>
    private static IResult Problem(Onboarding.Shared.Results.Error error)
    {
        var status = error.Type switch
        {
            Onboarding.Shared.Results.ErrorType.Validation => StatusCodes.Status400BadRequest,
            Onboarding.Shared.Results.ErrorType.NotFound => StatusCodes.Status404NotFound,
            Onboarding.Shared.Results.ErrorType.Conflict => StatusCodes.Status409Conflict,
            Onboarding.Shared.Results.ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
            Onboarding.Shared.Results.ErrorType.Forbidden => StatusCodes.Status403Forbidden,
            _ => StatusCodes.Status500InternalServerError
        };
        return Results.Problem(
            statusCode: status,
            title: error.Code,
            detail: status == StatusCodes.Status500InternalServerError ? null : error.Message);
    }

    private static string CorrelationId(HttpContext http)
        => http.Request.Headers["X-Correlation-Id"].FirstOrDefault()
            ?? http.TraceIdentifier;

    private static bool HasValidMagicBytes(string contentType, byte[] prefix)
    {
        if (contentType == "application/pdf")
            return prefix.Length >= 4
                && prefix[0] == 0x25 && prefix[1] == 0x50 && prefix[2] == 0x44 && prefix[3] == 0x46;
        if (contentType == "image/png")
            return prefix.Length >= 8
                && prefix[0] == 0x89 && prefix[1] == 0x50 && prefix[2] == 0x4E && prefix[3] == 0x47
                && prefix[4] == 0x0D && prefix[5] == 0x0A && prefix[6] == 0x1A && prefix[7] == 0x0A;
        if (contentType == "image/jpeg")
            return prefix.Length >= 3
                && prefix[0] == 0xFF && prefix[1] == 0xD8 && prefix[2] == 0xFF;

        return false;
    }
}
