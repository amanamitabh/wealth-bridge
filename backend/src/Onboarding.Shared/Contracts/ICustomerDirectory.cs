namespace Onboarding.Shared.Contracts;

public interface ICustomerDirectory
{
    Task<string?> FindEmailAsync(Guid customerUserId, CancellationToken cancellationToken = default);
}
