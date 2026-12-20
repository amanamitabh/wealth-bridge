using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Onboarding.Support.Infrastructure;

public sealed class SupportAgentOptions
{
    public const string Section = "SupportAgent";

    /// <summary>Base URL of the SupportAgent service, e.g. http://localhost:5310. Never exposed to the browser.</summary>
    public string BaseUrl { get; set; } = string.Empty;

    /// <summary>Shared secret sent as X-Service-Key. Must match the agent's ServiceAuth:ApiKey.</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>Per-attempt timeout. The agent's own model timeout is 10 s by default.</summary>
    public int AttemptTimeoutSeconds { get; set; } = 15;

    public int TotalTimeoutSeconds { get; set; } = 35;

    public bool IsConfigured => Uri.TryCreate(BaseUrl, UriKind.Absolute, out _) && ApiKey.Length >= 32;
}

// Mirrors SupportAgent's wire contract. Kept as a separate copy on purpose: the Support module talks to the
// agent over HTTP only and has no project reference to it. Enum-like fields stay strings and are re-checked.
internal sealed record AgentMessage(string Role, string Text, DateTime CreatedAtUtc);
internal sealed record AgentAnalyzeRequest(string Subject, IReadOnlyList<AgentMessage> Messages, string? ApplicationStatus);

internal sealed record AgentMessageSentiment(int MessageIndex, string Label, double Score);
internal sealed record AgentSentiment(string Overall, double Score, string Trend, bool Escalate, IReadOnlyList<AgentMessageSentiment> Messages);
internal sealed record AgentAction(string Action, string Reason);
internal sealed record AgentMetadata(string Provider, bool Fallback, int RedactionCount, long DurationMs);
internal sealed record AgentAnalyzeResponse(
    string Summary,
    string SuggestedReply,
    AgentSentiment Sentiment,
    IReadOnlyList<AgentAction> NextBestActions,
    AgentMetadata Metadata);

internal enum AgentFailure
{
    NotConfigured,
    Unavailable,
    InvalidResponse
}

internal sealed record AgentResult(AgentAnalyzeResponse? Response, AgentFailure? Failure)
{
    public static AgentResult Ok(AgentAnalyzeResponse response) => new(response, null);
    public static AgentResult Failed(AgentFailure failure) => new(null, failure);
}

/// <summary>
/// Typed client for the SupportAgent service. Retries, timeouts and the circuit breaker are configured in
/// <see cref="SupportModule"/>; this class turns every failure into an <see cref="AgentResult"/> so the
/// ticket UI keeps working when the assistant is down.
/// </summary>
internal sealed class SupportAgentClient(HttpClient http, IOptions<SupportAgentOptions> options, ILogger<SupportAgentClient> logger)
{
    internal static readonly string[] AllowedActions = ["REQUEST_DOCUMENT", "ESCALATE_TO_REVIEWER", "SCHEDULE_CALLBACK", "NO_ACTION"];
    private static readonly string[] AllowedLabels = ["Positive", "Neutral", "Negative"];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    public async Task<AgentResult> AnalyzeAsync(AgentAnalyzeRequest request, string? correlationId, CancellationToken cancellationToken)
    {
        if (!options.Value.IsConfigured)
        {
            logger.LogWarning("SupportAgent is not configured (SupportAgent:BaseUrl / SupportAgent:ApiKey); AI assist is disabled");
            return AgentResult.Failed(AgentFailure.NotConfigured);
        }

        using var message = new HttpRequestMessage(HttpMethod.Post, "analyze")
        {
            Content = JsonContent.Create(request, options: Json)
        };
        message.Headers.Add("X-Service-Key", options.Value.ApiKey);
        if (!string.IsNullOrWhiteSpace(correlationId))
            message.Headers.Add("X-Correlation-Id", correlationId);

        try
        {
            using var response = await http.SendAsync(message, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("SupportAgent returned {StatusCode}", (int)response.StatusCode);
                return AgentResult.Failed(AgentFailure.Unavailable);
            }

            var body = await response.Content.ReadFromJsonAsync<AgentAnalyzeResponse>(Json, cancellationToken);
            return IsValid(body) ? AgentResult.Ok(body!) : AgentResult.Failed(AgentFailure.InvalidResponse);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("SupportAgent call timed out");
            return AgentResult.Failed(AgentFailure.Unavailable);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or Polly.CircuitBreaker.BrokenCircuitException
                                       or Polly.Timeout.TimeoutRejectedException)
        {
            // Exception type only: messages can include request details.
            logger.LogWarning("SupportAgent call failed: {ExceptionType}", ex.GetType().Name);
            return AgentResult.Failed(ex is JsonException ? AgentFailure.InvalidResponse : AgentFailure.Unavailable);
        }
    }

    /// <summary>Defence in depth: the agent validates its output, but the monolith does not trust it blindly.</summary>
    private static bool IsValid(AgentAnalyzeResponse? body) =>
        body is not null
        && !string.IsNullOrWhiteSpace(body.Summary) && body.Summary.Length <= 1000
        && !string.IsNullOrWhiteSpace(body.SuggestedReply) && body.SuggestedReply.Length <= 2000
        && body.Sentiment is not null && AllowedLabels.Contains(body.Sentiment.Overall)
        && body.Sentiment.Score is >= -1 and <= 1
        && body.NextBestActions is { Count: > 0 and <= 3 }
        && body.NextBestActions.All(a => AllowedActions.Contains(a.Action))
        && body.Metadata is not null;
}
