using Onboarding.Shared.Security;

namespace Onboarding.Api.Extensions;

internal sealed class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private System.Security.Claims.ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;

    public Guid UserId =>
        Guid.TryParse(Principal?.FindFirst("sub")?.Value, out var id)
        ? id
        : throw new InvalidOperationException("No authenticated user.");

    public IReadOnlyCollection<string> Roles 
        => Principal?.FindAll("role").Select(c => c.Value).ToArray() ?? [];

    public bool IsInRole(string role) => Roles.Contains(role);
}
