using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Onboarding.Platform.Contracts;

namespace Onboarding.Platform.Infrastructure;

internal sealed class AuditLog(PlatformDbContext db) : IAuditLog
{
    public void Append(AuditEvent auditEvent)
    {
        db.AuditEntries.Add(CreateEntry(auditEvent));
    }

    public async Task WriteAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default)
    {
        Append(auditEvent);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static AuditEntry CreateEntry(AuditEvent auditEvent)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(auditEvent.EventType);
        ArgumentException.ThrowIfNullOrWhiteSpace(auditEvent.Outcome);

        var metadataJson = auditEvent.Metadata is null
            ? null
            : JsonSerializer.Serialize(auditEvent.Metadata);

        return AuditEntry.Create(
            DateTimeOffset.UtcNow,
            auditEvent.EventType,
            auditEvent.Outcome,
            auditEvent.ActorUserId,
            auditEvent.CorrelationId,
            metadataJson);
    }
}
