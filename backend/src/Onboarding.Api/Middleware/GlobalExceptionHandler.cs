using Microsoft.AspNetCore.Diagnostics;

namespace Onboarding.Api.Middleware;

internal sealed class GlobalExceptionHandler(
    IProblemDetailsService problems,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext context, Exception exception, CancellationToken ct)
    {
        int status;
        string title;

        if (exception is BadHttpRequestException bad)
        {
            // Malformed JSON, oversized body, etc. are client errors, not server faults.
            status = bad.StatusCode;
            title = "Bad request";
            logger.LogWarning("Bad request: {Reason}", bad.Message);
        }
        else
        {
            status = StatusCodes.Status500InternalServerError;
            title = "An unexpected error occurred";
            logger.LogError(exception, "Unhandled exception");
        }

        context.Response.StatusCode = status;
        return await problems.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = { Status = status, Title = title }
        });
    }
}