using System.Text.Json;

namespace Onboarding.Platform.Contracts;

public sealed record OutboxEvent(
    string EventType,
    Guid? ActorUserId,
    string? CorrelationId,
    IReadOnlyDictionary<string, string>? Payload = null);

public interface IOutboxStore
{
    void Enqueue(OutboxEvent outboxEvent);
}
