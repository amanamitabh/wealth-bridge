using System.Text.Json.Serialization;

namespace SupportAgent.Models;

// Wire contract between the Onboarding API (Support module) and this service.
// The monolith sends only what the model needs: no customer identifiers, emails or profile data.

[JsonConverter(typeof(JsonStringEnumConverter<MessageRole>))]
public enum MessageRole
{
    Customer,
    Agent
}

public sealed record TicketMessageInput(MessageRole Role, string Text, DateTime CreatedAtUtc);

public sealed record AnalyzeRequest(
    string Subject,
    IReadOnlyList<TicketMessageInput> Messages,
    // Linked application status, e.g. "InfoRequired", or null when the ticket has none.
    string? ApplicationStatus);

[JsonConverter(typeof(JsonStringEnumConverter<SentimentLabel>))]
public enum SentimentLabel
{
    Positive,
    Neutral,
    Negative
}

[JsonConverter(typeof(JsonStringEnumConverter<SentimentTrend>))]
public enum SentimentTrend
{
    Improving,
    Stable,
    Worsening
}

/// <summary>Fixed action vocabulary. The model may only choose from these; free text is never accepted.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<NextBestAction>))]
public enum NextBestAction
{
    [JsonStringEnumMemberName("REQUEST_DOCUMENT")] RequestDocument,
    [JsonStringEnumMemberName("ESCALATE_TO_REVIEWER")] EscalateToReviewer,
    [JsonStringEnumMemberName("SCHEDULE_CALLBACK")] ScheduleCallback,
    [JsonStringEnumMemberName("NO_ACTION")] NoAction
}

public sealed record MessageSentiment(int MessageIndex, SentimentLabel Label, double Score);

public sealed record SentimentResult(
    SentimentLabel Overall,
    // -1 (very negative) to 1 (very positive).
    double Score,
    SentimentTrend Trend,
    bool Escalate,
    // One entry per customer message, by index into the request's message list.
    IReadOnlyList<MessageSentiment> Messages);

public sealed record ActionSuggestion(NextBestAction Action, string Reason);

public sealed record AnalyzeResponse(
    string Summary,
    // A draft for the agent to edit. Never sent to the customer automatically.
    string SuggestedReply,
    SentimentResult Sentiment,
    IReadOnlyList<ActionSuggestion> NextBestActions,
    AnalysisMetadata Metadata);

public sealed record AnalysisMetadata(
    string Provider,
    // True when the configured model failed or returned invalid output and the deterministic mock was used.
    bool Fallback,
    int RedactionCount,
    long DurationMs);

public static class AnalyzeLimits
{
    public const int MaxMessages = 50;
    public const int MaxMessageLength = 4000;
    public const int MaxSubjectLength = 200;
    public const int MaxStatusLength = 30;
    public const long MaxRequestBytes = 512 * 1024;

    public const int MaxSummaryLength = 1000;
    public const int MaxReplyLength = 2000;
    public const int MaxReasonLength = 300;
    public const int MaxActions = 3;

    /// <summary>Returns a list of validation problems, empty when the request is acceptable.</summary>
    public static IReadOnlyList<string> Validate(AnalyzeRequest? request)
    {
        var errors = new List<string>();
        if (request is null)
            return ["The request body is required."];
        if (string.IsNullOrWhiteSpace(request.Subject) || request.Subject.Length > MaxSubjectLength)
            errors.Add($"Subject is required and must be at most {MaxSubjectLength} characters.");
        if (request.Messages is null || request.Messages.Count == 0)
            errors.Add("At least one message is required.");
        else
        {
            if (request.Messages.Count > MaxMessages)
                errors.Add($"At most {MaxMessages} messages may be analysed.");
            if (request.Messages.Any(m => m is null || string.IsNullOrWhiteSpace(m.Text) || m.Text.Length > MaxMessageLength))
                errors.Add($"Every message needs text of at most {MaxMessageLength} characters.");
            if (request.Messages.Any(m => m is not null && !Enum.IsDefined(m.Role)))
                errors.Add("Message role must be Customer or Agent.");
        }
        if (request.ApplicationStatus is { Length: > MaxStatusLength })
            errors.Add("Application status is too long.");
        return errors;
    }
}
