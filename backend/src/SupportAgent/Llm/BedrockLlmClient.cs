using Amazon;
using Amazon.BedrockRuntime;
using Amazon.BedrockRuntime.Model;
using Amazon.Runtime;
using Amazon.Runtime.CredentialManagement;
using Microsoft.Extensions.Options;
using SupportAgent.Prompts;

namespace SupportAgent.Llm;

public sealed class BedrockOptions
{
    public const string Section = "Llm:Bedrock";

    /// <summary>AWS region of the bedrock-runtime endpoint, e.g. us-east-1.</summary>
    public string Region { get; set; } = "us-east-1";

    /// <summary>
    /// Bedrock model id or inference profile id. Amazon Nova Micro in-region: amazon.nova-micro-v1:0;
    /// US cross-region profile: us.amazon.nova-micro-v1:0 (needs IAM on the profile and every destination region).
    /// </summary>
    public string ModelId { get; set; } = "amazon.nova-micro-v1:0";

    /// <summary>Optional named profile from %USERPROFILE%\.aws\credentials for local development. Empty = default chain (env vars, ECS task role).</summary>
    public string Profile { get; set; } = "";

    /// <summary>Output token cap. The JSON answer needs roughly 1,000 tokens; Nova Micro allows up to 10,000.</summary>
    public int MaxTokens { get; set; } = 2000;

    /// <summary>Low temperature keeps the JSON shape and the classification stable.</summary>
    public float Temperature { get; set; } = 0.2f;
}

/// <summary>
/// Calls a Bedrock text model (Amazon Nova Micro by default) through the Converse API on bedrock-runtime.
/// Credentials come from a named profile locally or the default AWS chain (ECS task role) in AWS; no keys in config.
/// The prompt is already redacted; nothing but metadata is logged. Any failure throws, and AnalysisService falls back to the mock.
/// </summary>
public sealed class BedrockLlmClient : ILlmClient, IDisposable
{
    private readonly AmazonBedrockRuntimeClient client;
    private readonly BedrockOptions options;

    public BedrockLlmClient(IOptions<BedrockOptions> options)
    {
        this.options = options.Value;
        var config = new AmazonBedrockRuntimeConfig
        {
            RegionEndpoint = RegionEndpoint.GetBySystemName(this.options.Region),
            // AnalysisService enforces the overall deadline; one quick SDK retry covers throttling blips.
            MaxErrorRetry = 1,
        };

        client = string.IsNullOrWhiteSpace(this.options.Profile)
            ? new AmazonBedrockRuntimeClient(config)
            : new AmazonBedrockRuntimeClient(LoadProfile(this.options.Profile), config);
    }

    public string Name => "bedrock";

    public async Task<string> CompleteAsync(LlmPrompt prompt, CancellationToken cancellationToken)
    {
        var response = await client.ConverseAsync(new ConverseRequest
        {
            ModelId = options.ModelId,
            System = [new SystemContentBlock { Text = prompt.System }],
            Messages =
            [
                new Message
                {
                    Role = ConversationRole.User,
                    Content = [new ContentBlock { Text = prompt.User }],
                },
            ],
            InferenceConfig = new InferenceConfiguration
            {
                MaxTokens = options.MaxTokens,
                Temperature = options.Temperature,
            },
        }, cancellationToken);

        if (response.StopReason == StopReason.Max_tokens)
            throw new LlmTruncatedException();
        if (response.StopReason == StopReason.Content_filtered || response.StopReason == StopReason.Guardrail_intervened)
            throw new LlmRefusalException();

        var text = string.Concat(response.Output?.Message?.Content?.Select(c => c.Text) ?? []);
        return string.IsNullOrWhiteSpace(text) ? throw new LlmEmptyResponseException() : text;
    }

    public void Dispose() => client.Dispose();

    private static AWSCredentials LoadProfile(string profile) =>
        new CredentialProfileStoreChain().TryGetAWSCredentials(profile, out var credentials)
            ? credentials
            : throw new InvalidOperationException($"AWS profile '{profile}' was not found in the shared credentials file.");
}

// Distinct types so the fallback log says why (AnalysisService logs the exception type name only).
public sealed class LlmRefusalException() : Exception("The model output was filtered.");
public sealed class LlmTruncatedException() : Exception("The model hit the output token limit.");
public sealed class LlmEmptyResponseException() : Exception("The model returned no text.");
