using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Onboarding.Platform.Contracts;
using Onboarding.Platform.Infrastructure;

namespace Onboarding.Platform;

public static class PlatformModule
{
    public static IServiceCollection AddPlatformModule(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Onboarding")
            ?? throw new InvalidOperationException("The Onboarding connection string is not configured.");

        services.AddDbContext<PlatformDbContext>((serviceProvider, options) =>
            options.UseNpgsql(serviceProvider.GetRequiredService<Npgsql.NpgsqlConnection>()));
        services.AddScoped<IAuditLog, AuditLog>();
        services.AddScoped<IOutboxStore, OutboxStore>();
        services.AddScoped<IOutboxNotificationSender, SesNotificationSender>();
        services.AddHostedService<OutboxWorker>();

        return services;
    }
}
