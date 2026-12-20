using SupportAgent.Models;

namespace SupportAgent.Prompts;

/// <summary>The ticket after PII redaction. This is the only form of ticket data any model sees.</summary>
public sealed record RedactedTicket(
    string Subject,
    IReadOnlyList<RedactedMessage> Messages,
    string? ApplicationStatus);

public sealed record RedactedMessage(int Index, MessageRole Role, string Text);
