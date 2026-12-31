using Mutalaa.Domain.Releases;

namespace Mutalaa.Infrastructure.Packs;

// Paket satir kayitlari (Icerik paketleri 3). Sutun adlari ve sirasi PackTables'tadir. Tam sayilar long (SQLite INTEGER), gercek sayilar double (REAL).
// unit tablosunda rowid yoktur (yazici capa sirasina gore 1..n verir); unit_search satiri capa ile anahtarlanir.

public sealed record PackSourceRow(string SourceId);

/// <summary>attribution satiri: baslik -> Title, surum -> Version, atif_url ?? kaynak_url -> SourceUrl, atif_metni -> RequiredCredit, notice_text aynen.</summary>
public sealed record PackAttributionRow(string SourceId, string Title, string? Version, string? SourceUrl, string RequiredCredit, string? NoticeText);

/// <summary>unit satiri. Text editoryal metin'dir, AYNEN (Tanzil bayt bayt). AyahLast pakette kapali aralik sinirdir (editoryal hi - 1).</summary>
public sealed record PackUnitRow(
    string Anchor,
    string Kind,
    string Role,
    string? ParentPath,
    long Ord,
    long? AyahFirst,
    long? AyahLast,
    string Label,
    string Text,
    string? Marks,
    string? Sentences,
    string? Attrs,
    string ContentHash,
    string Status,
    long Approved,
    string? Successors);

/// <summary>unit_redirect satiri (metin paketleri; K-47 madde 3): geri cekilen birimin capasi ve yonlendirme dizisi (JSON). Metni pakete girmez.</summary>
public sealed record PackUnitRedirectRow(string Anchor, string Successors);

/// <summary>unit_ref satiri (yalniz risale-dizin): birimin kitap paketi (pack_id), kitap icindeki okuma sirasi ve okunabilir etiket. rowid yaziciya aittir (icerigi olmayan FTS satir kimligi).</summary>
public sealed record PackUnitRefRow(string Anchor, string PackId, long Ord, string Label);

public sealed record PackUnitSearchRow(string Anchor, string? TrWide, string? TrStem, string? ArNorm);

/// <summary>xref_idx satiri. Start/End editoryal yari acik aralik sinirlari aynen (src_start = lower, src_end = upper).</summary>
public sealed record PackXrefRow(
    string Id,
    string SrcAnchor,
    long? SrcStart,
    long? SrcEnd,
    string DstAnchor,
    long? DstStart,
    long? DstEnd,
    string Type,
    double Score,
    double Confidence,
    long Approved,
    long Folded,
    string Evidence,
    string DataVersion);

public sealed record PackQuranWordRow(string Anchor, long AyahIndex, long Word, string TextUthmani, string Norm, long CharStart, long CharEnd);

public sealed record PackQuranMarkerRow(string Kind, long No, string Anchor, string? SecdeTuru);

public sealed record PackPageMapRow(string Layout, long? Volume, long Page, long? Line, string StartAnchor, long? StartOffset, string EndAnchor, long? EndOffset);

/// <summary>
/// page_line satiri (yalniz core; K-59): Mushaf A'nin bir satiri. Kind ayet, sure_adi ya da besmele; Sure yalniz baslik ve besmelede, kelime capalari (ikisi de
/// dahil), isaret ve genislik yalniz ayet satirinda doludur. Kurallar <see cref="MushafLayoutCheck"/> ile denetlenir.
/// </summary>
public sealed record PackPageLineRow(
    long Page,
    long Line,
    string Kind,
    long? Sure,
    string? FirstWord,
    string? LastWord,
    string? StartMarkAyah,
    long Centered,
    long? WidthMilli);

/// <summary>page_layout satiri (yalniz core; tek satir): duzenin kimligi ve olcum profili (shared/data/mushaf-a-duzen.json; <see cref="MushafLayout.ToRow"/>).</summary>
public sealed record PackPageLayoutRow(
    long Id,
    string Layout,
    string Source,
    string SourceCommit,
    string FontSha256,
    long FontWght,
    string Harfbuzz,
    string Direction,
    string Script,
    string Language,
    string Features,
    string WordSeparator,
    string TextRule);

/// <summary>sure satiri. A13'te sure adlari onayli degildir (Ad uydurulmaz): tablo bos kalir.</summary>
public sealed record PackSureRow(long No, string Name, string NameAr, long AyahCount, string Variants);

public sealed record PackTrRootIndexRow(string Anchor, long SpanStart, long SpanEnd, long RootId, long TrLemmaId, long EtymologicalOnly);

/// <summary>word_morph satiri (kelime-kok): QAC tabani uzerine onayli quran_word_fix duzeltmeleri uygulanmis hali. Features kanonik (RFC 8785) JSON metnidir.</summary>
public sealed record PackWordMorphRow(string Anchor, long? RootId, long? LemmaId, string? Pos, string? Features);

/// <summary>root satiri (kelime-kok). IdfQ editoryal real (float) sutunun kisa onlu gosterimidir (PackRows.FromSingle).</summary>
public sealed record PackRootRow(long Id, string Letters, long Occurrences, long AyahCount, double? IdfQ, string? KokAnlami);

/// <summary>
/// lemma satiri (kelime-kok): lang = 'ar' (QAC) ya da 'tr' (K-51 madde 9). Approval onayin yolunu tasir: 'qac' (QAC sozlugu, ar), 'editor' (editor onayi)
/// ya da 'auto' (sozluk kanitiyla otomatik onay; uygulama ayri isaretler). Turkce satirda Occurrences editoryal freq (kulturel siklik) degeridir.
/// </summary>
public sealed record PackLemmaRow(
    long Id,
    string Lang,
    string Text,
    string TextClean,
    long? RootId,
    long Occurrences,
    long? ArLemmaId,
    long EtymologicalOnly,
    string Approval);

/// <summary>lemma.approval degerleri (Icerik paketleri 3.3).</summary>
public static class LemmaApprovals
{
    public const string Qac = "qac";
    public const string Editor = "editor";
    public const string Auto = "auto";
}

/// <summary>lemma_gloss satiri (kelime-kok). Status 'onayli' ya da 'aday' (aday yalniz dev ve internal'da); Origin editoryal lemma_gloss.origin degeridir.</summary>
public sealed record PackLemmaGlossRow(
    long LemmaId,
    string AnlamKisa,
    string KuranAnlamlari,
    string? TurkceEsKelime,
    long YalnizcaEtimolojik,
    string Status,
    string Origin);

/// <summary>
/// lugat satiri (risale-dizin; K-52 madde 9, 10 ve 14): basliksoz kaynaktaki baytlarla; TanimTr lugat kaynagindan gelen (Origin "kaynak", bayt bayt) ya da editorun
/// yazdigi (Origin "editor", NFC) tanim, tanimsiz adayda bos. Anahtar (Basliksoz, Kaynak, AnlamNo): Kaynak kaynagin source_id'si, AnlamNo kaynak sirasiyla anlam sirasi.
/// Status 'onayli' ya da 'aday' (aday yalniz dev ve internal'da; "dogrulanmamis" durumdan turetilir); Version metindir. <c>kaynaklar</c> ve anlam basvurusu yoktur.
/// </summary>
public sealed record PackLugatRow(
    string Basliksoz,
    string BasliksozNorm,
    string? OsmanlicaYazim,
    string? KokenDil,
    string? TanimTr,
    long AnlamNo,
    string Kaynak,
    long Duzey,
    string Status,
    string Origin,
    string Version,
    string ContentHash);

/// <summary>tr_form satiri (kelime-kok).</summary>
public sealed record PackTrFormRow(string KeyWide, string KeyNarrow, long TrLemmaId, long Freq);

/// <summary>
/// Bir paketin yazilacak butun satirlari ve ozet basliklari. Liste sirasi onemsizdir: PackRows satirlari kanonik sirada (anahtar bayt sirasi) sayar;
/// ozet de yazici da onu kullanir. version, built_at, data_version ve content_digest icerik degildir (ozete girmez).
/// </summary>
public sealed record PackContent
{
    public required string PackId { get; init; }

    public required BuildFlavor Flavor { get; init; }

    public int SchemaVersion { get; init; } = PackFormat.SchemaVersion;

    public IReadOnlyList<PackSourceRow> PackSources { get; init; } = [];

    public IReadOnlyList<PackAttributionRow> Attributions { get; init; } = [];

    public IReadOnlyList<PackUnitRow> Units { get; init; } = [];

    /// <summary>Geri cekilen birimlerin yonlendirmeleri; Units ile ortak capa tasimaz.</summary>
    public IReadOnlyList<PackUnitRedirectRow> UnitRedirects { get; init; } = [];

    /// <summary>risale-dizin'in unit_ref satirlari; bu pakette UnitSearch satirlari icerigi olmayan unit_fts ve unit_tri'ye (rowid = unit_ref.rowid) yazilir.</summary>
    public IReadOnlyList<PackUnitRefRow> UnitRefs { get; init; } = [];

    public IReadOnlyList<PackUnitSearchRow> UnitSearch { get; init; } = [];

    public IReadOnlyList<PackXrefRow> Xrefs { get; init; } = [];

    public IReadOnlyList<PackQuranWordRow> QuranWords { get; init; } = [];

    public IReadOnlyList<PackQuranMarkerRow> QuranMarkers { get; init; } = [];

    public IReadOnlyList<PackPageMapRow> PageMaps { get; init; } = [];

    /// <summary>Mushaf A satirlari (yalniz core); <see cref="PageMaps"/> listesine girmez.</summary>
    public IReadOnlyList<PackPageLineRow> PageLines { get; init; } = [];

    /// <summary>Mushaf A duzen kimligi (yalniz core): satir duzeni varsa tek satir.</summary>
    public IReadOnlyList<PackPageLayoutRow> PageLayouts { get; init; } = [];

    /// <summary>Satir duzeninin denetlendigi beklenen kimlik ve sayilar; paketin tanimindan gelir (<see cref="PackDefinition.Mushaf"/>).</summary>
    public MushafLayout Mushaf { get; init; } = MushafLayout.Default;

    /// <summary>
    /// page_line ve page_layout tablolari hic olusturulmaz. Yalniz <see cref="Releases.GatePlanner"/> verir: tablosuz yayimlanmis bir internal yayinin terfisi
    /// (K-59). Disaridan verilemez; yeni uretimde satir duzeni zorunludur.
    /// </summary>
    public bool OmitsMushafTables { get; internal init; }

    public IReadOnlyList<PackSureRow> Sures { get; init; } = [];

    public IReadOnlyList<PackTrRootIndexRow> TrRootIndex { get; init; } = [];

    public IReadOnlyList<PackWordMorphRow> WordMorph { get; init; } = [];

    public IReadOnlyList<PackRootRow> Roots { get; init; } = [];

    public IReadOnlyList<PackLemmaRow> Lemmas { get; init; } = [];

    public IReadOnlyList<PackLemmaGlossRow> LemmaGlosses { get; init; } = [];

    public IReadOnlyList<PackTrFormRow> TrForms { get; init; } = [];

    /// <summary>risale-dizin'in lugat satirlari (K-52 madde 9); baska pakette bos.</summary>
    public IReadOnlyList<PackLugatRow> Lugat { get; init; } = [];

    /// <summary>
    /// Uygulanan onayli quran_word_fix sayisi (yalniz kelime-kok; diger paketlerde null). pack_meta'da <see cref="PackMetaKeys.WordFixCount"/>
    /// anahtariyla tasinir; paket ozetine girmez (ozet satirlardan turer, duzeltme sayisi word_morph satirlarinda zaten gorunur).
    /// </summary>
    public int? WordFixCount { get; init; }

    /// <summary>Risale kitap paketinin dili (<c>tr</c>, <c>ota</c>, <c>ar</c>); pack_meta <see cref="PackMetaKeys.Language"/>. Kitap paketi degilse null.</summary>
    public string? Language { get; init; }

    /// <summary>Risale kitap paketinin yazi yonu (<c>ltr</c> ya da <c>rtl</c>); pack_meta <see cref="PackMetaKeys.Direction"/>. Kitap paketi degilse null.</summary>
    public string? Direction { get; init; }

    /// <summary>
    /// Kapi ozeti (pack_meta <see cref="PackMetaKeys.GateSummary"/>; K-51 madde 5 ve 11): RFC 8785 kanonik JSON <c>{"kok/tr_lemma":{"set_sinifi":"silver","sonuc":"gecti"}}</c>;
    /// anahtar tur ya da <c>tur/alt_tur</c> (kok/xref, kok/tr_lemma ve lemma kelime-kok'te; benzer_ayet/sozluksel ve benzer_ayet/alim core'da);
    /// yalniz altin ya da silver sinifinda olcumu olan kapilar yazilir. Olcum yoksa <c>{}</c>.
    /// Diger paketlerde null (anahtar yok). Paket ozetine girer.
    /// </summary>
    public string? GateSummary { get; init; }
}
