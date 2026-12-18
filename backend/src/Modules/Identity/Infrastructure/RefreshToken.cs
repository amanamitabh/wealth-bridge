namespace Onboarding.Identity.Infrastructure;

public sealed class RefreshToken
{
    public Guid Id { get; private init; }
    public string TokenHash { get; private init; } = string.Empty;
    public Guid FamilyId { get; private init; }
    public Guid UserId { get; private init; }
    public DateTimeOffset CreatedAtUtc { get; private init; }
    public DateTimeOffset ExpiresAtUtc { get; private init; }
    public DateTimeOffset? RevokedAtUtc { get; private set; }
    public string? ReplacedByTokenHash { get; private set; }

    private RefreshToken() { }

    public static RefreshToken Create(Guid userId, Guid familyId, string tokenHash,
        DateTimeOffset createdAtUtc, DateTimeOffset expiresAtUtc) => new()
    {
        Id = Guid.CreateVersion7(),
        UserId = userId,
        FamilyId = familyId,
        TokenHash = tokenHash,
        CreatedAtUtc = createdAtUtc,
        ExpiresAtUtc = expiresAtUtc
    };

    public void Revoke(DateTimeOffset utcNow, string? replacedByTokenHash = null)
    {
        if (RevokedAtUtc is null)
        {
            RevokedAtUtc = utcNow;
            ReplacedByTokenHash = replacedByTokenHash;
        }
    }
}
