namespace Onboarding.Shared.Security;

public interface ICurrentUser
{
    Guid UserId { get; }
    bool isAuthenticated { get; }   // throw error if not authenticated
    IReadOnlyCollection<string> Roles { get; }
    bool IsInRole(string role);
}