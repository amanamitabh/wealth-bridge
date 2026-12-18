using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Onboarding.Platform.Contracts;

namespace Onboarding.Platform.Infrastructure;

internal sealed class AuditLog(PlatformDbContext db) : IAuditLog
{
    public async Task WriteAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(auditEvent.EventType);
        ArgumentException.ThrowIfNullOrWhiteSpace(auditEvent.Outcome);

        var metadataJson = auditEvent.Metadata is null
            ? null
            : JsonSerializer.Serialize(auditEvent.Metadata);

        var entry = AuditEntry.Create(
            DateTimeOffset.UtcNow,
            auditEvent.EventType,
            auditEvent.Outcome,
            auditEvent.ActorUserId,
            auditEvent.CorrelationId,
            metadataJson);

        await db.AuditEntries.AddAsync(entry, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
    }
}
