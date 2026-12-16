namespace Onboarding.Shared.Results;

public class Result
{
    protected Result(bool isSuccess, Error error)
    {
        if(isSuccess && error != Error.None)
            throw new InvalidOperationException("A successful result cannot contain an error.");
        if(!isSuccess && error == Error.None)
            throw new InvalidOperationException("A failed result must contain an error.");

        IsSuccess = isSuccess;
        Error = error;
    }

    public bool IsSuccess { get; }
    public bool IsFailure => !IsSuccess;
    public Error Error { get; }

    public static Result Success() => new(true, Error.None);
    public static Result Failure(Error error) => new(false, error);
    public static Result<T> Success<T>(T value) => new(value, true, Error.None);
    public static Result<T> Failure<T>(Error error) => new(default, false, error);
}

public class Result<T>: Result
{
    private readonly T? _value;

    internal Result(T? value, bool isSuccess, Error error)
        : base(isSuccess, error)    // invoking base class constructor
        => _value = value;

    public T Value => IsSuccess 
        ? _value! // null-forgiving operator to indicate that _value is not null if IsSuccess is true
        : throw new InvalidOperationException("Cannot read the value of a failed result.");

    public static implicit operator Result<T>(T value) => Success(value);
    public static implicit operator Result<T>(Error error) => Failure<T>(error);
}