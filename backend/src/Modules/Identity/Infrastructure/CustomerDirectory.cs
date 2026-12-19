using Microsoft.EntityFrameworkCore;
using Onboarding.Shared.Contracts;

namespace Onboarding.Identity.Infrastructure;

internal sealed class CustomerDirectory(IdentityDbContext db) : ICustomerDirectory
{
    public async Task<string?> FindEmailAsync(Guid customerUserId, CancellationToken cancellationToken = default)
    {
        return await db.Users
            .AsNoTracking()
            .Where(x => x.Id == customerUserId)
            .Select(x => x.Email)
            .SingleOrDefaultAsync(cancellationToken);
    }
}
