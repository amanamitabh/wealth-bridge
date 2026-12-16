namespace Onboarding.Shared.Security;

public static class Roles
{
    public const string Customer = "Customer";
    public const string Agent = "Agent";
    public const string Reviewer = "Reviewer";
    public const string Admin = "Admin";

    public static readonly string[] Staff = [Agent, Reviewer, Admin];
}