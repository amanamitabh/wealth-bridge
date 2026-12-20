using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace SupportAgent.Security;

public sealed class ServiceAuthOptions
{
    public const string Section = "ServiceAuth";
    public const string HeaderName = "X-Service-Key";
    public const int MinimumKeyLength = 32;

    /// <summary>Shared secret the Onboarding API sends. User-secrets locally, Secrets Manager in AWS.</summary>
    public string ApiKey { get; set; } = string.Empty;
}

/// <summary>
/// Service-to-service authentication. Only the Onboarding API may call this service; the browser never does.
/// Keys are hashed before comparison so the constant-time check does not leak the key length.
/// </summary>
public sealed class ServiceKeyFilter(IOptions<ServiceAuthOptions> options, ILogger<ServiceKeyFilter> logger) : IEndpointFilter
{
    private readonly byte[] _expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(options.Value.ApiKey));

    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var provided = context.HttpContext.Request.Headers[ServiceAuthOptions.HeaderName].ToString();
        var providedHash = SHA256.HashData(Encoding.UTF8.GetBytes(provided));

        if (string.IsNullOrEmpty(provided) || !CryptographicOperations.FixedTimeEquals(providedHash, _expectedHash))
        {
            logger.LogWarning("Rejected request without a valid service key from {RemoteIp}", context.HttpContext.Connection.RemoteIpAddress);
            return Results.Problem(statusCode: StatusCodes.Status401Unauthorized, title: "service_auth.invalid_key");
        }

        return await next(context);
    }
}
