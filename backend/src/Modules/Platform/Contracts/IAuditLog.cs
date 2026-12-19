namespace Onboarding.Platform.Contracts;

public sealed record AuditEvent(
    string EventType,
    string Outcome,
    Guid? ActorUserId,
    string? CorrelationId,
    IReadOnlyDictionary<string, string>? Metadata = null);

public interface IAuditLog
{
    void Append(AuditEvent auditEvent);
    Task WriteAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default);
}
