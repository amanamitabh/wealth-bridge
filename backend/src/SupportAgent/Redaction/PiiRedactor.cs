using System.Text.RegularExpressions;

namespace SupportAgent.Redaction;

/// <summary>
/// Replaces personal data with stable placeholder tokens (e.g. <c>[EMAIL_1]</c>) before any text reaches a model.
/// The same value maps to the same token across one request, so the model can still reason about
/// "the email the customer mentioned twice". The token→value map is never returned or logged.
/// </summary>
/// <remarks>
/// Pattern-based: catches structured identifiers (emails, phone, card, IBAN, national IDs, dates, long
/// account-like numbers). It does not detect personal names or free-text addresses; the monolith already
/// avoids sending profile data, and this limitation is documented.
/// </remarks>
public sealed partial class PiiRedactor
{
    private const RegexOptions Options = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;

    // Order matters: more specific patterns run first so e.g. an IBAN is not split into "long numbers".
    private static readonly (string Kind, Regex Pattern, Func<string, bool>? Accept)[] Rules =
    [
        ("EMAIL", EmailRegex(), null),
        ("IBAN", IbanRegex(), null),
        ("NATIONAL_ID", UsSsnRegex(), null),
        ("NATIONAL_ID", UkNinoRegex(), null),
        ("CARD", CardRegex(), IsLuhnValid),
        ("DATE", DateRegex(), null),
        ("PHONE", PhoneRegex(), HasEnoughPhoneDigits),
        ("ID_NUMBER", DocumentNumberRegex(), null),
        ("ACCOUNT", LongNumberRegex(), null),
    ];

    /// <summary>Creates a redaction session; one per analysis request so token numbering is consistent.</summary>
    public RedactionSession StartSession() => new();

    public sealed class RedactionSession
    {
        private readonly Dictionary<string, string> _tokensByValue = new(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, int> _countsByKind = new();

        public int RedactionCount { get; private set; }

        public string Redact(string text)
        {
            if (string.IsNullOrEmpty(text))
                return text;

            var result = text;
            foreach (var (kind, pattern, accept) in Rules)
            {
                result = pattern.Replace(result, match =>
                {
                    var value = match.Value;
                    if (accept is not null && !accept(value))
                        return value;
                    RedactionCount++;
                    return TokenFor(kind, NormalizeForLookup(value));
                });
            }
            return result;
        }

        private string TokenFor(string kind, string normalizedValue)
        {
            var key = $"{kind}:{normalizedValue}";
            if (_tokensByValue.TryGetValue(key, out var token))
                return token;

            var next = _countsByKind.GetValueOrDefault(kind) + 1;
            _countsByKind[kind] = next;
            token = $"[{kind}_{next}]";
            _tokensByValue[key] = token;
            return token;
        }

        private static string NormalizeForLookup(string value) =>
            new(value.Where(c => !char.IsWhiteSpace(c) && c is not '-' and not '.' and not '(' and not ')').ToArray());
    }

    private static bool IsLuhnValid(string candidate)
    {
        var digits = candidate.Where(char.IsDigit).Select(c => c - '0').ToArray();
        if (digits.Length is < 13 or > 19)
            return false;

        var sum = 0;
        var doubleIt = false;
        for (var i = digits.Length - 1; i >= 0; i--)
        {
            var d = digits[i];
            if (doubleIt)
            {
                d *= 2;
                if (d > 9) d -= 9;
            }
            sum += d;
            doubleIt = !doubleIt;
        }
        return sum % 10 == 0;
    }

    private static bool HasEnoughPhoneDigits(string candidate)
    {
        var count = candidate.Count(char.IsDigit);
        return count is >= 9 and <= 15;
    }

    [GeneratedRegex(@"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", Options)]
    private static partial Regex EmailRegex();

    [GeneratedRegex(@"\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b", Options)]
    private static partial Regex IbanRegex();

    [GeneratedRegex(@"\b\d{3}-\d{2}-\d{4}\b", Options)]
    private static partial Regex UsSsnRegex();

    [GeneratedRegex(@"\b[A-CEGHJ-PR-TW-Z]{2}[ ]?\d{2}[ ]?\d{2}[ ]?\d{2}[ ]?[A-D]\b", Options)]
    private static partial Regex UkNinoRegex();

    [GeneratedRegex(@"\b(?:\d[ -]?){12,18}\d\b", Options)]
    private static partial Regex CardRegex();

    [GeneratedRegex(@"\b(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2})\b", Options)]
    private static partial Regex DateRegex();

    [GeneratedRegex(@"(?<![\w])\+?\d[\d ().-]{7,}\d(?![\w])", Options)]
    private static partial Regex PhoneRegex();

    // Passport / driving-licence style: 1-2 letters followed by 6-9 digits.
    [GeneratedRegex(@"\b[A-Z]{1,2}\d{6,9}\b", Options)]
    private static partial Regex DocumentNumberRegex();

    [GeneratedRegex(@"\b\d{8,}\b", Options)]
    private static partial Regex LongNumberRegex();
}
