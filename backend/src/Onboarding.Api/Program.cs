using Onboarding.Api.Extensions;
using Onboarding.Api.Middleware;
using Onboarding.Identity;
using Onboarding.Identity.Infrastructure;
using Onboarding.Platform;
using Onboarding.Platform.Infrastructure;
using Onboarding.Shared.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Serilog;
using Serilog.Events;
using Serilog.Formatting.Compact;
using Onboarding.Applications;
using Onboarding.Applications.Infrastructure;
using Onboarding.Kyc;
using Onboarding.Kyc.Infrastructure;
using Onboarding.Support;
using Onboarding.Support.Infrastructure;
using System.Text.Json.Serialization;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.WebHost.ConfigureKestrel(o => o.AddServerHeader = false);

    builder.Host.UseSerilog((ctx, services, cfg) =>
    {
        cfg.MinimumLevel.Information()
           .MinimumLevel.Override("Microsoft.AspNetCore", LogEventLevel.Warning)
           .MinimumLevel.Override("Microsoft.EntityFrameworkCore", LogEventLevel.Warning)
           .ReadFrom.Configuration(ctx.Configuration)
           .ReadFrom.Services(services)
           .Enrich.FromLogContext();

        if (ctx.HostingEnvironment.IsDevelopment())
            cfg.WriteTo.Console();
        else
            cfg.WriteTo.Console(new CompactJsonFormatter());   // structured JSON for CloudWatch
    });

    builder.Services.AddHttpContextAccessor();
    builder.Services.AddScoped<ICurrentUser, CurrentUser>();
    builder.Services.AddScoped(_ => new NpgsqlConnection(builder.Configuration.GetConnectionString("Onboarding")));

    builder.Services.AddProblemDetails(options =>
        options.CustomizeProblemDetails = ctx =>
            ctx.ProblemDetails.Extensions["correlationId"] =
                ctx.HttpContext.Items[CorrelationIdMiddleware.ItemKey]);
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

    builder.Services.AddApiRateLimiting();
    builder.Services.AddHealthChecks()
        .AddAsyncCheck("postgres", async ct =>
        {
            await using var connection = new NpgsqlConnection(builder.Configuration.GetConnectionString("Onboarding"));
            await connection.OpenAsync(ct);
            return Microsoft.Extensions.Diagnostics.HealthChecks.HealthCheckResult.Healthy("PostgreSQL is reachable.");
        }, tags: ["ready"]);
    builder.Services.AddOpenApi();
    builder.Services.ConfigureHttpJsonOptions(options =>
        options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
    builder.Services.AddIdentityModule(builder.Configuration);
    builder.Services.AddPlatformModule(builder.Configuration);
    builder.Services.AddApplicationsModule(builder.Configuration);
    builder.Services.AddKycModule(builder.Configuration);
    builder.Services.AddSupportModule(builder.Configuration);

    var app = builder.Build();

    app.UseMiddleware<CorrelationIdMiddleware>();
    app.UseSerilogRequestLogging(o => o.GetLevel = (ctx, _, ex) =>
        ex != null || ctx.Response.StatusCode >= 500 ? LogEventLevel.Error
        : ctx.Request.Path.StartsWithSegments("/health") ? LogEventLevel.Debug
        : LogEventLevel.Information);
    app.UseExceptionHandler();
    app.UseStatusCodePages();
    app.UseMiddleware<SecurityHeadersMiddleware>();

    if (app.Environment.IsDevelopment())
    {
        app.UseHttpsRedirection();
        app.MapOpenApi();

        await using var scope = app.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<IdentityDbContext>();
        await db.Database.MigrateAsync();
        await app.Services.SeedIdentityAsync();

        var platformDb = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        await platformDb.Database.MigrateAsync();

        var applicationsDb = scope.ServiceProvider.GetRequiredService<ApplicationsDbContext>();
        await applicationsDb.Database.MigrateAsync();
        await app.Services.SeedApplicationsAsync();

        var kycDb = scope.ServiceProvider.GetRequiredService<KycDbContext>();
        await kycDb.Database.MigrateAsync();

        var supportDb = scope.ServiceProvider.GetRequiredService<SupportDbContext>();
        await supportDb.Database.MigrateAsync();

        // Sample tickets for the demo customer (only when the demo users exist, i.e. Seed:DemoPassword is set).
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
        var demoCustomer = await users.FindByEmailAsync("customer@demo.local");
        var demoAgent = await users.FindByEmailAsync("agent@demo.local");
        if (demoCustomer is not null && demoAgent is not null)
            await app.Services.SeedSupportAsync(demoCustomer.Id, demoAgent.Id);
    }

    app.UseRateLimiter();
    app.UseAuthentication();
    app.UseAuthorization();

    app.MapHealthChecks("/health/live").DisableRateLimiting();
    app.MapHealthChecks("/health/ready", new Microsoft.AspNetCore.Diagnostics.HealthChecks.HealthCheckOptions
    {
        Predicate = registration => registration.Tags.Contains("ready")
    }).DisableRateLimiting();
    app.MapIdentityEndpoints();
    app.MapApplicationsEndpoints();
    app.MapKycEndpoints();
    app.MapSupportEndpoints();

    app.Run();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "Host terminated unexpectedly");
}
finally
{
    Log.CloseAndFlush();
}