using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Onboarding.Platform.Contracts;

namespace Onboarding.Platform.Infrastructure;

internal sealed class OutboxWorker(
    IServiceScopeFactory scopeFactory,
    IConfiguration configuration,
    ILogger<OutboxWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var pollSeconds = Math.Max(1, configuration.GetValue("Notifications:PollIntervalSeconds", 5));
        var batchSize = Math.Max(1, configuration.GetValue("Notifications:BatchSize", 20));
        var maxAttempts = Math.Max(1, configuration.GetValue("Notifications:MaxAttempts", 5));
        var retryBaseSeconds = Math.Max(1, configuration.GetValue("Notifications:RetryBaseSeconds", 30));

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await ProcessBatchAsync(batchSize, maxAttempts, retryBaseSeconds, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Outbox worker batch failed");
            }

            await Task.Delay(TimeSpan.FromSeconds(pollSeconds), stoppingToken);
        }
    }

    private async Task ProcessBatchAsync(
        int batchSize,
        int maxAttempts,
        int retryBaseSeconds,
        CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var sender = scope.ServiceProvider.GetRequiredService<IOutboxNotificationSender>();

        await using var claimTransaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var messages = await db.OutboxMessages
            .Where(x => x.Status == OutboxMessageStatus.Pending && x.NextAttemptAtUtc <= now)
            .OrderBy(x => x.OccurredAtUtc)
            .Take(batchSize)
            .ToListAsync(cancellationToken);

        foreach (var message in messages)
            message.MarkClaimed(now);

        await db.SaveChangesAsync(cancellationToken);
        await claimTransaction.CommitAsync(cancellationToken);

        foreach (var message in messages)
        {
            await ProcessMessageAsync(db, sender, message, maxAttempts, retryBaseSeconds, cancellationToken);
        }
    }

    private static async Task ProcessMessageAsync(
        PlatformDbContext db,
        IOutboxNotificationSender sender,
        OutboxMessage message,
        int maxAttempts,
        int retryBaseSeconds,
        CancellationToken cancellationToken)
    {
        try
        {
            var payload = string.IsNullOrWhiteSpace(message.PayloadJson)
                ? null
                : JsonSerializer.Deserialize<Dictionary<string, string>>(message.PayloadJson);

            await sender.SendAsync(new OutboxNotification(
                message.EventType,
                message.ActorUserId,
                message.CorrelationId,
                payload), cancellationToken);

            message.MarkSent();
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception)
        {
            var nextAttempt = message.AttemptCount + 1 >= maxAttempts
                ? (DateTimeOffset?)null
                : DateTimeOffset.UtcNow.AddSeconds(retryBaseSeconds * Math.Pow(2, message.AttemptCount));

            var error = exception.Message.Length <= 4000
                ? exception.Message
                : exception.Message[..4000];

            if (nextAttempt is null)
                message.MarkFailed(error);
            else
                message.MarkRetry(nextAttempt.Value, error);

            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
