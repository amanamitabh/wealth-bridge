using Microsoft.EntityFrameworkCore;
using Onboarding.Support.Domain;

namespace Onboarding.Support.Infrastructure;

public sealed class SupportDbContext(DbContextOptions<SupportDbContext> options) : DbContext(options)
{
    public DbSet<SupportTicket> Tickets => Set<SupportTicket>();
    public DbSet<TicketMessage> Messages => Set<TicketMessage>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.HasDefaultSchema("support");

        builder.Entity<SupportTicket>(entity =>
        {
            entity.ToTable("tickets");
            entity.HasKey(x => x.Id);
            // Ids are generated client-side (Guid v7), so EF must treat newly added children as inserts.
            entity.Property(x => x.Id).ValueGeneratedNever();
            entity.Property(x => x.CustomerUserId).IsRequired();
            entity.Property(x => x.Subject).HasMaxLength(SupportTicket.SubjectMaxLength).IsRequired();
            entity.Property(x => x.Status).HasConversion<string>().HasMaxLength(30).IsRequired();
            entity.Property(x => x.EscalationReason).HasMaxLength(SupportTicket.EscalationReasonMaxLength);
            entity.Property(x => x.Version).IsRowVersion(); // maps to PostgreSQL xmin
            entity.HasIndex(x => x.CustomerUserId);
            entity.HasIndex(x => new { x.Status, x.LastMessageAtUtc });
            entity.HasMany(x => x.Messages)
                .WithOne()
                .HasForeignKey(x => x.TicketId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.Navigation(x => x.Messages).UsePropertyAccessMode(PropertyAccessMode.Field);
        });

        builder.Entity<TicketMessage>(entity =>
        {
            entity.ToTable("ticket_messages");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).ValueGeneratedNever();
            entity.Property(x => x.AuthorUserId).IsRequired();
            entity.Property(x => x.AuthorRole).HasConversion<string>().HasMaxLength(20).IsRequired();
            entity.Property(x => x.Body).HasMaxLength(TicketMessage.BodyMaxLength).IsRequired();
            entity.HasIndex(x => new { x.TicketId, x.CreatedAtUtc });
        });
    }
}
