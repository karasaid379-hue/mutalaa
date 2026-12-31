using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Infrastructure.Packs;
using Mutalaa.Infrastructure.Releases;
using Mutalaa.Publisher.Tests.Support;

namespace Mutalaa.Publisher.Tests;

/// <summary>
/// MushafLayoutCheck: A26.2'nin her durma kosulu icin bir bozuk ornek. Duzen gercek boydadir (mushaf-a-duzen.json sayilari, 9.046 satir), kelimeler
/// sentetiktir ve yalniz capa tasir. Docker gerektirmez.
/// </summary>
public class MushafLayoutCheckTests
{
    private static readonly MushafLayoutData Good = MushafTestData.Full();

    /// <summary>Ad -> (beklenen kod, beklenen yer parcasi, bozma). Yer bos ise yalniz kod denetlenir.</summary>
    private static readonly Dictionary<string, (string Code, string Where, Func<MushafLayoutData, MushafLayoutData> Break)> Broken = new(StringComparer.Ordinal)
    {
        // Capa: eksik, yinelenen, sirasi bozuk, bilinmeyen.
        ["ilk capa bos"] = (MushafCodes.AnchorMissing, "first_word", d => Edit(d, AyahAt(d, 100), l => l with { FirstWord = null })),
        ["son capa bos"] = (MushafCodes.AnchorMissing, "last_word", d => Edit(d, AyahAt(d, 100), l => l with { LastWord = null })),
        ["olmayan kelime"] = (MushafCodes.AnchorUnknown, "q:2:5:99", d => Edit(d, AyahAt(d, 100), l => l with { FirstWord = "q:2:5:99" })),
        ["yinelenen satir capalari"] = (MushafCodes.AnchorDuplicate, "", d => Edit(d, AyahAt(d, 101), l => l with { FirstWord = d.Lines[AyahAt(d, 100)].FirstWord, LastWord = d.Lines[AyahAt(d, 100)].LastWord })),
        ["ilk ve son yer degistirmis"] = (MushafCodes.AnchorOrder, "", d => Edit(d, AyahAt(d, 100), l => l with { FirstWord = l.LastWord, LastWord = l.FirstWord })),

        // Bitisiklik ve kapsam.
        ["ilk kelime bir sonraki"] = (MushafCodes.WordSkipped, "", d => Edit(d, AyahAt(d, 100), l => l with { FirstWord = WordAfter(d, l.FirstWord!, 1) })),
        ["ilk kelime bir onceki"] = (MushafCodes.WordTwice, "", d => Edit(d, AyahAt(d, 100), l => l with { FirstWord = WordAfter(d, l.FirstWord!, -1) })),
        ["son kelime kisa"] = (MushafCodes.WordUncovered, "1 kelime", d => Edit(d, d.Lines.Count - 1, l => l with { LastWord = WordAfter(d, l.LastWord!, -1) })),
        ["kelime tablosunda eksik"] = (MushafCodes.WordTotal, "", d => d with { Words = [.. d.Words.Take(d.Words.Count - 1)] }),
        ["kelime capasi ve numarasi ayri"] = (MushafCodes.WordTable, "q:1:1:1", d => d with { Words = [d.Words[0] with { Word = 2 }, .. d.Words.Skip(1)] }),

        // Baslik.
        ["baslik ilk ayet satirindan sonra"] = (MushafCodes.HeaderPlace, "sure 9", d => Swap(d, HeaderOf(d, 9), HeaderOf(d, 9) + 1)),
        ["baslik eksik"] = (MushafCodes.HeaderMissing, "sure 5", d => Edit(d, HeaderOf(d, 5), l => l with { Sure = 6 })),
        ["baslik fazla"] = (MushafCodes.HeaderExtra, "sure 6", d => Edit(d, HeaderOf(d, 5), l => l with { Sure = 6 })),

        // Besmele.
        ["besmele basligin ardinda degil"] = (MushafCodes.BasmalaPlace, "sure 5", d => Swap(d, HeaderOf(d, 5) + 1, HeaderOf(d, 5) + 2)),
        ["besmele eksik"] = (MushafCodes.BasmalaMissing, "sure 5", d => Edit(d, HeaderOf(d, 5) + 1, l => l with { Sure = 6 })),
        ["besmele fazla"] = (MushafCodes.BasmalaExtra, "sure 6", d => Edit(d, HeaderOf(d, 5) + 1, l => l with { Sure = 6 })),
        ["Fatiha'da besmele satiri"] = (MushafCodes.BasmalaForbidden, "sure 1", d => ToBasmala(d, HeaderOf(d, 1) + 1, 1)),
        ["Tevbe'de besmele satiri"] = (MushafCodes.BasmalaForbidden, "sure 9", d => ToBasmala(d, HeaderOf(d, 9) + 1, 9)),

        // Sayfa ve satir numaralari.
        ["birinci sayfada yedi satir"] = (MushafCodes.PageLineCount, "sayfa 1:", d => MoveFirstLineBack(d, 2, fromEnd: true)),
        ["son satir yok"] = (MushafCodes.LineTotal, "satir 9045", d => d with { Lines = [.. d.Lines.Take(d.Lines.Count - 1)] }),
        ["numara ikiden baslar"] = (MushafCodes.LineNumbers, "sayfa 10", d => EditPage(d, 10, l => l with { Line = l.Line + 1 })),
        ["numarada bosluk"] = (MushafCodes.LineNumbers, "sayfa 10", d => EditPage(d, 10, l => l.Line == 15 ? l with { Line = 16 } : l)),
        ["yinelenen numara"] = (MushafCodes.LineDuplicate, "sayfa 10", d => EditPage(d, 10, l => l.Line == 15 ? l with { Line = 14 } : l)),
        ["605. sayfa"] = (MushafCodes.PageUnknown, "sayfa 605", d => EditPage(d, 604, l => l with { Page = 605 })),

        // Isaret.
        ["isaret baska ayette"] = (MushafCodes.MarkWrongAyah, "q:1:1", d => Edit(d, Marked(d), l => l with { StartMarkAyah = "q:1:1" })),
        ["isaret ayet sonu olmayan satirda"] = (MushafCodes.MarkWrongAyah, "", d => Edit(d, Unmarkable(d), l => l with { StartMarkAyah = AyahOf(l.FirstWord!) })),
        ["satir basi isareti 565"] = (MushafCodes.MarkLineStart, "565", d => Edit(d, Marked(d), l => l with { StartMarkAyah = null })),
        ["bir ayetin isareti yok"] = (MushafCodes.MarkTotal, "6235", d => Edit(d, d.Lines.Count - 1, l => l with { LastWord = WordAfter(d, l.LastWord!, -1) })),

        // Satir bicimi (32-page-line.sql CHECK ifadeleri).
        ["genislik bos"] = (MushafCodes.LineShape, "", d => Edit(d, AyahAt(d, 100), l => l with { WidthMilli = null })),
        ["baslikta genislik"] = (MushafCodes.LineShape, "", d => Edit(d, HeaderOf(d, 5), l => l with { WidthMilli = 1 })),
        ["centered 2"] = (MushafCodes.LineShape, "", d => Edit(d, AyahAt(d, 100), l => l with { Centered = 2 })),
        ["bilinmeyen tur"] = (MushafCodes.LineShape, "", d => Edit(d, HeaderOf(d, 5), l => l with { Kind = "baska" })),

        // page_layout ve kaynak.
        ["page_layout bos"] = (MushafCodes.LayoutNotSingle, "0 satir", d => d with { Layouts = [] }),
        ["page_layout iki satir"] = (MushafCodes.LayoutNotSingle, "2 satir", d => d with { Layouts = [d.Layouts[0], d.Layouts[0] with { Id = 2 }] }),
        ["yalniz page_layout"] = (MushafCodes.LineTotal, "satir 0", d => d with { Lines = [] }),
        ["duzen kimligi"] = (MushafCodes.LayoutIdentity, "", d => EditLayout(d, l => l with { Layout = "deneme-duzen" })),
        ["duzen kaynagi"] = (MushafCodes.LayoutIdentity, "", d => EditLayout(d, l => l with { Source = "deneme-kaynak" })),
        ["duzen commit'i"] = (MushafCodes.SourceCommit, "page_layout", d => EditLayout(d, l => l with { SourceCommit = new string('0', 40) })),
        ["kaynak surumu"] = (MushafCodes.SourceCommit, MushafLayout.Default.Source, d => d with { SourceVersion = new string('0', 40) }),
        ["yazi tipi ozeti"] = (MushafCodes.FontDigest, "", d => EditLayout(d, l => l with { FontSha256 = new string('0', 64) })),
        ["olcum profili"] = (MushafCodes.Profile, "", d => EditLayout(d, l => l with { FontWght = 500 })),
        ["kaynak satiri yok"] = (MushafCodes.SourceMissing, "", d => d with { SourceVersion = null }),
        ["satir duzeni yok"] = (MushafCodes.NoLayout, "", d => d with { Lines = [], Layouts = [] }),
    };

    public static TheoryData<string> Cases => [.. Broken.Keys];

    private static IReadOnlyList<MushafFinding> Verify(MushafLayoutData data) => MushafLayoutCheck.Verify(data, MushafLayout.Default);

    [Fact]
    public void The_embedded_layout_is_the_shared_file_and_its_counts_are_consistent()
    {
        Assert.Equal(File.ReadAllBytes(RepoFiles.PathOf("shared/data/mushaf-a-duzen.json")), MushafLayout.ReadEmbeddedBytes());
        Assert.Equal("[]", MushafLayout.Default.ToRow().Features);

        byte[] wrong = System.Text.Encoding.UTF8.GetBytes(System.Text.Encoding.UTF8.GetString(MushafLayout.ReadEmbeddedBytes()).Replace("\"lines\": 9046", "\"lines\": 9045", StringComparison.Ordinal));
        Assert.Throws<InvalidDataException>(() => MushafLayout.Parse(wrong));
        Assert.Throws<InvalidDataException>(() => MushafLayout.Parse("{}"u8));
    }

    [Fact]
    public void A_full_size_layout_passes_and_a_basmala_may_open_the_next_page()
    {
        Assert.Empty(Verify(Good));
        Assert.Equal((9046, 77429), (Good.Lines.Count, Good.Words.Count));
        Assert.Contains(Good.Lines, l => l is { Kind: MushafLineKinds.Basmala, Line: 1 });
    }

    [Theory]
    [MemberData(nameof(Cases))]
    public void Each_stop_condition_is_reported_with_its_own_code(string name)
    {
        (string code, string where, Func<MushafLayoutData, MushafLayoutData> change) = Broken[name];

        IReadOnlyList<MushafFinding> findings = Verify(change(Good));

        Assert.Contains(findings, f => f.Code == code && f.Where.Contains(where, StringComparison.Ordinal));
        GateViolation violation = findings[0].ToViolation("core");
        Assert.Null(violation.Rule);
        Assert.StartsWith("mushaf-a:", violation.Reason, StringComparison.Ordinal);
    }

    [Fact]
    public void Every_code_has_a_broken_example()
    {
        string[] codes = [.. typeof(MushafCodes).GetFields().Select(f => (string)f.GetRawConstantValue()!)];

        // editoryal-bicim ve veri-surumu VerifyEditorial'indir (asagidaki test).
        Assert.Equal(codes.Order(StringComparer.Ordinal), Broken.Values.Select(b => b.Code).Append(MushafCodes.EditorialShape).Append(MushafCodes.DataVersion).Distinct().Order(StringComparer.Ordinal));
    }

    [Fact]
    public void A_missing_line_on_one_page_and_an_extra_line_on_another_is_caught_although_the_total_is_right()
    {
        MushafLayoutData broken = MoveFirstLineBack(Good, 300, fromEnd: false);

        Assert.Equal(9046, broken.Lines.Count);
        Assert.Equal(
            [new MushafFinding(MushafCodes.PageLineCount, "sayfa 299: 16, beklenen 15"), new MushafFinding(MushafCodes.PageLineCount, "sayfa 300: 14, beklenen 15")],
            Verify(broken));
    }

    [Theory]
    [InlineData("q:2:181", 3)]
    [InlineData("q:8:6", 4)]
    [InlineData("q:13:37", 8)]
    [InlineData("q:37:130", 3)]
    [InlineData("q:11:13", 3)]
    public void A_word_lost_from_an_ayah_whose_words_are_merged_in_other_sources_is_named(string ayah, int word)
    {
        string lost = $"{ayah}:{word}";
        MushafLayoutData split = SplitBefore(Good, lost);
        Assert.Equal(lost, split.Lines[LineStarting(split, lost)].FirstWord);

        // Satir bolunmesi degisebilir, kelime kaybolamaz ve iki satirda olamaz.
        MushafLayoutData skipped = Edit(split, LineStarting(split, lost), l => l with { FirstWord = WordAfter(split, lost, 1) });
        MushafLayoutData twice = Edit(split, LineStarting(split, lost) - 1, l => l with { LastWord = lost });

        Assert.DoesNotContain(Verify(split), f => f.Code is MushafCodes.WordSkipped or MushafCodes.WordTwice or MushafCodes.WordUncovered);
        Assert.Contains(Verify(skipped), f => f.Code == MushafCodes.WordSkipped && f.Where.EndsWith(" " + lost, StringComparison.Ordinal));
        Assert.Contains(Verify(skipped), f => f.Code == MushafCodes.WordUncovered && f.Where.EndsWith(" " + lost, StringComparison.Ordinal));
        Assert.Contains(Verify(twice), f => f.Code == MushafCodes.WordTwice && f.Where.EndsWith(" " + lost, StringComparison.Ordinal));
    }

    [Fact]
    public void The_editorial_rows_are_checked_for_the_fields_that_the_pack_does_not_carry()
    {
        MushafTestData data = MushafTestData.Build(["q:1:1:1", "q:1:1:2", "q:2:1:1", "q:2:1:2"], wordsPerLine: 1);
        IReadOnlyList<PageMapRow> rows = data.EditorialRows();
        Assert.Empty(MushafLayoutCheck.VerifyEditorial(rows, data.Layout));
        PageMapRow header = rows.First(r => r.LineType == MushafLineKinds.SurahHeader);

        // Baska kaynagin satirlari denetlenmez.
        Assert.Empty(MushafLayoutCheck.VerifyEditorial([new PageMapRow("tanzil-ust-veri", null, 1, null, "q:1:1", null, "q:1:7", null)], data.Layout));

        PageMapRow[] shapes =
        [
            header with { Volume = 1 },
            header with { Line = null },
            header with { StartOffset = 0 },
            header with { EndOffset = 1 },
            header with { EndAnchor = "q:1:2" },
            header with { StartAnchor = "q:1:2", EndAnchor = "q:1:2" },
            header with { StartAnchor = "q:1:1:1", EndAnchor = "q:1:1:1" },
        ];
        Assert.All(shapes, row => Assert.Equal(MushafCodes.EditorialShape, Assert.Single(MushafLayoutCheck.VerifyEditorial([row], data.Layout)).Code));
        Assert.Equal(MushafCodes.DataVersion, Assert.Single(MushafLayoutCheck.VerifyEditorial([header with { DataVersion = "medine-604-duzen@baska" }], data.Layout)).Code);
    }

    [Fact]
    public void The_summary_lists_the_first_places_of_each_code_and_the_rest_as_a_number()
    {
        string summary = MushafLayoutCheck.Summarize([.. Enumerable.Range(1, 5).Select(i => new MushafFinding("kod-a", $"yer {i}")), new MushafFinding("kod-b", "tek")]);

        Assert.Equal("kod-a: yer 1, yer 2, yer 3, +2; kod-b: tek", summary);
    }

    // ---------------------------------------------------------------- bozma yardimcilari

    private static MushafLayoutData Edit(MushafLayoutData data, int index, Func<PackPageLineRow, PackPageLineRow> change)
    {
        PackPageLineRow[] lines = [.. data.Lines];
        lines[index] = change(lines[index]);
        return data with { Lines = lines };
    }

    private static MushafLayoutData EditPage(MushafLayoutData data, int page, Func<PackPageLineRow, PackPageLineRow> change) =>
        data with { Lines = [.. data.Lines.Select(l => l.Page == page ? change(l) : l)] };

    private static MushafLayoutData EditLayout(MushafLayoutData data, Func<PackPageLayoutRow, PackPageLayoutRow> change) =>
        data with { Layouts = [change(data.Layouts[0])] };

    // Iki satirin icerigi yer degistirir; sayfa ve satir numaralari yerinde kalir.
    private static MushafLayoutData Swap(MushafLayoutData data, int a, int b)
    {
        PackPageLineRow[] lines = [.. data.Lines];
        (lines[a], lines[b]) = (lines[b] with { Page = lines[a].Page, Line = lines[a].Line }, lines[a] with { Page = lines[b].Page, Line = lines[b].Line });
        return data with { Lines = lines };
    }

    private static MushafLayoutData ToBasmala(MushafLayoutData data, int index, int sure) =>
        Edit(data, index, l => new PackPageLineRow(l.Page, l.Line, MushafLineKinds.Basmala, sure, null, null, null, 1, null));

    // Sirayi bozmadan bir satiri sayfa sinirindan gecirir: sayfanin ilk satiri onceki sayfanin sonuna (ya da onceki sayfanin son satiri bu sayfanin basina).
    private static MushafLayoutData MoveFirstLineBack(MushafLayoutData data, int page, bool fromEnd)
    {
        int first = data.Lines.ToList().FindIndex(l => l.Page == page);
        PackPageLineRow[] lines = [.. data.Lines];
        if (fromEnd)
        {
            lines[first - 1] = lines[first - 1] with { Page = page, Line = 1 };
            for (int i = first; i < lines.Length && lines[i].Page == page; i++)
            {
                lines[i] = lines[i] with { Line = lines[i].Line + 1 };
            }
        }
        else
        {
            lines[first] = lines[first] with { Page = page - 1, Line = lines[first - 1].Line + 1 };
            for (int i = first + 1; i < lines.Length && lines[i].Page == page; i++)
            {
                lines[i] = lines[i] with { Line = lines[i].Line - 1 };
            }
        }

        return data with { Lines = lines };
    }

    // Kelimeyi bir ayet satirinin basina getirir: onceki satir kelimeden once biter.
    private static MushafLayoutData SplitBefore(MushafLayoutData data, string word)
    {
        List<string> words = [.. data.Words.Select(w => w.Anchor)];
        int at = words.IndexOf(word);
        int holder = data.Lines.ToList().FindIndex(l => l.Kind == MushafLineKinds.Ayah && words.IndexOf(l.FirstWord!) <= at && words.IndexOf(l.LastWord!) >= at);
        if (data.Lines[holder].FirstWord == word)
        {
            return data;
        }

        // Kelime satirin icindeyse sinir ya bu satirin basindan ya sonraki satirin basindan kaydirilir.
        return data.Lines[holder + 1].Kind == MushafLineKinds.Ayah
            ? Edit(Edit(data, holder, l => l with { LastWord = words[at - 1] }), holder + 1, l => l with { FirstWord = word, StartMarkAyah = null })
            : Edit(Edit(data, holder - 1, l => l with { LastWord = words[at - 1] }), holder, l => l with { FirstWord = word, StartMarkAyah = null });
    }

    private static int LineStarting(MushafLayoutData data, string word) => data.Lines.ToList().FindIndex(l => l.FirstWord == word);

    private static int HeaderOf(MushafLayoutData data, int sure) => data.Lines.ToList().FindIndex(l => l.Kind == MushafLineKinds.SurahHeader && l.Sure == sure);

    // n. siradan sonraki, iki yanindaki satirlar da ayet olan ve bir kelimeden uzun ilk ayet satiri.
    private static int AyahAt(MushafLayoutData data, int n) =>
        Enumerable.Range(n, data.Lines.Count - n).First(i => Enumerable.Range(i - 1, 3).All(j => data.Lines[j].Kind == MushafLineKinds.Ayah) && data.Lines[i].FirstWord != data.Lines[i].LastWord);

    private static int Marked(MushafLayoutData data) => data.Lines.ToList().FindIndex(l => l.StartMarkAyah is not null && l.StartMarkAyah != "q:1:1");

    private static int Unmarkable(MushafLayoutData data) =>
        Enumerable.Range(100, 1000).First(i => data.Lines[i].Kind == MushafLineKinds.Ayah && !data.Lines[i].FirstWord!.EndsWith(":1", StringComparison.Ordinal));

    private static string WordAfter(MushafLayoutData data, string anchor, int step) => data.Words[data.Words.ToList().FindIndex(w => w.Anchor == anchor) + step].Anchor;

    private static string AyahOf(string word) => word[..word.LastIndexOf(':')];
}
