using System.Security.Claims;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi;
using Mutalaa.Api.Auth;
using Mutalaa.Api.Problems;
using Mutalaa.Api.Validation;
using Mutalaa.Domain.Content;
using Mutalaa.Domain.Links;
using Mutalaa.Domain.Reviews;
using Mutalaa.Infrastructure.Persistence;
using Mutalaa.Infrastructure.Reviews;

namespace Mutalaa.Api.Endpoints;

/// <summary>Toplu onaya girmeyen taslak birimlerin nedene gore sayilari (nedenler ust uste binebilir; <c>toplam</c> her birimi bir kez sayar).</summary>
/// <remarks><c>ocr</c>: <c>ocr_metni</c> isaretli; <c>kalite_uyarisi</c>: OCR disinda herhangi bir <c>attrs.kalite_uyarilari</c> degeri (bir birimde ikisi birlikte olabilir).</remarks>
public sealed record HadisSourceExclusionsDto(int Ocr, int KaliteUyarisi, int Zayif, int AcikUyari, int Toplam);

/// <summary>Hadis kaynaginin toplu durum onayi onizlemesi: sayilar, girmeyenler ve onaylanacak birimlerin ozeti (If-Match degeri).</summary>
/// <param name="SourceId">Kaynak kimligi.</param>
/// <param name="Koleksiyon">Kaynagin tek koleksiyon adi (<c>h:</c> / <c>ht:</c> capalarindan); hic ya da birden cok koleksiyon varsa null.</param>
/// <param name="Koleksiyonlar">Kaynagin koleksiyon adlari.</param>
/// <param name="MetinDegismez">Kaynak bayragi (bilgi; durum onayini engellemez).</param>
/// <param name="HadisBirimSayisi">Kaynagin hadis birimi sayisi (her durumda).</param>
/// <param name="TaslakBirimSayisi">Taslak (etkin) birim sayisi.</param>
/// <param name="OnayliBirimSayisi">Metni onayli birim sayisi.</param>
/// <param name="Sayi">Onaylanacak birim sayisi; POST govdesinde aynen tekrarlanir.</param>
/// <param name="Girmeyen">Toplu onaya girmeyen (tek tek onaylanacak) taslak birimler.</param>
/// <param name="Ozet">Onaylanacak birimlerin ozeti (ETag).</param>
public sealed record HadisSourceDto(
    string SourceId,
    string? Koleksiyon,
    IReadOnlyList<string> Koleksiyonlar,
    bool MetinDegismez,
    int HadisBirimSayisi,
    int TaslakBirimSayisi,
    int OnayliBirimSayisi,
    int Sayi,
    HadisSourceExclusionsDto Girmeyen,
    string Ozet);

/// <summary>
/// Hadis kaynagi toplu onay govdesi (K-53 madde 8): onizlemedeki <c>koleksiyon</c> ve <c>sayi</c> aynen tekrarlanir (koleksiyon onizlemede null
/// ise bos birakilir); <c>gerekce</c> istege baglidir.
/// </summary>
public sealed record HadisSourceApproveBody(string? Koleksiyon, long? Sayi, string? Gerekce);

public sealed record HadisSourceApprovalResult(string SourceId, long ReviewId, int OnaylananBirimSayisi, int KapatilanReviewSayisi, string Ozet);

/// <summary>
/// Hadis kaynagi uclari (K-53 madde 8; BC-95). Onizleme ve onay editor ve admin icindir: hicbir birim otomatik onaylanmaz, ucu cagirmak insan
/// kararidir. Kural <c>Mutalaa.Domain.Reviews.HadisSourceApproval</c>'dadir; sorgular ve tek ifadelik yazma <c>HadisSourceStore</c>'dadir;
/// burada If-Match, govde dogrulamasi, tek islem ve denetim izi vardir. Desen lugat kaynagi onayiyla (<see cref="LugatSourceEndpoints"/>) aynidir.
/// </summary>
public static class HadisSourceEndpoints
{
    private const string DefaultGerekce = "Hadis kaynağı toplu durum onayı (K-53 madde 8).";

    public static RouteGroupBuilder MapHadisSourceEndpoints(this RouteGroupBuilder editor)
    {
        ArgumentNullException.ThrowIfNull(editor);

        RouteGroupBuilder sources = editor.MapGroup("/hadis/sources").WithTags("hadis");

        sources.MapGet("/{source_id}", GetAsync)
            .WithName("getHadisSource")
            .WithSummary("Hadis kaynağının toplu durum onayı önizlemesini (koleksiyon, sayılar, girmeyenler ve onaylanacak birimlerin özeti: ETag) döndürür.")
            .RequireAuthorization(AuthPolicies.Editor)
            .Produces<HadisSourceDto>()
            .ProducesProblem(StatusCodes.Status404NotFound);

        sources.MapPost("/{source_id}", ApproveAsync)
            .WithName("approveHadisSource")
            .WithSummary("Kaynağın taslak hadis birimlerini (OCR metni, kalite uyarısı taşıyanlar, zayıf eşleşme ve uyarılı açık inceleme hariç) tek işlemde onaylar (editor ve admin; If-Match onaylanacak birimlerin özeti).")
            .RequireAuthorization(AuthPolicies.Editor)
            .AddOpenApiOperationTransformer((operation, _, _) =>
            {
                operation.Parameters ??= [];
                operation.Parameters.Add(new OpenApiParameter
                {
                    Name = "If-Match",
                    In = ParameterLocation.Header,
                    Required = true,
                    Description = "Onaylanacak birimlerin özeti (GET /hadis/sources/{source_id} ETag değeri): \"{64 küçük harf onaltılık}\" (yalnız güçlü ve tek etiket).",
                    Schema = new OpenApiSchema { Type = JsonSchemaType.String },
                });
                return Task.CompletedTask;
            })
            .Produces<HadisSourceApprovalResult>()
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
        HadisSourceInfo? source = await HadisSourceStore.FindSourceAsync(db, sourceId, cancellationToken);
        if (source is null)
        {
            return NotFound();
        }

        List<HadisUnitFacts> units = await HadisSourceStore.LoadUnitsAsync(db, sourceId, cancellationToken);
        HadisSourceAssessment assessment = HadisSourceApproval.Assess(units);
        http.Response.Headers.ETag = RisaleBookApproval.FormatEtag(assessment.Digest);
        return EditorJson.Ok(new HadisSourceDto(
            sourceId,
            assessment.Collection,
            assessment.Collections,
            source.MetinDegismez,
            assessment.Total,
            assessment.Draft,
            assessment.Approved,
            assessment.ToApprove,
            new HadisSourceExclusionsDto(assessment.ExcludedOcr, assessment.ExcludedQualityWarning, assessment.ExcludedWeak, assessment.ExcludedOpenWarning, assessment.ExcludedTotal),
            assessment.Digest));
    }

    private static async Task<IResult> ApproveAsync(
        [FromRoute(Name = "source_id")] string sourceId,
        HadisSourceApproveBody body,
        HttpContext http,
        ClaimsPrincipal user,
        IcerikDbContext db,
        CancellationToken cancellationToken)
    {
        HadisSourceInfo? source = await HadisSourceStore.FindSourceAsync(db, sourceId, cancellationToken);
        if (source is null)
        {
            return NotFound();
        }

        Dictionary<string, string[]> errors = new(StringComparer.Ordinal);
        if (body.Sayi is null or < 0)
        {
            errors["sayi"] = ["sayi zorunludur ve negatif olamaz; önizlemedeki değeri aynen yazın."];
        }

        if (body.Gerekce is not null)
        {
            if (RisaleBookApproval.CheckGerekce(body.Gerekce) is { } gerekceError)
            {
                errors["gerekce"] = [gerekceError];
            }
            else
            {
                WritableText.Check(errors, "gerekce", body.Gerekce);
            }
        }

        if (errors.Count > 0)
        {
            return ApiProblem.Validation(errors);
        }

        if (DigestIfMatch.Parse(
            http.Request,
            out string expectedDigest,
            "If-Match başlığı zorunludur; onaylanacak birimlerin özetini (ETag) gönderin.",
            "If-Match yalnız tek ve güçlü bir özet kabul eder: \"{64 küçük harf onaltılık}\" (\"*\", W/ ve liste yok).") is { } headerError)
        {
            return headerError;
        }

        if (TextMutability.IsQuranText(UnitKind.Hadis, source.Tur))
        {
            return ApiProblem.Create(
                StatusCodes.Status422UnprocessableEntity,
                ProblemCodes.DegistirilemezMetin,
                "Kur'an metni kaynağında metin incelemesinin hiçbir onayı verilemez.");
        }

        string actor = user.Identity?.Name ?? string.Empty;
        string gerekce = body.Gerekce ?? DefaultGerekce;
        DateTime now = (http.RequestServices.GetService<TimeProvider>() ?? TimeProvider.System).GetUtcNow().UtcDateTime;

        // Tek islem: kaynak kilitlenir, durum bu kilit altinda okunur; birimler, acik review satirlari ve ozet review satiri birlikte
        // yazilir ya da hic yazilmaz. Donen her problem yanitinda islem geri alinir (using).
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await HadisSourceStore.LockAsync(db, sourceId, cancellationToken);
        List<HadisUnitFacts> units = await HadisSourceStore.LoadUnitsAsync(db, sourceId, cancellationToken);
        HadisSourceAssessment assessment = HadisSourceApproval.Assess(units);

        switch (HadisSourceApproval.Decide(assessment, expectedDigest, body.Koleksiyon, body.Sayi))
        {
            case HadisSourceApprovalOutcome.NoHadisUnits:
                return ApiProblem.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    ProblemCodes.OnaylanacakBirimYok,
                    "Kaynakta hadis birimi (h: ya da ht: çapalı) yok.");
            case HadisSourceApprovalOutcome.NothingToApprove:
                return ApiProblem.Create(
                    StatusCodes.Status422UnprocessableEntity,
                    ProblemCodes.OnaylanacakBirimYok,
                    $"Kaynakta toplu onaylanacak taslak birim yok (taslak {assessment.Draft}, tek tek onaylanacak {assessment.ExcludedTotal}).");
            case HadisSourceApprovalOutcome.Stale:
                return Stale();
            case HadisSourceApprovalOutcome.ConfirmationMismatch:
                return Mismatch(assessment, body);
            default:
                break;
        }

        HadisSourceApproveResult written = await HadisSourceStore.ApproveAsync(db, sourceId, assessment.ToApproveAnchors, actor, gerekce, now, cancellationToken);
        if (written.Approved != assessment.ToApprove)
        {
            // Kilit altinda olmamasi gereken sapma; sessizce fazla ya da eksik onaylamak yerine istemci yeniden okusun.
            return Stale();
        }

        Review review = new()
        {
            HedefTablo = ReviewTargets.Source,
            HedefAnahtar = HadisSourceApproval.TargetKey(sourceId),
            Alan = ReviewFields.Status,
            Eylem = ReviewActions.Onayla,
            Onceki = new JsonObject
            {
                ["ozet"] = assessment.Digest,
                ["koleksiyon"] = assessment.Collection,
                ["hadis_birim_sayisi"] = assessment.Total,
                ["taslak_birim_sayisi"] = assessment.Draft,
                ["onaylanacak_birim_sayisi"] = assessment.ToApprove,
                ["onayli_birim_sayisi"] = assessment.Approved,
                ["girmeyen"] = new JsonObject
                {
                    ["ocr"] = assessment.ExcludedOcr,
                    ["kalite_uyarisi"] = assessment.ExcludedQualityWarning,
                    ["zayif"] = assessment.ExcludedWeak,
                    ["acik_uyari"] = assessment.ExcludedOpenWarning,
                    ["toplam"] = assessment.ExcludedTotal,
                },
            }.ToJsonString(EditorJson.Options),
            Onerilen = new JsonObject
            {
                ["status"] = "onayli",
                ["onaylanan_birim_sayisi"] = written.Approved,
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

        return EditorJson.Ok(new HadisSourceApprovalResult(sourceId, review.Id, written.Approved, written.ReviewsClosed, assessment.Digest));
    }

    private static IResult Mismatch(HadisSourceAssessment assessment, HadisSourceApproveBody body)
    {
        Dictionary<string, string[]> errors = new(StringComparer.Ordinal);
        if (!HadisSourceApproval.CollectionMatches(assessment, body.Koleksiyon))
        {
            errors["koleksiyon"] = ["koleksiyon önizlemedekiyle aynı olmalı (önizlemede koleksiyon yoksa ya da birden çoksa boş bırakın)."];
        }

        if (!HadisSourceApproval.CountMatches(assessment, body.Sayi))
        {
            errors["sayi"] = ["sayi önizlemedeki onaylanacak birim sayısıyla aynı olmalı."];
        }

        return ApiProblem.Validation(errors, "Gövdedeki koleksiyon ve sayı önizlemeyle aynı olmalı; önizlemeyi yenileyip değerleri aynen yazın.");
    }

    private static IResult NotFound() =>
        ApiProblem.Create(StatusCodes.Status404NotFound, ProblemCodes.Bulunamadi, "Kaynak bulunamadı.");

    private static IResult Stale() =>
        ApiProblem.Create(
            StatusCodes.Status412PreconditionFailed,
            ProblemCodes.SurumUyusmazligi,
            "Kaynağın onaylanacak birimleri siz okuduktan sonra değişti; yenileyip yeniden deneyin.");
}
