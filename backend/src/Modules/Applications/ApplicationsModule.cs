using Microsoft.AspNetCore.Builder;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Onboarding.Applications.Api;
using Onboarding.Applications.Domain;
using Onboarding.Applications.Infrastructure;
using Onboarding.Shared.Contracts;

namespace Onboarding.Applications;

public static class ApplicationsModule
{
    public static IServiceCollection AddApplicationsModule(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Onboarding")
            ?? throw new InvalidOperationException("The Onboarding connection string is not configured.");

        services.AddDbContext<ApplicationsDbContext>((serviceProvider, options) =>
            options.UseNpgsql(serviceProvider.GetRequiredService<Npgsql.NpgsqlConnection>()));
        services.AddScoped<IApplicationDirectory, ApplicationDirectory>();
        return services;
    }

    public static WebApplication MapApplicationsEndpoints(this WebApplication app)
    {
        ApplicationsEndpoints.Map(app);
        return app;
    }

    public static async Task SeedApplicationsAsync(this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationsDbContext>();

        if (await db.Products.AnyAsync(cancellationToken))
            return;

        db.Products.AddRange(
            Product.Create("Everyday Current Account", "EVERYDAY", "A simple account for everyday banking.", 0),
            Product.Create("Wealth Saver", "WEALTH_SAVER", "A savings account for planned future goals.", 25000),
            Product.Create("Premier Investment", "PREMIER_INVEST", "A managed investment product for eligible customers.", 75000));

        await db.SaveChangesAsync(cancellationToken);
    }
}
