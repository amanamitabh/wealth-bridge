namespace Onboarding.Platform.Infrastructure;

public enum OutboxMessageStatus
{
    Pending,
    Processing,
    Sent,
    Failed
}

public sealed class OutboxMessage
{
    public Guid Id { get; private init; }
    public DateTimeOffset OccurredAtUtc { get; private init; }
    public string EventType { get; private init; } = string.Empty;
    public Guid? ActorUserId { get; private init; }
    public string? CorrelationId { get; private init; }
    public string PayloadJson { get; private init; } = "{}";
    public OutboxMessageStatus Status { get; private set; } = OutboxMessageStatus.Pending;
    public int AttemptCount { get; private set; }
    public DateTimeOffset NextAttemptAtUtc { get; private set; }
    public DateTimeOffset? ClaimedAtUtc { get; private set; }
    public string? LastError { get; private set; }

    private OutboxMessage() { }

    public static OutboxMessage Create(
        DateTimeOffset occurredAtUtc,
        string eventType,
        Guid? actorUserId,
        string? correlationId,
        string payloadJson) => new()
    {
        Id = Guid.CreateVersion7(),
        OccurredAtUtc = occurredAtUtc,
        EventType = eventType,
        ActorUserId = actorUserId,
        CorrelationId = correlationId,
        PayloadJson = payloadJson,
        Status = OutboxMessageStatus.Pending,
        AttemptCount = 0,
        NextAttemptAtUtc = occurredAtUtc
    };

    public void MarkClaimed(DateTimeOffset claimedAtUtc)
    {
        Status = OutboxMessageStatus.Processing;
        ClaimedAtUtc = claimedAtUtc;
    }

    public void MarkSent()
    {
        Status = OutboxMessageStatus.Sent;
        ClaimedAtUtc = null;
        LastError = null;
    }

    public void MarkRetry(DateTimeOffset nextAttemptAtUtc, string error)
    {
        AttemptCount++;
        Status = OutboxMessageStatus.Pending;
        NextAttemptAtUtc = nextAttemptAtUtc;
        ClaimedAtUtc = null;
        LastError = error;
    }

    public void MarkFailed(string error)
    {
        AttemptCount++;
        Status = OutboxMessageStatus.Failed;
        ClaimedAtUtc = null;
        LastError = error;
    }
}
