using Mutalaa.Domain.Anchors;
using Mutalaa.Domain.Content;
using Mutalaa.Domain.Releases;

namespace Mutalaa.Domain.Reviews;

/// <summary>Toplu onaya girmeyen birimin nedeni (bir birimde birden cok neden birlikte olabilir).</summary>
[Flags]
public enum HadisApprovalExclusion
{
    /// <summary>Neden yok: birim kapsamdadir (aday ise).</summary>
    None = 0,

    /// <summary>Metni OCR'dan gelen birim (<c>attrs.kalite_uyarilari</c> icinde <c>ocr_metni</c>).</summary>
    OcrText = 1,

    /// <summary>Zayif eslesen Turkce birim (<c>attrs.eslesme = 'zayif'</c>).</summary>
    WeakPairing = 2,

    /// <summary>Acik inceleme satiri uyari tasiyor (<c>review.onerilen.uyari</c> dolu).</summary>
    OpenReviewWarning = 4,

    /// <summary>OCR disinda kalite uyarisi var (<c>attrs.kalite_uyarilari</c> icinde <c>ocr_metni</c> disinda en az bir deger).</summary>
    QualityWarning = 8,
}

/// <summary>
/// Bir hadis biriminin toplu onay icin gereken olgulari. Olgular (OCR, zayif, acik uyari) veritabani sorgusuyla okunur;
/// kapsam karari <see cref="HadisSourceApproval"/> saf islevlerindedir.
/// </summary>
/// <param name="Anchor">Birim capasi (<c>h:</c> ya da <c>ht:</c>).</param>
/// <param name="ContentHash">64 kucuk harf onaltilik.</param>
/// <param name="MetinDurumu">Birimin metin durumu.</param>
/// <param name="Status">Birim (capa) durumu.</param>
/// <param name="OcrText">Metni OCR'dan gelir (<c>kalite_uyarilari</c> icinde <c>ocr_metni</c>).</param>
/// <param name="QualityWarning">OCR disinda en az bir kalite uyarisi var (<c>kalite_uyarilari</c> icinde <c>ocr_metni</c> disinda deger).</param>
/// <param name="WeakPairing">Eslesme zayif.</param>
/// <param name="OpenReviewWarning">Acik (ya da uzmanda) inceleme satirinda uyari var.</param>
public readonly record struct HadisUnitFacts(
    string Anchor,
    string ContentHash,
    TextStatus MetinDurumu,
    UnitStatus Status,
    bool OcrText,
    bool QualityWarning,
    bool WeakPairing,
    bool OpenReviewWarning);

/// <summary>Toplu onay kapsaminin (onaylanacak birimlerin) sayilari ve ozeti; girmeyenler nedenlerine gore ayri sayilir.</summary>
/// <param name="Digest">Onaylanacak birimlerin ozeti: <see cref="HadisSourceApproval.ComputeDigest"/>.</param>
/// <param name="Total">Kaynagin hadis birimi sayisi (her durumda).</param>
/// <param name="Draft">Taslak (etkin) birim sayisi: toplu onayin aday havuzu.</param>
/// <param name="Approved">Metin durumu <c>onayli</c> birim sayisi.</param>
/// <param name="ToApprove">Onaylanacak birim sayisi.</param>
/// <param name="ExcludedOcr">OCR nedeniyle girmeyen taslak birim sayisi.</param>
/// <param name="ExcludedQualityWarning">OCR disi kalite uyarisi nedeniyle girmeyen taslak birim sayisi.</param>
/// <param name="ExcludedWeak">Zayif eslesme nedeniyle girmeyen taslak birim sayisi.</param>
/// <param name="ExcludedOpenWarning">Acik inceleme uyarisi nedeniyle girmeyen taslak birim sayisi.</param>
/// <param name="ExcludedTotal">Girmeyen taslak birim sayisi (her birim bir kez; nedenler ust uste binebilir).</param>
/// <param name="Collections">Kaynagin hadis birimlerinin koleksiyon adlari, siralanmis ve tekil.</param>
/// <param name="ToApproveAnchors">Onaylanacak birimlerin capalari.</param>
public readonly record struct HadisSourceAssessment(
    string Digest,
    int Total,
    int Draft,
    int Approved,
    int ToApprove,
    int ExcludedOcr,
    int ExcludedQualityWarning,
    int ExcludedWeak,
    int ExcludedOpenWarning,
    int ExcludedTotal,
    IReadOnlyList<string> Collections,
    IReadOnlyList<string> ToApproveAnchors)
{
    /// <summary>Kaynagin tek koleksiyon adi; hic ya da birden cok koleksiyon varsa null.</summary>
    public string? Collection => Collections.Count == 1 ? Collections[0] : null;
}

/// <summary>Hadis kaynagi toplu onay karari.</summary>
public enum HadisSourceApprovalOutcome
{
    /// <summary>Kapsamdaki birimler <c>onayli</c> yapilir.</summary>
    Approve = 0,

    /// <summary>If-Match ozeti guncel onaylanacak birimlerin ozetiyle ayni degil (412).</summary>
    Stale = 1,

    /// <summary>Kaynakta hadis birimi yok (422 <c>onaylanacak-birim-yok</c>).</summary>
    NoHadisUnits = 2,

    /// <summary>Taslak birim var ya da yok ama onaylanacak (girmeyenler disinda) birim kalmadi (422 <c>onaylanacak-birim-yok</c>).</summary>
    NothingToApprove = 3,

    /// <summary>Govdedeki koleksiyon ya da sayi onizlemeyle ayni degil (400 <c>dogrulama</c>).</summary>
    ConfirmationMismatch = 4,
}

/// <summary>
/// Hadis kaynaginin toplu durum onayi (K-53 madde 8; BC-95), saf islevler: veritabani, saat ve HTTP yok.
/// <para>
/// Kapsam: kaynagin <c>metin_durumu = 'taslak'</c> ve <c>status = 'etkin'</c> hadis birimleri (<c>h:</c> ve <c>ht:</c> capali), su dort nedenden
/// hicbiri yoksa: metni OCR'dan gelmesi (<see cref="OcrMark"/>), OCR disi herhangi bir kalite uyarisi (<c>attrs.kalite_uyarilari</c> bos degil),
/// zayif eslesme (<see cref="WeakLabel"/>), acik inceleme satirinda uyari. Yani <c>kalite_uyarilari</c> dizisi bos degilse birim girmez.
/// Girmeyen birim taslak kalir ve tek tek onaylanir; onizleme nedenleri ayri ayri sayar. Onay yalniz durumu <c>onayli</c> yapar: birim metni,
/// <c>content_hash</c>, <c>rev</c> ve arama sutunlari dokunulmaz (kaynagi <c>metin_degismez</c> olan birimde de; K-53 madde 1: durum onayi
/// serbesttir, yalniz metni degistiren yollar reddedilir).
/// </para>
/// <para>
/// Ozet: onaylanacak birimlerin capa ve <c>content_hash</c> cifti, kitap ve lugat onayiyla ayni algoritmayla (<see cref="ContentDigest"/>).
/// Kapsam durumla belirlendigi icin onaydan sonra kapsam bostur ve ikinci cagri <c>onaylanacak-birim-yok</c> alir.
/// </para>
/// </summary>
public static class HadisSourceApproval
{
    /// <summary><c>attrs.kalite_uyarilari</c> icindeki OCR isareti (hat: <c>ocr_uyarilari</c> ve Buhari OCR dolgusu; her OCR'li birimde vardir).</summary>
    public const string OcrMark = "ocr_metni";

    /// <summary><c>attrs.eslesme</c> degeri: tek sinyalli (zayif) Arapca-Turkce cift.</summary>
    public const string WeakLabel = "zayif";

    /// <summary>Hedef anahtar: <c>hadis:{source_id}</c> (review.hedef_anahtar, hedef_tablo = source).</summary>
    public static string TargetKey(string sourceId)
    {
        ArgumentException.ThrowIfNullOrEmpty(sourceId);
        return "hadis:" + sourceId;
    }

    /// <summary>Toplu onayin aday havuzunda mi: metin durumu <c>taslak</c> ve birim etkin.</summary>
    public static bool IsCandidate(HadisUnitFacts unit) =>
        unit.MetinDurumu == TextStatus.Taslak && unit.Status == UnitStatus.Etkin;

    /// <summary>Birimin toplu onaya girmeme nedenleri (<see cref="HadisApprovalExclusion.None"/>: neden yok).</summary>
    public static HadisApprovalExclusion Exclusions(HadisUnitFacts unit)
    {
        HadisApprovalExclusion reasons = HadisApprovalExclusion.None;
        if (unit.OcrText)
        {
            reasons |= HadisApprovalExclusion.OcrText;
        }

        if (unit.QualityWarning)
        {
            reasons |= HadisApprovalExclusion.QualityWarning;
        }

        if (unit.WeakPairing)
        {
            reasons |= HadisApprovalExclusion.WeakPairing;
        }

        if (unit.OpenReviewWarning)
        {
            reasons |= HadisApprovalExclusion.OpenReviewWarning;
        }

        return reasons;
    }

    /// <summary>Birim toplu onayin kapsaminda mi: aday ve girmeme nedeni yok.</summary>
    public static bool IsInScope(HadisUnitFacts unit) =>
        IsCandidate(unit) && Exclusions(unit) == HadisApprovalExclusion.None;

    /// <summary>Onaylanacak birimlerin ozeti; girdi sirasindan bagimsizdir. Bos kapsam: girdisiz SHA-256.</summary>
    public static string ComputeDigest(IEnumerable<(string Anchor, string ContentHash)> scope)
    {
        ArgumentNullException.ThrowIfNull(scope);
        return ContentDigest.Compute(scope.Select(i => new ContentDigestEntry(i.Anchor, i.ContentHash)));
    }

    /// <summary>Kaynagin toplu onay durumu: sayilar, nedenlere gore girmeyenler, koleksiyonlar ve onaylanacak birimlerin ozeti.</summary>
    /// <param name="units">Kaynagin butun hadis birimleri.</param>
    public static HadisSourceAssessment Assess(IReadOnlyCollection<HadisUnitFacts> units)
    {
        ArgumentNullException.ThrowIfNull(units);

        int draft = 0;
        int approved = 0;
        int excludedOcr = 0;
        int excludedQuality = 0;
        int excludedWeak = 0;
        int excludedWarning = 0;
        int excluded = 0;
        List<(string Anchor, string ContentHash)> scope = [];
        SortedSet<string> collections = new(StringComparer.Ordinal);

        foreach (HadisUnitFacts unit in units)
        {
            if (AnchorRef.TryParse(unit.Anchor, out AnchorRef? parsed) && parsed.Kind is AnchorKind.H or AnchorKind.Ht)
            {
                collections.Add(parsed.Koleksiyon);
            }

            if (unit.MetinDurumu == TextStatus.Onayli)
            {
                approved++;
            }

            if (!IsCandidate(unit))
            {
                continue;
            }

            draft++;
            HadisApprovalExclusion reasons = Exclusions(unit);
            if (reasons == HadisApprovalExclusion.None)
            {
                scope.Add((unit.Anchor, unit.ContentHash));
                continue;
            }

            excluded++;
            excludedOcr += reasons.HasFlag(HadisApprovalExclusion.OcrText) ? 1 : 0;
            excludedQuality += reasons.HasFlag(HadisApprovalExclusion.QualityWarning) ? 1 : 0;
            excludedWeak += reasons.HasFlag(HadisApprovalExclusion.WeakPairing) ? 1 : 0;
            excludedWarning += reasons.HasFlag(HadisApprovalExclusion.OpenReviewWarning) ? 1 : 0;
        }

        return new HadisSourceAssessment(
            ComputeDigest(scope),
            units.Count,
            draft,
            approved,
            scope.Count,
            excludedOcr,
            excludedQuality,
            excludedWeak,
            excludedWarning,
            excluded,
            [.. collections],
            [.. scope.Select(s => s.Anchor)]);
    }

    /// <summary>Govdedeki koleksiyon onizlemedekiyle birebir (Ordinal) ayni mi; ikisi de bos (null) olabilir.</summary>
    public static bool CollectionMatches(HadisSourceAssessment assessment, string? requested)
    {
        return string.Equals(assessment.Collection, requested, StringComparison.Ordinal);
    }

    /// <summary>Govdedeki sayi onaylanacak birim sayisiyla ayni mi.</summary>
    public static bool CountMatches(HadisSourceAssessment assessment, long? requested)
    {
        return requested is { } value && value == assessment.ToApprove;
    }

    /// <summary>
    /// Karar sirasi: hadis birimi yok (422) -> onaylanacak birim yok (422) -> surum (412) -> govde dogrulamasi (400) -> onay. Onaylanacak birim
    /// yoksa ozet karsilastirilmaz: yazilacak bir sey yoktur, bu yuzden ayni If-Match ile ikinci cagri 412 degil <c>onaylanacak-birim-yok</c> alir.
    /// Govde koleksiyonu ve sayisi ozet tutunca bile onizlemeyle ayni olmali (insanin gordugunu onaylamasi).
    /// </summary>
    public static HadisSourceApprovalOutcome Decide(HadisSourceAssessment assessment, string ifMatchDigest, string? collection, long? count)
    {
        ArgumentNullException.ThrowIfNull(ifMatchDigest);

        if (assessment.Total == 0)
        {
            return HadisSourceApprovalOutcome.NoHadisUnits;
        }

        if (assessment.ToApprove == 0)
        {
            return HadisSourceApprovalOutcome.NothingToApprove;
        }

        if (!string.Equals(assessment.Digest, ifMatchDigest, StringComparison.Ordinal))
        {
            return HadisSourceApprovalOutcome.Stale;
        }

        return CollectionMatches(assessment, collection) && CountMatches(assessment, count)
            ? HadisSourceApprovalOutcome.Approve
            : HadisSourceApprovalOutcome.ConfirmationMismatch;
    }
}
