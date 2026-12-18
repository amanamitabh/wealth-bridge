using Microsoft.EntityFrameworkCore;
using Onboarding.Applications.Domain;

namespace Onboarding.Applications.Infrastructure;

public sealed class ApplicationsDbContext(DbContextOptions<ApplicationsDbContext> options) : DbContext(options)
{
    public DbSet<Product> Products => Set<Product>();
    public DbSet<CustomerApplication> Applications => Set<CustomerApplication>();
    public DbSet<ApplicationTimelineEntry> TimelineEntries => Set<ApplicationTimelineEntry>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.HasDefaultSchema("applications");

        builder.Entity<Product>(entity =>
        {
            entity.ToTable("products");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(150).IsRequired();
            entity.Property(x => x.Code).HasMaxLength(50).IsRequired();
            entity.HasIndex(x => x.Code).IsUnique();
            entity.Property(x => x.Description).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.MinimumIncome).HasColumnType("numeric(18,2)");
        });

        builder.Entity<CustomerApplication>(entity =>
        {
            entity.ToTable("applications");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.CustomerUserId).IsRequired();
            entity.Property(x => x.ProductId).IsRequired();
            entity.Property(x => x.Status).HasConversion<string>().HasMaxLength(30).IsRequired();
            entity.Property(x => x.FormDataJson).HasColumnType("jsonb").IsRequired();
            entity.HasIndex(x => x.CustomerUserId);
            entity.HasIndex(x => x.ProductId);
            entity.HasMany(x => x.Timeline)
                .WithOne()
                .HasForeignKey(x => x.ApplicationId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<ApplicationTimelineEntry>(entity =>
        {
            entity.ToTable("application_timeline");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ApplicationId).IsRequired();
            entity.Property(x => x.Status).HasConversion<string>().HasMaxLength(30).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(500);
            entity.HasIndex(x => x.ApplicationId);
        });
    }
}
