using System.Globalization;
using Mutalaa.Domain.Anchors;
using Mutalaa.Infrastructure.Packs;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Publisher.Tests.Support;

/// <summary>
/// Kucuk sentetik Mushaf A duzeni: verilen kelime capalarindan gecerli satirlar ve onlara uyan beklenen sayilar uretir (kelime metni yok). Kimlik ve olcum
/// profili gercek duzenindir, yalniz sayilar kucuktur; dogrulayici gevsetilmez.
/// </summary>
internal sealed record MushafTestData(IReadOnlyList<PackPageLineRow> Lines, MushafLayout Layout)
{
    public static string Slug => MushafLayout.Default.Source;

    /// <summary>Sayfa basina satir; artan satirlar kisa birinci sayfadadir.</summary>
    private const int PerPage = 5;

    /// <summary>Kelimeler okuma sirasinda verilir. Her sure baslik, (1 ve 9 disinda) besmele ve en cok <paramref name="wordsPerLine"/> kelimelik satirlardir.</summary>
    public static MushafTestData Build(IEnumerable<string> wordAnchors, int wordsPerLine = 4)
    {
        AnchorRef[] words = [.. wordAnchors.Select(AnchorRef.Parse)];
        int[] without = [.. MushafLayout.Default.Counts.SurahsWithoutBasmalaLine];
        List<PackPageLineRow> lines = [];
        int marks = 0;
        int startMarks = 0;
        bool atStart = true;
        for (int i = 0; i < words.Length;)
        {
            int sure = words[i].Sure;
            if (i == 0 || words[i - 1].Sure != sure)
            {
                lines.Add(new PackPageLineRow(0, 0, MushafLineKinds.SurahHeader, sure, null, null, null, 1, null));
                if (!without.Contains(sure))
                {
                    lines.Add(new PackPageLineRow(0, 0, MushafLineKinds.Basmala, sure, null, null, null, 1, null));
                }
            }

            int last = i;
            while (last + 1 < words.Length && words[last + 1].Sure == sure && last - i + 1 < wordsPerLine)
            {
                last++;
            }

            // Satir sonu ayet sonuna denk gelirse isaret donusumlu olarak sonraki satirin basina gecer.
            string? mark = null;
            if (i > 0 && words[i - 1].Sure == sure && words[i - 1].Ayet != words[i].Ayet)
            {
                mark = atStart ? string.Create(CultureInfo.InvariantCulture, $"q:{sure}:{words[i - 1].Ayet}") : null;
                startMarks += atStart ? 1 : 0;
                atStart = !atStart;
            }

            lines.Add(new PackPageLineRow(0, 0, MushafLineKinds.Ayah, null, words[i].ToString(), words[last].ToString(), mark, 0, 1000 + lines.Count));
            i = last + 1;
        }

        for (int i = 0; i < words.Length; i++)
        {
            marks += i == words.Length - 1 || words[i].Sure != words[i + 1].Sure || words[i].Ayet != words[i + 1].Ayet ? 1 : 0;
        }

        int rest = lines.Count % PerPage;
        for (int i = 0; i < lines.Count; i++)
        {
            int shifted = rest == 0 ? i : i + PerPage - rest;
            int page = (shifted / PerPage) + 1;
            int line = page == 1 ? i + 1 : (shifted % PerPage) + 1;
            lines[i] = lines[i] with { Page = page, Line = line };
        }

        MushafCounts counts = new(
            Pages: (int)lines[^1].Page,
            LinesPerPage: PerPage,
            ShortPages: rest == 0 ? [] : [1],
            LinesPerShortPage: rest,
            Lines: lines.Count,
            AyahLines: lines.Count(l => l.Kind == MushafLineKinds.Ayah),
            SurahHeaders: lines.Count(l => l.Kind == MushafLineKinds.SurahHeader),
            BasmalaLines: lines.Count(l => l.Kind == MushafLineKinds.Basmala),
            SurahsWithoutBasmalaLine: without,
            Words: words.Length,
            AyahMarks: marks,
            MarksAtLineStart: startMarks);
        return new MushafTestData(lines, MushafLayout.Default with { Counts = counts });
    }

    /// <summary>
    /// Gercek boyda sentetik duzen: beklenen sayilar mushaf-a-duzen.json'daki gibi (degistirilmeden), kelime sayilari uydurmadir (ayet basina 12 ya da 13).
    /// Bolunme gercek mushafin bolunmesi degildir; gercek satirlar MushafRealLayoutTests'tedir.
    /// </summary>
    public static MushafLayoutData Full()
    {
        MushafLayout layout = MushafLayout.Default;
        MushafCounts counts = layout.Counts;
        List<MushafWord> words = [];
        int[] wordsOfSurah = new int[AyetSayilari.Sayilar.Length];
        int extra = counts.Words % counts.AyahMarks;
        int index = 0;
        for (int s = 0; s < AyetSayilari.Sayilar.Length; s++)
        {
            for (int ayah = 1; ayah <= AyetSayilari.Sayilar[s]; ayah++)
            {
                index++;
                int count = (counts.Words / counts.AyahMarks) + (index <= extra ? 1 : 0);
                wordsOfSurah[s] += count;
                words.AddRange(Enumerable.Range(1, count).Select(w => new MushafWord(string.Create(CultureInfo.InvariantCulture, $"q:{s + 1}:{ayah}:{w}"), index, w)));
            }
        }

        // Ayet satirlari surelere kelime sayisiyla orantili dagitilir (kumulatif yuvarlama: toplam tam tutar).
        List<PackPageLineRow> lines = [];
        int from = 0;
        int linesBefore = 0;
        int marksLeft = counts.MarksAtLineStart;
        for (int s = 0; s < wordsOfSurah.Length; s++)
        {
            int end = from + wordsOfSurah[s];
            int linesUntil = (int)((long)end * counts.AyahLines / counts.Words);
            int own = linesUntil - linesBefore;
            lines.Add(new PackPageLineRow(0, 0, MushafLineKinds.SurahHeader, s + 1, null, null, null, 1, null));
            if (!counts.SurahsWithoutBasmalaLine.Contains(s + 1))
            {
                lines.Add(new PackPageLineRow(0, 0, MushafLineKinds.Basmala, s + 1, null, null, null, 1, null));
            }

            for (int i = 0; i < own; i++)
            {
                int first = from + (int)((long)i * wordsOfSurah[s] / own);
                int last = from + (int)((long)(i + 1) * wordsOfSurah[s] / own) - 1;
                bool mark = i > 0 && marksLeft > 0 && words[first].Word == 1;
                marksLeft -= mark ? 1 : 0;
                lines.Add(new PackPageLineRow(
                    0,
                    0,
                    MushafLineKinds.Ayah,
                    null,
                    words[first].Anchor,
                    words[last].Anchor,
                    mark ? words[first - 1].Anchor[..words[first - 1].Anchor.LastIndexOf(':')] : null,
                    0,
                    14000));
            }

            from = end;
            linesBefore = linesUntil;
        }

        int page = 1;
        int line = 0;
        for (int i = 0; i < lines.Count; i++)
        {
            if (++line > counts.LinesOnPage(page))
            {
                page++;
                line = 1;
            }

            lines[i] = lines[i] with { Page = page, Line = line };
        }

        return new MushafLayoutData(lines, [layout.ToRow()], words, layout.SourceCommit);
    }

    /// <summary>Hattin yazdigi bicimde editoryal page_map satirlari.</summary>
    public IReadOnlyList<PageMapRow> EditorialRows() =>
    [
        .. Lines.Select(l =>
        {
            string? surah = l.Sure is { } sure ? string.Create(CultureInfo.InvariantCulture, $"q:{sure}:1") : null;
            return new PageMapRow(
                Slug,
                null,
                (int)l.Page,
                (int)l.Line,
                l.FirstWord ?? surah!,
                null,
                l.LastWord ?? surah!,
                null,
                l.Kind,
                l.Centered == 1,
                l.StartMarkAyah,
                (int?)l.WidthMilli,
                Layout.DataVersion);
        }),
    ];

    /// <summary>core'un beklenen sayilarini bu duzeninkiyle degistirir (gercek sayilar 604 sayfaliktir).</summary>
    public PackCatalog Catalog(PackCatalog? source = null) =>
        new([.. (source ?? PackCatalog.Default).All.Select(p => p.Mushaf is null ? p : p with { Mushaf = Layout })]);

    public static SourceRow Source() =>
        new(Slug, "mushaf_duzeni", "Deneme satir duzeni", null, MushafLayout.Default.SourceCommit, null, null, null, null, null, "Atif (duzen)", null, null, null);

    /// <summary>Paketin kendi kelimelerine uyan satir duzenini ve kaynagini ekler (yaziciyi satirsiz icerikle cagiran testler icin).</summary>
    public static PackContent Attach(PackContent core)
    {
        MushafTestData data = Build(core.QuranWords.OrderBy(w => w.AyahIndex).ThenBy(w => w.Word).Select(w => w.Anchor));
        SourceRow source = Source();
        return core with
        {
            PageLines = data.Lines,
            PageLayouts = [data.Layout.ToRow()],
            Mushaf = data.Layout,
            PackSources = [.. core.PackSources, new PackSourceRow(Slug)],
            Attributions = [.. core.Attributions, new PackAttributionRow(Slug, source.Baslik, source.Surum, null, source.AtifMetni, null)],
        };
    }
}
