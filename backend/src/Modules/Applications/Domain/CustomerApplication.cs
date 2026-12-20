using Onboarding.Shared.Domain;
using Onboarding.Shared.Results;

namespace Onboarding.Applications.Domain;

public sealed class CustomerApplication : Entity
{
    private readonly List<ApplicationTimelineEntry> _timeline = [];

    private CustomerApplication() { }

    public Guid CustomerUserId { get; private set; }
    public Guid ProductId { get; private set; }
    public ApplicationStatus Status { get; private set; } = ApplicationStatus.Draft;
    public string FormDataJson { get; private set; } = "{}";
    public IReadOnlyCollection<ApplicationTimelineEntry> Timeline => _timeline.AsReadOnly();

    public static CustomerApplication Create(Guid customerUserId, Guid productId, string formDataJson)
    {
        if (customerUserId == Guid.Empty) throw new ArgumentException("Customer ID is required.", nameof(customerUserId));
        if (productId == Guid.Empty) throw new ArgumentException("Product ID is required.", nameof(productId));

        var application = new CustomerApplication
        {
            CustomerUserId = customerUserId,
            ProductId = productId,
            Status = ApplicationStatus.Draft,
            FormDataJson = string.IsNullOrWhiteSpace(formDataJson) ? "{}" : formDataJson,
            UpdatedAtUtc = DateTime.UtcNow
        };
        application._timeline.Add(ApplicationTimelineEntry.Create(application.Id, ApplicationStatus.Draft));
        return application;
    }

    public Result UpdateDraft(string formDataJson)
    {
        if (Status != ApplicationStatus.Draft)
            return Result.Failure(Error.Conflict("application.not_draft", "Only draft applications can be changed."));

        FormDataJson = string.IsNullOrWhiteSpace(formDataJson) ? "{}" : formDataJson;
        Touch();
        return Result.Success();
    }

    public Result Submit(decimal annualIncome)
    {
        if (Status != ApplicationStatus.Draft)
            return Result.Failure(Error.Conflict("application.not_draft", "Only draft applications can be submitted."));

        if (annualIncome < 0)
            return Result.Failure(Error.Validation("application.invalid_income", "Annual income cannot be negative."));

        Status = ApplicationStatus.Submitted;
        Touch();
        _timeline.Add(ApplicationTimelineEntry.Create(Id, ApplicationStatus.Submitted));
        return Result.Success();
    }

    public const string KycResubmittedReason = "Customer provided additional KYC documents.";

    /// <summary>
    /// Submitted → KycPending on the first confirmed KYC document, or
    /// InfoRequired → KycPending when the customer resubmits documents after a reviewer request.
    /// </summary>
    public Result MoveToKycPending()
    {
        if (Status != ApplicationStatus.Submitted && Status != ApplicationStatus.InfoRequired)
            return Result.Failure(Error.Conflict("application.invalid_transition", "Only submitted or information-required applications can enter KYC pending."));

        var reason = Status == ApplicationStatus.InfoRequired ? KycResubmittedReason : null;
        Status = ApplicationStatus.KycPending;
        Touch();
        _timeline.Add(ApplicationTimelineEntry.Create(Id, ApplicationStatus.KycPending, reason));
        return Result.Success();
    }

    public Result MoveToUnderReview()
    {
        if (Status != ApplicationStatus.Submitted && Status != ApplicationStatus.KycPending)
            return Result.Failure(Error.Conflict("application.invalid_transition", "Only submitted or KYC pending applications can enter review."));

        Status = ApplicationStatus.UnderReview;
        Touch();
        _timeline.Add(ApplicationTimelineEntry.Create(Id, ApplicationStatus.UnderReview));
        return Result.Success();
    }

    public Result Decide(ApplicationStatus decision, string reason)
    {
        if (decision is not ApplicationStatus.Approved and not ApplicationStatus.Rejected and not ApplicationStatus.InfoRequired)
            return Result.Failure(Error.Validation("application.invalid_decision", "The decision must be approved, rejected, or info required."));
        if (Status != ApplicationStatus.UnderReview)
            return Result.Failure(Error.Conflict("application.invalid_transition", "Only applications under review can be decided."));

        if (decision is ApplicationStatus.Rejected or ApplicationStatus.InfoRequired)
        {
            if (string.IsNullOrWhiteSpace(reason))
                return Result.Failure(Error.Validation("application.reason_required", "A reason is required for rejection or information-required decisions."));
        }

        Status = decision;
        Touch();
        _timeline.Add(ApplicationTimelineEntry.Create(Id, decision, string.IsNullOrWhiteSpace(reason) ? null : reason.Trim()));
        return Result.Success();
    }
}
