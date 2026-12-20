using Microsoft.EntityFrameworkCore;
using Mutalaa.Domain.Content;
using Mutalaa.Domain.Reviews;
using Mutalaa.Infrastructure.Persistence;

namespace Mutalaa.Infrastructure.Reviews;

/// <summary>Kaynak kaydindan toplu onayin gereksindigi alanlar.</summary>
/// <param name="Tur">Kaynak turu (<c>kuran_metni</c> ise metin onayi verilemez).</param>
/// <param name="MetinDegismez">Kaynak bayragi (K-53 madde 1); durum onayini engellemez.</param>
public sealed record HadisSourceInfo(SourceKind Tur, bool MetinDegismez);

/// <summary>Toplu onayin yazdigi satir sayilari.</summary>
public sealed record HadisSourceApproveResult(int Approved, int ReviewsClosed);

/// <summary>
/// Hadis kaynagi toplu durum onayi sorgulari ve toplu yazma (K-53 madde 8). Kapsam karari saf islevlerdedir
/// (<see cref="HadisSourceApproval"/>); burada yalniz olgular okunur ve karar verilen capa listesi tek ifadeyle yazilir (on binlerce birim ve
/// inceleme satiri). Kullanici girdisi (kaynak kimligi, saat, kullanici, gerekce, capalar) parametredir.
/// </summary>
public static class HadisSourceStore
{
    /// <summary>Kaynak kaydi (<c>icerik.source</c>); yoksa null.</summary>
    public static async Task<HadisSourceInfo?> FindSourceAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        return await db.Sources.AsNoTracking()
            .Where(s => s.Slug == sourceId)
            .Select(s => new HadisSourceInfo(s.Tur, s.MetinDegismez))
            .SingleOrDefaultAsync(cancellationToken);
    }

    /// <summary>
    /// Kaynagin butun hadis birimleri (<c>kind</c> hadis ya da hadis_ceviri) ve olgulari: OCR isareti (<c>attrs.kalite_uyarilari</c> icinde
    /// <c>ocr_metni</c>), OCR disi kalite uyarisi (<c>kalite_uyarilari</c> icinde <c>ocr_metni</c> disinda deger; dizi degilse bos olmayan deger),
    /// zayif eslesme (<c>attrs.eslesme</c>) ve acik (ya da uzmanda) metin incelemesinde uyari (<c>review.onerilen.uyari</c> bos degil).
    /// Metin yuklenmez.
    /// </summary>
    public static async Task<List<HadisUnitFacts>> LoadUnitsAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        string ocrMark = HadisSourceApproval.OcrMark;
        string weak = HadisSourceApproval.WeakLabel;
        List<UnitRow> rows = await db.Database.SqlQuery<UnitRow>(
            $"""
            WITH uyarili AS (
                SELECT DISTINCT r.hedef_anahtar
                FROM icerik.review r
                WHERE r.hedef_tablo = 'unit' AND r.alan = 'metin' AND r.durum IN ('acik', 'uzmanda')
                  AND r.onerilen -> 'uyari' IS NOT NULL
                  AND r.onerilen -> 'uyari' NOT IN ('[]'::jsonb, jsonb_build_object(), '""'::jsonb, 'null'::jsonb)
            )
            SELECT u.anchor AS anchor, u.content_hash AS content_hash, u.metin_durumu::text AS metin_durumu, u.status::text AS status,
                   COALESCE(u.attrs -> 'kalite_uyarilari' @> to_jsonb({ocrMark}::text), false) AS ocr_text,
                   CASE
                       WHEN jsonb_typeof(u.attrs -> 'kalite_uyarilari') = 'array' THEN EXISTS (
                           SELECT 1 FROM jsonb_array_elements(u.attrs -> 'kalite_uyarilari') AS e(v) WHERE e.v <> to_jsonb({ocrMark}::text))
                       WHEN u.attrs -> 'kalite_uyarilari' IS NULL
                            OR u.attrs -> 'kalite_uyarilari' IN (jsonb_build_object(), '""'::jsonb, 'null'::jsonb) THEN false
                       ELSE true
                   END AS quality_warning,
                   COALESCE(u.attrs ->> 'eslesme' = {weak}, false) AS weak_pairing,
                   (w.hedef_anahtar IS NOT NULL) AS open_warning
            FROM icerik.unit u
            LEFT JOIN uyarili w ON w.hedef_anahtar = u.anchor
            WHERE u.source_id = {sourceId} AND u.kind IN ('hadis', 'hadis_ceviri')
            """).ToListAsync(cancellationToken);

        List<HadisUnitFacts> result = new(rows.Count);
        foreach (UnitRow row in rows)
        {
            if (!TextStatusLabels.TryParseLabel(row.MetinDurumu, out TextStatus text) || !UnitStatusLabels.TryParseLabel(row.Status, out UnitStatus status))
            {
                throw new InvalidOperationException($"Bilinmeyen birim durumu: {row.Anchor}");
            }

            result.Add(new HadisUnitFacts(row.Anchor, row.ContentHash, text, status, row.OcrText, row.QualityWarning, row.WeakPairing, row.OpenWarning));
        }

        return result;
    }

    /// <summary>
    /// Kaynagi kilitler (acik islem icinde cagrilir): ayni kaynagi onaylayan iki istek siralanir (danisma kilidi) ve aday birimler islem
    /// bitene kadar baska yazici (tekil inceleme karari, hat yuklemesi) tarafindan degistirilemez (<c>FOR UPDATE</c>).
    /// </summary>
    public static async Task LockAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        string lockKey = "hadis-source-approval:" + sourceId;
        await db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))", cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""
            SELECT 1 FROM icerik.unit
            WHERE source_id = {sourceId} AND kind IN ('hadis', 'hadis_ceviri') AND metin_durumu = 'taslak' AND status = 'etkin'
            FOR UPDATE
            """,
            cancellationToken);
    }

    /// <summary>
    /// Tek ifade: verilen capalardaki taslak birimleri <c>onayli</c> yapar (<c>metin</c>, <c>content_hash</c>, <c>rev</c>, <c>attrs</c> ve arama
    /// sutunlari dokunulmaz; yalniz <c>metin_durumu</c> ve <c>updated_at</c>) ve bu birimlere bagli acik (<c>acik</c> ya da <c>uzmanda</c>)
    /// metin <c>review</c> satirlarini inceleme karari desenindeki alanlarla kapatir (<c>durum = onaylandi</c>, <c>eylem = onayla</c>,
    /// <c>inceleyen</c>, <c>incelendi_at</c>, <c>gerekce</c>; ikinci onay alanlari bos). Acik islem icinde cagrilir.
    /// </summary>
    public static async Task<HadisSourceApproveResult> ApproveAsync(
        IcerikDbContext db,
        string sourceId,
        IReadOnlyCollection<string> anchors,
        string actor,
        string gerekce,
        DateTime nowUtc,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(anchors);
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("Hadis kaynagi onayi acik bir islem icinde cagrilmalidir.");
        }

        // Veri degistiren CTE'nin (RETURNING) satir tahmini yoktur; planlayici capa eslemesinde ic ice dongu secebilir ve on binlerce birim x
        // on binlerce inceleme satirinda islem zaman asimina ugrar (lugat onayinda 78.292 maddede 30 sn). Yalniz bu islemde karma birlestirme zorlanir.
        await db.Database.ExecuteSqlRawAsync("SET LOCAL enable_nestloop = off", cancellationToken);

        string[] anchorArray = [.. anchors];

        // Veri degistiren WITH en dista olmali: sorgu birlestirilmez (Single/First EF'de alt sorgu uretir), liste okunur.
        List<ResultRow> rows = await db.Database.SqlQuery<ResultRow>(
            $"""
            WITH approved AS (
                UPDATE icerik.unit u
                SET metin_durumu = 'onayli', updated_at = {nowUtc}
                WHERE u.source_id = {sourceId} AND u.kind IN ('hadis', 'hadis_ceviri') AND u.metin_durumu = 'taslak' AND u.status = 'etkin'
                  AND u.anchor = ANY({anchorArray})
                RETURNING u.anchor
            ),
            closed AS (
                UPDATE icerik.review r
                SET durum = 'onaylandi', eylem = 'onayla', inceleyen = {actor}, incelendi_at = {nowUtc}, gerekce = {gerekce},
                    ikinci_inceleyen = NULL, ikinci_incelendi_at = NULL, ikinci_gerekce = NULL
                FROM approved a
                WHERE r.hedef_tablo = 'unit' AND r.alan = 'metin' AND r.durum IN ('acik', 'uzmanda') AND r.hedef_anahtar = a.anchor
                RETURNING r.id
            )
            SELECT (SELECT count(*) FROM approved)::integer AS approved,
                   (SELECT count(*) FROM closed)::integer AS reviews_closed
            """).ToListAsync(cancellationToken);
        ResultRow row = rows.Single();
        return new HadisSourceApproveResult(row.Approved, row.ReviewsClosed);
    }

    private sealed class UnitRow
    {
        public required string Anchor { get; init; }

        public required string ContentHash { get; init; }

        public required string MetinDurumu { get; init; }

        public required string Status { get; init; }

        public bool OcrText { get; init; }

        public bool QualityWarning { get; init; }

        public bool WeakPairing { get; init; }

        public bool OpenWarning { get; init; }
    }

    private sealed class ResultRow
    {
        public int Approved { get; init; }

        public int ReviewsClosed { get; init; }
    }
}
