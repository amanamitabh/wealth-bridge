using Microsoft.Extensions.Options;
using Serilog;
using Serilog.Context;
using Serilog.Events;
using Serilog.Formatting.Compact;
using SupportAgent.Analysis;
using SupportAgent.Endpoints;
using SupportAgent.Llm;
using SupportAgent.Models;
using SupportAgent.Prompts;
using SupportAgent.Redaction;
using SupportAgent.Security;

Log.Logger = new LoggerConfiguration()
    .WriteTo.Console()
    .CreateBootstrapLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.WebHost.ConfigureKestrel(o =>
    {
        o.AddServerHeader = false;
        o.Limits.MaxRequestBodySize = AnalyzeLimits.MaxRequestBytes;
    });

    builder.Host.UseSerilog((ctx, services, cfg) =>
    {
        cfg.MinimumLevel.Information()
           .MinimumLevel.Override("Microsoft.AspNetCore", LogEventLevel.Warning)
           .ReadFrom.Configuration(ctx.Configuration)
           .ReadFrom.Services(services)
           .Enrich.FromLogContext();

        if (ctx.HostingEnvironment.IsDevelopment())
            cfg.WriteTo.Console();
        else
            cfg.WriteTo.Console(new CompactJsonFormatter());
    });

    builder.Services.AddOptions<ServiceAuthOptions>()
        .Bind(builder.Configuration.GetSection(ServiceAuthOptions.Section))
        .Validate(o => o.ApiKey.Length >= ServiceAuthOptions.MinimumKeyLength,
            $"ServiceAuth:ApiKey must be configured with at least {ServiceAuthOptions.MinimumKeyLength} characters.")
        .ValidateOnStart();
    builder.Services.AddOptions<LlmOptions>()
        .Bind(builder.Configuration.GetSection(LlmOptions.Section))
        .Validate(o => o.Provider is "Mock" or "Bedrock", "Llm:Provider must be Mock or Bedrock.")
        .ValidateOnStart();

    builder.Services.AddSingleton<PiiRedactor>();
    builder.Services.AddSingleton<PromptBuilder>();
    builder.Services.AddSingleton<AnalysisValidator>();
    builder.Services.AddSingleton<MockLlmClient>();
    builder.Services.AddOptions<BedrockOptions>()
        .Bind(builder.Configuration.GetSection(BedrockOptions.Section))
        .Validate(o => !string.IsNullOrWhiteSpace(o.Region) && !string.IsNullOrWhiteSpace(o.ModelId), "Llm:Bedrock:Region and Llm:Bedrock:ModelId are required.")
        .Validate(o => o.MaxTokens is >= 256 and <= 10000, "Llm:Bedrock:MaxTokens must be between 256 and 10000.")
        .Validate(o => o.Temperature is >= 0 and <= 1, "Llm:Bedrock:Temperature must be between 0 and 1.")
        .ValidateOnStart();
    builder.Services.AddSingleton<BedrockLlmClient>();
    builder.Services.AddSingleton<ILlmClient>(sp =>
        sp.GetRequiredService<IOptions<LlmOptions>>().Value.Provider switch
        {
            "Mock" => sp.GetRequiredService<MockLlmClient>(),
            _ => sp.GetRequiredService<BedrockLlmClient>(),
        });
    builder.Services.AddSingleton<AnalysisService>();
    builder.Services.AddSingleton<ServiceKeyFilter>();

    builder.Services.AddProblemDetails();
    builder.Services.AddHealthChecks();
    builder.Services.AddOpenApi();

    var app = builder.Build();

    // Resolve once at startup so a misconfigured provider fails immediately, not on the first request.
    _ = app.Services.GetRequiredService<ILlmClient>();

    // Correlation ID from the Onboarding API, so one request can be traced across both services.
    app.Use(async (context, next) =>
    {
        var header = context.Request.Headers["X-Correlation-Id"].ToString();
        var correlationId = header.Length is > 0 and <= 64 && header.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_')
            ? header
            : context.TraceIdentifier;
        context.Response.Headers["X-Correlation-Id"] = correlationId;
        using (LogContext.PushProperty("CorrelationId", correlationId))
            await next();
    });
    app.UseSerilogRequestLogging(o => o.GetLevel = (ctx, _, ex) =>
        ex != null || ctx.Response.StatusCode >= 500 ? LogEventLevel.Error
        : ctx.Request.Path.StartsWithSegments("/health") ? LogEventLevel.Debug
        : LogEventLevel.Information);
    app.UseExceptionHandler();
    app.UseStatusCodePages();
    app.Use(async (context, next) =>
    {
        context.Response.Headers.XContentTypeOptions = "nosniff";
        context.Response.Headers.CacheControl = "no-store";
        await next();
    });

    if (app.Environment.IsDevelopment())
        app.MapOpenApi();

    app.MapHealthChecks("/health/live");
    app.MapHealthChecks("/health/ready");
    app.MapAnalyzeEndpoints();

    app.Run();
}
catch (Exception ex) when (ex is not HostAbortedException)
{
    Log.Fatal(ex, "SupportAgent terminated unexpectedly");
}
finally
{
    Log.CloseAndFlush();
}
