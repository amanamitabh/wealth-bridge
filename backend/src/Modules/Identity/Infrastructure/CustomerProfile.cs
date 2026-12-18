using Onboarding.Shared.Domain;

namespace Onboarding.Identity.Infrastructure;

public sealed class CustomerProfile : Entity
{
    private CustomerProfile() { }

    public Guid CustomerUserId { get; private set; }
    public string? FirstName { get; private set; }
    public string? LastName { get; private set; }
    public DateOnly? DateOfBirth { get; private set; }
    public string? PhoneNumber { get; private set; }
    public string? AddressLine1 { get; private set; }
    public string? AddressLine2 { get; private set; }
    public string? City { get; private set; }
    public string? Region { get; private set; }
    public string? PostalCode { get; private set; }
    public string? Country { get; private set; }
    public string? EmployerName { get; private set; }
    public string? JobTitle { get; private set; }
    public decimal? AnnualIncome { get; private set; }

    public static CustomerProfile Create(Guid customerUserId) => new()
    {
        CustomerUserId = customerUserId,
        UpdatedAtUtc = DateTime.UtcNow
    };

    public void Update(
        string? firstName,
        string? lastName,
        DateOnly? dateOfBirth,
        string? phoneNumber,
        string? addressLine1,
        string? addressLine2,
        string? city,
        string? region,
        string? postalCode,
        string? country,
        string? employerName,
        string? jobTitle,
        decimal? annualIncome)
    {
        FirstName = firstName?.Trim();
        LastName = lastName?.Trim();
        DateOfBirth = dateOfBirth;
        PhoneNumber = phoneNumber?.Trim();
        AddressLine1 = addressLine1?.Trim();
        AddressLine2 = addressLine2?.Trim();
        City = city?.Trim();
        Region = region?.Trim();
        PostalCode = postalCode?.Trim();
        Country = country?.Trim();
        EmployerName = employerName?.Trim();
        JobTitle = jobTitle?.Trim();
        AnnualIncome = annualIncome is >= 0 ? annualIncome : throw new ArgumentOutOfRangeException(nameof(annualIncome));
        Touch();
    }
}
