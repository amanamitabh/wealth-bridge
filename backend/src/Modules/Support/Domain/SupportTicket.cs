using Onboarding.Shared.Domain;
using Onboarding.Shared.Results;

namespace Onboarding.Support.Domain;

public enum TicketStatus
{
    /// <summary>Raised by the customer and not yet answered by an agent.</summary>
    Open,
    /// <summary>The customer replied after an agent response.</summary>
    AwaitingAgent,
    /// <summary>An agent replied; waiting on the customer.</summary>
    AwaitingCustomer,
    Resolved
}

public enum MessageAuthorRole
{
    Customer,
    Agent
}

/// <summary>
/// A customer support ticket. State changes live here, not in endpoints:
/// <code>
/// Open ──agent reply──► AwaitingCustomer ──customer reply──► AwaitingAgent ──agent reply──► AwaitingCustomer
///   └──────────────── resolve (agent) ──► Resolved ──customer reply──► AwaitingAgent (reopened)
/// </code>
/// </summary>
public sealed class SupportTicket : Entity
{
    public const int SubjectMinLength = 3;
    public const int SubjectMaxLength = 200;
    public const int EscalationReasonMaxLength = 500;

    private readonly List<TicketMessage> _messages = [];

    private SupportTicket() { }

    public Guid CustomerUserId { get; private set; }
    public string Subject { get; private set; } = string.Empty;
    public Guid? ApplicationId { get; private set; }
    public TicketStatus Status { get; private set; }
    public bool IsEscalated { get; private set; }
    public string? EscalationReason { get; private set; }
    public DateTime? EscalatedAtUtc { get; private set; }
    public DateTime? ResolvedAtUtc { get; private set; }
    public DateTime LastMessageAtUtc { get; private set; }

    /// <summary>PostgreSQL xmin, used for optimistic concurrency.</summary>
    public uint Version { get; private set; }

    public IReadOnlyCollection<TicketMessage> Messages => _messages.AsReadOnly();

    public static Result<SupportTicket> Open(Guid customerUserId, string subject, Guid? applicationId, string firstMessage)
    {
        if (customerUserId == Guid.Empty)
            return Error.Validation("support.customer_required", "A customer is required.");

        var trimmedSubject = subject?.Trim() ?? string.Empty;
        if (trimmedSubject.Length is < SubjectMinLength or > SubjectMaxLength)
            return Error.Validation("support.invalid_subject", $"The subject must be between {SubjectMinLength} and {SubjectMaxLength} characters.");

        var ticket = new SupportTicket
        {
            CustomerUserId = customerUserId,
            Subject = trimmedSubject,
            ApplicationId = applicationId,
            Status = TicketStatus.Open
        };

        var message = TicketMessage.Create(ticket.Id, customerUserId, MessageAuthorRole.Customer, firstMessage);
        if (message.IsFailure)
            return message.Error;

        ticket._messages.Add(message.Value);
        ticket.LastMessageAtUtc = message.Value.CreatedAtUtc;
        ticket.Touch();
        return ticket;
    }

    /// <summary>A customer reply. Reopens a resolved ticket so the customer is never silently ignored.</summary>
    public Result<TicketMessage> AddCustomerMessage(Guid customerUserId, string body)
    {
        if (customerUserId != CustomerUserId)
            return Error.NotFound("support.ticket_not_found", "The ticket was not found.");

        var message = TicketMessage.Create(Id, customerUserId, MessageAuthorRole.Customer, body);
        if (message.IsFailure)
            return message.Error;

        // A new ticket that has not been answered yet stays Open.
        if (Status is TicketStatus.AwaitingCustomer or TicketStatus.Resolved)
            Status = TicketStatus.AwaitingAgent;
        ResolvedAtUtc = null;

        Append(message.Value);
        return message.Value;
    }

    public Result<TicketMessage> AddAgentMessage(Guid agentUserId, string body)
    {
        if (Status == TicketStatus.Resolved)
            return Error.Conflict("support.ticket_resolved", "Resolved tickets cannot receive agent replies.");

        var message = TicketMessage.Create(Id, agentUserId, MessageAuthorRole.Agent, body);
        if (message.IsFailure)
            return message.Error;

        Status = TicketStatus.AwaitingCustomer;
        Append(message.Value);
        return message.Value;
    }

    public Result Escalate(string? reason)
    {
        if (Status == TicketStatus.Resolved)
            return Result.Failure(Error.Conflict("support.ticket_resolved", "Resolved tickets cannot be escalated."));
        if (IsEscalated)
            return Result.Failure(Error.Conflict("support.already_escalated", "The ticket is already escalated."));

        var trimmed = reason?.Trim();
        if (trimmed?.Length > EscalationReasonMaxLength)
            return Result.Failure(Error.Validation("support.invalid_reason", $"The escalation reason must be at most {EscalationReasonMaxLength} characters."));

        IsEscalated = true;
        EscalationReason = string.IsNullOrEmpty(trimmed) ? null : trimmed;
        EscalatedAtUtc = DateTime.UtcNow;
        Touch();
        return Result.Success();
    }

    public Result Resolve()
    {
        if (Status == TicketStatus.Resolved)
            return Result.Failure(Error.Conflict("support.ticket_resolved", "The ticket is already resolved."));

        Status = TicketStatus.Resolved;
        ResolvedAtUtc = DateTime.UtcNow;
        Touch();
        return Result.Success();
    }

    private void Append(TicketMessage message)
    {
        _messages.Add(message);
        LastMessageAtUtc = message.CreatedAtUtc;
        Touch();
    }
}
