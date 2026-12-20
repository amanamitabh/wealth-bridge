using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Onboarding.Platform.Contracts;
using Onboarding.Platform.Infrastructure;
using Onboarding.Shared.Contracts;
using Onboarding.Shared.Results;
using Onboarding.Shared.Security;
using Onboarding.Support.Domain;
using Onboarding.Support.Infrastructure;

namespace Onboarding.Support.Api;

internal sealed record CreateTicketRequest(string Subject, string Message, Guid? ApplicationId);
internal sealed record PostMessageRequest(string Body);
internal sealed record EscalateTicketRequest(string? Reason);

/// <summary>
/// Customer endpoints only ever see the caller's own tickets (anything else is 404).
/// Agent endpoints see every ticket. Audit and outbox records carry IDs only, never message text,
/// because outbox payloads end up in notification emails.
/// </summary>
internal static class SupportEndpoints
{
    public static void Map(WebApplication app)
    {
        var customer = app.MapGroup("/api/support/tickets").RequireAuthorization("Customer");
        customer.MapGet("", GetMyTickets);
        customer.MapPost("", CreateTicket);
        customer.MapGet("/{id:guid}", GetMyTicket);
        customer.MapPost("/{id:guid}/messages", PostCustomerMessage);

        var agent = app.MapGroup("/api/agent/tickets").RequireAuthorization("Agent");
        agent.MapGet("", GetAgentQueue);
        agent.MapGet("/{id:guid}", GetAgentTicket);
        agent.MapPost("/{id:guid}/messages", PostAgentMessage);
        agent.MapPost("/{id:guid}/escalate", EscalateTicket);
        agent.MapPost("/{id:guid}/resolve", ResolveTicket);
    }

    // ───────────────────────────── Customer ─────────────────────────────

    private static async Task<IResult> GetMyTickets(ICurrentUser currentUser, SupportDbContext db, CancellationToken cancellationToken)
    {
        var tickets = await db.Tickets
            .AsNoTracking()
            .Where(x => x.CustomerUserId == currentUser.UserId)
            .OrderByDescending(x => x.LastMessageAtUtc)
            .Select(x => new
            {
                x.Id,
                x.Subject,
                x.Status,
                x.ApplicationId,
                x.CreatedAtUtc,
                x.LastMessageAtUtc,
                MessageCount = x.Messages.Count
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(tickets);
    }

    private static async Task<IResult> CreateTicket(
        [FromBody] CreateTicketRequest request,
        ICurrentUser currentUser,
        IApplicationDirectory applications,
        SupportDbContext db,
        PlatformDbContext platformDb,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        if (request.ApplicationId is { } applicationId
            && await applications.FindOwnedAsync(applicationId, currentUser.UserId, cancellationToken) is null)
            return Problem(Error.Validation("support.application_not_found", "The linked application was not found."));

        var opened = SupportTicket.Open(currentUser.UserId, request.Subject, request.ApplicationId, request.Message);
        if (opened.IsFailure)
            return Problem(opened.Error);

        var ticket = opened.Value;
        await db.Tickets.AddAsync(ticket, cancellationToken);
        audit.Append(Audit("support.ticket.created", currentUser, http, ticket));

        if (await SaveAsync(db, platformDb, cancellationToken) is { } conflict)
            return conflict;

        return Results.Created($"/api/support/tickets/{ticket.Id}", CustomerView(ticket));
    }

    private static async Task<IResult> GetMyTicket(Guid id, ICurrentUser currentUser, SupportDbContext db, CancellationToken cancellationToken)
    {
        var ticket = await db.Tickets
            .AsNoTracking()
            .Include(x => x.Messages)
            .SingleOrDefaultAsync(x => x.Id == id && x.CustomerUserId == currentUser.UserId, cancellationToken);

        return ticket is null ? Results.NotFound() : Results.Ok(CustomerView(ticket));
    }

    private static async Task<IResult> PostCustomerMessage(
        Guid id,
        [FromBody] PostMessageRequest request,
        ICurrentUser currentUser,
        SupportDbContext db,
        PlatformDbContext platformDb,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var ticket = await db.Tickets.SingleOrDefaultAsync(x => x.Id == id && x.CustomerUserId == currentUser.UserId, cancellationToken);
        if (ticket is null)
            return Results.NotFound();

        var added = ticket.AddCustomerMessage(currentUser.UserId, request.Body);
        if (added.IsFailure)
            return Problem(added.Error);

        await db.Messages.AddAsync(added.Value, cancellationToken);
        audit.Append(Audit("support.ticket.customer_replied", currentUser, http, ticket));

        if (await SaveAsync(db, platformDb, cancellationToken) is { } conflict)
            return conflict;

        return Results.Ok(new { ticket.Id, ticket.Status, Message = CustomerMessage(added.Value) });
    }

    // ───────────────────────────── Agent ─────────────────────────────

    /// <summary>
    /// Queue for agents. <paramref name="status"/> = a <see cref="TicketStatus"/> name, "All", or omitted
    /// (omitted = every unresolved ticket). Escalated tickets first, then those waiting longest.
    /// </summary>
    private static async Task<IResult> GetAgentQueue(
        string? status,
        bool? escalated,
        SupportDbContext db,
        CancellationToken cancellationToken)
    {
        var query = db.Tickets.AsNoTracking();

        if (string.IsNullOrWhiteSpace(status))
            query = query.Where(x => x.Status != TicketStatus.Resolved);
        else if (!status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            if (!Enum.TryParse<TicketStatus>(status, ignoreCase: true, out var parsed))
                return Problem(Error.Validation("support.invalid_status", "Unknown ticket status filter."));
            query = query.Where(x => x.Status == parsed);
        }

        if (escalated is { } isEscalated)
            query = query.Where(x => x.IsEscalated == isEscalated);

        var tickets = await query
            .OrderByDescending(x => x.IsEscalated)
            .ThenBy(x => x.LastMessageAtUtc)
            .Select(x => new
            {
                x.Id,
                x.CustomerUserId,
                x.Subject,
                x.Status,
                x.IsEscalated,
                x.ApplicationId,
                x.CreatedAtUtc,
                x.LastMessageAtUtc,
                MessageCount = x.Messages.Count,
                LastMessageRole = x.Messages
                    .OrderByDescending(m => m.CreatedAtUtc)
                    .Select(m => (MessageAuthorRole?)m.AuthorRole)
                    .FirstOrDefault()
            })
            .ToListAsync(cancellationToken);

        return Results.Ok(tickets);
    }

    private static async Task<IResult> GetAgentTicket(
        Guid id,
        ICurrentUser currentUser,
        SupportDbContext db,
        ICustomerDirectory customers,
        IApplicationDirectory applications,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var ticket = await db.Tickets
            .AsNoTracking()
            .Include(x => x.Messages)
            .SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (ticket is null)
            return Results.NotFound();

        var customerEmail = await customers.FindEmailAsync(ticket.CustomerUserId, cancellationToken);
        var application = ticket.ApplicationId is { } applicationId
            ? await applications.FindAsync(applicationId, cancellationToken)
            : null;

        // Tickets hold customer PII, so staff views are audited like KYC document views.
        await audit.WriteAsync(Audit("support.ticket.viewed", currentUser, http, ticket), cancellationToken);

        return Results.Ok(new
        {
            ticket.Id,
            ticket.CustomerUserId,
            CustomerEmail = customerEmail,
            ticket.Subject,
            ticket.Status,
            ticket.IsEscalated,
            ticket.EscalationReason,
            ticket.EscalatedAtUtc,
            ticket.ResolvedAtUtc,
            ticket.CreatedAtUtc,
            ticket.LastMessageAtUtc,
            Application = application is null ? null : new { application.Id, application.Status },
            Messages = ticket.Messages
                .OrderBy(m => m.CreatedAtUtc)
                .Select(m => new { m.Id, m.AuthorUserId, m.AuthorRole, m.Body, m.CreatedAtUtc })
        });
    }

    private static async Task<IResult> PostAgentMessage(
        Guid id,
        [FromBody] PostMessageRequest request,
        ICurrentUser currentUser,
        SupportDbContext db,
        PlatformDbContext platformDb,
        ICustomerDirectory customers,
        IAuditLog audit,
        IOutboxStore outbox,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var ticket = await db.Tickets.SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (ticket is null)
            return Results.NotFound();

        var added = ticket.AddAgentMessage(currentUser.UserId, request.Body);
        if (added.IsFailure)
            return Problem(added.Error);

        await db.Messages.AddAsync(added.Value, cancellationToken);
        audit.Append(Audit("support.ticket.agent_replied", currentUser, http, ticket));
        outbox.Enqueue(await CustomerNotification("support.ticket.agent_replied", currentUser, http, ticket, customers, cancellationToken));

        if (await SaveAsync(db, platformDb, cancellationToken) is { } conflict)
            return conflict;

        return Results.Ok(new
        {
            ticket.Id,
            ticket.Status,
            Message = new { added.Value.Id, added.Value.AuthorUserId, added.Value.AuthorRole, added.Value.Body, added.Value.CreatedAtUtc }
        });
    }

    private static async Task<IResult> EscalateTicket(
        Guid id,
        [FromBody] EscalateTicketRequest? request,
        ICurrentUser currentUser,
        SupportDbContext db,
        PlatformDbContext platformDb,
        IAuditLog audit,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var ticket = await db.Tickets.SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (ticket is null)
            return Results.NotFound();

        var result = ticket.Escalate(request?.Reason);
        if (result.IsFailure)
            return Problem(result.Error);

        audit.Append(Audit("support.ticket.escalated", currentUser, http, ticket));

        if (await SaveAsync(db, platformDb, cancellationToken) is { } conflict)
            return conflict;

        return Results.Ok(new { ticket.Id, ticket.Status, ticket.IsEscalated, ticket.EscalationReason, ticket.EscalatedAtUtc });
    }

    private static async Task<IResult> ResolveTicket(
        Guid id,
        ICurrentUser currentUser,
        SupportDbContext db,
        PlatformDbContext platformDb,
        ICustomerDirectory customers,
        IAuditLog audit,
        IOutboxStore outbox,
        HttpContext http,
        CancellationToken cancellationToken)
    {
        var ticket = await db.Tickets.SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (ticket is null)
            return Results.NotFound();

        var result = ticket.Resolve();
        if (result.IsFailure)
            return Problem(result.Error);

        audit.Append(Audit("support.ticket.resolved", currentUser, http, ticket));
        outbox.Enqueue(await CustomerNotification("support.ticket.resolved", currentUser, http, ticket, customers, cancellationToken));

        if (await SaveAsync(db, platformDb, cancellationToken) is { } conflict)
            return conflict;

        return Results.Ok(new { ticket.Id, ticket.Status, ticket.ResolvedAtUtc });
    }

    // ───────────────────────────── Helpers ─────────────────────────────

    private static object CustomerView(SupportTicket ticket) => new
    {
        ticket.Id,
        ticket.Subject,
        ticket.Status,
        ticket.ApplicationId,
        ticket.CreatedAtUtc,
        ticket.LastMessageAtUtc,
        // Escalation is an internal staff concern and is deliberately not shown to customers.
        Messages = ticket.Messages.OrderBy(m => m.CreatedAtUtc).Select(CustomerMessage)
    };

    // Customers see that an agent replied, not which staff member did.
    private static object CustomerMessage(TicketMessage message) =>
        new { message.Id, message.AuthorRole, message.Body, message.CreatedAtUtc };

    /// <summary>
    /// Saves the ticket and any audit/outbox records in one transaction. Returns a 409 result when
    /// the ticket changed concurrently (xmin row version), otherwise null.
    /// </summary>
    private static async Task<IResult?> SaveAsync(SupportDbContext db, PlatformDbContext platformDb, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await platformDb.Database.UseTransactionAsync(transaction.GetDbTransaction(), cancellationToken);

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Problem(Error.Conflict("support.concurrent_update", "The ticket changed while you were working on it. Reload and try again."));
        }

        await platformDb.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return null;
    }

    private static AuditEvent Audit(string eventType, ICurrentUser currentUser, HttpContext http, SupportTicket ticket) =>
        new(eventType, "success", currentUser.UserId, CorrelationId(http), new Dictionary<string, string>
        {
            ["ticketId"] = ticket.Id.ToString(),
            ["status"] = ticket.Status.ToString()
        });

    private static async Task<OutboxEvent> CustomerNotification(
        string eventType,
        ICurrentUser currentUser,
        HttpContext http,
        SupportTicket ticket,
        ICustomerDirectory customers,
        CancellationToken cancellationToken)
    {
        var payload = new Dictionary<string, string>
        {
            ["ticketId"] = ticket.Id.ToString(),
            ["status"] = ticket.Status.ToString()
        };
        var recipientEmail = await customers.FindEmailAsync(ticket.CustomerUserId, cancellationToken);
        if (!string.IsNullOrWhiteSpace(recipientEmail))
            payload["recipientEmail"] = recipientEmail;

        return new OutboxEvent(eventType, currentUser.UserId, CorrelationId(http), payload);
    }

    private static IResult Problem(Error error)
    {
        var status = error.Type switch
        {
            ErrorType.Validation => StatusCodes.Status400BadRequest,
            ErrorType.NotFound => StatusCodes.Status404NotFound,
            ErrorType.Conflict => StatusCodes.Status409Conflict,
            ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
            ErrorType.Forbidden => StatusCodes.Status403Forbidden,
            _ => StatusCodes.Status500InternalServerError
        };
        return Results.Problem(
            statusCode: status,
            title: error.Code,
            detail: status == StatusCodes.Status500InternalServerError ? null : error.Message);
    }

    private static string CorrelationId(HttpContext http)
        => http.Request.Headers["X-Correlation-Id"].FirstOrDefault()
            ?? http.TraceIdentifier;
}
