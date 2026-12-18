using Onboarding.Shared.Domain;

namespace Onboarding.Applications.Domain;

public sealed class ApplicationTimelineEntry : Entity
{
    private ApplicationTimelineEntry() { }

    public Guid ApplicationId { get; private set; }
    public ApplicationStatus Status { get; private set; }
    public string? Reason { get; private set; }

    public static ApplicationTimelineEntry Create(Guid applicationId, ApplicationStatus status, string? reason = null) =>
        new()
        {
            ApplicationId = applicationId,
            Status = status,
            Reason = reason,
            UpdatedAtUtc = DateTime.UtcNow
        };
}
