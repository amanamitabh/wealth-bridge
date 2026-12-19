using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Onboarding.Applications.Domain;
using Onboarding.Applications.Infrastructure;
using Onboarding.Platform.Contracts;
using Onboarding.Platform.Infrastructure;
using Onboarding.Shared.Security;
using Onboarding.Shared.Contracts;

namespace Onboarding.Applications.Api;

internal sealed record CreateApplicationRequest(Guid ProductId, JsonElement FormData);
internal sealed record UpdateDraftRequest(JsonElement FormData);
internal sealed record SubmitApplicationRequest(decimal AnnualIncome);
internal sealed record ReviewDecisionRequest(string Decision, string? Reason);

internal static class ApplicationsEndpoints
{
    public static void Map(WebApplication app)
    {
        var products = app.MapGroup("/api/products").RequireAuthorization("Authenticated");
        products.MapGet("", GetProducts);

        var applications = app.MapGroup("/api/applications").RequireAuthorization("Customer");
        applications.MapGet("", GetApplications);
        applications.MapGet("/{id:guid}", GetApplication);
        applications.MapPost("", CreateApplication);
        applications.MapPut("/{id:guid}/draft", UpdateDraft);
        applications.MapPost("/{id:guid}/submit", SubmitApplication);

        var reviewer = app.MapGroup("/api/reviewer/applications").RequireAuthorization("Reviewer");
        reviewer.MapGet("", GetReviewerQueue);
        reviewer.MapGet("/{id:guid}", GetReviewerApplication);
        reviewer.MapPost("/{id:guid}/under-review", MoveToUnderReview);
        reviewer.MapPost("/{id:guid}/decision", DecideApplication);
    }

    private static async Task<IResult> GetProducts(ApplicationsDbContext db, CancellationToken cancellationToken) =>
        Results.Ok(await db.Products
            .AsNoTracking()
            .Where(x => x.IsActive)
            .OrderBy(x => x.Name)
            .Select(x => new { x.Id, x.Name, x.Code, x.Description, x.MinimumIncome })
            .ToListAsync(cancellationToken));

    private static async Task<IResult> GetApplications(
        ICurrentUser currentUser,
        ApplicationsDbContext db,
        CancellationToken cancellationToken)
    {
        var items = await db.Applications
            .AsNoTracking()
            .Where(x => x.CustomerUserId == currentUser.UserId)
            .OrderByDescending(x => x.CreatedAtUtc)
            .Select(x => new { x.Id, x.ProductId, x.Status, x.CreatedAtUtc, x.UpdatedAtUtc })
            .ToListAsync(cancellationToken);
        return Results.Ok(items);
    }

    private static async Task<IResult> GetApplication(
        Guid id,
        ICurrentUser currentUser,
        ApplicationsDbContext db,
        CancellationToken cancellationToken)
    {
        var application = await db.Applications
            .AsNoTracking()
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == id && x.CustomerUserId == currentUser.UserId, cancellationToken);

        if (application is null)
            return Results.NotFound();

        var timeline = application.Timeline
            .OrderBy(x => x.CreatedAtUtc)
            .Select(x => new { x.Status, x.Reason, x.CreatedAtUtc })
            .ToList();

        return Results.Ok(new
        {
            application.Id,
            application.ProductId,
            application.Status,
            application.FormDataJson,
            application.CreatedAtUtc,
            application.UpdatedAtUtc,
            timeline
        });
    }

    private static async Task<IResult> CreateApplication(
        [FromBody] CreateApplicationRequest request,
        ICurrentUser currentUser,
        ApplicationsDbContext db,
        IAuditLog audit,
        IOutboxStore outbox,
        PlatformDbContext platformDb,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var product = await db.Products
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == request.ProductId && x.IsActive, cancellationToken);
        if (product is null)
            return Results.NotFound();

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        var application = CustomerApplication.Create(
            currentUser.UserId,
            product.Id,
            request.FormData.ValueKind == JsonValueKind.Undefined ? "{}" : request.FormData.GetRawText());

        await db.Applications.AddAsync(application, cancellationToken);
        audit.Append(new AuditEvent(
            "applications.application.created",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = application.Id.ToString(),
                ["productId"] = application.ProductId.ToString()
            }));
        outbox.Enqueue(new OutboxEvent(
            "application.created",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = application.Id.ToString(),
                ["productId"] = application.ProductId.ToString()
            }));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Created($"/api/applications/{application.Id}", new { application.Id, application.Status });
    }

    private static async Task<IResult> UpdateDraft(
        Guid id,
        [FromBody] UpdateDraftRequest request,
        ICurrentUser currentUser,
        ApplicationsDbContext db,
        CancellationToken cancellationToken)
    {
        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == id && x.CustomerUserId == currentUser.UserId, cancellationToken);
        if (application is null)
            return Results.NotFound();

        var formData = request.FormData.ValueKind == JsonValueKind.Undefined ? "{}" : request.FormData.GetRawText();
        var result = application.UpdateDraft(formData);
        if (result.IsFailure)
            return Results.Conflict(new ProblemDetails { Status = 409, Title = result.Error.Code, Detail = result.Error.Message });

        await db.SaveChangesAsync(cancellationToken);
        return Results.Ok(new { application.Id, application.Status });
    }

    private static async Task<IResult> SubmitApplication(
        Guid id,
        [FromBody] SubmitApplicationRequest request,
        ICurrentUser currentUser,
        ApplicationsDbContext db,
        PlatformDbContext platformDb,
        IAuditLog audit,
        IOutboxStore outbox,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == id && x.CustomerUserId == currentUser.UserId, cancellationToken);
        if (application is null)
            return Results.NotFound();

        var product = await db.Products
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == application.ProductId, cancellationToken);
        if (product is null)
            return Results.NotFound();
        if (request.AnnualIncome < product.MinimumIncome)
            return Results.BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "application.minimum_income",
                Detail = $"Annual income must be at least {product.MinimumIncome:N2}."
            });

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        var result = application.Submit(request.AnnualIncome);
        if (result.IsFailure)
            return Results.Conflict(new ProblemDetails { Status = 409, Title = result.Error.Code, Detail = result.Error.Message });

        var updated = await db.Applications
            .Where(x => x.Id == application.Id && x.CustomerUserId == currentUser.UserId)
            .ExecuteUpdateAsync(s => s
                .SetProperty(x => x.Status, ApplicationStatus.Submitted)
                .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), cancellationToken);

        if (updated != 1)
            return Results.NotFound();

        db.Entry(application).State = Microsoft.EntityFrameworkCore.EntityState.Detached;
        await db.TimelineEntries.AddAsync(
            ApplicationTimelineEntry.Create(application.Id, ApplicationStatus.Submitted),
            cancellationToken);

        audit.Append(new AuditEvent(
            "applications.application.submitted",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string> { ["applicationId"] = application.Id.ToString() }));
        outbox.Enqueue(new OutboxEvent(
            "application.submitted",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = application.Id.ToString(),
                ["status"] = ApplicationStatus.Submitted.ToString()
            }));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Ok(new { application.Id, application.Status });
    }

    private static async Task<IResult> GetReviewerQueue(
        ApplicationsDbContext db,
        CancellationToken cancellationToken)
    {
        var items = await db.Applications
            .AsNoTracking()
            .Include(x => x.Timeline)
            .Where(x => x.Status == ApplicationStatus.Submitted
                || x.Status == ApplicationStatus.KycPending
                || x.Status == ApplicationStatus.UnderReview
                || x.Status == ApplicationStatus.InfoRequired)
            .OrderByDescending(x => x.UpdatedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.CustomerUserId,
                x.ProductId,
                x.Status,
                x.CreatedAtUtc,
                x.UpdatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(items);
    }

    private static async Task<IResult> GetReviewerApplication(
        Guid id,
        ApplicationsDbContext db,
        CancellationToken cancellationToken)
    {
        var application = await db.Applications
            .AsNoTracking()
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == id, cancellationToken);

        if (application is null)
            return Results.NotFound();

        var timeline = application.Timeline
            .OrderBy(x => x.CreatedAtUtc)
            .Select(x => new { x.Status, x.Reason, x.CreatedAtUtc })
            .ToList();

        return Results.Ok(new
        {
            application.Id,
            application.CustomerUserId,
            application.ProductId,
            application.Status,
            application.FormDataJson,
            application.CreatedAtUtc,
            application.UpdatedAtUtc,
            timeline
        });
    }

    private static async Task<IResult> MoveToUnderReview(
        Guid id,
        ICurrentUser currentUser,
        ICustomerDirectory customers,
        ApplicationsDbContext db,
        PlatformDbContext platformDb,
        IAuditLog audit,
        IOutboxStore outbox,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (application is null)
            return Results.NotFound();

        var result = application.MoveToUnderReview();
        if (result.IsFailure)
            return Results.Conflict(new ProblemDetails { Status = 409, Title = result.Error.Code, Detail = result.Error.Message });

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        var updated = await db.Applications
            .Where(x => x.Id == application.Id &&
                (x.Status == ApplicationStatus.Submitted || x.Status == ApplicationStatus.KycPending))
            .ExecuteUpdateAsync(s => s
                .SetProperty(x => x.Status, ApplicationStatus.UnderReview)
                .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), cancellationToken);

        if (updated != 1)
            return Results.Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "application.invalid_transition",
                Detail = "The application state changed before it could be moved to under review."
            });

        foreach (var entry in db.ChangeTracker.Entries<ApplicationTimelineEntry>()
                     .Where(x => x.Entity.ApplicationId == application.Id && x.Entity.Status == ApplicationStatus.UnderReview)
                     .ToArray())
            entry.State = Microsoft.EntityFrameworkCore.EntityState.Detached;
        db.Entry(application).State = Microsoft.EntityFrameworkCore.EntityState.Detached;

        await db.TimelineEntries.AddAsync(
            ApplicationTimelineEntry.Create(application.Id, ApplicationStatus.UnderReview),
            cancellationToken);

        var recipientEmail = await customers.FindEmailAsync(application.CustomerUserId, cancellationToken);

        audit.Append(new AuditEvent(
            "applications.application.under_review",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string> { ["applicationId"] = application.Id.ToString() }));
        outbox.Enqueue(new OutboxEvent(
            "application.under_review",
            currentUser.UserId,
            CorrelationId(http),
            BuildNotificationPayload(application.Id, application.Status, recipientEmail)));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Ok(new { application.Id, application.Status });
    }

    private static async Task<IResult> DecideApplication(
        Guid id,
        [FromBody] ReviewDecisionRequest request,
        ICurrentUser currentUser,
        ICustomerDirectory customers,
        ApplicationsDbContext db,
        PlatformDbContext platformDb,
        IAuditLog audit,
        IOutboxStore outbox,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        if (!TryParseDecision(request.Decision, out var decision))
            return Results.BadRequest(new ProblemDetails
            {
                Status = 400,
                Title = "application.invalid_decision",
                Detail = "The decision must be Approved, Rejected, or InfoRequired."
            });

        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (application is null)
            return Results.NotFound();

        var result = application.Decide(decision, request.Reason ?? string.Empty);
        if (result.IsFailure)
            return result.Error.Code == "application.reason_required"
                ? Results.BadRequest(new ProblemDetails { Status = 400, Title = result.Error.Code, Detail = result.Error.Message })
                : Results.Conflict(new ProblemDetails { Status = 409, Title = result.Error.Code, Detail = result.Error.Message });

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        var updated = await db.Applications
            .Where(x => x.Id == application.Id && x.Status == ApplicationStatus.UnderReview)
            .ExecuteUpdateAsync(s => s
                .SetProperty(x => x.Status, decision)
                .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), cancellationToken);

        if (updated != 1)
            return Results.Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "application.invalid_transition",
                Detail = "The application state changed before the reviewer decision could be saved."
            });

        foreach (var entry in db.ChangeTracker.Entries<ApplicationTimelineEntry>()
                     .Where(x => x.Entity.ApplicationId == application.Id && x.Entity.Status == decision)
                     .ToArray())
            entry.State = Microsoft.EntityFrameworkCore.EntityState.Detached;
        db.Entry(application).State = Microsoft.EntityFrameworkCore.EntityState.Detached;

        await db.TimelineEntries.AddAsync(
            ApplicationTimelineEntry.Create(application.Id, decision, request.Reason?.Trim()),
            cancellationToken);

        var recipientEmail = await customers.FindEmailAsync(application.CustomerUserId, cancellationToken);
        var payload = BuildNotificationPayload(application.Id, application.Status, recipientEmail);
        if (!string.IsNullOrWhiteSpace(request.Reason))
            payload["reason"] = request.Reason.Trim();

        audit.Append(new AuditEvent(
            "applications.application.decided",
            "success",
            currentUser.UserId,
            CorrelationId(http),
            new Dictionary<string, string>
            {
                ["applicationId"] = application.Id.ToString(),
                ["decision"] = application.Status.ToString()
            }));
        outbox.Enqueue(new OutboxEvent(
            "application.decision",
            currentUser.UserId,
            CorrelationId(http),
            payload));

        await db.SaveChangesAsync(cancellationToken);
        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Results.Ok(new { application.Id, application.Status });
    }

    private static bool TryParseDecision(string? value, out ApplicationStatus decision)
    {
        decision = ApplicationStatus.Draft;
        if (string.IsNullOrWhiteSpace(value))
            return false;

        return Enum.TryParse(value.Trim(), ignoreCase: true, out decision)
            && decision is ApplicationStatus.Approved or ApplicationStatus.Rejected or ApplicationStatus.InfoRequired;
    }

    private static Dictionary<string, string> BuildNotificationPayload(
        Guid applicationId,
        ApplicationStatus status,
        string? recipientEmail)
    {
        var payload = new Dictionary<string, string>
        {
            ["applicationId"] = applicationId.ToString(),
            ["status"] = status.ToString()
        };

        if (!string.IsNullOrWhiteSpace(recipientEmail))
            payload["recipientEmail"] = recipientEmail.Trim();

        return payload;
    }

    private static string? CorrelationId(HttpContext http) =>
        http.Items.TryGetValue("CorrelationId", out var value) ? value?.ToString() : null;
}
