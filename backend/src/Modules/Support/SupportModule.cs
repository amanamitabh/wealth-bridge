using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Options;
using Polly;
using Onboarding.Support.Api;
using Onboarding.Support.Infrastructure;

namespace Onboarding.Support;

public static class SupportModule
{
    public static IServiceCollection AddSupportModule(this IServiceCollection services, IConfiguration configuration)
    {
        _ = configuration.GetConnectionString("Onboarding")
            ?? throw new InvalidOperationException("The Onboarding connection string is not configured.");

        // Shares the scoped NpgsqlConnection with the other modules so audit/outbox writes join the same transaction.
        services.AddDbContext<SupportDbContext>((serviceProvider, options) =>
            options.UseNpgsql(serviceProvider.GetRequiredService<Npgsql.NpgsqlConnection>()));

        // Not ValidateOnStart: the portal must start and work even when the AI assistant is not configured.
        services.AddOptions<SupportAgentOptions>().Bind(configuration.GetSection(SupportAgentOptions.Section));

        services.AddHttpClient<SupportAgentClient>((serviceProvider, client) =>
            {
                var agent = serviceProvider.GetRequiredService<IOptions<SupportAgentOptions>>().Value;
                if (Uri.TryCreate(agent.BaseUrl, UriKind.Absolute, out var baseUri))
                    client.BaseAddress = new Uri(baseUri.ToString().TrimEnd('/') + "/");
                client.Timeout = Timeout.InfiniteTimeSpan; // the resilience pipeline owns timeouts
            })
            .AddResilienceHandler("support-agent", (pipeline, context) =>
            {
                var agent = context.ServiceProvider.GetRequiredService<IOptions<SupportAgentOptions>>().Value;
                var attempt = TimeSpan.FromSeconds(Math.Clamp(agent.AttemptTimeoutSeconds, 1, 60));
                var total = TimeSpan.FromSeconds(Math.Clamp(agent.TotalTimeoutSeconds, agent.AttemptTimeoutSeconds, 120));

                // Order: total timeout → one retry → circuit breaker → per-attempt timeout.
                pipeline.AddTimeout(total);
                pipeline.AddRetry(new HttpRetryStrategyOptions
                {
                    MaxRetryAttempts = 1,
                    Delay = TimeSpan.FromMilliseconds(300),
                    UseJitter = true
                });
                pipeline.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
                {
                    // Open after half the calls fail (min 5) in 30 s; reject fast for 30 s, then probe again.
                    FailureRatio = 0.5,
                    MinimumThroughput = 5,
                    SamplingDuration = TimeSpan.FromSeconds(Math.Max(30, attempt.TotalSeconds * 2)),
                    BreakDuration = TimeSpan.FromSeconds(30)
                });
                pipeline.AddTimeout(attempt);
            });

        return services;
    }

    public static WebApplication MapSupportEndpoints(this WebApplication app)
    {
        SupportEndpoints.Map(app);
        return app;
    }
}
