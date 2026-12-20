using System.Text.Json;
using System.Text.Json.Serialization;
using SupportAgent.Models;
using SupportAgent.Prompts;
using SupportAgent.Redaction;

namespace SupportAgent.Analysis;

/// <summary>
/// Turns raw model text into a trusted <see cref="AnalyzeResponse"/> shape. Nothing the model returns is used
/// unless it passes these checks: enums come from fixed allowlists, numbers are range-checked, text is
/// length-capped and stripped of control characters, and PII patterns are redacted again in case the model
/// invented or echoed any.
/// </summary>
public sealed class AnalysisValidator(PiiRedactor redactor)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        NumberHandling = JsonNumberHandling.AllowReadingFromString,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true
    };

    private static readonly Dictionary<string, NextBestAction> ActionNames = new(StringComparer.OrdinalIgnoreCase)
    {
        ["REQUEST_DOCUMENT"] = NextBestAction.RequestDocument,
        ["ESCALATE_TO_REVIEWER"] = NextBestAction.EscalateToReviewer,
        ["SCHEDULE_CALLBACK"] = NextBestAction.ScheduleCallback,
        ["NO_ACTION"] = NextBestAction.NoAction
    };

    public sealed record Validated(string Summary, string SuggestedReply, SentimentResult Sentiment, IReadOnlyList<ActionSuggestion> Actions);

    /// <summary>Returns the validated analysis, or null with a short machine-readable reason (never model text).</summary>
    public (Validated? Result, string? FailureReason) Validate(string raw, RedactedTicket ticket)
    {
        var json = ExtractJsonObject(raw);
        if (json is null)
            return (null, "no_json_object");

        RawAnalysis? parsed;
        try
        {
            parsed = JsonSerializer.Deserialize<RawAnalysis>(json, Json);
        }
        catch (JsonException)
        {
            return (null, "invalid_json");
        }
        if (parsed is null)
            return (null, "empty");

        // Output gets its own redaction session: tokens the model kept ([EMAIL_1]) do not match any pattern,
        // while anything that looks like real PII is masked.
        var outputRedaction = redactor.StartSession();
        var summary = CleanText(parsed.Summary, AnalyzeLimits.MaxSummaryLength, outputRedaction);
        var reply = CleanText(parsed.SuggestedReply, AnalyzeLimits.MaxReplyLength, outputRedaction);
        if (summary is null)
            return (null, "missing_summary");
        if (reply is null)
            return (null, "missing_reply");

        if (parsed.Sentiment is null
            || !Enum.TryParse<SentimentLabel>(parsed.Sentiment.Overall, ignoreCase: true, out var overall)
            || !Enum.IsDefined(overall))
            return (null, "invalid_sentiment");
        if (parsed.Sentiment.Score is not { } score || !double.IsFinite(score))
            return (null, "invalid_sentiment_score");
        var trend = Enum.TryParse<SentimentTrend>(parsed.Sentiment.Trend, ignoreCase: true, out var t) && Enum.IsDefined(t)
            ? t
            : SentimentTrend.Stable;

        var customerIndexes = ticket.Messages.Where(m => m.Role == MessageRole.Customer).Select(m => m.Index).ToHashSet();
        var perMessage = (parsed.Sentiment.Messages ?? [])
            .Where(m => m is not null
                && m.MessageIndex is { } index && customerIndexes.Contains(index)
                && m.Score is { } s && double.IsFinite(s)
                && Enum.TryParse<SentimentLabel>(m.Label, ignoreCase: true, out var l) && Enum.IsDefined(l))
            .GroupBy(m => m!.MessageIndex!.Value)
            .Select(g => g.First()!)
            .Select(m => new MessageSentiment(m.MessageIndex!.Value, Enum.Parse<SentimentLabel>(m.Label!, true), Clamp(m.Score!.Value)))
            .OrderBy(m => m.MessageIndex)
            .ToList();

        var actions = (parsed.NextBestActions ?? [])
            .Where(a => a?.Action is not null && ActionNames.ContainsKey(a.Action.Trim()))
            .Select(a => new ActionSuggestion(
                ActionNames[a!.Action!.Trim()],
                CleanText(a.Reason, AnalyzeLimits.MaxReasonLength, outputRedaction) ?? "No reason given."))
            .DistinctBy(a => a.Action)
            .ToList();
        if (actions.Count > 1)
            actions.RemoveAll(a => a.Action == NextBestAction.NoAction);
        if (actions.Count == 0)
            actions.Add(new ActionSuggestion(NextBestAction.NoAction, "No follow-up action was suggested."));

        var sentiment = new SentimentResult(overall, Clamp(score), trend, parsed.Sentiment.Escalate ?? false, perMessage);
        return (new Validated(summary, reply, sentiment, actions.Take(AnalyzeLimits.MaxActions).ToList()), null);
    }

    private static double Clamp(double value) => Math.Round(Math.Clamp(value, -1, 1), 2);

    /// <summary>Models sometimes wrap JSON in prose or code fences; take the outermost object.</summary>
    private static string? ExtractJsonObject(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;
        var start = raw.IndexOf('{');
        var end = raw.LastIndexOf('}');
        return start >= 0 && end > start ? raw[start..(end + 1)] : null;
    }

    private static string? CleanText(string? value, int maxLength, PiiRedactor.RedactionSession redaction)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;
        var cleaned = new string(value.Where(c => !char.IsControl(c) || c is '\n' or '\t').ToArray()).Trim();
        cleaned = redaction.Redact(cleaned);
        cleaned = TextTruncation.AtWordBoundary(cleaned, maxLength);
        return cleaned.Length == 0 ? null : cleaned;
    }

    // Loose shape for parsing; every field is optional so validation, not deserialisation, decides.
    private sealed record RawAnalysis(string? Summary, string? SuggestedReply, RawSentiment? Sentiment, List<RawAction?>? NextBestActions);
    private sealed record RawSentiment(string? Overall, double? Score, string? Trend, bool? Escalate, List<RawMessageSentiment?>? Messages);
    private sealed record RawMessageSentiment(int? MessageIndex, string? Label, double? Score);
    private sealed record RawAction(string? Action, string? Reason);
}
