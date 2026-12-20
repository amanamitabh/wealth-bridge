using SupportAgent.Prompts;

namespace SupportAgent.Llm;

/// <summary>
/// A text-completion backend. Implementations return the model's raw text; the caller validates it,
/// so the mock and a real model go through exactly the same output checks.
/// </summary>
public interface ILlmClient
{
    string Name { get; }
    Task<string> CompleteAsync(LlmPrompt prompt, CancellationToken cancellationToken);
}
