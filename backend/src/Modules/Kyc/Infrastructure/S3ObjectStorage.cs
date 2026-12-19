using Amazon;
using Amazon.S3;
using Amazon.S3.Model;

namespace Onboarding.Kyc.Infrastructure;

internal interface IObjectStorage
{
    string CreateUploadUrl(string objectKey, string contentType, TimeSpan lifetime);
    Task<string> CreateDownloadUrlAsync(string objectKey, TimeSpan lifetime, CancellationToken cancellationToken = default);
    Task<(long SizeBytes, string? ContentType, byte[] Prefix)> ReadMetadataAndPrefixAsync(string objectKey, int prefixLength, CancellationToken cancellationToken = default);
}

internal sealed class S3ObjectStorage : IObjectStorage
{
    private readonly IAmazonS3 _s3;
    private readonly string _bucketName;

    public S3ObjectStorage(Microsoft.Extensions.Configuration.IConfiguration configuration)
    {
        _bucketName = configuration["S3:BucketName"]
            ?? throw new InvalidOperationException("S3:BucketName is not configured.");

        var regionName = configuration["S3:Region"] ?? "us-east-1";
        _s3 = new AmazonS3Client(RegionEndpoint.GetBySystemName(regionName));
    }

    public string CreateUploadUrl(string objectKey, string contentType, TimeSpan lifetime)
    {
        return _s3.GetPreSignedURL(new GetPreSignedUrlRequest
        {
            BucketName = _bucketName,
            Key = objectKey,
            Verb = HttpVerb.PUT,
            Expires = DateTime.UtcNow.Add(lifetime),
            ContentType = contentType,
            ServerSideEncryptionMethod = ServerSideEncryptionMethod.AES256
        });
    }

    public async Task<string> CreateDownloadUrlAsync(string objectKey, TimeSpan lifetime, CancellationToken cancellationToken = default)
    {
        return await Task.FromResult(_s3.GetPreSignedURL(new GetPreSignedUrlRequest
        {
            BucketName = _bucketName,
            Key = objectKey,
            Verb = HttpVerb.GET,
            Expires = DateTime.UtcNow.Add(lifetime),
            ResponseHeaderOverrides = new ResponseHeaderOverrides
            {
                ContentDisposition = "attachment"
            }
        })).ConfigureAwait(false);
    }

    public async Task<(long SizeBytes, string? ContentType, byte[] Prefix)> ReadMetadataAndPrefixAsync(string objectKey, int prefixLength, CancellationToken cancellationToken = default)
    {
        var metadata = await _s3.GetObjectMetadataAsync(new GetObjectMetadataRequest
        {
            BucketName = _bucketName,
            Key = objectKey
        }, cancellationToken);

        using var response = await _s3.GetObjectAsync(new GetObjectRequest
        {
            BucketName = _bucketName,
            Key = objectKey
        }, cancellationToken);

        var prefix = new byte[Math.Min(prefixLength, (int)Math.Max(0, metadata.ContentLength))];
        var bytesRead = await response.ResponseStream.ReadAsync(prefix.AsMemory(0, prefix.Length), cancellationToken);

        if (bytesRead < prefix.Length && prefix.Length > 0)
            prefix = prefix[..bytesRead];

        return (metadata.ContentLength, metadata.Headers.ContentType, prefix);
    }
}
