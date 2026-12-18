using Onboarding.Shared.Domain;

namespace Onboarding.Applications.Domain;

public sealed class Product : Entity
{
    private Product() { }

    public string Name { get; private set; } = string.Empty;
    public string Code { get; private set; } = string.Empty;
    public string Description { get; private set; } = string.Empty;
    public decimal MinimumIncome { get; private set; }
    public bool IsActive { get; private set; }

    public static Product Create(string name, string code, string description, decimal minimumIncome)
    {
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(code))
            throw new ArgumentException("Product name and code are required.");
        if (minimumIncome < 0)
            throw new ArgumentOutOfRangeException(nameof(minimumIncome));

        return new Product
        {
            Name = name.Trim(),
            Code = code.Trim().ToUpperInvariant(),
            Description = description.Trim(),
            MinimumIncome = minimumIncome,
            IsActive = true,
            UpdatedAtUtc = DateTime.UtcNow
        };
    }
}
