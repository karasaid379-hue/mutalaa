using Microsoft.Extensions.Primitives;
using Mutalaa.Api.Problems;
using Mutalaa.Domain.Reviews;

namespace Mutalaa.Api.Endpoints;

/// <summary>
/// Icerik ozeti tasiyan <c>If-Match</c> basligi (kitap onayi ve lugat kaynagi onayi; K-48 deseni). Yalniz <c>"{64 kucuk harf onaltilik}"</c>
/// bicimindeki tek ve guclu etiket gecerlidir (<see cref="RisaleBookApproval.TryParseEtag"/>).
/// </summary>
internal static class DigestIfMatch
{
    /// <summary>Baslik yoksa 428 <c>surum-gerekli</c>; <c>*</c>, zayif etiket, liste ya da bozuk bicim 400 <c>dogrulama</c>; gecerliyse null.</summary>
    /// <param name="request">Istek.</param>
    /// <param name="digest">Gecerliyse ozet.</param>
    /// <param name="missingDetail">428 yanitinin <c>detail</c> metni.</param>
    /// <param name="invalidDetail">400 yanitinin <c>detail</c> metni.</param>
    public static IResult? Parse(HttpRequest request, out string digest, string missingDetail, string invalidDetail)
    {
        digest = string.Empty;
        StringValues values = request.Headers.IfMatch;
        if (values.Count == 0 || (values.Count == 1 && string.IsNullOrWhiteSpace(values[0])))
        {
            return ApiProblem.Create(StatusCodes.Status428PreconditionRequired, ProblemCodes.SurumGerekli, missingDetail);
        }

        if (values.Count == 1 && RisaleBookApproval.TryParseEtag(values[0], out digest))
        {
            return null;
        }

        return ApiProblem.Create(StatusCodes.Status400BadRequest, ProblemCodes.Dogrulama, invalidDetail);
    }
}
