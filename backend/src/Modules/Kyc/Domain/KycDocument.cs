using Onboarding.Shared.Domain;
using Onboarding.Shared.Results;

namespace Onboarding.Kyc.Domain;

public enum KycDocumentType
{
    IdentityDocument,
    ProofOfAddress,
    IncomeProof,
    Other
}

public enum KycDocumentStatus
{
    Pending,
    Quarantined,
    ScanPassed,
    Verified,
    Rejected
}

public sealed class KycDocument : Entity
{
    private KycDocument() { }

    public Guid ApplicationId { get; private set; }
    public Guid CustomerUserId { get; private set; }
    public KycDocumentType DocumentType { get; private set; }
    public string FileName { get; private set; } = string.Empty;
    public string ContentType { get; private set; } = string.Empty;
    public long? SizeBytes { get; private set; }
    public string ObjectKey { get; private set; } = string.Empty;
    public KycDocumentStatus Status { get; private set; } = KycDocumentStatus.Pending;
    public string? RejectionReason { get; private set; }

    public static KycDocument Create(
        Guid applicationId,
        Guid customerUserId,
        KycDocumentType documentType,
        string fileName,
        string contentType,
        long sizeBytes,
        string objectKey)
    {
        if (applicationId == Guid.Empty) throw new ArgumentException("Application ID is required.", nameof(applicationId));
        if (customerUserId == Guid.Empty) throw new ArgumentException("Customer ID is required.", nameof(customerUserId));
        if (sizeBytes < 1) throw new ArgumentException("File size must be positive.", nameof(sizeBytes));

        return new KycDocument
        {
            ApplicationId = applicationId,
            CustomerUserId = customerUserId,
            DocumentType = documentType,
            FileName = fileName.Trim()[..Math.Min(fileName.Trim().Length, 255)],
            ContentType = contentType.Trim().ToLowerInvariant(),
            SizeBytes = sizeBytes,
            ObjectKey = objectKey,
            Status = KycDocumentStatus.Pending,
            UpdatedAtUtc = DateTime.UtcNow
        };
    }

    public Result MarkQuarantined(long sizeBytes)
    {
        if (Status != KycDocumentStatus.Pending)
            return Result.Failure(Error.Conflict("kyc.invalid_transition", "Only pending documents can enter quarantine."));

        SizeBytes = sizeBytes;
        Status = KycDocumentStatus.Quarantined;
        Touch();
        return Result.Success();
    }

    public Result MarkScanPassed()
    {
        if (Status != KycDocumentStatus.Quarantined)
            return Result.Failure(Error.Conflict("kyc.invalid_transition", "Only quarantined documents can pass scanning."));

        Status = KycDocumentStatus.ScanPassed;
        Touch();
        return Result.Success();
    }

    public Result Verify()
    {
        if (Status != KycDocumentStatus.ScanPassed)
            return Result.Failure(Error.Conflict("kyc.invalid_transition", "Only scan-passed documents can be verified."));

        Status = KycDocumentStatus.Verified;
        RejectionReason = null;
        Touch();
        return Result.Success();
    }

    public Result Reject(string reason)
    {
        if (Status is KycDocumentStatus.Verified or KycDocumentStatus.Rejected)
            return Result.Failure(Error.Conflict("kyc.invalid_transition", "Verified or already rejected documents cannot be rejected."));
        if (string.IsNullOrWhiteSpace(reason))
            return Result.Failure(Error.Validation("kyc.reason_required", "A rejection reason is required."));

        Status = KycDocumentStatus.Rejected;
        RejectionReason = reason.Trim()[..Math.Min(reason.Trim().Length, 500)];
        Touch();
        return Result.Success();
    }
}
