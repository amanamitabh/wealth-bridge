using Onboarding.Shared.Results;

namespace Onboarding.Shared.Contracts;

public sealed record ApplicationDirectoryEntry(Guid Id, string Status);

public interface IApplicationDirectory
{
    /// <summary>Staff-side lookup without an ownership filter. Callers must enforce staff authorization.</summary>
    Task<ApplicationDirectoryEntry?> FindAsync(Guid applicationId, CancellationToken cancellationToken = default);
    Task<ApplicationDirectoryEntry?> FindOwnedAsync(Guid applicationId, Guid customerUserId, CancellationToken cancellationToken = default);
    Task<Result> MoveToKycPendingAsync(Guid applicationId, Guid customerUserId, CancellationToken cancellationToken = default);
    Task<Result> MoveToUnderReviewAsync(Guid applicationId, CancellationToken cancellationToken = default);
    Task<Result> MoveToInfoRequiredAsync(Guid applicationId, string reason, CancellationToken cancellationToken = default);
}
