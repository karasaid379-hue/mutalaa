using Mutalaa.Domain.Releases.Gate;

namespace Mutalaa.Infrastructure.Releases;

/// <summary>
/// source satiri (Editoryal veritabani 3): betimleyici alanlar, atif ve kaynagin kendi bildirimi. Enum sutunlari etiket metnidir;
/// capa sutunlari AnchorRef degil ham metindir.
/// </summary>
public sealed record SourceRow(
    string Slug,
    string Tur,
    string Baslik,
    string? Yazar,
    string Surum,
    string? Provider,
    string? KaynakUrl,
    DateOnly? AlinmaTarihi,
    string? DosyaSha256,
    string? BaskiBilgisi,
    string AtifMetni,
    string? AtifUrl,
    string? NoticeText,
    string? Notlar);

/// <summary>
/// unit satiri (tsv_tr, tsv_ar ve tr_narrow okunmaz). AyahLo ve AyahHi editoryal yari acik aralik [lo, hi) sinirlaridir.
/// SentencesJson: int4range[] dizisi "[[bas, son], ...]" jsonb metni (aralik yoksa null). IsAiDraft: birimin yz_modeli dolu bir
/// review satiri var (yapay zeka taslagi; yalniz onaysiz birimde anlamlidir).
/// </summary>
public sealed record UnitRow(
    string Anchor,
    string Kind,
    string Role,
    string SourceId,
    string? ParentPath,
    long Ord,
    int? AyahLo,
    int? AyahHi,
    string Metin,
    string Marks,
    string? SentencesJson,
    string Attrs,
    string ContentHash,
    string MetinDurumu,
    string Status,
    string? Successors,
    string? TrWide,
    string? TrStem,
    string? ArNorm,
    bool IsAiDraft);

/// <summary>
/// quran_word satiri (Tanzil kelime bolmesi). RootId, LemmaId, Pos, Features (jsonb metni) ve MorphSource QAC sutunlaridir (K-50 madde 3); yalniz
/// morph_source sozluk kaynaklarindan biriyse (PackCatalog.LexiconSourceSlugs) okunur, aksi halde bostur. core paketi bu sutunlari kullanmaz.
/// </summary>
public sealed record QuranWordRow(
    string Anchor,
    int Surah,
    int Ayah,
    int Word,
    int AyahIndex,
    string TextUthmani,
    string Norm,
    int CharStart,
    int CharEnd,
    string SourceId,
    int? RootId = null,
    int? LemmaId = null,
    string? Pos = null,
    string? Features = null,
    string? MorphSource = null);

/// <summary>root satiri (QAC koku; durum ve koken sutunu yoktur, K-50 madde 4). IdfQ real (float) sutundur.</summary>
public sealed record RootRow(int Id, string Letters, int Occurrences, int AyahCount, float? IdfQ, string? KokAnlami, string SourceId);

/// <summary>lemma satiri (lang = 'ar' okunur). Status onayli/aday/red metnidir; pakete yalniz onayli girer.</summary>
public sealed record LemmaRow(
    int Id,
    string Text,
    string TextClean,
    int? RootId,
    int Occurrences,
    int? ArLemmaId,
    bool EtymologicalOnly,
    string Status,
    string SourceId);

/// <summary>lemma_gloss satiri (Arapca lemmaya bagli, sozluk kaynakli). KuranAnlamlari jsonb metnidir.</summary>
public sealed record LemmaGlossRow(
    int LemmaId,
    string AnlamKisa,
    string KuranAnlamlari,
    string? TurkceEsKelime,
    bool YalnizcaEtimolojik,
    string Status,
    string Origin,
    string Version);

/// <summary>
/// lugat_madde satiri (K-52 madde 9, 10 ve 14): paketlenen sutunlar; AnlamNo ayni (kaynak, basliksoz) icin kaynak sirasiyla anlam sirasidir. <c>kaynaklar</c> (siklik, kitaplar, sozluk isabeti) ve anlam basvurusu BILEREK okunmaz:
/// basvuru pakete ve maddeye yazilmaz. Version metindir ('1', onayda +1); Status 'onayli', 'aday' ya da 'red'.
/// </summary>
public sealed record LugatMaddeRow(
    string SourceId,
    string Basliksoz,
    string BasliksozNorm,
    int AnlamNo,
    string? OsmanlicaYazim,
    string? KokenDil,
    string? TanimTr,
    int Duzey,
    string Status,
    string Origin,
    string Version,
    string ContentHash);

/// <summary>
/// lemma satiri (lang = 'tr'; K-51 madde 9): Turkce lemma. Status onayli/aday/red metnidir; OnayYolu editor ya da otomatik (onayli satirda dolu);
/// HasKanit: kanit sutunu bir jsonb nesnesi (icerigi okunmaz). Freq kulliyat sikligidir (pakette occurrences olur). Origin kaikki/editor/...
/// </summary>
public sealed record TrLemmaRow(
    int Id,
    string Text,
    string TextClean,
    int? RootId,
    int Occurrences,
    int? ArLemmaId,
    bool EtymologicalOnly,
    int? Freq,
    string Status,
    string? OnayYolu,
    bool HasKanit,
    string? Origin,
    string SourceId,
    string DataVersion);

/// <summary>tr_root_index satiri (K-51 madde 1): UnitHash satir uretilirken birimin content_hash ilk 16 hanesidir. Anchor birim (meal) capasidir.</summary>
public sealed record TrRootIndexRow(string Anchor, int SpanStart, int SpanEnd, int RootId, int TrLemmaId, bool EtymologicalOnly, string UnitHash, string DataVersion);

/// <summary>tr_form satiri: Turkce bicimden lemmaya.</summary>
public sealed record TrFormRow(string KeyWide, string KeyNarrow, int TrLemmaId, int Freq, string DataVersion);

/// <summary>
/// xref_gate satiri (K-51 madde 5 ve 11): Tur etiketi, AltTur (sozluksel, alim, tr_lemma, xref ya da bos), SetSinifi altin/silver/sentetik, Sonuc gecti/kaldi.
/// </summary>
public sealed record XrefGateRow(
    string Tur,
    string SetSinifi,
    string Sonuc,
    string SetSurumu,
    IReadOnlyList<string> SetKaynaklari,
    string RaporSha256,
    DateTime OlculduAt,
    string AltTur = "");

/// <summary>quran_word_fix satiri (K-50 madde 4 ve 6): Field root_id, lemma_id, pos ya da features; NewValue metindir (alan turune cevrilir).</summary>
public sealed record QuranWordFixRow(Guid Id, string Anchor, string Field, string NewValue, string Status);

/// <summary>quran_marker satiri.</summary>
public sealed record QuranMarkerRow(string Kind, int No, string Anchor, string? SecdeTuru, string SourceId);

/// <summary>
/// page_map satiri (Line, kaynak duzene gore bos olabilir). LineType, Centered, StartMarkAyah ve WidthMilli yalniz Mushaf A satirlarinda anlamlidir (K-59);
/// DataVersion o satirlarin duzen commit'ini tasir ve kapida denetlenir.
/// </summary>
public sealed record PageMapRow(
    string SourceId,
    int? Volume,
    int Page,
    int? Line,
    string StartAnchor,
    int? StartOffset,
    string EndAnchor,
    int? EndOffset,
    string? LineType = null,
    bool Centered = false,
    string? StartMarkAyah = null,
    int? WidthMilli = null,
    string DataVersion = "");

/// <summary>
/// xref satiri. Uc araliklari editoryal yari acik int4range sinirlaridir (bos ise null). Score ve Confidence real (float) sutunlardir.
/// LexiconStatus: evidence.lexicon_status (alan yoksa null). SrcHash ve DstHash: evidence.src_hash ve dst_hash (uc birimin content_hash ilk 16 hanesi;
/// K-51 madde 1; alan yoksa null). EvidenceSourceId: evidence.source_id (satirin veri kaynagi; pakete atif satiri eklemek icin; alan yoksa null).
/// HasQursimEvidence: evidence.qursim bir nesne (benzer_ayet kapisinin alim alt turu; K-51 madde 5).
/// </summary>
public sealed record XrefRow(
    Guid Id,
    string SrcAnchor,
    int? SrcLo,
    int? SrcHi,
    string DstAnchor,
    int? DstLo,
    int? DstHi,
    string Type,
    float Score,
    float Confidence,
    string Evidence,
    string Status,
    string DataVersion,
    string? LexiconStatus,
    string? SrcHash = null,
    string? DstHash = null,
    string? EvidenceSourceId = null,
    bool HasQursimEvidence = false);

/// <summary>
/// P-09 kapsamindaki satir: quran_word_fix, lemma_gloss ve lugat_madde (Id "{source_id}:{anlam_no}:{basliksoz}") durum sutunu (Status) tasir. Okuyucu yalniz bu
/// uc tabloyu satir olarak getirir; Turkce lemma, tr_root_index ve tr_form snapshot'ta kendi listelerindedir (TrLemmas, TrRootIndex, TrForms) ve kapi girdisine
/// GateInputBuilder'da donusur. tr_root_index ve tr_form icin LinkedLemmaApproved eski (listesiz) kurulum icindir. Id anahtari: quran_word_fix id,
/// lemma_gloss lemma_id, lugat_madde "{source_id}:{anlam_no}:{basliksoz}".
/// </summary>
public sealed record LexicalRow(LexicalKind Kind, string Id, string? Status, bool LinkedLemmaApproved);

/// <summary>Bir derleme turunun en son yayinlandi satiri. Manifest ve Ozetler jsonb metnidir.</summary>
public sealed record PreviousReleaseRow(int Id, string Surum, string? Manifest, string Ozetler, DateTime? YayinlandiAt);

/// <summary>
/// Tek REPEATABLE READ islemden okunmus editoryal anlik goruntu. Buyuk listeler (Units, QuranWords, Xrefs) akisla okunur ve burada
/// toplanir (bellek: satirlar kadar; A13 ilk yayinda 6.236 birim ve 77.429 kelime).
/// </summary>
public sealed class EditorialSnapshot
{
    public IReadOnlyList<SourceRow> Sources { get; init; } = [];

    public IReadOnlyList<UnitRow> Units { get; init; } = [];

    public IReadOnlyList<QuranWordRow> QuranWords { get; init; } = [];

    public IReadOnlyList<QuranMarkerRow> QuranMarkers { get; init; } = [];

    public IReadOnlyList<PageMapRow> PageMaps { get; init; } = [];

    public IReadOnlyList<XrefRow> Xrefs { get; init; } = [];

    /// <summary>Acik (durum = acik ya da uzmanda) review satiri olan baglantilar (public icin P-07 ek kosulu).</summary>
    public IReadOnlySet<Guid> OpenReviewXrefIds { get; init; } = new HashSet<Guid>();

    public IReadOnlyList<LexicalRow> Lexicals { get; init; } = [];

    /// <summary>QAC kokleri (yalniz sozluk kaynaklari; kelime-kok paketi).</summary>
    public IReadOnlyList<RootRow> Roots { get; init; } = [];

    /// <summary>Arapca lemmalar (lang = 'ar'; yalniz sozluk kaynaklari).</summary>
    public IReadOnlyList<LemmaRow> Lemmas { get; init; } = [];

    /// <summary>Arapca sozluk lemmalarina bagli kelime anlamlari (butun durumlar; kapi derleme turune gore secer).</summary>
    public IReadOnlyList<LemmaGlossRow> LemmaGlosses { get; init; } = [];

    /// <summary>Butun lugat maddeleri (durum ne olursa olsun; kapi derleme turune gore secer). basliksoz bayt sirasinda (source_id, basliksoz, anlam_no).</summary>
    public IReadOnlyList<LugatMaddeRow> LugatMaddeler { get; init; } = [];

    /// <summary>Butun quran_word_fix satirlari (durum ne olursa olsun; kapi yalniz onayliyi uygular).</summary>
    public IReadOnlyList<QuranWordFixRow> WordFixes { get; init; } = [];

    /// <summary>Turkce lemmalar (lang = 'tr'; butun durumlar; K-51 madde 9). Kapi yalniz onayliyi alir.</summary>
    public IReadOnlyList<TrLemmaRow> TrLemmas { get; init; } = [];

    /// <summary>tr_root_index satirlari (anchor, span_start sirali).</summary>
    public IReadOnlyList<TrRootIndexRow> TrRootIndex { get; init; } = [];

    /// <summary>tr_form satirlari (key_narrow, tr_lemma_id sirali).</summary>
    public IReadOnlyList<TrFormRow> TrForms { get; init; } = [];

    /// <summary>xref_gate satirlari (tur, set_sinifi sirali); bos ise hicbir tur olculmemistir.</summary>
    public IReadOnlyList<XrefGateRow> XrefGates { get; init; } = [];

    /// <summary>Istenen derleme turunun en son yayinlandi yayini; yoksa null.</summary>
    public PreviousReleaseRow? PreviousRelease { get; init; }
}
