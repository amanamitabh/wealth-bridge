using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Onboarding.Support.Domain;
using Onboarding.Support.Infrastructure;

namespace Onboarding.Support;

/// <summary>
/// Development-only sample tickets for the demo customer, so the agent queue and the AI assistant have something to
/// work on. The identifiers in the text are made up (UK sample phone range, invented passport and account numbers).
/// Skipped when the demo customer already has tickets.
/// </summary>
public static class SupportSeeder
{
    public static async Task SeedSupportAsync(this IServiceProvider services, Guid customerUserId, Guid agentUserId, CancellationToken cancellationToken = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<SupportDbContext>();

        if (await db.Tickets.AnyAsync(x => x.CustomerUserId == customerUserId, cancellationToken))
            return;

        // 1. Frustrated customer with PII and escalation language: expect Negative, escalate, REQUEST_DOCUMENT + ESCALATE_TO_REVIEWER.
        var stuck = Open(customerUserId, "KYC verification stuck for two weeks",
            "I uploaded my passport (AB1234567) two weeks ago and my application still says KYC pending. Nobody has told me anything.");
        Must(stuck.AddAgentMessage(agentUserId, "Sorry for the wait. I've asked the verification team to look at your documents and will update you shortly."));
        Must(stuck.AddCustomerMessage(customerUserId,
            "This is unacceptable. It's been another three days and still nothing. Call me on 07700 900123 or I'm making a formal complaint."));

        // 2. Information request: expect Neutral, REQUEST_DOCUMENT.
        var proofOfAddress = Open(customerUserId, "Which proof of address do you accept?",
            "My application says more information is required. I don't have a utility bill in my name. Can I send a bank statement instead?");

        // 3. Happy customer asking for a call: expect Positive, SCHEDULE_CALLBACK.
        var callback = Open(customerUserId, "Question about the Wealth Saver product",
            "Thanks for approving my account so quickly, great service! Could someone call me to talk through the Wealth Saver options? Weekday mornings work best.");

        // 4. Resolved conversation, to populate the Resolved filter.
        var resolved = Open(customerUserId, "Update my email notifications",
            "Could you tell me how to stop the marketing emails? I still want account updates.");
        Must(resolved.AddAgentMessage(agentUserId, "We only send account-related emails, so there is nothing to turn off. If you receive anything else, please forward it to us."));
        Must(resolved.AddCustomerMessage(customerUserId, "Perfect, thank you for clearing that up."));
        Must(resolved.Resolve());

        db.Tickets.AddRange(stuck, proofOfAddress, callback, resolved);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static SupportTicket Open(Guid customerUserId, string subject, string message)
    {
        var result = SupportTicket.Open(customerUserId, subject, applicationId: null, message);
        return result.IsSuccess ? result.Value : throw new InvalidOperationException($"Seed ticket invalid: {result.Error.Message}");
    }

    private static void Must(Onboarding.Shared.Results.Result result)
    {
        if (!result.IsSuccess)
            throw new InvalidOperationException($"Seed step failed: {result.Error.Message}");
    }
}
