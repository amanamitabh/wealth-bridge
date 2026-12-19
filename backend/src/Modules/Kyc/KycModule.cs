using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Onboarding.Kyc.Api;
using Onboarding.Kyc.Infrastructure;

namespace Onboarding.Kyc;

public static class KycModule
{
    public static IServiceCollection AddKycModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Onboarding")
            ?? throw new InvalidOperationException("The Onboarding connection string is not configured.");

        services.AddDbContext<KycDbContext>((serviceProvider, options) =>
            options.UseNpgsql(serviceProvider.GetRequiredService<Npgsql.NpgsqlConnection>()));
        services.AddSingleton<IObjectStorage, S3ObjectStorage>();
        services.AddSingleton<IKycScanner, MockKycScanner>();

        return services;
    }

    public static WebApplication MapKycEndpoints(this WebApplication app)
    {
        KycEndpoints.Map(app);
        return app;
    }
}
