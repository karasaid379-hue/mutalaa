using System.Buffers;
using System.Globalization;
using System.Text;
using System.Text.Json;
using MackySoft.Json.Canonicalization;
using Mutalaa.Domain.Anchors;
using Mutalaa.Domain.Links;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Domain.Reviews;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Infrastructure.Packs;

/// <summary>
/// Bir paketin butun satirlarini kapi sonucuna gore toplar (A13.3). Pakete yalniz Domain'in sectigi birimler (GateResult.IncludedUnits),
/// kaynaklar (IncludedSources) ve baglantilar (XrefVerdict.Included) girer; metin aynen aktarilir (Tanzil bayt bayt). Kur'an ayeti etiketi
/// "{sure}:{ayet}"dir (sure adlari onaylanana kadar), hadis birimlerinde HadithLabels, Risale kitaplarinda RisaleLabels, digerlerinde capa metnidir. sure tablosu bos kalir: adlar onayli degildir, ad uydurulmaz.
/// Geri cekilen birim (GateResult.IncludedRedirects) metin paketinde unit_redirect satiridir, metni ve arama satiri yazilmaz (K-47 madde 3); risale-dizin'e girmez.
/// Satir sirasi PackRows'a aittir (capa bayt sirasi); burada siralama yapilmaz.
/// kelime-kok (CarriesLexicon, K-50 madde 9): word_morph = quran_word'un QAC sutunlari (yalniz Dictionary rolundeki kaynaklarin morph_source'u) uzerine
/// kapidan gecen (IncludedLexicals) onayli quran_word_fix; root ve lemma yalniz Dictionary kaynaklarindan (kaynak kapidan girmis olmali: P-12) ve lemma
/// yalniz lang = 'ar' ve onayli; lemma_gloss kapidan gecenler (onayli, ve dev/internal'da aday: status satirda 'aday' kalir) ve yalniz pakete giren lemmalara
/// bagli. Uygulanamayan onayli duzeltme (WordMorphFixes) atlanir; kapi bunu zaten yayin reddi sayar. Turkce lemma (lang = 'tr', K-51 madde 9: yalniz kapidan gecen, approval editor | auto), tr_root_index ve tr_form da kapidan gecen Turkce lemmalara bagli satirlarla yazilir (yalniz kelime-kok).
/// Baglanti satiri tur dahil dagitilir (PackCatalog.PackIdForXref: kok ve lemma kelime-kok'e, benzer_ayet core'a). pack_meta gate_summary (GateSummary) kok, lemma ve benzer_ayet icin xref_gate sonucudur.
/// Risale (A20.4, K-52): risale-{kitap} (PackDefinition.Book) yalniz kendi capa onekli birimlerini unit olarak alir (etiket RisaleLabels; arama satiri, baglanti
/// ve sayfa eslemesi yoktur) ve dil ile yonu pack_meta'ya tasir. risale-dizin (IndexesBooks) unit yerine, kapidan giren her kitap paketinin birimleri icin
/// unit_ref ve icerigi olmayan arama satirlari yazar (Osmanli ve Arapca kitaplarda yalniz ar_norm), bir ucu Risale olan baglantilari alir ve baski sayfa
/// satirlarini yalniz iki ucu da kapsamdaki birimler icin yazar (K-47 ile ayni sarkan uc kurali; volume kitabin cildiyle ayni olmalidir). risale-dizin ayrica lugat
/// tablosunu tasir (A20.6, K-52 madde 9 ve 10): Glossary kaynaklarinin kapidan giren (IncludedLexicals "lugat_madde:{source_id}:{anlam_no}:{basliksoz}") maddeleri (K-52 madde 14: ayni basliksoz farkli kaynaktan ve/veya farkli anlam_no ile gelebilir;
/// tanimsiz aday, ayni normalize basliksozde tanimli madde varsa pakete yazilmaz); onayli her
/// derlemeye, aday yalniz dev ve internal'a (status 'aday'), red hicbirine girmez; test- onekli kaynak public'e girmez (kaynak karari, P-12). kaynaklar (siklik, kitaplar,
/// sozluk isabeti) ve anlam basvurusu pakete yazilmaz.
/// </summary>
public static class PackAssembler
{
    private const string ApprovedLabel = "onayli";
    private const string ArabicLang = "ar";
    private const string TurkishLang = "tr";

    /// <exception cref="PackAssemblyException">Paket kapidan girmediyse ya da girdi tutarsizsa.</exception>
    public static PackContent Assemble(
        PackDefinition pack,
        BuildFlavor flavor,
        EditorialSnapshot snapshot,
        GateResult gate,
        PackCatalog catalog)
    {
        ArgumentNullException.ThrowIfNull(pack);
        ArgumentNullException.ThrowIfNull(snapshot);
        ArgumentNullException.ThrowIfNull(gate);
        ArgumentNullException.ThrowIfNull(catalog);

        if (!gate.IncludedPacks.Contains(pack.PackId))
        {
            throw new PackAssemblyException($"Paket kapidan girmedi: {pack.PackId}");
        }

        Dictionary<string, SourceRow> sourceRows = new(StringComparer.Ordinal);
        foreach (SourceRow row in snapshot.Sources)
        {
            sourceRows[row.Slug] = row;
        }

        HashSet<string> contentSlugs = new(StringComparer.Ordinal);
        HashSet<string> dictionarySlugs = new(StringComparer.Ordinal);
        HashSet<string> glossarySlugs = new(StringComparer.Ordinal);
        Dictionary<string, string> layouts = new(StringComparer.Ordinal);
        foreach (PackSourceBinding binding in pack.Sources)
        {
            if (!gate.IncludedSources.Contains(binding.Slug) || !sourceRows.ContainsKey(binding.Slug))
            {
                continue;
            }

            if (binding.Role == PackSourceRole.Content)
            {
                contentSlugs.Add(binding.Slug);
                if (binding.AlsoGlossary)
                {
                    glossarySlugs.Add(binding.Slug);
                }

                if (binding.PageMapLayout is { } contentLayout)
                {
                    // Icerik kaynagi kendi sayfa eslemesini de tasir (risale-dizin'de fikstur kaynagi).
                    layouts[binding.Slug] = contentLayout;
                }
            }
            else if (binding.Role == PackSourceRole.Dictionary)
            {
                dictionarySlugs.Add(binding.Slug);
            }
            else if (binding.Role == PackSourceRole.Glossary)
            {
                glossarySlugs.Add(binding.Slug);
            }
            else if (binding.Role == PackSourceRole.Structure)
            {
                layouts[binding.Slug] = binding.PageMapLayout
                    ?? throw new PackAssemblyException($"Yapi kaynaginin page_map duzeni yok: {binding.Slug}");
            }
        }

        RisaleBook? book = pack.Book;
        List<PackUnitRow> units = [];
        List<PackUnitSearchRow> search = [];
        List<PackUnitRedirectRow> redirects = [];
        List<PackUnitRefRow> unitRefs = [];
        HashSet<string> sourcesWithRows = new(StringComparer.Ordinal);
        foreach (UnitRow unit in snapshot.Units)
        {
            bool redirected = gate.IncludedRedirects.Contains(unit.Anchor);
            if (!contentSlugs.Contains(unit.SourceId) || (!redirected && !gate.IncludedUnits.Contains(unit.Anchor)))
            {
                continue;
            }

            if (pack.IndexesBooks)
            {
                if (redirected)
                {
                    // Yonlendirme kitap paketindedir; dizin yalniz aranabilir birimleri tasir.
                    continue;
                }

                // Dizin: birim kitap paketine aittir ve o paket kapidan girmistir; kaynak o kitabin icerik kaynagi olmalidir (rn:test-ornek yalniz fikstur kaynagindan).
                if (!catalog.TryGetByAnchorPrefix(GatePack.PrefixOf(unit.Anchor), out PackDefinition? bookPack)
                    || bookPack.Book is not { } indexed
                    || !gate.IncludedPacks.Contains(bookPack.PackId)
                    || !bookPack.ContentSources.Any(b => string.Equals(b.Slug, unit.SourceId, StringComparison.Ordinal)))
                {
                    continue;
                }

                unitRefs.Add(new PackUnitRefRow(unit.Anchor, bookPack.PackId, unit.Ord, RisaleLabels.Build(indexed, unit)));
                search.Add(IndexSearchRow(indexed, unit));
                sourcesWithRows.Add(unit.SourceId);
                continue;
            }

            if (pack.AnchorPrefix is { } prefix && !string.Equals(GatePack.PrefixOf(unit.Anchor), prefix, StringComparison.Ordinal))
            {
                continue;
            }

            if (redirected)
            {
                redirects.Add(new PackUnitRedirectRow(
                    unit.Anchor,
                    SuccessorsOf(unit) ?? throw new PackAssemblyException($"Geri cekilen birimin yonlendirmesi yok: {unit.Anchor}")));
                sourcesWithRows.Add(unit.SourceId);
                continue;
            }

            units.Add(ToPackUnit(unit, book));
            if (book is null)
            {
                // Kitap paketi arama tablosu tasimaz; arama risale-dizin'dedir (K-44 madde 3).
                search.Add(new PackUnitSearchRow(unit.Anchor, unit.TrWide, unit.TrStem, unit.ArNorm));
            }

            sourcesWithRows.Add(unit.SourceId);
        }

        List<PackQuranWordRow> words = [];
        List<PackPageLineRow> pageLines = AssemblePageLines(pack, snapshot, gate);
        List<PackQuranMarkerRow> markers = [];
        List<PackPageMapRow> pages = [];
        if (pack.CarriesQuranStructure)
        {
            foreach (QuranWordRow word in snapshot.QuranWords)
            {
                if (IsPackedWord(word, contentSlugs, gate))
                {
                    words.Add(new PackQuranWordRow(word.Anchor, word.AyahIndex, word.Word, word.TextUthmani, word.Norm, word.CharStart, word.CharEnd));
                    sourcesWithRows.Add(word.SourceId);
                }
            }

            foreach (QuranMarkerRow marker in snapshot.QuranMarkers)
            {
                if (layouts.ContainsKey(marker.SourceId))
                {
                    markers.Add(new PackQuranMarkerRow(marker.Kind, marker.No, marker.Anchor, marker.SecdeTuru));
                    sourcesWithRows.Add(marker.SourceId);
                }
            }

            foreach (PageMapRow page in snapshot.PageMaps)
            {
                if (layouts.TryGetValue(page.SourceId, out string? layout))
                {
                    pages.Add(new PackPageMapRow(layout, page.Volume, page.Page, page.Line, page.StartAnchor, page.StartOffset, page.EndAnchor, page.EndOffset));
                    sourcesWithRows.Add(page.SourceId);
                }
            }
        }

        if (pageLines.Count > 0)
        {
            sourcesWithRows.Add(pack.Mushaf!.Source);
        }

        if (pack.IndexesBooks)
        {
            AddBookPages(pack, snapshot, gate, catalog, layouts, pages, sourcesWithRows);
        }

        HashSet<string> boundSlugs = new(
            pack.Sources.Where(b => gate.IncludedSources.Contains(b.Slug) && sourceRows.ContainsKey(b.Slug)).Select(b => b.Slug),
            StringComparer.Ordinal);
        Lexicon lexicon = pack.CarriesLexicon ? AssembleLexicon(snapshot, gate, dictionarySlugs, boundSlugs) : Lexicon.Empty;
        sourcesWithRows.UnionWith(lexicon.SourcesWithRows);
        if (lexicon.GlossRows > 0)
        {
            // Hazir anlam kaynagi (atif rolu, Required: false): anlam satiri varsa kunye ve atif satiri listelenir (P-01, P-11).
            foreach (PackSourceBinding binding in pack.Sources.Where(b => b.Role == PackSourceRole.Attribution && !b.Required && string.Equals(b.Slug, PackCatalog.GlossSourceSlug, StringComparison.Ordinal)))
            {
                sourcesWithRows.Add(binding.Slug);
            }
        }

        List<PackLugatRow> lugat = pack.IndexesBooks ? AssembleLugat(snapshot, gate, glossarySlugs, sourcesWithRows) : [];

        List<PackXrefRow> xrefs = [];
        HashSet<string> xrefSources = new(StringComparer.Ordinal);
        foreach (XrefRow xref in snapshot.Xrefs)
        {
            if (!gate.XrefVerdicts.TryGetValue(xref.Id, out XrefVerdict verdict) || !verdict.Included)
            {
                continue;
            }

            if (!XrefTypeLabels.TryParseLabel(xref.Type, out XrefType xrefType)
                || !string.Equals(catalog.PackIdForXref(xrefType, xref.SrcAnchor, xref.DstAnchor), pack.PackId, StringComparison.Ordinal))
            {
                continue;
            }

            if (xref.EvidenceSourceId is { } evidenceSource)
            {
                // P-01: veri kaynagi derlemede girmediyse satir yazilmaz (kapi karari da ayni; burada ikinci savunma).
                if (!gate.IncludedSources.Contains(evidenceSource))
                {
                    continue;
                }

                xrefSources.Add(evidenceSource);
            }

            xrefs.Add(new PackXrefRow(
                xref.Id.ToString("D", CultureInfo.InvariantCulture),
                xref.SrcAnchor,
                xref.SrcLo,
                xref.SrcHi,
                xref.DstAnchor,
                xref.DstLo,
                xref.DstHi,
                xref.Type,
                PackRows.FromSingle(xref.Score),
                PackRows.FromSingle(xref.Confidence),
                verdict.Approved ? 1 : 0,
                verdict.Folded ? 1 : 0,
                xref.Evidence,
                xref.DataVersion));
        }

        if (pack.IndexesBooks && xrefs.Count > 0)
        {
            // Risale baglantilari ayri dizin kaynaginin kaydiyla listelenir (P-01, P-11; Icerik paketleri 7).
            sourcesWithRows.Add(PackCatalog.RisaleLinkSlug);
        }

        // Baglanti satirinin veri kaynagi (evidence.source_id) pakete atif rolunde bagliysa (core'da qursim) kunye ve atif satiri listelenir (P-01, P-11).
        foreach (PackSourceBinding binding in pack.Sources.Where(b => b.Role == PackSourceRole.Attribution && !b.Required && xrefSources.Contains(b.Slug)))
        {
            sourcesWithRows.Add(binding.Slug);
        }

        List<PackSourceRow> packSources = [];
        List<PackAttributionRow> attributions = [];
        foreach (PackSourceBinding binding in pack.Sources)
        {
            if (!gate.IncludedSources.Contains(binding.Slug) || !sourceRows.TryGetValue(binding.Slug, out SourceRow? source))
            {
                continue;
            }

            // Zorunlu kaynak her zaman, istege bagli kaynak yalniz pakete satir verdiyse listelenir. Atif kaynaklari (simple-clean) zorunludur.
            if (!binding.Required && !sourcesWithRows.Contains(binding.Slug))
            {
                continue;
            }

            packSources.Add(new PackSourceRow(source.Slug));
            attributions.Add(new PackAttributionRow(
                source.Slug,
                source.Baslik,
                source.Surum,
                source.AtifUrl ?? source.KaynakUrl,
                source.AtifMetni,
                source.NoticeText));
        }

        return new PackContent
        {
            PackId = pack.PackId,
            Flavor = flavor,
            SchemaVersion = pack.SchemaVersion,
            PackSources = packSources,
            Attributions = attributions,
            Units = units,
            UnitRedirects = redirects,
            UnitRefs = unitRefs,
            UnitSearch = search,
            Xrefs = xrefs,
            QuranWords = words,
            QuranMarkers = markers,
            PageMaps = pages,
            PageLines = pageLines,
            PageLayouts = pageLines.Count > 0 ? [pack.Mushaf!.ToRow()] : [],
            Mushaf = pack.Mushaf ?? MushafLayout.Default,
            Sures = [],
            TrRootIndex = lexicon.TrRootIndex,
            WordMorph = lexicon.WordMorph,
            Roots = lexicon.Roots,
            Lemmas = lexicon.Lemmas,
            LemmaGlosses = lexicon.LemmaGlosses,
            TrForms = lexicon.TrForms,
            Lugat = lugat,
            WordFixCount = pack.CarriesLexicon ? lexicon.AppliedFixes : null,
            Language = book?.Language,
            Direction = book?.Direction,
            GateSummary = GateSummaryFor(pack, snapshot),
        };
    }

    /// <summary>
    /// Mushaf A denetiminin girdisi, paket birlestirilmeden (onizleme: <c>SkipAssembly</c>). Satirlar ve kelimeler <see cref="Assemble"/> ile ayni kuralla
    /// secilir; onizleme raporu bu yuzden gercek derlemeyle aynidir.
    /// </summary>
    internal static MushafLayoutData AssembleMushaf(PackDefinition pack, EditorialSnapshot snapshot, GateResult gate)
    {
        List<PackPageLineRow> lines = AssemblePageLines(pack, snapshot, gate);
        if (lines.Count == 0)
        {
            return MushafLayoutData.Empty;
        }

        HashSet<string> contentSlugs = new(pack.ContentSources.Select(b => b.Slug).Where(gate.IncludedSources.Contains), StringComparer.Ordinal);
        return new MushafLayoutData(
            lines,
            [pack.Mushaf!.ToRow()],
            [.. snapshot.QuranWords.Where(w => IsPackedWord(w, contentSlugs, gate)).Select(w => new MushafWord(w.Anchor, w.AyahIndex, w.Word))],
            snapshot.Sources.FirstOrDefault(s => string.Equals(s.Slug, pack.Mushaf.Source, StringComparison.Ordinal))?.Surum);
    }

    // Kaynagin page_map satirlari -> page_line. Donusum satiri atlamaz ve duzeltmez: bozuk satiri MushafLayoutCheck adiyla bildirir.
    private static List<PackPageLineRow> AssemblePageLines(PackDefinition pack, EditorialSnapshot snapshot, GateResult gate)
    {
        if (pack.Mushaf is not { } layout
            || !gate.IncludedSources.Contains(layout.Source)
            || !pack.Sources.Any(b => b.Role == PackSourceRole.MushafLines && string.Equals(b.Slug, layout.Source, StringComparison.Ordinal)))
        {
            return [];
        }

        List<PackPageLineRow> lines = [];
        foreach (PageMapRow row in snapshot.PageMaps)
        {
            if (!string.Equals(row.SourceId, layout.Source, StringComparison.Ordinal))
            {
                continue;
            }

            bool ayah = string.Equals(row.LineType, MushafLineKinds.Ayah, StringComparison.Ordinal);
            lines.Add(new PackPageLineRow(
                row.Page,
                row.Line ?? 0,
                row.LineType ?? string.Empty,
                !ayah && AnchorRef.TryParse(row.StartAnchor, out AnchorRef? anchor) && anchor.Kind == AnchorKind.Q ? anchor.Sure : null,
                ayah ? row.StartAnchor : null,
                ayah ? row.EndAnchor : null,
                row.StartMarkAyah,
                row.Centered ? 1 : 0,
                row.WidthMilli));
        }

        return lines;
    }

    private static bool IsPackedWord(QuranWordRow word, HashSet<string> contentSlugs, GateResult gate) =>
        contentSlugs.Contains(word.SourceId) && gate.IncludedUnits.Contains(AyahAnchorOfWord(word.Anchor));

    /// <summary>
    /// risale-dizin lugat tablosu (K-52 madde 9, 10 ve 14). Satir yalniz kaynagi kapidan girmisse (P-01, P-12) ve madde P-09'dan gecmisse (IncludedLexicals) alinir; satir sirasi
    /// PackRows'a aittir. Anahtar (basliksoz, kaynak, anlam_no): ayni basliksoz farkli kaynaktan ve/veya farkli anlam_no ile gelebilir; ayni anahtar iki kez gelirse girdi tutarsizdir.
    /// Onayli maddenin tanimi dolu olmalidir (veritabani CHECK'i); bos ise girdi tutarsizdir. Tanimsiz (tanim_tr bos) aday, ayni normalize basliksozde (basliksoz_norm)
    /// tanimli bir madde de pakete giriyorsa yazilmaz (gurultuyu onler; tanimsiz basliksoz tek basina dev ve internal'da gorunur). Kaynak lugat satiri verdiyse kunye ve
    /// atif satiri listelenir (P-01, P-11); yazilmayan satirin kaynagi bu yuzden listelenmez.
    /// </summary>
    private static List<PackLugatRow> AssembleLugat(
        EditorialSnapshot snapshot,
        GateResult gate,
        HashSet<string> glossarySlugs,
        HashSet<string> sourcesWithRows)
    {
        List<LugatMaddeRow> admitted = [];
        HashSet<(string Basliksoz, string Kaynak, int AnlamNo)> keys = [];
        foreach (LugatMaddeRow madde in snapshot.LugatMaddeler)
        {
            if (!glossarySlugs.Contains(madde.SourceId)
                || !gate.IncludedLexicals.Contains("lugat_madde:" + ReviewTargets.LugatKey(madde.SourceId, madde.AnlamNo, madde.Basliksoz)))
            {
                continue;
            }

            if (string.Equals(madde.Status, ApprovedLabel, StringComparison.Ordinal) && string.IsNullOrWhiteSpace(madde.TanimTr))
            {
                throw new PackAssemblyException($"Onayli lugat maddesinin tanimi bos ({madde.SourceId}, anlam {madde.AnlamNo.ToString(CultureInfo.InvariantCulture)}): {madde.Basliksoz}");
            }

            if (!keys.Add((madde.Basliksoz, madde.SourceId, madde.AnlamNo)))
            {
                throw new PackAssemblyException($"Lugat maddesi ayni anahtarla iki kez gelir ({madde.SourceId}, anlam {madde.AnlamNo.ToString(CultureInfo.InvariantCulture)}): {madde.Basliksoz}");
            }

            admitted.Add(madde);
        }

        HashSet<string> defined = new(
            admitted.Where(m => !string.IsNullOrWhiteSpace(m.TanimTr)).Select(m => m.BasliksozNorm),
            StringComparer.Ordinal);

        List<PackLugatRow> rows = [];
        foreach (LugatMaddeRow madde in admitted)
        {
            if (string.IsNullOrWhiteSpace(madde.TanimTr) && defined.Contains(madde.BasliksozNorm))
            {
                continue;
            }

            rows.Add(new PackLugatRow(
                madde.Basliksoz,
                madde.BasliksozNorm,
                madde.OsmanlicaYazim,
                madde.KokenDil,
                madde.TanimTr,
                madde.AnlamNo,
                madde.SourceId,
                madde.Duzey,
                madde.Status,
                madde.Origin,
                madde.Version,
                madde.ContentHash));
            sourcesWithRows.Add(madde.SourceId);
        }

        return rows;
    }

    /// <summary>
    /// Dizin arama satiri: Turkce kitapta tr_wide, tr_stem ve ar_norm; Osmanlica ve Arapca kitapta yalniz ar_norm (tr_* NULL; K-52 madde 4). Birimde bulunmayan
    /// sutun NULL kalir; sutunlar yazilirken yeniden hesaplanmaz.
    /// </summary>
    private static PackUnitSearchRow IndexSearchRow(RisaleBook book, UnitRow unit) =>
        string.Equals(book.Language, TurkishLang, StringComparison.Ordinal)
            ? new PackUnitSearchRow(unit.Anchor, unit.TrWide, unit.TrStem, unit.ArNorm)
            : new PackUnitSearchRow(unit.Anchor, null, null, unit.ArNorm);

    // risale-dizin page_map: Structure kaynaginin satiri, iki ucu da bu derlemenin kapsamindaki birimler (aksi halde sarkan sayfa satiri olurdu).
    private static void AddBookPages(
        PackDefinition pack,
        EditorialSnapshot snapshot,
        GateResult gate,
        PackCatalog catalog,
        Dictionary<string, string> layouts,
        List<PackPageMapRow> pages,
        HashSet<string> sourcesWithRows)
    {
        foreach (PageMapRow page in snapshot.PageMaps)
        {
            if (!layouts.TryGetValue(page.SourceId, out string? layout)
                || !gate.IncludedUnits.Contains(page.StartAnchor)
                || !gate.IncludedUnits.Contains(page.EndAnchor))
            {
                continue;
            }

            if (catalog.TryGetByAnchorPrefix(GatePack.PrefixOf(page.StartAnchor), out PackDefinition? bookPack)
                && bookPack.Book?.Volume is { } volume
                && page.Volume != volume)
            {
                throw new PackAssemblyException(
                    $"page_map cildi kitabin cildiyle uyusmuyor ({pack.PackId}): {page.StartAnchor} sayfa {page.Page.ToString(CultureInfo.InvariantCulture)}");
            }

            pages.Add(new PackPageMapRow(layout, page.Volume, page.Page, page.Line, page.StartAnchor, page.StartOffset, page.EndAnchor, page.EndOffset));
            sourcesWithRows.Add(page.SourceId);
        }
    }

    private sealed record Lexicon(
        IReadOnlyList<PackWordMorphRow> WordMorph,
        IReadOnlyList<PackRootRow> Roots,
        IReadOnlyList<PackLemmaRow> Lemmas,
        IReadOnlyList<PackLemmaGlossRow> LemmaGlosses,
        IReadOnlyList<PackTrRootIndexRow> TrRootIndex,
        IReadOnlyList<PackTrFormRow> TrForms,
        int AppliedFixes,
        ISet<string> SourcesWithRows)
    {
        public static Lexicon Empty { get; } = new([], [], [], [], [], [], 0, new HashSet<string>(StringComparer.Ordinal));

        public int GlossRows => LemmaGlosses.Count;
    }

    private static Lexicon AssembleLexicon(EditorialSnapshot snapshot, GateResult gate, HashSet<string> dictionarySlugs, HashSet<string> boundSlugs)
    {
        HashSet<string> withRows = new(StringComparer.Ordinal);

        List<PackRootRow> roots = [];
        HashSet<int> rootIds = [];
        foreach (RootRow root in snapshot.Roots)
        {
            if (dictionarySlugs.Contains(root.SourceId))
            {
                roots.Add(new PackRootRow(root.Id, root.Letters, root.Occurrences, root.AyahCount, root.IdfQ is { } idf ? PackRows.FromSingle(idf) : null, root.KokAnlami));
                rootIds.Add(root.Id);
                withRows.Add(root.SourceId);
            }
        }

        List<PackLemmaRow> lemmas = [];
        HashSet<int> lemmaIds = [];
        foreach (LemmaRow lemma in snapshot.Lemmas)
        {
            if (dictionarySlugs.Contains(lemma.SourceId) && string.Equals(lemma.Status, ApprovedLabel, StringComparison.Ordinal))
            {
                lemmas.Add(new PackLemmaRow(
                    lemma.Id,
                    ArabicLang,
                    lemma.Text,
                    lemma.TextClean,
                    lemma.RootId,
                    lemma.Occurrences,
                    lemma.ArLemmaId,
                    lemma.EtymologicalOnly ? 1 : 0,
                    LemmaApprovals.Qac));
                lemmaIds.Add(lemma.Id);
                withRows.Add(lemma.SourceId);
            }
        }

        // Turkce lemmalar (K-51 madde 9): yalniz kapidan gecenler ve kaynagi pakete bagli olanlar; approval onay yoludur (editor | auto).
        // Pakete freq (kulturel siklik) occurrences sutununa yazilir: Icerik paketleri 3.3 lemma tablosunda origin, status ve freq sutunu yoktur.
        HashSet<int> trLemmaIds = [];
        foreach (TrLemmaRow lemma in snapshot.TrLemmas)
        {
            if (!boundSlugs.Contains(lemma.SourceId)
                || !gate.IncludedLexicals.Contains(LexicalKind.TrLemma.ToLabel() + ":" + lemma.Id.ToString(CultureInfo.InvariantCulture)))
            {
                continue;
            }

            lemmas.Add(new PackLemmaRow(
                lemma.Id,
                TurkishLang,
                lemma.Text,
                lemma.TextClean,
                lemma.RootId,
                lemma.Freq ?? lemma.Occurrences,
                lemma.ArLemmaId,
                lemma.EtymologicalOnly ? 1 : 0,
                string.Equals(lemma.OnayYolu, GateReasons.OnayYoluOtomatik, StringComparison.Ordinal) ? LemmaApprovals.Auto : LemmaApprovals.Editor));
            trLemmaIds.Add(lemma.Id);
            withRows.Add(lemma.SourceId);
        }

        List<PackTrRootIndexRow> trRootIndex = [];
        foreach (TrRootIndexRow row in snapshot.TrRootIndex)
        {
            string key = row.Anchor + "|" + row.SpanStart.ToString(CultureInfo.InvariantCulture);
            if (trLemmaIds.Contains(row.TrLemmaId) && gate.IncludedLexicals.Contains(LexicalKind.TrRootIndex.ToLabel() + ":" + key))
            {
                trRootIndex.Add(new PackTrRootIndexRow(row.Anchor, row.SpanStart, row.SpanEnd, row.RootId, row.TrLemmaId, row.EtymologicalOnly ? 1 : 0));
            }
        }

        List<PackTrFormRow> trForms = [];
        foreach (TrFormRow row in snapshot.TrForms)
        {
            string key = row.KeyNarrow + "|" + row.TrLemmaId.ToString(CultureInfo.InvariantCulture);
            if (trLemmaIds.Contains(row.TrLemmaId) && gate.IncludedLexicals.Contains(LexicalKind.TrForm.ToLabel() + ":" + key))
            {
                trForms.Add(new PackTrFormRow(row.KeyWide, row.KeyNarrow, row.TrLemmaId, row.Freq));
            }
        }

        // Ayeti bu derlemenin kapsamina girmeyen kelime (birim biliniyor ve girmedi) word_morph'a yazilmaz.
        HashSet<string> knownAyahs = new(snapshot.Units.Select(u => u.Anchor), StringComparer.Ordinal);
        Dictionary<string, MorphState> morph = new(StringComparer.Ordinal);
        foreach (QuranWordRow word in snapshot.QuranWords)
        {
            if (word.MorphSource is null || !dictionarySlugs.Contains(word.MorphSource))
            {
                continue;
            }

            string ayah = AyahAnchorOfWord(word.Anchor);
            if (knownAyahs.Contains(ayah) && !gate.IncludedUnits.Contains(ayah))
            {
                continue;
            }

            // Taban features jsonb'dir (gecerli JSON); kanonikleme basarisizsa (temsil edilemeyen sayi) ham metin kalir, birlestirici cokmez.
            string? features = word.Features is null ? null : WordMorphFixes.CanonicalJsonOrRaw(word.Features);

            morph[word.Anchor] = new MorphState(word.RootId, word.LemmaId, word.Pos, features);
            withRows.Add(word.MorphSource);
        }

        int applied = 0;
        foreach (QuranWordFixRow fix in snapshot.WordFixes.OrderBy(f => f.Anchor, Utf8Order.Instance).ThenBy(f => f.Field, Utf8Order.Instance))
        {
            if (!gate.IncludedLexicals.Contains("quran_word_fix:" + fix.Id.ToString("D", CultureInfo.InvariantCulture)))
            {
                continue;
            }

            bool hasWord = morph.TryGetValue(fix.Anchor, out MorphState? state);
            string? defect = WordMorphFixes.Check(fix.Field, fix.NewValue, hasWord, rootIds.Contains, lemmaIds.Contains, out WordFixValue value);
            if (defect is not null || state is null)
            {
                continue;
            }

            morph[fix.Anchor] = fix.Field switch
            {
                WordMorphFixes.RootId => state with { RootId = value.Id },
                WordMorphFixes.LemmaId => state with { LemmaId = value.Id },
                WordMorphFixes.Pos => state with { Pos = value.Text },
                _ => state with { Features = value.Text },
            };
            applied++;
        }

        List<PackWordMorphRow> wordMorph = [.. morph.Select(p => new PackWordMorphRow(p.Key, p.Value.RootId, p.Value.LemmaId, p.Value.Pos, p.Value.Features))];

        List<PackLemmaGlossRow> glosses = [];
        foreach (LemmaGlossRow gloss in snapshot.LemmaGlosses)
        {
            if (gate.IncludedLexicals.Contains("lemma_gloss:" + gloss.LemmaId.ToString(CultureInfo.InvariantCulture)) && lemmaIds.Contains(gloss.LemmaId))
            {
                glosses.Add(new PackLemmaGlossRow(
                    gloss.LemmaId,
                    gloss.AnlamKisa,
                    WordMorphFixes.CanonicalJsonOrRaw(gloss.KuranAnlamlari),
                    gloss.TurkceEsKelime,
                    gloss.YalnizcaEtimolojik ? 1 : 0,
                    gloss.Status,
                    gloss.Origin));
            }
        }

        return new Lexicon(wordMorph, roots, lemmas, glosses, trRootIndex, trForms, applied, withRows);
    }

    // pack_meta gate_summary (K-51 madde 5 ve 11): kelime-kok icin kok/xref, kok/tr_lemma ve lemma, core icin benzer_ayet/sozluksel ve benzer_ayet/alim;
    // yalniz altin ya da silver olcumu olan kapilar. Anahtar: tur ya da "tur/alt_tur" (GateKey.Label). Baska paketlerde null (anahtar yok).
    private static string? GateSummaryFor(PackDefinition pack, EditorialSnapshot snapshot)
    {
        XrefType[] types = pack.CarriesLexicon
            ? [XrefType.Kok, XrefType.Lemma]
            : pack.CarriesQuranStructure ? [XrefType.BenzerAyet] : [];
        if (types.Length == 0)
        {
            return null;
        }

        GateKey[] keys = [.. XrefGateRules.AllKeys.Where(k => types.Contains(k.Type))];

        List<GateMeasurement> measurements = [];
        foreach (XrefGateRow row in snapshot.XrefGates)
        {
            if (XrefTypeLabels.TryParseLabel(row.Tur, out XrefType type))
            {
                measurements.Add(new GateMeasurement(type, row.SetSinifi, row.Sonuc, row.AltTur));
            }
        }

        ArrayBufferWriter<byte> buffer = new(128);
        using (Utf8JsonWriter writer = new(buffer))
        {
            writer.WriteStartObject();
            foreach (GateKey key in keys)
            {
                XrefTypeGate gate = XrefGateRules.Resolve(measurements, key);
                if (gate.Status == XrefGateStatus.NotMeasured)
                {
                    continue;
                }

                writer.WriteStartObject(key.Label);
                writer.WriteString("set_sinifi", gate.SetClass);
                writer.WriteString("sonuc", gate.Result);
                writer.WriteEndObject();
            }

            writer.WriteEndObject();
        }

        // RFC 8785: anahtarlar kod noktasi sirasinda, bosluksuz (K-45).
        return Encoding.UTF8.GetString(Rfc8785JsonCanonicalizer.Canonicalize(buffer.WrittenSpan));
    }

    private sealed record MorphState(int? RootId, int? LemmaId, string? Pos, string? Features);

    /// <summary>Kur'an ayeti icin "{sure}:{ayet}", digerleri icin capa metni.</summary>
    public static string LabelOf(string kind, string anchor)
    {
        if (string.Equals(kind, "ayet", StringComparison.Ordinal)
            && AnchorRef.TryParse(anchor, out AnchorRef? parsed)
            && parsed.Kind == AnchorKind.Q
            && parsed.Ilk == 0)
        {
            return string.Create(CultureInfo.InvariantCulture, $"{parsed.Sure}:{parsed.Ayet}");
        }

        return anchor;
    }

    private static PackUnitRow ToPackUnit(UnitRow unit, RisaleBook? book) => new(
        unit.Anchor,
        unit.Kind,
        unit.Role,
        unit.ParentPath,
        unit.Ord,
        unit.AyahLo,
        unit.AyahLo is null || unit.AyahHi is null ? null : unit.AyahHi - 1,
        LabelFor(unit, book),
        unit.Metin,
        unit.Marks,
        unit.SentencesJson,
        unit.Attrs,
        unit.ContentHash,
        unit.Status,
        string.Equals(unit.MetinDurumu, ApprovedLabel, StringComparison.Ordinal) ? 1 : 0,
        SuccessorsOf(unit));

    // jsonb 'null' SQL NULL ile ayni anlamdadir; pakete NULL yazilir. Dolu deger aynen tasinir.
    private static string? SuccessorsOf(UnitRow unit) =>
        GateSuccessors.TryParse(unit.Successors, out IReadOnlyList<GateSuccessor>? successors)
            ? successors is null ? null : unit.Successors
            : throw new PackAssemblyException($"Birimin successors degeri okunamadi: {unit.Anchor}");

    // Risale kitabi ve hadis birimi okunur etiket alir; digerleri LabelOf kuralinda kalir.
    private static string LabelFor(UnitRow unit, RisaleBook? book)
    {
        if (book is not null)
        {
            return RisaleLabels.Build(book, unit);
        }

        return unit.Kind is "hadis" or "hadis_ceviri" ? HadithLabels.Build(unit) : LabelOf(unit.Kind, unit.Anchor);
    }

    // quran_word capasi q:{sure}:{ayet}:{kelime}; ayet birimi son iki nokta ust uste isaretine kadardir.
    private static string AyahAnchorOfWord(string wordAnchor)
    {
        int cut = wordAnchor.LastIndexOf(':');
        return cut < 0 ? wordAnchor : wordAnchor[..cut];
    }
}
