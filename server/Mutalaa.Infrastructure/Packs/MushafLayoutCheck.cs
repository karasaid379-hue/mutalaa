using System.Globalization;
using Mutalaa.Domain.Anchors;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Infrastructure.Packs;

/// <summary>Satir duzeni denetiminin kelimesi: quran_word anahtari ve okuma sirasi (metin tasimaz).</summary>
public sealed record MushafWord(string Anchor, long AyahIndex, long Word);

/// <summary>Satir duzeni denetiminin girdisi. SourceVersion: duzen kaynaginin surumu (attribution.version, commit); kaynak listede yoksa null.</summary>
public sealed record MushafLayoutData(
    IReadOnlyList<PackPageLineRow> Lines,
    IReadOnlyList<PackPageLayoutRow> Layouts,
    IReadOnlyList<MushafWord> Words,
    string? SourceVersion)
{
    public static MushafLayoutData Empty { get; } = new([], [], [], null);

    public bool IsEmpty => Lines.Count == 0 && Layouts.Count == 0;

    public static MushafLayoutData From(PackContent content)
    {
        ArgumentNullException.ThrowIfNull(content);
        return new MushafLayoutData(
            content.PageLines,
            content.PageLayouts,
            [.. content.QuranWords.Select(w => new MushafWord(w.Anchor, w.AyahIndex, w.Word))],
            content.Attributions.FirstOrDefault(a => string.Equals(a.SourceId, content.Mushaf.Source, StringComparison.Ordinal))?.Version);
    }
}

/// <summary>Satir duzeni kusuru: kararli kod (<see cref="MushafCodes"/>) ve yeri (sayfa/satir, capa ya da sayi; metin yok).</summary>
public sealed record MushafFinding(string Code, string Where)
{
    /// <summary>Kapi raporundaki gerekce "mushaf-a:{kod}", konu "{paket} {yer}" (kural kodu yoktur; yayin reddedilir).</summary>
    public GateViolation ToViolation(string packId) => new(null, packId + " " + Where, MushafLayoutCheck.ReasonPrefix + Code);
}

/// <summary>Satir duzeni kusurlarinin kodlari (ASCII, kararli). Her durma kosulunun kendi kodu vardir.</summary>
public static class MushafCodes
{
    /// <summary>Ne page_line ne page_layout satiri var.</summary>
    public const string NoLayout = "satir-duzeni-yok";

    /// <summary>page_layout tam bir satir degil.</summary>
    public const string LayoutNotSingle = "page-layout-tek-satir-degil";
    public const string LayoutIdentity = "duzen-kimligi";
    public const string SourceCommit = "kaynak-commit";
    public const string FontDigest = "yazi-tipi-ozeti";
    public const string Profile = "olcum-profili";

    /// <summary>Duzen kaynaginin kunye satiri yok.</summary>
    public const string SourceMissing = "kaynak-satiri-yok";

    /// <summary>Editoryal page_map satiri sozlesmeye uymuyor (volume, ofset, satir numarasi, baslik ve besmele capasi).</summary>
    public const string EditorialShape = "editoryal-bicim";
    public const string DataVersion = "veri-surumu";

    public const string PageUnknown = "sayfa-disi";
    public const string PageLineCount = "sayfa-satir-sayisi";
    public const string LineNumbers = "satir-numarasi";
    public const string LineDuplicate = "satir-yinelenen";
    public const string LineShape = "satir-bicimi";
    public const string LineTotal = "satir-toplami";

    public const string AnchorMissing = "capa-eksik";
    public const string AnchorUnknown = "capa-bilinmeyen";
    public const string AnchorDuplicate = "capa-yinelenen";
    public const string AnchorOrder = "capa-sirasi";

    public const string WordTable = "kelime-tablosu";
    public const string WordTotal = "kelime-sayisi";
    public const string WordSkipped = "kelime-atlandi";
    public const string WordTwice = "kelime-iki-satirda";
    public const string WordUncovered = "kelime-kapsami";

    public const string HeaderPlace = "baslik-yeri";
    public const string HeaderMissing = "baslik-eksik";
    public const string HeaderExtra = "baslik-fazla";

    public const string BasmalaPlace = "besmele-yeri";
    public const string BasmalaMissing = "besmele-eksik";
    public const string BasmalaExtra = "besmele-fazla";

    /// <summary>Fatiha ya da Tevbe'de ayri besmele satiri.</summary>
    public const string BasmalaForbidden = "besmele-yasak";

    public const string MarkWrongAyah = "isaret-yanlis-ayet";
    public const string MarkTotal = "isaret-sayisi";
    public const string MarkLineStart = "isaret-satir-basi";
}

/// <summary>
/// Mushaf A satir duzeninin tek ve saf dogrulayicisi (A26.2, K-59). Yayin kapisi (<see cref="GatePlanner"/>) birlestirilen satirlari, paket oz denetimi
/// (<see cref="PackSelfCheck"/>) yazilmis SQLite satirlarini ayni islevle denetler. Kelimeler quran_word sirasiyla karsilastirilir. Kusurlar toplanir, ilk kusurda
/// durulmaz; kusurlu bir satirdan sonraki satir ayni nedenle bir kez daha bildirilmez.
/// <para>Isaret kurali: ayetin son kelimesinin ardindan gelen ayet satirinin start_mark_ayah'i o ayetse isaret oradadir, degilse kelimenin hemen ardindadir.</para>
/// </summary>
public static class MushafLayoutCheck
{
    public const string ReasonPrefix = "mushaf-a:";

    private const int SamplesPerCode = 3;

    /// <summary>Paket satirlarini denetler; bos liste gecti demektir.</summary>
    public static IReadOnlyList<MushafFinding> Verify(MushafLayoutData data, MushafLayout expected)
    {
        ArgumentNullException.ThrowIfNull(data);
        ArgumentNullException.ThrowIfNull(expected);
        return data.IsEmpty ? [new MushafFinding(MushafCodes.NoLayout, "page_line ve page_layout")] : new Run(data, expected).Findings();
    }

    /// <summary>
    /// Pakete tasinmayan editoryal alanlari denetler: volume ve ofsetler bos, satir numarasi dolu, baslik ile besmelenin iki capasi da surenin ilk ayeti,
    /// data_version duzenin kaynagi ve commit'i.
    /// </summary>
    public static IReadOnlyList<MushafFinding> VerifyEditorial(IEnumerable<PageMapRow> rows, MushafLayout expected)
    {
        ArgumentNullException.ThrowIfNull(rows);
        ArgumentNullException.ThrowIfNull(expected);

        List<MushafFinding> findings = [];
        foreach (PageMapRow row in rows.Where(r => string.Equals(r.SourceId, expected.Source, StringComparison.Ordinal)))
        {
            string where = Inv($"{row.Page}/{row.Line ?? 0}");
            bool ayah = string.Equals(row.LineType, MushafLineKinds.Ayah, StringComparison.Ordinal);
            bool anchors = ayah
                || (string.Equals(row.StartAnchor, row.EndAnchor, StringComparison.Ordinal)
                    && AnchorRef.TryParse(row.StartAnchor, out AnchorRef? anchor)
                    && anchor is { Kind: AnchorKind.Q, Ayet: 1, Ilk: 0 });
            if (row.Volume is not null || row.Line is null || row.StartOffset is not null || row.EndOffset is not null || !anchors)
            {
                findings.Add(new MushafFinding(MushafCodes.EditorialShape, where));
            }

            if (!string.Equals(row.DataVersion, expected.DataVersion, StringComparison.Ordinal))
            {
                findings.Add(new MushafFinding(MushafCodes.DataVersion, where));
            }
        }

        return findings;
    }

    /// <summary>Oz denetim ayrintisi: kod basina ilk birkac yer ve kalan sayisi.</summary>
    public static string Summarize(IReadOnlyList<MushafFinding> findings)
    {
        ArgumentNullException.ThrowIfNull(findings);
        return string.Join("; ", findings.GroupBy(f => f.Code, StringComparer.Ordinal).Select(g =>
        {
            int rest = g.Count() - SamplesPerCode;
            return g.Key + ": " + string.Join(", ", g.Take(SamplesPerCode).Select(f => f.Where)) + (rest > 0 ? Inv($", +{rest}") : string.Empty);
        }));
    }

    private static string Inv(FormattableString value) => value.ToString(CultureInfo.InvariantCulture);

    private readonly record struct Word(string Anchor, int Sure, int Ayah);

    private sealed class Run
    {
        private readonly MushafLayoutData _data;
        private readonly MushafLayout _expected;
        private readonly List<MushafFinding> _findings = [];
        private readonly PackPageLineRow[] _lines;
        private readonly List<Word> _words = [];
        private readonly Dictionary<string, int> _wordIndex = new(StringComparer.Ordinal);

        /// <summary>Sure -> ilk kelimesinin sirasi.</summary>
        private readonly SortedDictionary<int, int> _surahStart = [];

        public Run(MushafLayoutData data, MushafLayout expected)
        {
            _data = data;
            _expected = expected;
            _lines = [.. data.Lines.OrderBy(l => l.Page).ThenBy(l => l.Line)];
        }

        public IReadOnlyList<MushafFinding> Findings()
        {
            CheckLayout();
            CheckPages();
            CheckShapes();
            IndexWords();
            CheckWordsAndMarks();
            CheckHeaders();
            CheckBasmalas();
            return _findings;
        }

        private void Add(string code, string where) => _findings.Add(new MushafFinding(code, where));

        private void Expect(string code, string what, int actual, int expected)
        {
            if (actual != expected)
            {
                Add(code, Inv($"{what} {actual}, beklenen {expected}"));
            }
        }

        private static string At(PackPageLineRow line) => Inv($"{line.Page}/{line.Line}");

        private static bool Is(PackPageLineRow line, string kind) => string.Equals(line.Kind, kind, StringComparison.Ordinal);

        private void CheckLayout()
        {
            if (_data.Layouts.Count != 1)
            {
                Add(MushafCodes.LayoutNotSingle, Inv($"{_data.Layouts.Count} satir"));
            }

            PackPageLayoutRow want = _expected.ToRow();
            foreach (PackPageLayoutRow row in _data.Layouts)
            {
                if (!string.Equals(row.Layout, want.Layout, StringComparison.Ordinal) || !string.Equals(row.Source, want.Source, StringComparison.Ordinal))
                {
                    Add(MushafCodes.LayoutIdentity, "page_layout");
                }

                if (!string.Equals(row.SourceCommit, want.SourceCommit, StringComparison.Ordinal))
                {
                    Add(MushafCodes.SourceCommit, "page_layout");
                }

                if (!string.Equals(row.FontSha256, want.FontSha256, StringComparison.Ordinal))
                {
                    Add(MushafCodes.FontDigest, "page_layout");
                }

                // Kalan alanlar: id, wght, HarfBuzz surumu, yon, script, dil, ozellikler, ayirici ve metin kurali.
                if (row with { Layout = want.Layout, Source = want.Source, SourceCommit = want.SourceCommit, FontSha256 = want.FontSha256 } != want)
                {
                    Add(MushafCodes.Profile, "page_layout");
                }
            }

            if (_data.SourceVersion is null)
            {
                Add(MushafCodes.SourceMissing, _expected.Source);
            }
            else if (!string.Equals(_data.SourceVersion, _expected.SourceCommit, StringComparison.Ordinal))
            {
                Add(MushafCodes.SourceCommit, _expected.Source);
            }
        }

        private void CheckPages()
        {
            MushafCounts counts = _expected.Counts;
            ILookup<long, long> pages = _lines.ToLookup(l => l.Page, l => l.Line);
            foreach (IGrouping<long, long> page in pages.Where(p => p.Key < 1 || p.Key > counts.Pages))
            {
                Add(MushafCodes.PageUnknown, Inv($"sayfa {page.Key}"));
            }

            for (int page = 1; page <= counts.Pages; page++)
            {
                long[] numbers = [.. pages[page]];
                Expect(MushafCodes.PageLineCount, Inv($"sayfa {page}:"), numbers.Length, counts.LinesOnPage(page));
                long[] distinct = [.. numbers.Distinct()];
                if (distinct.Length != numbers.Length)
                {
                    Add(MushafCodes.LineDuplicate, Inv($"sayfa {page}"));
                }

                if (distinct.Where((number, i) => number != i + 1).Any())
                {
                    Add(MushafCodes.LineNumbers, Inv($"sayfa {page}"));
                }
            }

            Expect(MushafCodes.LineTotal, "satir", _lines.Length, counts.Lines);
            Expect(MushafCodes.LineTotal, MushafLineKinds.Ayah, _lines.Count(l => Is(l, MushafLineKinds.Ayah)), counts.AyahLines);
            Expect(MushafCodes.LineTotal, MushafLineKinds.SurahHeader, _lines.Count(l => Is(l, MushafLineKinds.SurahHeader)), counts.SurahHeaders);
            Expect(MushafCodes.LineTotal, MushafLineKinds.Basmala, _lines.Count(l => Is(l, MushafLineKinds.Basmala)), counts.BasmalaLines);
        }

        // 32-page-line.sql CHECK ifadelerinin karsiligi; kelime capalarinin varligi CheckWordsAndMarks'tadir.
        private void CheckShapes()
        {
            foreach (PackPageLineRow line in _lines)
            {
                bool valid = line.Centered is 0 or 1
                    && (Is(line, MushafLineKinds.Ayah)
                        ? line.Sure is null && line.WidthMilli > 0
                        : (Is(line, MushafLineKinds.SurahHeader) || Is(line, MushafLineKinds.Basmala))
                            && line is { Sure: >= 1 and <= 114, FirstWord: null, LastWord: null, StartMarkAyah: null, WidthMilli: null });
                if (!valid)
                {
                    Add(MushafCodes.LineShape, At(line));
                }
            }
        }

        private void IndexWords()
        {
            foreach (MushafWord word in _data.Words.OrderBy(w => w.AyahIndex).ThenBy(w => w.Word))
            {
                if (!AnchorRef.TryParse(word.Anchor, out AnchorRef? anchor)
                    || anchor is not { Kind: AnchorKind.Q, Ilk: > 0, Son: 0 }
                    || anchor.Ilk != word.Word
                    || !_wordIndex.TryAdd(word.Anchor, _words.Count))
                {
                    Add(MushafCodes.WordTable, word.Anchor);
                    continue;
                }

                _surahStart.TryAdd(anchor.Sure, _words.Count);
                _words.Add(new Word(word.Anchor, anchor.Sure, anchor.Ayet));
            }

            Expect(MushafCodes.WordTotal, "kelime", _words.Count, _expected.Counts.Words);
        }

        private bool IsAyahEnd(int index) =>
            index == _words.Count - 1 || _words[index].Ayah != _words[index + 1].Ayah || _words[index].Sure != _words[index + 1].Sure;

        private int? Find(PackPageLineRow line, string? anchor, string column)
        {
            if (string.IsNullOrEmpty(anchor))
            {
                Add(MushafCodes.AnchorMissing, At(line) + " " + column);
                return null;
            }

            if (_wordIndex.TryGetValue(anchor, out int index))
            {
                return index;
            }

            Add(MushafCodes.AnchorUnknown, At(line) + " " + anchor);
            return null;
        }

        private void CheckWordsAndMarks()
        {
            bool[] covered = new bool[_words.Count];
            HashSet<string> firsts = new(StringComparer.Ordinal);
            HashSet<string> lasts = new(StringComparer.Ordinal);
            int lineStartMarks = 0;

            // Onceki ayet satirinin son kelimesi; -1: ilk satirdan once, null: onceki satir kusurlu (ayrica bildirildi).
            int? previous = -1;
            foreach (PackPageLineRow line in _lines.Where(l => Is(l, MushafLineKinds.Ayah)))
            {
                int? first = Find(line, line.FirstWord, "first_word");
                int? last = Find(line, line.LastWord, "last_word");
                if ((first is not null && !firsts.Add(line.FirstWord!)) | (last is not null && !lasts.Add(line.LastWord!)))
                {
                    Add(MushafCodes.AnchorDuplicate, At(line));
                }

                if (line.StartMarkAyah is { } mark && previous is { } before)
                {
                    if (before >= 0 && IsAyahEnd(before) && string.Equals(mark, Inv($"q:{_words[before].Sure}:{_words[before].Ayah}"), StringComparison.Ordinal))
                    {
                        lineStartMarks++;
                    }
                    else
                    {
                        Add(MushafCodes.MarkWrongAyah, At(line) + " " + mark);
                    }
                }

                if (first is { } start && previous is { } end && start != end + 1)
                {
                    Add(start <= end ? MushafCodes.WordTwice : MushafCodes.WordSkipped, At(line) + " " + (start <= end ? line.FirstWord : _words[end + 1].Anchor));
                }

                if (first > last)
                {
                    Add(MushafCodes.AnchorOrder, At(line));
                    last = null;
                }
                else if (first is { } from && last is { } to)
                {
                    Array.Fill(covered, true, from, to - from + 1);
                }

                previous = last;
            }

            int missing = covered.Count(c => !c);
            if (missing > 0)
            {
                Add(MushafCodes.WordUncovered, Inv($"{missing} kelime satirlarda yok, ilki {_words[Array.IndexOf(covered, false)].Anchor}"));
            }

            MushafCounts counts = _expected.Counts;
            int marks = Enumerable.Range(0, _words.Count).Count(i => covered[i] && IsAyahEnd(i));
            Expect(MushafCodes.MarkTotal, "isaret", marks, counts.AyahMarks);
            Expect(MushafCodes.MarkLineStart, "satir basinda isaret", lineStartMarks, counts.MarksAtLineStart);
        }

        private void CheckHeaders()
        {
            CheckPerSurah(MushafLineKinds.SurahHeader, _surahStart.Keys, MushafCodes.HeaderMissing, MushafCodes.HeaderExtra);
            for (int i = 0; i < _lines.Length; i++)
            {
                PackPageLineRow line = _lines[i];
                if (!Is(line, MushafLineKinds.SurahHeader) || line.Sure is not { } sure || !_surahStart.TryGetValue((int)sure, out int start))
                {
                    continue;
                }

                int next = i + 1 < _lines.Length && Is(_lines[i + 1], MushafLineKinds.Basmala) && _lines[i + 1].Sure == sure ? i + 2 : i + 1;
                if (next >= _lines.Length || !string.Equals(_lines[next].FirstWord, _words[start].Anchor, StringComparison.Ordinal))
                {
                    Add(MushafCodes.HeaderPlace, Inv($"{At(line)} sure {sure}"));
                }
            }
        }

        private void CheckBasmalas()
        {
            IReadOnlyList<int> without = _expected.Counts.SurahsWithoutBasmalaLine;
            CheckPerSurah(MushafLineKinds.Basmala, _surahStart.Keys.Except(without), MushafCodes.BasmalaMissing, MushafCodes.BasmalaExtra, without);
            for (int i = 0; i < _lines.Length; i++)
            {
                PackPageLineRow line = _lines[i];
                if (!Is(line, MushafLineKinds.Basmala) || line.Sure is not { } sure)
                {
                    continue;
                }

                if (without.Contains((int)sure))
                {
                    Add(MushafCodes.BasmalaForbidden, Inv($"{At(line)} sure {sure}"));
                }
                else if (i == 0 || !Is(_lines[i - 1], MushafLineKinds.SurahHeader) || _lines[i - 1].Sure != sure)
                {
                    Add(MushafCodes.BasmalaPlace, Inv($"{At(line)} sure {sure}"));
                }
            }
        }

        // Her sure icin bu turden tam bir satir. ignored: kendi koduyla bildirilen sureler.
        private void CheckPerSurah(string kind, IEnumerable<int> surahs, string missingCode, string extraCode, IReadOnlyList<int>? ignored = null)
        {
            Dictionary<int, int> found = _lines
                .Where(l => Is(l, kind) && l.Sure is not null)
                .GroupBy(l => (int)l.Sure!.Value)
                .ToDictionary(g => g.Key, g => g.Count());
            HashSet<int> wanted = [.. surahs];
            foreach (int sure in wanted.Where(s => !found.ContainsKey(s)).Order())
            {
                Add(missingCode, Inv($"sure {sure}"));
            }

            foreach ((int sure, int count) in found.OrderBy(p => p.Key))
            {
                if (count > (wanted.Contains(sure) ? 1 : 0) && ignored?.Contains(sure) != true)
                {
                    Add(extraCode, Inv($"sure {sure}"));
                }
            }
        }
    }
}
