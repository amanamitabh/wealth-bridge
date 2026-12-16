using System.Data.Common;

namespace Onboarding.Shared.Domain;

public abstract class Entity
{
    protected Entity() => Id = Guid.CreateVersion7();

    public Guid Id { get; protected init;}
    public DateTime CreatedAtUtc {get; protected set;} = DateTime.UtcNow;   
    public DateTime UpdatedAtUtc {get; protected set;}

    protected void Touch() => UpdatedAtUtc = DateTime.UtcNow;
}