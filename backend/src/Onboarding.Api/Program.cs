using Onboarding.Api.Extensions;
using Onboarding.Api.Middleware;
using Onboarding.Shared.Security;
using Serilog;
using Serilog.Events;
using Serilog.Formatting.Compact;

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

    builder.Services.AddProblemDetails(options =>
        options.CustomizeProblemDetails = ctx =>
            ctx.ProblemDetails.Extensions["correlationId"] =
                ctx.HttpContext.Items[CorrelationIdMiddleware.ItemKey]);
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();

    builder.Services.AddApiRateLimiting();
    builder.Services.AddHealthChecks();
    builder.Services.AddOpenApi();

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
    }

    app.UseRateLimiter();

    app.MapHealthChecks("/health/live").DisableRateLimiting();

    // Temporary: used to verify the middleware. Delete once real endpoints exist.
    app.MapGet("/api/ping", () => Results.Ok(new { status = "ok" }))
       .RequireRateLimiting(RateLimitingExtensions.AuthPolicy);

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