namespace Onboarding.Platform.Infrastructure;

public sealed class AuditEntry
{
    public Guid Id { get; private init; }
    public DateTimeOffset OccurredAtUtc { get; private init; }
    public string EventType { get; private init; } = string.Empty;
    public string Outcome { get; private init; } = string.Empty;
    public Guid? ActorUserId { get; private init; }
    public string? CorrelationId { get; private init; }
    public string? MetadataJson { get; private init; }

    public static AuditEntry Create(
        DateTimeOffset occurredAtUtc,
        string eventType,
        string outcome,
        Guid? actorUserId,
        string? correlationId,
        string? metadataJson) => new()
    {
        Id = Guid.CreateVersion7(),
        OccurredAtUtc = occurredAtUtc,
        EventType = eventType,
        Outcome = outcome,
        ActorUserId = actorUserId,
        CorrelationId = correlationId,
        MetadataJson = metadataJson
    };
}
