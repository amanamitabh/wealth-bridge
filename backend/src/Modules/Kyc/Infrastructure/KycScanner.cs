namespace Onboarding.Kyc.Infrastructure;

internal interface IKycScanner
{
    Task<bool> IsSafeAsync(string objectKey, CancellationToken cancellationToken = default);
}

internal sealed class MockKycScanner : IKycScanner
{
    public Task<bool> IsSafeAsync(string objectKey, CancellationToken cancellationToken = default)
        => Task.FromResult(!string.IsNullOrWhiteSpace(objectKey));
}
