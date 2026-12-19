using Amazon;
using Amazon.SimpleEmailV2;
using Amazon.SimpleEmailV2.Model;
using Microsoft.Extensions.Configuration;
using Onboarding.Platform.Contracts;

namespace Onboarding.Platform.Infrastructure;

internal sealed class SesNotificationSender : IOutboxNotificationSender
{
    private readonly IAmazonSimpleEmailServiceV2 _client;
    private readonly string _fromAddress;
    private readonly string _toAddress;

    public SesNotificationSender(IConfiguration configuration)
    {
        var region = configuration["Notifications:Region"] ?? "us-east-1";
        _fromAddress = configuration["Notifications:FromAddress"]
            ?? throw new InvalidOperationException("Notifications:FromAddress is not configured.");
        _toAddress = configuration["Notifications:ToAddress"]
            ?? throw new InvalidOperationException("Notifications:ToAddress is not configured.");

        if (string.IsNullOrWhiteSpace(_fromAddress) || string.IsNullOrWhiteSpace(_toAddress))
            throw new InvalidOperationException("SES FromAddress and ToAddress are required.");

        _client = new AmazonSimpleEmailServiceV2Client(RegionEndpoint.GetBySystemName(region));
    }

    public async Task SendAsync(OutboxNotification notification, CancellationToken cancellationToken = default)
    {
        var payload = notification.Payload is null
            ? "{}"
            : System.Text.Json.JsonSerializer.Serialize(notification.Payload);

        var recipient = notification.Payload is not null
            && notification.Payload.TryGetValue("recipientEmail", out var resolvedRecipient)
            && !string.IsNullOrWhiteSpace(resolvedRecipient)
                ? resolvedRecipient.Trim().ToLowerInvariant()
                : _toAddress;

        var request = new SendEmailRequest
        {
            FromEmailAddress = _fromAddress,
            Destination = new Destination
            {
                ToAddresses = [recipient]
            },
            Content = new EmailContent
            {
                Simple = new Message
                {
                    Subject = new Content { Data = $"Wealth Onboarding: {notification.EventType}" },
                    Body = new Body
                    {
                        Text = new Content
                        {
                            Data = $"Event: {notification.EventType}\nPayload: {payload}\nCorrelationId: {notification.CorrelationId ?? "-"}"
                        }
                    }
                }
            }
        };

        await _client.SendEmailAsync(request, cancellationToken);
    }
}
