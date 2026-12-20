namespace SupportAgent.Analysis;

public static class TextTruncation
{
    /// <summary>
    /// Shortens text to at most <paramref name="maxLength"/> characters (including the ellipsis), cutting at a
    /// word boundary so redaction placeholders such as [EMAIL_1] are never split.
    /// </summary>
    public static string AtWordBoundary(string text, int maxLength)
    {
        if (text.Length <= maxLength)
            return text;

        var cut = text[..(maxLength - 1)];
        var lastSpace = cut.LastIndexOfAny([' ', '\n', '\t']);
        if (lastSpace > maxLength / 2)
            cut = cut[..lastSpace];

        // Never leave a dangling half placeholder like "[EMAIL_".
        var openBracket = cut.LastIndexOf('[');
        if (openBracket >= 0 && cut.IndexOf(']', openBracket) < 0)
            cut = cut[..openBracket];

        return cut.TrimEnd() + "…";
    }
}
