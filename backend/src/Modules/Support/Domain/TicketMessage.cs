using Onboarding.Shared.Domain;
using Onboarding.Shared.Results;

namespace Onboarding.Support.Domain;

public sealed class TicketMessage : Entity
{
    public const int BodyMaxLength = 4000;

    private TicketMessage() { }

    public Guid TicketId { get; private set; }
    public Guid AuthorUserId { get; private set; }
    public MessageAuthorRole AuthorRole { get; private set; }
    public string Body { get; private set; } = string.Empty;

    internal static Result<TicketMessage> Create(Guid ticketId, Guid authorUserId, MessageAuthorRole role, string body)
    {
        var trimmed = body?.Trim() ?? string.Empty;
        if (trimmed.Length == 0)
            return Error.Validation("support.message_required", "The message cannot be empty.");
        if (trimmed.Length > BodyMaxLength)
            return Error.Validation("support.message_too_long", $"The message must be at most {BodyMaxLength} characters.");

        return new TicketMessage
        {
            TicketId = ticketId,
            AuthorUserId = authorUserId,
            AuthorRole = role,
            Body = trimmed,
            UpdatedAtUtc = DateTime.UtcNow
        };
    }
}
