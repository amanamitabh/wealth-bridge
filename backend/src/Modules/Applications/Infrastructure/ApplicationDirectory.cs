using Microsoft.EntityFrameworkCore;
using Onboarding.Applications.Domain;
using Onboarding.Shared.Contracts;
using Onboarding.Shared.Results;

namespace Onboarding.Applications.Infrastructure;

internal sealed class ApplicationDirectory(ApplicationsDbContext db) : IApplicationDirectory
{
    public async Task<ApplicationDirectoryEntry?> FindAsync(Guid applicationId, CancellationToken cancellationToken = default)
    {
        var application = await db.Applications
            .AsNoTracking()
            .Where(x => x.Id == applicationId)
            .Select(x => new { x.Id, x.Status })
            .SingleOrDefaultAsync(cancellationToken);

        return application is null ? null : new ApplicationDirectoryEntry(application.Id, application.Status.ToString());
    }

    public async Task<ApplicationDirectoryEntry?> FindOwnedAsync(
        Guid applicationId,
        Guid customerUserId,
        CancellationToken cancellationToken = default)
    {
        var application = await db.Applications
            .AsNoTracking()
            .SingleOrDefaultAsync(x => x.Id == applicationId && x.CustomerUserId == customerUserId, cancellationToken);

        return application is null
            ? null
            : new ApplicationDirectoryEntry(application.Id, application.Status.ToString());
    }

    public async Task<Result> MoveToKycPendingAsync(
        Guid applicationId,
        Guid customerUserId,
        CancellationToken cancellationToken = default)
    {
        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == applicationId && x.CustomerUserId == customerUserId, cancellationToken);
        if (application is null)
            return Result.Failure(Error.NotFound("application.not_found", "The application was not found."));

        var previousStatus = application.Status;
        var result = application.MoveToKycPending();
        if (result.IsFailure)
            return result;

        // Conditional update guards against a concurrent transition (e.g. a reviewer acting at the same time).
        var updated = await db.Applications
            .Where(x => x.Id == applicationId && x.CustomerUserId == customerUserId && x.Status == previousStatus)
            .ExecuteUpdateAsync(s => s
                .SetProperty(x => x.Status, ApplicationStatus.KycPending)
                .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), cancellationToken);
        if (updated != 1)
            return Result.Failure(Error.Conflict("application.invalid_transition", "The application state changed before it could enter KYC pending."));

        db.Entry(application).State = EntityState.Detached;
        var reason = previousStatus == ApplicationStatus.InfoRequired ? CustomerApplication.KycResubmittedReason : null;
        await db.TimelineEntries.AddAsync(ApplicationTimelineEntry.Create(applicationId, ApplicationStatus.KycPending, reason), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> MoveToUnderReviewAsync(Guid applicationId, CancellationToken cancellationToken = default)
    {
        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == applicationId, cancellationToken);
        if (application is null)
            return Result.Failure(Error.NotFound("application.not_found", "The application was not found."));

        // Idempotent: an application with several KYC documents is already under review
        // after the first document is verified, so later verifications must not fail.
        if (application.Status == ApplicationStatus.UnderReview)
            return Result.Success();

        var result = application.MoveToUnderReview();
        if (result.IsFailure)
            return result;

        var updated = await db.Applications
            .Where(x => x.Id == applicationId &&
                (x.Status == ApplicationStatus.Submitted || x.Status == ApplicationStatus.KycPending))
            .ExecuteUpdateAsync(s => s
                .SetProperty(x => x.Status, ApplicationStatus.UnderReview)
                .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), cancellationToken);
        if (updated != 1)
            return Result.Failure(Error.Conflict("application.invalid_transition", "The application state changed before it could enter review."));

        db.Entry(application).State = EntityState.Detached;
        await db.TimelineEntries.AddAsync(ApplicationTimelineEntry.Create(applicationId, ApplicationStatus.UnderReview), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> MoveToInfoRequiredAsync(Guid applicationId, string reason, CancellationToken cancellationToken = default)
    {
        var application = await db.Applications
            .Include(x => x.Timeline)
            .SingleOrDefaultAsync(x => x.Id == applicationId, cancellationToken);
        if (application is null)
            return Result.Failure(Error.NotFound("application.not_found", "The application was not found."));

        var result = application.Decide(ApplicationStatus.InfoRequired, reason);
        if (result.IsFailure)
            return result;

        var updated = await db.Applications
            .Where(x => x.Id == applicationId && x.Status == ApplicationStatus.UnderReview)
            .ExecuteUpdateAsync(s => s
                .SetProperty(x => x.Status, ApplicationStatus.InfoRequired)
                .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), cancellationToken);
        if (updated != 1)
            return Result.Failure(Error.Conflict("application.invalid_transition", "The application state changed before it could require information."));

        db.Entry(application).State = EntityState.Detached;
        await db.TimelineEntries.AddAsync(ApplicationTimelineEntry.Create(applicationId, ApplicationStatus.InfoRequired, reason), cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }
}
