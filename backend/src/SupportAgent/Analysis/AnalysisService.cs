using System.Diagnostics;
using SupportAgent.Llm;
using SupportAgent.Models;
using SupportAgent.Prompts;
using SupportAgent.Redaction;

namespace SupportAgent.Analysis;

public sealed class LlmOptions
{
    public const string Section = "Llm";

    /// <summary>"Mock" (default) or "Bedrock".</summary>
    public string Provider { get; set; } = "Mock";
    public int TimeoutSeconds { get; set; } = 10;
}

/// <summary>Pipeline: redact → build prompt → call model → validate → (fallback to mock if needed) → respond.</summary>
public sealed class AnalysisService(
    PiiRedactor redactor,
    PromptBuilder prompts,
    ILlmClient llm,
    MockLlmClient mock,
    AnalysisValidator validator,
    Microsoft.Extensions.Options.IOptions<LlmOptions> options,
    ILogger<AnalysisService> logger)
{
    // Only known application statuses are forwarded; anything else could be an injection vector.
    private static readonly HashSet<string> KnownStatuses =
        ["Draft", "Submitted", "KycPending", "UnderReview", "InfoRequired", "Approved", "Rejected"];

    public async Task<AnalyzeResponse> AnalyzeAsync(AnalyzeRequest request, CancellationToken cancellationToken)
    {
        var stopwatch = Stopwatch.StartNew();
        var redaction = redactor.StartSession();

        var ticket = new RedactedTicket(
            redaction.Redact(request.Subject.Trim()),
            request.Messages
                .Select((m, i) => new RedactedMessage(i, m.Role, redaction.Redact(m.Text.Trim())))
                .ToList(),
            request.ApplicationStatus is { } status && KnownStatuses.Contains(status) ? status : null);

        var prompt = prompts.Build(ticket);

        var (result, failure) = await TryProviderAsync(llm, prompt, ticket, cancellationToken);
        var provider = llm.Name;
        var fallback = false;

        if (result is null && llm is not MockLlmClient)
        {
            logger.LogWarning("LLM provider {Provider} failed ({Reason}); falling back to mock", llm.Name, failure);
            (result, failure) = await TryProviderAsync(mock, prompt, ticket, cancellationToken);
            provider = mock.Name;
            fallback = true;
        }

        if (result is null)
            throw new InvalidOperationException($"Analysis failed validation: {failure}");

        stopwatch.Stop();

        // Metadata only: no subject, message text, or model output is ever logged.
        logger.LogInformation(
            "Ticket analysed by {Provider} (fallback {Fallback}) in {DurationMs} ms; {MessageCount} messages, {RedactionCount} redactions, sentiment {Sentiment}, escalate {Escalate}, actions {Actions}",
            provider, fallback, stopwatch.ElapsedMilliseconds, ticket.Messages.Count, redaction.RedactionCount,
            result.Sentiment.Overall, result.Sentiment.Escalate, string.Join(",", result.Actions.Select(a => a.Action)));

        return new AnalyzeResponse(
            result.Summary,
            result.SuggestedReply,
            result.Sentiment,
            result.Actions,
            new AnalysisMetadata(provider, fallback, redaction.RedactionCount, stopwatch.ElapsedMilliseconds));
    }

    private async Task<(AnalysisValidator.Validated? Result, string? Failure)> TryProviderAsync(
        ILlmClient client, LlmPrompt prompt, RedactedTicket ticket, CancellationToken cancellationToken)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(options.Value.TimeoutSeconds, 1, 60)));
        try
        {
            var raw = await client.CompleteAsync(prompt, timeout.Token);
            return validator.Validate(raw, ticket);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return (null, "timeout");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Exception type only; messages from SDKs can echo request content.
            return (null, $"provider_error:{ex.GetType().Name}");
        }
    }
}
