using System.Security.Claims;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi;
using Mutalaa.Api.Auth;
using Mutalaa.Api.Problems;
using Mutalaa.Api.Validation;
using Mutalaa.Domain.Links;
using Mutalaa.Domain.Reviews;
using Mutalaa.Infrastructure.Persistence;
using Mutalaa.Infrastructure.Reviews;

namespace Mutalaa.Api.Endpoints;

/// <summary>Lugat kaynaginin onay durumu: sayilar ve onaylanacak maddelerin ozeti (If-Match degeri).</summary>
public sealed record LugatSourceDto(
    string SourceId,
    long KaynakMaddeSayisi,
    long OnaylanacakMaddeSayisi,
    long OnayliMaddeSayisi,
    string Ozet);

/// <summary>Lugat kaynagi toplu onay govdesi: zorunlu <c>gerekce</c> (proje sahibinin beyani; K-52 madde 17).</summary>
public sealed record LugatSourceApproveBody(string? Gerekce);

public sealed record LugatSourceApprovalResult(string SourceId, long ReviewId, int OnaylananMaddeSayisi, int KapatilanReviewSayisi, string Ozet);

/// <summary>
/// Lugat kaynagi uclari (K-52 madde 17; BC-78). Okuma editor; kaynagin kaynakli maddelerini toplu onaylama yalniz admin. Kural
/// <c>Mutalaa.Domain.Reviews.LugatSourceApproval</c>'dadir; sorgular ve tek ifadelik yazma <c>LugatSourceStore</c>'dadir; burada If-Match,
/// tek islem ve denetim izi vardir. Desen kitap onayiyla (<see cref="RisaleBookEndpoints"/>) aynidir.
/// </summary>
public static class LugatSourceEndpoints
{
    public static RouteGroupBuilder MapLugatSourceEndpoints(this RouteGroupBuilder editor)
    {
        ArgumentNullException.ThrowIfNull(editor);

        RouteGroupBuilder sources = editor.MapGroup("/lugat/sources").WithTags("lugat");

        sources.MapGet("/{source_id}", GetAsync)
            .WithName("getLugatSource")
            .WithSummary("Lügat kaynağının kaynaklı madde sayılarını ve onaylanacak maddelerin özetini (ETag) döndürür.")
            .RequireAuthorization(AuthPolicies.Editor)
            .Produces<LugatSourceDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        sources.MapPost("/{source_id}/approve", ApproveAsync)
            .WithName("approveLugatSource")
            .WithSummary("Kaynağın tanımlı kaynaklı aday maddelerini tek işlemde onaylar (yalnız admin; If-Match onaylanacak maddelerin özeti).")
            .RequireAuthorization(AuthPolicies.Admin)
            .AddOpenApiOperationTransformer((operation, _, _) =>
            {
                operation.Parameters ??= [];
                operation.Parameters.Add(new OpenApiParameter
                {
                    Name = "If-Match",
                    In = ParameterLocation.Header,
                    Required = true,
                    Description = "Onaylanacak maddelerin özeti (GET /lugat/sources/{source_id} ETag değeri): \"{64 küçük harf onaltılık}\" (yalnız güçlü ve tek etiket).",
                    Schema = new OpenApiSchema { Type = JsonSchemaType.String },
                });
                return Task.CompletedTask;
            })
            .Produces<LugatSourceApprovalResult>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status403Forbidden)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status412PreconditionFailed)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity)
            .ProducesProblem(StatusCodes.Status428PreconditionRequired);

        return editor;
    }

    private static async Task<IResult> GetAsync(
        [FromRoute(Name = "source_id")] string sourceId,
        HttpContext http,
        IcerikDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await LugatSourceStore.SourceExistsAsync(db, sourceId, cancellationToken))
        {
            return NotFound();
        }

        LugatSourceCounts counts = await LugatSourceStore.CountsAsync(db, sourceId, cancellationToken);
        List<LugatSourceItem> items = await LugatSourceStore.LoadScopeAsync(db, sourceId, cancellationToken);
        string digest = LugatSourceApproval.ComputeDigest(sourceId, items);
        http.Response.Headers.ETag = RisaleBookApproval.FormatEtag(digest);
        return EditorJson.Ok(new LugatSourceDto(sourceId, counts.KaynakTotal, items.Count, counts.KaynakApproved, digest));
    }

    private static async Task<IResult> ApproveAsync(
        [FromRoute(Name = "source_id")] string sourceId,
        LugatSourceApproveBody body,
        HttpContext http,
        ClaimsPrincipal user,
        IcerikDbContext db,
        CancellationToken cancellationToken)
    {
        if (!await LugatSourceStore.SourceExistsAsync(db, sourceId, cancellationToken))
        {
            return NotFound();
        }

        Dictionary<string, string[]> errors = new(StringComparer.Ordinal);
        if (RisaleBookApproval.CheckGerekce(body.Gerekce) is { } gerekceError)
        {
            errors["gerekce"] = [gerekceError];
        }
        else
        {
            WritableText.Check(errors, "gerekce", body.Gerekce);
        }

        if (errors.Count > 0)
        {
            return ApiProblem.Validation(errors);
        }

        if (DigestIfMatch.Parse(
            http.Request,
            out string expectedDigest,
            "If-Match başlığı zorunludur; onaylanacak maddelerin özetini (ETag) gönderin.",
            "If-Match yalnız tek ve güçlü bir özet kabul eder: \"{64 küçük harf onaltılık}\" (\"*\", W/ ve liste yok).") is { } headerError)
        {
            return headerError;
        }

        string actor = user.Identity?.Name ?? string.Empty;
        string gerekce = body.Gerekce!;
        DateTime now = (http.RequestServices.GetService<TimeProvider>() ?? TimeProvider.System).GetUtcNow().UtcDateTime;

        // Tek islem: kaynak kilitlenir, durum bu kilit altinda okunur; maddeler, acik review satirlari ve ozet review satiri birlikte
        // yazilir ya da hic yazilmaz. Donen her problem yanitinda islem geri alinir (using).
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await LugatSourceStore.LockAsync(db, sourceId, cancellationToken);
        LugatSourceCounts counts = await LugatSourceStore.CountsAsync(db, sourceId, cancellationToken);
        List<LugatSourceItem> items = await LugatSourceStore.LoadScopeAsync(db, sourceId, cancellationToken);
        LugatSourceAssessment assessment = LugatSourceApproval.Assess(sourceId, checked((int)counts.KaynakTotal), items);

        switch (LugatSourceApproval.Decide(assessment, expectedDigest))
        {
            case LugatSourceApprovalOutcome.NotADefinitionSource:
                return ApiProblem.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    ProblemCodes.OnaylanacakBirimYok,
                    "Kaynakta kaynaklı (origin = kaynak) lügat maddesi yok; toplu onay yalnız tanımlı lügat kaynakları içindir.");
            case LugatSourceApprovalOutcome.NothingToApprove:
                return ApiProblem.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    ProblemCodes.OnaylanacakBirimYok,
                    "Kaynakta onaylanacak tanımlı aday madde yok.");
            case LugatSourceApprovalOutcome.Stale:
                return Stale();
            default:
                break;
        }

        LugatSourceApproveResult written = await LugatSourceStore.ApproveAsync(db, sourceId, actor, gerekce, now, cancellationToken);
        if (written.Approved != assessment.ToApprove)
        {
            // Kilit altinda olmamasi gereken sapma (araya yeni madde girdi); sessizce fazla ya da eksik onaylamak yerine istemci yeniden okusun.
            return Stale();
        }

        Review review = new()
        {
            HedefTablo = ReviewTargets.Source,
            HedefAnahtar = LugatSourceApproval.TargetKey(sourceId),
            Alan = ReviewFields.Status,
            Eylem = ReviewActions.Onayla,
            Onceki = new JsonObject
            {
                ["ozet"] = assessment.Digest,
                ["kaynak_madde_sayisi"] = counts.KaynakTotal,
                ["onaylanacak_madde_sayisi"] = assessment.ToApprove,
                ["onayli_madde_sayisi"] = counts.KaynakApproved,
            }.ToJsonString(EditorJson.Options),
            Onerilen = new JsonObject
            {
                ["status"] = "onayli",
                ["onaylanan_madde_sayisi"] = written.Approved,
                ["kapatilan_review_sayisi"] = written.ReviewsClosed,
            }.ToJsonString(EditorJson.Options),
            Durum = ReviewStatus.Onaylandi,
            Koken = XrefOrigin.Editor,
            Oneren = actor,
            Inceleyen = actor,
            IncelendiAt = now,
            Gerekce = gerekce,
        };
        db.Reviews.Add(review);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return EditorJson.Ok(new LugatSourceApprovalResult(sourceId, review.Id, written.Approved, written.ReviewsClosed, assessment.Digest));
    }

    private static IResult NotFound() =>
        ApiProblem.Create(StatusCodes.Status404NotFound, ProblemCodes.Bulunamadi, "Kaynak bulunamadı.");

    private static IResult Stale() =>
        ApiProblem.Create(
            StatusCodes.Status412PreconditionFailed,
            ProblemCodes.SurumUyusmazligi,
            "Kaynağın onaylanacak maddeleri siz okuduktan sonra değişti; yenileyip yeniden deneyin.");
}
