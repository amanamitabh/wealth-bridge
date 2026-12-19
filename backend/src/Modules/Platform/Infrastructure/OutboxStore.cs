using System.Text.Json;
using Onboarding.Platform.Contracts;

namespace Onboarding.Platform.Infrastructure;

internal sealed class OutboxStore(PlatformDbContext db) : IOutboxStore
{
    public void Enqueue(OutboxEvent outboxEvent)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(outboxEvent.EventType);

        var payloadJson = outboxEvent.Payload is null
            ? "{}"
            : JsonSerializer.Serialize(outboxEvent.Payload);

        db.OutboxMessages.Add(OutboxMessage.Create(
            DateTimeOffset.UtcNow,
            outboxEvent.EventType,
            outboxEvent.ActorUserId,
            outboxEvent.CorrelationId,
            payloadJson));
    }
}
