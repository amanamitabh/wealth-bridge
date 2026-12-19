using Microsoft.EntityFrameworkCore;
using Onboarding.Kyc.Domain;

namespace Onboarding.Kyc.Infrastructure;

public sealed class KycDbContext(DbContextOptions<KycDbContext> options) : DbContext(options)
{
    public DbSet<KycDocument> Documents => Set<KycDocument>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        builder.HasDefaultSchema("kyc");

        builder.Entity<KycDocument>(entity =>
        {
            entity.ToTable("documents");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.ApplicationId).IsRequired();
            entity.Property(x => x.CustomerUserId).IsRequired();
            entity.Property(x => x.DocumentType).HasConversion<string>().HasMaxLength(30).IsRequired();
            entity.Property(x => x.FileName).HasMaxLength(255).IsRequired();
            entity.Property(x => x.ContentType).HasMaxLength(100).IsRequired();
            entity.Property(x => x.ObjectKey).HasMaxLength(1024).IsRequired();
            entity.Property(x => x.Status).HasConversion<string>().HasMaxLength(30).IsRequired();
            entity.Property(x => x.RejectionReason).HasMaxLength(500);
            entity.HasIndex(x => x.ApplicationId);
            entity.HasIndex(x => x.CustomerUserId);
        });
    }
}
