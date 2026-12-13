using Microsoft.EntityFrameworkCore;
using Mutalaa.Domain.Reviews;
using Mutalaa.Infrastructure.Persistence;

namespace Mutalaa.Infrastructure.Reviews;

/// <summary>Kaynagin lugat madde sayilari: kaynakli (her durumda), onaylanacak, onayli kaynakli.</summary>
public sealed record LugatSourceCounts(long KaynakTotal, long ToApprove, long KaynakApproved);

/// <summary>Toplu onayin yazdigi satir sayilari.</summary>
public sealed record LugatSourceApproveResult(int Approved, int ReviewsClosed);

/// <summary>
/// Lugat kaynagi toplu onay sorgulari ve toplu yazma (K-52 madde 17). Kapsam kosulu <see cref="LugatSourceApproval.IsInScope"/> ile
/// aynidir ve her sorguda satir icinde yazilir: <c>origin = 'kaynak'</c>, <c>status = 'aday'</c> ve
/// <c>btrim(tanim_tr, E' \t\n\r\f' || chr(11)) &lt;&gt; ''</c> (bosluklar <see cref="LugatSourceApproval.BlankCharacters"/> ile ayni). Yazma satir satir degil tek ifadeyle yapilir (76.293 madde ve on binlerce review satiri).
/// Kullanici girdisi (kaynak kimligi, saat, kullanici, gerekce) parametredir.
/// </summary>
public static class LugatSourceStore
{
    /// <summary>Kaynak kaydi var mi (<c>icerik.source</c>).</summary>
    public static Task<bool> SourceExistsAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        return db.Sources.AsNoTracking().AnyAsync(s => s.Slug == sourceId, cancellationToken);
    }

    /// <summary>Kaynagin sayilari (tek sorgu).</summary>
    public static async Task<LugatSourceCounts> CountsAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        CountRow row = await db.Database.SqlQuery<CountRow>(
            $"""
            SELECT count(*) FILTER (WHERE origin = 'kaynak') AS kaynak_total,
                   count(*) FILTER (WHERE origin = 'kaynak' AND status = 'aday' AND tanim_tr IS NOT NULL
                                    AND btrim(tanim_tr, E' \t\n\r\f' || chr(11)) <> '') AS to_approve,
                   count(*) FILTER (WHERE origin = 'kaynak' AND status = 'onayli') AS kaynak_approved
            FROM icerik.lugat_madde
            WHERE source_id = {sourceId}
            """).SingleAsync(cancellationToken);
        return new LugatSourceCounts(row.KaynakTotal, row.ToApprove, row.KaynakApproved);
    }

    /// <summary>Onaylanacak maddeler (yalniz anahtar parcalari ve ozet; tanim yuklenmez).</summary>
    public static async Task<List<LugatSourceItem>> LoadScopeAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        List<ItemRow> rows = await db.Database.SqlQuery<ItemRow>(
            $"""
            SELECT anlam_no AS anlam_no, basliksoz AS basliksoz, content_hash AS content_hash
            FROM icerik.lugat_madde
            WHERE source_id = {sourceId} AND origin = 'kaynak' AND status = 'aday' AND tanim_tr IS NOT NULL
              AND btrim(tanim_tr, E' \t\n\r\f' || chr(11)) <> ''
            """).ToListAsync(cancellationToken);
        return [.. rows.Select(r => new LugatSourceItem(r.AnlamNo, r.Basliksoz, r.ContentHash))];
    }

    /// <summary>
    /// Kaynagi kilitler (acik islem icinde cagrilir): ayni kaynagi onaylayan iki istek siralanir (danisma kilidi) ve kapsamdaki satirlar
    /// islem bitene kadar baska yazici (tekil inceleme karari, hat yuklemesi) tarafindan degistirilemez (<c>FOR UPDATE</c>).
    /// </summary>
    public static async Task LockAsync(IcerikDbContext db, string sourceId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        string lockKey = "lugat-source-approval:" + sourceId;
        await db.Database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))", cancellationToken);
        await db.Database.ExecuteSqlAsync(
            $"""
            SELECT 1 FROM icerik.lugat_madde
            WHERE source_id = {sourceId} AND origin = 'kaynak' AND status = 'aday' AND tanim_tr IS NOT NULL
              AND btrim(tanim_tr, E' \t\n\r\f' || chr(11)) <> ''
            FOR UPDATE
            """,
            cancellationToken);
    }

    /// <summary>
    /// Tek ifade: kapsamdaki maddeleri <c>onayli</c> yapar (surum +1, <c>updated_at</c>; <c>tanim_tr</c>, <c>content_hash</c> ve <c>origin</c>
    /// dokunulmaz) ve bu maddelere bagli acik (<c>acik</c> ya da <c>uzmanda</c>) <c>review</c> satirlarini inceleme karari desenindeki
    /// alanlarla kapatir (<c>durum = onaylandi</c>, <c>eylem = onayla</c>, <c>inceleyen</c>, <c>incelendi_at</c>, <c>gerekce</c>; ikinci
    /// onay alanlari bos). Review anahtari <c>{source_id}:{anlam_no}:{basliksoz}</c>; <c>anlam_no = 1</c> maddede eski
    /// <c>{source_id}:{basliksoz}</c> anahtari da (basliksoz "rakam:" ile baslamiyorsa; <see cref="ReviewTargets"/> ayristirmasiyla ayni) eslenir.
    /// Acik islem icinde cagrilir (<c>SET LOCAL</c> islemle sinirlidir).
    /// </summary>
    public static async Task<LugatSourceApproveResult> ApproveAsync(
        IcerikDbContext db,
        string sourceId,
        string actor,
        string gerekce,
        DateTime nowUtc,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        if (db.Database.CurrentTransaction is null)
        {
            throw new InvalidOperationException("Lugat kaynagi onayi acik bir islem icinde cagrilmalidir.");
        }

        // Veri degistiren CTE'nin (RETURNING) satir tahmini yoktur; planlayici anahtar eslemesinde ic ice dongu secer ve on binlerce
        // madde x on binlerce review satirinda islem zaman asimina ugrar (78.292 maddede 30 sn). Yalniz bu islemde karma birlestirme zorlanir.
        await db.Database.ExecuteSqlRawAsync("SET LOCAL enable_nestloop = off", cancellationToken);

        // Veri degistiren WITH en dista olmali: sorgu birlestirilmez (Single/First EF'de alt sorgu uretir), liste okunur.
        List<ResultRow> rows = await db.Database.SqlQuery<ResultRow>(
            $"""
            WITH approved AS (
                UPDATE icerik.lugat_madde
                SET status = 'onayli', version = (version::integer + 1)::text, updated_at = {nowUtc}
                WHERE source_id = {sourceId} AND origin = 'kaynak' AND status = 'aday' AND tanim_tr IS NOT NULL
                  AND btrim(tanim_tr, E' \t\n\r\f' || chr(11)) <> ''
                RETURNING anlam_no, basliksoz
            ),
            keys AS (
                SELECT {sourceId} || ':' || anlam_no::text || ':' || basliksoz AS hedef_anahtar FROM approved
                UNION ALL
                SELECT {sourceId} || ':' || basliksoz FROM approved WHERE anlam_no = 1 AND basliksoz !~ '^[0-9]+:'
            ),
            closed AS (
                UPDATE icerik.review r
                SET durum = 'onaylandi', eylem = 'onayla', inceleyen = {actor}, incelendi_at = {nowUtc}, gerekce = {gerekce},
                    ikinci_inceleyen = NULL, ikinci_incelendi_at = NULL, ikinci_gerekce = NULL
                FROM keys k
                WHERE r.hedef_tablo = 'lugat_madde' AND r.durum IN ('acik', 'uzmanda') AND r.hedef_anahtar = k.hedef_anahtar
                RETURNING r.id
            )
            SELECT (SELECT count(*) FROM approved)::integer AS approved,
                   (SELECT count(*) FROM closed)::integer AS reviews_closed
            """).ToListAsync(cancellationToken);
        ResultRow row = rows.Single();
        return new LugatSourceApproveResult(row.Approved, row.ReviewsClosed);
    }

    private sealed class CountRow
    {
        public long KaynakTotal { get; init; }

        public long ToApprove { get; init; }

        public long KaynakApproved { get; init; }
    }

    private sealed class ItemRow
    {
        public short AnlamNo { get; init; }

        public required string Basliksoz { get; init; }

        public required string ContentHash { get; init; }
    }

    private sealed class ResultRow
    {
        public int Approved { get; init; }

        public int ReviewsClosed { get; init; }
    }
}
