using System.Text.Json;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Infrastructure.Packs;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Publisher.Tests;

/// <summary>
/// Hattin urettigi gercek satir duzeni (data/staged, git disi) Yayinlayicinin dogrulayicisindan gecer. Yalniz capa, sayi ve tur okunur; kelime metni
/// okunmaz. Dosyalar yoksa (CI) test atlanir; ayni kurallar MushafLayoutCheckTests'te sentetik duzenle her zaman calisir.
/// </summary>
public class MushafRealLayoutTests
{
    private static readonly Lazy<(IReadOnlyList<PageMapRow> Rows, MushafLayoutData Data)?> Real = new(Load);

    [Fact]
    public void The_pipeline_output_passes_the_publisher_check()
    {
        (IReadOnlyList<PageMapRow> rows, MushafLayoutData data) = Required();

        Assert.Empty(MushafLayoutCheck.VerifyEditorial(rows, MushafLayout.Default));
        Assert.Empty(MushafLayoutCheck.Verify(data, MushafLayout.Default));
    }

    /// <summary>Oteki kaynaklarda kelimeleri birlesen ya da farkli yazilan ayetler ve baskiya gore duzeltilen 8:6 bolunmesi.</summary>
    [Theory]
    [InlineData("q:2:181", "27/14 27/15")]
    [InlineData("q:8:6", "177/11 177/12")]
    [InlineData("q:13:37", "254/6 254/7")]
    [InlineData("q:37:130", null)]
    [InlineData("q:11:13", "223/1 223/2")]
    public void Every_word_of_the_named_ayahs_is_on_exactly_one_line(string ayah, string? expectedLines)
    {
        (_, MushafLayoutData data) = Required();
        List<string> words = [.. data.Words.OrderBy(w => w.AyahIndex).ThenBy(w => w.Word).Select(w => w.Anchor)];
        int[] own = [.. Enumerable.Range(0, words.Count).Where(i => words[i].StartsWith(ayah + ":", StringComparison.Ordinal))];
        Assert.NotEmpty(own);

        (string At, int First, int Last)[] lines =
        [
            .. data.Lines.Where(l => l.Kind == MushafLineKinds.Ayah)
                .Select(l => ($"{l.Page}/{l.Line}", words.IndexOf(l.FirstWord!), words.IndexOf(l.LastWord!)))
                .Where(l => l.Item2 <= own[^1] && l.Item3 >= own[0]),
        ];

        Assert.All(own, i => Assert.Single(lines, l => l.First <= i && i <= l.Last));
        if (expectedLines is not null)
        {
            Assert.Equal(expectedLines, string.Join(' ', lines.Select(l => l.At)));
        }
    }

    private static (IReadOnlyList<PageMapRow> Rows, MushafLayoutData Data) Required()
    {
        Assert.SkipWhen(Real.Value is null, "data/staged altinda satir duzeni ya da kelime dosyasi yok (git disi).");
        return Real.Value!.Value;
    }

    private static (IReadOnlyList<PageMapRow>, MushafLayoutData)? Load()
    {
        string? lines = Latest("medine-604-duzen", "page_lines.jsonl");
        string? words = Latest("tanzil-uthmani", "words.jsonl");
        if (lines is null || words is null)
        {
            return null;
        }

        List<PageMapRow> rows = [];
        foreach (JsonElement row in Rows(lines))
        {
            rows.Add(new PageMapRow(
                Text(row, "source_id")!,
                null,
                row.GetProperty("page").GetInt32(),
                row.GetProperty("line").GetInt32(),
                Text(row, "start_anchor")!,
                null,
                Text(row, "end_anchor")!,
                null,
                Text(row, "line_type"),
                row.GetProperty("centered").GetBoolean(),
                Text(row, "start_mark_ayah"),
                row.GetProperty("width_milli") is { ValueKind: JsonValueKind.Number } width ? width.GetInt32() : null,
                Text(row, "data_version")!));
        }

        MushafLayout layout = MushafLayout.Default;
        return (rows, new MushafLayoutData(
            [
                .. rows.Select(r => r.LineType == MushafLineKinds.Ayah
                    ? new PackPageLineRow(r.Page, r.Line!.Value, r.LineType, null, r.StartAnchor, r.EndAnchor, r.StartMarkAyah, r.Centered ? 1 : 0, r.WidthMilli)
                    : new PackPageLineRow(
                        r.Page,
                        r.Line!.Value,
                        r.LineType!,
                        int.Parse(r.StartAnchor.Split(':')[1], System.Globalization.CultureInfo.InvariantCulture),
                        null,
                        null,
                        r.StartMarkAyah,
                        r.Centered ? 1 : 0,
                        r.WidthMilli)),
            ],
            [layout.ToRow()],
            [.. Rows(words).Select(w => new MushafWord(Text(w, "anchor")!, w.GetProperty("ayah_index").GetInt64(), w.GetProperty("word").GetInt64()))],
            layout.SourceCommit));
    }

    // En yeni tamamlanmis calistirma (klasor adi UUIDv7: ada gore sirali; manifest.json en son yazilir).
    private static string? Latest(string source, string file)
    {
        string root = RepoFiles.PathOf("data/staged/" + source);
        return !Directory.Exists(root)
            ? null
            : Directory.GetDirectories(root)
                .Where(d => File.Exists(Path.Combine(d, "manifest.json")) && File.Exists(Path.Combine(d, file)))
                .OrderDescending(StringComparer.Ordinal)
                .Select(d => Path.Combine(d, file))
                .FirstOrDefault();
    }

    private static IEnumerable<JsonElement> Rows(string path)
    {
        foreach (string line in File.ReadLines(path))
        {
            using JsonDocument document = JsonDocument.Parse(line);
            yield return document.RootElement.Clone();
        }
    }

    private static string? Text(JsonElement row, string name) => row.GetProperty(name).GetString();
}
