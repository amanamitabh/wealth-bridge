using System.Text.Json;
using SupportAgent.Models;
using SupportAgent.Prompts;

namespace SupportAgent.Llm;

/// <summary>
/// Deterministic, keyword-based stand-in for a model. Used locally, in tests, and as the fallback when the
/// real model is unavailable or returns invalid output. Same input always produces the same output.
/// It works on the redacted ticket only, exactly like a real model would.
/// </summary>
public sealed class MockLlmClient : ILlmClient
{
    private static readonly string[] NegativeTerms =
    [
        "angry", "frustrated", "frustrating", "unacceptable", "terrible", "awful", "worst", "ridiculous",
        "disappointed", "annoyed", "upset", "complaint", "complain", "still waiting", "no response", "nobody",
        "delay", "delayed", "useless", "poor service", "not happy", "unhappy", "waste", "again", "urgent", "!!"
    ];

    private static readonly string[] PositiveTerms =
    [
        "thank", "thanks", "great", "appreciate", "happy", "pleased", "perfect", "helpful", "excellent",
        "resolved", "sorted", "brilliant", "wonderful"
    ];

    private static readonly string[] EscalationTerms =
    [
        "ombudsman", "lawyer", "solicitor", "legal action", "regulator", "close my account", "cancel my account",
        "formal complaint", "report you"
    ];

    private static readonly string[] DocumentTerms =
    [
        "document", "passport", "proof of address", "proof of income", "upload", "kyc", "id card", "identity",
        "bank statement", "payslip", "utility bill", "driving licence", "driver's license"
    ];

    private static readonly string[] ReviewerTerms =
    [
        "decision", "rejected", "declined", "appeal", "reconsider", "review", "approved", "approval", "why was"
    ];

    private static readonly string[] CallbackTerms =
    [
        "call me", "callback", "call back", "phone me", "speak to someone", "speak to a person", "talk to someone",
        "ring me", "phone call"
    ];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public string Name => "mock";

    public Task<string> CompleteAsync(LlmPrompt prompt, CancellationToken cancellationToken)
    {
        var ticket = prompt.Ticket;
        var customerMessages = ticket.Messages.Where(m => m.Role == MessageRole.Customer).ToList();

        var perMessage = customerMessages
            .Select(m => new { messageIndex = m.Index, score = Score(m.Text) })
            .Select(x => new { x.messageIndex, label = Label(x.score).ToString(), x.score })
            .ToList();

        var overall = perMessage.Count == 0 ? 0 : Math.Round(perMessage.Average(x => x.score), 2);
        var trend = Trend(perMessage.Select(x => x.score).ToList());
        var allCustomerText = string.Join(" ", customerMessages.Select(m => m.Text));
        var lastTwoNegative = perMessage.Count >= 2 && perMessage.TakeLast(2).All(x => x.score <= -0.3);
        var escalate = ContainsAny(allCustomerText, EscalationTerms) || overall <= -0.5 || lastTwoNegative;

        var actions = Actions(ticket, allCustomerText, escalate);
        var payload = new
        {
            summary = Summary(ticket, customerMessages),
            suggestedReply = Reply(Label(overall), actions.Select(a => a.action).ToList(), ticket.ApplicationStatus),
            sentiment = new
            {
                overall = Label(overall).ToString(),
                score = overall,
                trend = trend.ToString(),
                escalate,
                messages = perMessage
            },
            nextBestActions = actions.Select(a => new { a.action, a.reason })
        };

        return Task.FromResult(JsonSerializer.Serialize(payload, Json));
    }

    private static double Score(string text)
    {
        var negative = CountMatches(text, NegativeTerms) + CountMatches(text, EscalationTerms) * 2;
        var positive = CountMatches(text, PositiveTerms);
        if (negative + positive == 0)
            return 0;
        return Math.Round(Math.Clamp((positive - negative) / (double)(positive + negative), -1, 1), 2);
    }

    private static SentimentLabel Label(double score) =>
        score >= 0.2 ? SentimentLabel.Positive : score <= -0.2 ? SentimentLabel.Negative : SentimentLabel.Neutral;

    private static SentimentTrend Trend(IReadOnlyList<double> scores)
    {
        if (scores.Count < 2)
            return SentimentTrend.Stable;
        var earlier = scores.Take(scores.Count - 1).Average();
        var delta = scores[^1] - earlier;
        return delta > 0.2 ? SentimentTrend.Improving : delta < -0.2 ? SentimentTrend.Worsening : SentimentTrend.Stable;
    }

    private static List<(string action, string reason)> Actions(RedactedTicket ticket, string customerText, bool escalate)
    {
        var actions = new List<(string, string)>();
        var status = ticket.ApplicationStatus;

        if (status == "InfoRequired" || ContainsAny(customerText, DocumentTerms))
            actions.Add(("REQUEST_DOCUMENT", status == "InfoRequired"
                ? "The linked application is waiting for additional information from the customer."
                : "The customer is asking about documents or KYC uploads."));

        if (escalate || (ContainsAny(customerText, ReviewerTerms) && status is "UnderReview" or "Rejected" or "InfoRequired"))
            actions.Add(("ESCALATE_TO_REVIEWER", escalate
                ? "Strong negative sentiment or escalation language detected."
                : "The customer is questioning an application review or decision."));

        if (ContainsAny(customerText, CallbackTerms))
            actions.Add(("SCHEDULE_CALLBACK", "The customer asked to speak to someone."));

        if (actions.Count == 0)
            actions.Add(("NO_ACTION", "No follow-up action beyond a reply appears necessary."));

        return actions.Take(AnalyzeLimits.MaxActions).ToList();
    }

    private static string Summary(RedactedTicket ticket, IReadOnlyList<RedactedMessage> customerMessages)
    {
        var agentCount = ticket.Messages.Count - customerMessages.Count;
        var latest = customerMessages.LastOrDefault()?.Text ?? ticket.Messages[^1].Text;
        var excerpt = Analysis.TextTruncation.AtWordBoundary(latest, 160);
        var status = ticket.ApplicationStatus is null ? "No application is linked." : $"Linked application status: {ticket.ApplicationStatus}.";
        return $"Customer ticket \"{ticket.Subject}\" with {customerMessages.Count} customer and {agentCount} agent message(s). " +
               $"Latest customer message: \"{excerpt}\" {status}";
    }

    private static string Reply(SentimentLabel mood, IReadOnlyList<string> actions, string? applicationStatus)
    {
        var opening = mood == SentimentLabel.Negative
            ? "I'm sorry for the frustration this has caused, and thank you for your patience."
            : "Thank you for getting in touch.";

        var body = new List<string>();
        if (actions.Contains("REQUEST_DOCUMENT"))
            body.Add("To move your application forward, please upload the requested document on the KYC documents page of the portal. Accepted formats are PDF, JPEG and PNG up to 10 MB.");
        if (actions.Contains("ESCALATE_TO_REVIEWER"))
            body.Add("I have passed your case to our review team so it can be looked at with priority.");
        if (actions.Contains("SCHEDULE_CALLBACK"))
            body.Add("I'd be happy to arrange a call. Please let me know a convenient time and the best way to reach you.");
        if (body.Count == 0)
            body.Add(applicationStatus is null
                ? "I've looked into your query and I'm here to help with anything else you need."
                : $"I've checked your application, which is currently {Humanise(applicationStatus)}. We'll keep you updated by email as it progresses.");

        return $"Hello,\n\n{opening} {string.Join(" ", body)}\n\nKind regards,\nWealthBridge Support";
    }

    private static string Humanise(string status) =>
        string.Concat(status.Select((c, i) => i > 0 && char.IsUpper(c) ? " " + char.ToLowerInvariant(c) : char.ToLowerInvariant(c).ToString()));

    private static bool ContainsAny(string text, IEnumerable<string> terms) =>
        terms.Any(term => text.Contains(term, StringComparison.OrdinalIgnoreCase));

    private static int CountMatches(string text, IEnumerable<string> terms) =>
        terms.Count(term => text.Contains(term, StringComparison.OrdinalIgnoreCase));
}
