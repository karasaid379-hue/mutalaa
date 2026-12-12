using Mutalaa.Domain.Links;
using Mutalaa.Domain.Releases;

namespace Mutalaa.Domain.Reviews;

/// <summary>Kaynak onayinin kapsamindaki (onaylanacak) bir lugat maddesi: kimlik parcalari ve icerik ozeti.</summary>
/// <param name="AnlamNo">Kaynak sirasiyla anlam sirasi (1'den).</param>
/// <param name="Basliksoz">Ucuncu taraf basliksoz, bayt bayt.</param>
/// <param name="ContentHash">64 kucuk harf onaltilik (<c>sha256(basliksoz + LF + tanim_tr)</c>).</param>
public readonly record struct LugatSourceItem(short AnlamNo, string Basliksoz, string ContentHash);

/// <summary>Kaynagin lugat durumu: kaynakli madde sayisi, onaylanacak maddeler ve onlarin ozeti.</summary>
/// <param name="Digest">Onaylanacak maddelerin ozeti: <see cref="LugatSourceApproval.ComputeDigest"/>.</param>
/// <param name="KaynakTotal">Kaynagin <c>origin = 'kaynak'</c> madde sayisi (her durumda).</param>
/// <param name="ToApprove">Onaylanacak madde sayisi (<c>origin = 'kaynak'</c>, <c>status = 'aday'</c>, tanimi dolu).</param>
public readonly record struct LugatSourceAssessment(string Digest, int KaynakTotal, int ToApprove);

/// <summary>Lugat kaynagi toplu onay karari.</summary>
public enum LugatSourceApprovalOutcome
{
    /// <summary>Kapsamdaki maddeler <c>onayli</c> yapilir.</summary>
    Approve = 0,

    /// <summary>If-Match ozeti guncel onaylanacak maddelerin ozetiyle ayni degil (412).</summary>
    Stale = 1,

    /// <summary>Kaynakta <c>origin = 'kaynak'</c> madde yok (Kelime-Frekans gibi tanimsiz aday kaynagi; 422 <c>onaylanacak-birim-yok</c>).</summary>
    NotADefinitionSource = 2,

    /// <summary>Kaynakli maddeler var ama onaylanacak (tanimli <c>aday</c>) madde kalmadi (422 <c>onaylanacak-birim-yok</c>).</summary>
    NothingToApprove = 3,
}

/// <summary>
/// Kaynakli lugat maddelerinin kaynak bazinda toplu onayi (K-52 madde 17; BC-78), saf islevler: veritabani, saat ve HTTP yok.
/// <para>
/// Kapsam: kaynagin <c>origin = 'kaynak'</c>, <c>status = 'aday'</c> ve tanimi dolu maddeleri (<see cref="IsInScope"/>). Editor maddesine
/// (<c>origin = 'editor'</c>), onayli ve reddedilmis maddeye, tanimsiz (<c>hat</c>) adaya dokunulmaz. Onay tanimi, ozeti ve kokeni degistirmez
/// (bayt bayt; NFC yok); yalniz durum <c>onayli</c> olur ve surum, tekil duzenlemesiz onaydaki gibi bir artar.
/// </para>
/// <para>
/// Ozet: onaylanacak maddelerin <c>{source_id}:{anlam_no}:{basliksoz}</c> anahtari (<see cref="ReviewTargets.LugatKey"/>) ve <c>content_hash</c>
/// cifti, kitap ozetiyle ayni algoritmayla (<see cref="ContentDigest"/>: anahtar BAYT sirasi, <c>anahtar TAB content_hash LF</c>, SHA-256).
/// Durum ozete girmez ama kapsam durumla belirlenir: onaydan sonra kapsam bostur, bu yuzden ikinci cagri <c>onaylanacak-birim-yok</c> alir.
/// ETag bicimi kitap onayiyla aynidir (<see cref="RisaleBookApproval.FormatEtag"/>, <see cref="RisaleBookApproval.TryParseEtag"/>).
/// </para>
/// </summary>
public static class LugatSourceApproval
{
    /// <summary>Tanimin "dolu" sayilmasi icin kirpilan bosluklar (SQL kapsam kosuluyla ayni: <c>btrim(tanim_tr, ...)</c>).</summary>
    public const string BlankCharacters = " \t\n\r\f\v";

    /// <summary>Hedef anahtar: <c>lugat:{source_id}</c> (review.hedef_anahtar, hedef_tablo = source).</summary>
    public static string TargetKey(string sourceId)
    {
        ArgumentException.ThrowIfNullOrEmpty(sourceId);
        return "lugat:" + sourceId;
    }

    /// <summary>Tanim dolu mu: null degil ve <see cref="BlankCharacters"/> kirpildiktan sonra bos degil.</summary>
    public static bool HasDefinition(string? tanimTr) =>
        tanimTr is not null && tanimTr.AsSpan().Trim(BlankCharacters.AsSpan()).Length > 0;

    /// <summary>Madde toplu onayin kapsaminda mi: <c>origin = 'kaynak'</c>, <c>status = 'aday'</c> ve tanimi dolu.</summary>
    public static bool IsInScope(string origin, XrefStatus status, string? tanimTr) =>
        string.Equals(origin, LugatMaddeText.KaynakOrigin, StringComparison.Ordinal)
        && status == XrefStatus.Aday
        && HasDefinition(tanimTr);

    /// <summary>Onaylanacak maddelerin ozeti; girdi sirasindan bagimsizdir. Bos kapsam: girdisiz SHA-256.</summary>
    public static string ComputeDigest(string sourceId, IEnumerable<LugatSourceItem> items)
    {
        ArgumentException.ThrowIfNullOrEmpty(sourceId);
        ArgumentNullException.ThrowIfNull(items);
        return ContentDigest.Compute(items.Select(i => new ContentDigestEntry(ReviewTargets.LugatKey(sourceId, i.AnlamNo, i.Basliksoz), i.ContentHash)));
    }

    /// <summary>Kaynak durumunun ozeti.</summary>
    /// <param name="sourceId">Kaynak kimligi.</param>
    /// <param name="kaynakTotal">Kaynagin <c>origin = 'kaynak'</c> madde sayisi.</param>
    /// <param name="items">Onaylanacak maddeler.</param>
    public static LugatSourceAssessment Assess(string sourceId, int kaynakTotal, IReadOnlyCollection<LugatSourceItem> items)
    {
        ArgumentNullException.ThrowIfNull(items);
        ArgumentOutOfRangeException.ThrowIfNegative(kaynakTotal);
        return new LugatSourceAssessment(ComputeDigest(sourceId, items), kaynakTotal, items.Count);
    }

    /// <summary>
    /// Karar sirasi: kaynakli madde yok (422) -> onaylanacak madde yok (422) -> surum (412) -> onay. Onaylanacak madde yoksa ozet
    /// karsilastirilmaz: yazilacak bir sey yoktur, bu yuzden ayni If-Match ile ikinci cagri 412 degil <c>onaylanacak-birim-yok</c> alir.
    /// </summary>
    public static LugatSourceApprovalOutcome Decide(LugatSourceAssessment assessment, string ifMatchDigest)
    {
        ArgumentNullException.ThrowIfNull(ifMatchDigest);

        if (assessment.KaynakTotal == 0)
        {
            return LugatSourceApprovalOutcome.NotADefinitionSource;
        }

        if (assessment.ToApprove == 0)
        {
            return LugatSourceApprovalOutcome.NothingToApprove;
        }

        return string.Equals(assessment.Digest, ifMatchDigest, StringComparison.Ordinal)
            ? LugatSourceApprovalOutcome.Approve
            : LugatSourceApprovalOutcome.Stale;
    }
}
