using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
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

        return services;
    }

    public static WebApplication MapSupportEndpoints(this WebApplication app)
    {
        SupportEndpoints.Map(app);
        return app;
    }
}
