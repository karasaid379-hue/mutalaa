using System.Reflection;
using System.Text.Json;

namespace Mutalaa.Infrastructure.Packs;

/// <summary>page_line.kind ve page_map.line_type degerleri.</summary>
public static class MushafLineKinds
{
    public const string Ayah = "ayet";
    public const string SurahHeader = "sure_adi";
    public const string Basmala = "besmele";
}

/// <summary>Satir duzeninin beklenen sayilari (mushaf-a-duzen.json "counts").</summary>
public sealed record MushafCounts(
    int Pages,
    int LinesPerPage,
    IReadOnlyList<int> ShortPages,
    int LinesPerShortPage,
    int Lines,
    int AyahLines,
    int SurahHeaders,
    int BasmalaLines,
    IReadOnlyList<int> SurahsWithoutBasmalaLine,
    int Words,
    int AyahMarks,
    int MarksAtLineStart)
{
    public int LinesOnPage(int page) => ShortPages.Contains(page) ? LinesPerShortPage : LinesPerPage;
}

/// <summary>
/// Mushaf A satir duzeninin kimligi, olcum profili ve beklenen sayilari (K-59). Tek kaynagi <c>shared/data/mushaf-a-duzen.json</c> dosyasidir; Infrastructure'a
/// gomulu kaynak olarak girer (csproj, LogicalName <c>mushaf-a-duzen.json</c>) ve sayilar kodda tekrarlanmaz. Testler kucuk sentetik duzeni paket
/// tanimiyla verir (<see cref="PackDefinition.Mushaf"/>).
/// </summary>
/// <param name="Features">Acilan ek OpenType ozellikleri: bosluksuz JSON dizisi metni.</param>
public sealed record MushafLayout(
    string Layout,
    string Source,
    string SourceCommit,
    string FontSha256,
    int FontWght,
    string Harfbuzz,
    string Direction,
    string Script,
    string Language,
    string Features,
    string WordSeparator,
    string TextRule,
    MushafCounts Counts)
{
    public const string ResourceName = "mushaf-a-duzen.json";

    public static MushafLayout Default { get; } = Parse(ReadEmbeddedBytes());

    /// <summary>Editoryal satirlarin beklenen data_version degeri.</summary>
    public string DataVersion => Source + "@" + SourceCommit;

    public PackPageLayoutRow ToRow() => new(
        1,
        Layout,
        Source,
        SourceCommit,
        FontSha256,
        FontWght,
        Harfbuzz,
        Direction,
        Script,
        Language,
        Features,
        WordSeparator,
        TextRule);

    /// <summary>Gomulu kaynagin baytlari (senkron testi dosyayla bayt bayt karsilastirir).</summary>
    public static byte[] ReadEmbeddedBytes()
    {
        Assembly assembly = typeof(MushafLayout).Assembly;
        using Stream stream = assembly.GetManifestResourceStream(ResourceName)
            ?? throw new InvalidDataException($"Gomulu kaynak yok: {ResourceName}");
        using MemoryStream copy = new();
        stream.CopyTo(copy);
        return copy.ToArray();
    }

    /// <summary>JSON baytlarindan okur; eksik alanda ya da birbirini tutmayan sayilarda <see cref="InvalidDataException"/>.</summary>
    public static MushafLayout Parse(ReadOnlySpan<byte> json)
    {
        try
        {
            using JsonDocument document = JsonDocument.Parse(json.ToArray());
            JsonElement root = document.RootElement;
            JsonElement counts = root.GetProperty("counts");
            MushafLayout layout = new(
                Text(root, "layout"),
                Text(root, "source"),
                Text(root, "source_commit"),
                Text(root, "font_sha256"),
                root.GetProperty("font_wght").GetInt32(),
                Text(root, "harfbuzz"),
                Text(root, "direction"),
                Text(root, "script"),
                Text(root, "language"),
                JsonSerializer.Serialize(root.GetProperty("features").EnumerateArray().Select(f => f.GetString()).ToArray()),
                Text(root, "word_separator"),
                Text(root, "text_rule"),
                new MushafCounts(
                    counts.GetProperty("pages").GetInt32(),
                    counts.GetProperty("lines_per_page").GetInt32(),
                    Numbers(counts, "short_pages"),
                    counts.GetProperty("lines_per_short_page").GetInt32(),
                    counts.GetProperty("lines").GetInt32(),
                    counts.GetProperty("ayah_lines").GetInt32(),
                    counts.GetProperty("surah_headers").GetInt32(),
                    counts.GetProperty("basmala_lines").GetInt32(),
                    Numbers(counts, "surahs_without_basmala_line"),
                    counts.GetProperty("words").GetInt32(),
                    counts.GetProperty("ayah_marks").GetInt32(),
                    counts.GetProperty("marks_at_line_start").GetInt32()));

            MushafCounts c = layout.Counts;
            return c.AyahLines + c.SurahHeaders + c.BasmalaLines == c.Lines
                && Enumerable.Range(1, c.Pages).Sum(c.LinesOnPage) == c.Lines
                ? layout
                : throw new InvalidDataException($"{ResourceName}: satir sayilari birbirini tutmuyor.");
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or FormatException)
        {
            throw new InvalidDataException($"{ResourceName} gecersiz: {ex.Message}", ex);
        }
    }

    private static string Text(JsonElement element, string name) =>
        element.GetProperty(name).GetString() is { Length: > 0 } value ? value : throw new InvalidDataException($"{ResourceName}: {name} bos.");

    private static int[] Numbers(JsonElement element, string name) => [.. element.GetProperty(name).EnumerateArray().Select(n => n.GetInt32())];
}
