using SupportAgent.Analysis;
using SupportAgent.Models;
using SupportAgent.Security;

namespace SupportAgent.Endpoints;

public static class AnalyzeEndpoints
{
    public static WebApplication MapAnalyzeEndpoints(this WebApplication app)
    {
        app.MapPost("/analyze", Analyze)
            .AddEndpointFilter<ServiceKeyFilter>()
            .WithName("AnalyzeTicket");
        return app;
    }

    /// <summary>Returns summary, suggested reply, sentiment and next-best actions for one ticket.</summary>
    private static async Task<IResult> Analyze(AnalyzeRequest? request, AnalysisService analysis, CancellationToken cancellationToken)
    {
        var errors = AnalyzeLimits.Validate(request);
        if (errors.Count > 0)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["request"] = errors.ToArray() });

        try
        {
            return Results.Ok(await analysis.AnalyzeAsync(request!, cancellationToken));
        }
        catch (InvalidOperationException)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status502BadGateway,
                title: "analysis.failed",
                detail: "The analysis could not be produced. The ticket can still be handled manually.");
        }
    }
}
