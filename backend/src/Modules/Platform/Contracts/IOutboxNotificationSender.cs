namespace Onboarding.Platform.Contracts;

public sealed record OutboxNotification(
    string EventType,
    Guid? ActorUserId,
    string? CorrelationId,
    IReadOnlyDictionary<string, string>? Payload);

public interface IOutboxNotificationSender
{
    Task SendAsync(OutboxNotification notification, CancellationToken cancellationToken = default);
}
