using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Content;
using Mutalaa.Domain.Links;
using Mutalaa.Domain.Reviews;
using Mutalaa.Domain.Text;
using Mutalaa.Infrastructure.Reviews;

namespace Mutalaa.Api.Tests;

/// <summary>
/// Veri koruma testi (K-53 madde 1, BC-52): <c>source.metin_degismez</c> kaynakli birimin metni hicbir API yolunda NFC'den gecmez ve
/// degismez. Durum onayi (tekil ve toplu) metne dokunmaz; duzenle-onayla ve birim duzeltme ucu 422 <c>degistirilemez-metin</c> alir;
/// ret ve toplu onay uclari (Risale kitabi, lugat kaynagi) metne dokunmaz. Her yoldan sonra metnin kod noktasi dizisi ve
/// <c>content_hash</c> ayni kalir. Metin SENTETIK Arapca harf + sedde + hareke dizisidir (gercek hadis metni degildir): sedde (ccc 33)
/// fetha ya da dammeden (ccc 30, 31) once yazildigi icin NFC bu isaretlerin yerini degistirir (Docker'li).
/// </summary>
public class MetinDegismezProtectionTests(EditorialDatabase<MetinDegismezProtectionTests> fixture)
    : ReviewTestBase<MetinDegismezProtectionTests>(fixture), IClassFixture<EditorialDatabase<MetinDegismezProtectionTests>>
{
    // be + sedde + fetha, iki bosluk, te + sedde + fetha, bosluk, nun + sedde + damme. NFC degil; kanonikleştirme ayrica iki boslugu birlestirir.
    private static readonly string NonNfc = Cp(0x0628, 0x0651, 0x064E, 0x20, 0x20, 0x062A, 0x0651, 0x064E, 0x20, 0x0646, 0x0651, 0x064F);

    private static int _hadithCounter;

    private static string Cp(params int[] codePoints)
    {
        StringBuilder sb = new();
        foreach (int cp in codePoints)
        {
            sb.Append(char.ConvertFromUtf32(cp));
        }

        return sb.ToString();
    }

    private static int[] CodePoints(string text) => [.. text.EnumerateRunes().Select(r => r.Value)];

    private static string HadithAnchor()
    {
        int n = Interlocked.Increment(ref _hadithCounter);
        return "h:test:" + n.ToString(CultureInfo.InvariantCulture);
    }

    private async Task<string> SeedLockedSourceAsync(bool metinDegismez = true)
    {
        Source source = TestData.NewSource();
        source.Tur = SourceKind.Hadis;
        source.MetinDegismez = metinDegismez;
        await using DbSession session = Db.OpenSession();
        session.Context.Add(source);
        await session.Context.SaveChangesAsync(Ct);
        return source.Slug;
    }

    private async Task<(Unit Unit, string Anchor)> SeedLockedUnitAsync(string? sourceId = null)
    {
        string source = sourceId ?? await SeedLockedSourceAsync();
        string anchor = HadithAnchor();
        Unit unit = await SeedUnitAsync(source, UnitKind.Hadis, anchor, NonNfc);
        return (unit, anchor);
    }

    /// <summary>Hattin acabilecegi durum incelemesi: onceki birimin kendi metni; onerilen yok ya da birimin kendi (NFC olmayan) metni.</summary>
    private Task<Review> SeedStatusReviewAsync(Unit unit, bool carriesOwnText) =>
        SaveReviewAsync(new Review
        {
            HedefTablo = ReviewTargets.Unit,
            HedefAnahtar = unit.Anchor.ToString(),
            Alan = ReviewFields.Metin,
            Eylem = ReviewActions.Oner,
            Onceki = Payload(unit.Metin),
            Onerilen = carriesOwnText ? Payload(unit.Metin) : null,
            Koken = XrefOrigin.Hat,
            Oneren = "hat",
        });

    private async Task AssertTextKeptAsync(string anchor)
    {
        (string metin, string hash, int rev, _) = await UnitRowAsync(anchor);
        Assert.Equal(CodePoints(NonNfc), CodePoints(metin));
        Assert.Equal(ContentHash.Compute(NonNfc), hash);
        Assert.Equal(1, rev);
    }

    [Fact]
    public void The_fixture_is_not_nfc_and_canonicalization_would_change_it()
    {
        Assert.NotEqual(CodePoints(NonNfc), CodePoints(NonNfc.Normalize(NormalizationForm.FormC)));
        Assert.NotEqual(NonNfc, TextCanonicalizer.Canonicalize(NonNfc));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_status_approval_approves_the_unit_and_never_touches_its_text(bool carriesOwnText)
    {
        (Unit unit, string anchor) = await SeedLockedUnitAsync();
        Review review = await SeedStatusReviewAsync(unit, carriesOwnText);
        using HttpClient client = await ClientAsync();

        using HttpResponseMessage response = await DecideAsync(client, review.Id, Etag(await XminAsync(review.Id)), Approve());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("onaylandi", (await ReviewRowAsync(review.Id)).Durum);
        Assert.Equal("onayli", (await UnitRowAsync(anchor)).Durum);
        await AssertTextKeptAsync(anchor);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task An_edit_and_approve_is_a_422_and_the_text_stays(bool sameText)
    {
        (Unit unit, string anchor) = await SeedLockedUnitAsync();
        Review review = await SeedStatusReviewAsync(unit, carriesOwnText: false);
        using HttpClient client = await ClientAsync();

        using HttpResponseMessage response = await DecideAsync(
            client,
            review.Id,
            Etag(await XminAsync(review.Id)),
            Approve(duzenlenen: new { metin = sameText ? NonNfc : Proposed }));

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("degistirilemez-metin", await ProblemCodeAsync(response));
        Assert.Equal("acik", (await ReviewRowAsync(review.Id)).Durum);
        Assert.Equal("taslak", (await UnitRowAsync(anchor)).Durum);
        await AssertTextKeptAsync(anchor);
    }

    [Fact]
    public async Task A_review_that_would_change_the_text_cannot_be_approved()
    {
        (Unit unit, string anchor) = await SeedLockedUnitAsync();
        Review review = await SeedUnitReviewAsync(unit, proposed: Proposed);
        using HttpClient client = await ClientAsync();

        using HttpResponseMessage response = await DecideAsync(client, review.Id, Etag(await XminAsync(review.Id)), Approve());

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("degistirilemez-metin", await ProblemCodeAsync(response));
        await AssertTextKeptAsync(anchor);
    }

    [Fact]
    public async Task A_rejection_is_allowed_and_the_text_stays()
    {
        (Unit unit, string anchor) = await SeedLockedUnitAsync();
        Review review = await SeedUnitReviewAsync(unit, proposed: Proposed);
        using HttpClient client = await ClientAsync();

        using HttpResponseMessage response = await DecideAsync(client, review.Id, Etag(await XminAsync(review.Id)), Reject());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("reddedildi", (await ReviewRowAsync(review.Id)).Durum);
        await AssertTextKeptAsync(anchor);
    }

    [Fact]
    public async Task A_bulk_status_approval_approves_the_unit_and_never_touches_its_text()
    {
        (Unit unit, string anchor) = await SeedLockedUnitAsync();
        Review review = await SeedStatusReviewAsync(unit, carriesOwnText: true);
        using HttpClient client = await ClientAsync();
        object item = new { id = review.Id, xmin = await XminAsync(review.Id), karar = "onaylandi", gerekce = "Toplu gerekce" };

        using HttpResponseMessage response = await client.PostAsJsonAsync("/api/v1/reviews/decisions", new { kararlar = new[] { item } }, Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("onayli", (await UnitRowAsync(anchor)).Durum);
        await AssertTextKeptAsync(anchor);
    }

    [Fact]
    public async Task A_bulk_edit_and_approve_is_a_422_and_the_text_stays()
    {
        (Unit unit, string anchor) = await SeedLockedUnitAsync();
        Review review = await SeedStatusReviewAsync(unit, carriesOwnText: false);
        using HttpClient client = await ClientAsync();
        object item = new { id = review.Id, xmin = await XminAsync(review.Id), karar = "onaylandi", gerekce = "Toplu gerekce", duzenlenen = new { metin = Proposed } };

        using HttpResponseMessage response = await client.PostAsJsonAsync("/api/v1/reviews/decisions", new { kararlar = new[] { item } }, Ct);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("degistirilemez-metin", await ProblemCodeAsync(response));
        await AssertTextKeptAsync(anchor);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task The_unit_correction_endpoint_is_a_422_and_opens_no_review(bool sameText)
    {
        (_, string anchor) = await SeedLockedUnitAsync();
        using HttpClient client = await ClientAsync();

        using HttpResponseMessage response = await client.PostAsJsonAsync(
            "/api/v1/units/" + Uri.EscapeDataString(anchor) + "/corrections",
            new { metin = sameText ? NonNfc : Proposed, gerekce = "Deneme duzeltmesi" },
            Ct);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Equal("degistirilemez-metin", await ProblemCodeAsync(response));
        Assert.Equal(0L, await Db.ScalarAsync<long>("SELECT count(*) FROM icerik.review WHERE hedef_anahtar = @a", Ct, ("a", anchor)));
        await AssertTextKeptAsync(anchor);
    }

    [Fact]
    public async Task The_bulk_approval_stores_of_risale_books_and_lugat_sources_never_touch_the_unit()
    {
        string source = await SeedLockedSourceAsync();
        (_, string anchor) = await SeedLockedUnitAsync(source);

        await using (DbSession session = Db.OpenSession())
        {
            await using var transaction = await session.Context.Database.BeginTransactionAsync(Ct);

            // Risale kitap onayi yalniz kind = 'risale' birimlerin metin_durumu'na yazar; capa listede olsa bile hadis birimi degismez.
            Assert.Equal(0, await RisaleBookStore.ApproveDraftsAsync(session.Context, [anchor], DateTime.UtcNow, Ct));

            // Lugat toplu onayi yalniz lugat_madde satirlarina yazar.
            LugatSourceApproveResult lugat = await LugatSourceStore.ApproveAsync(session.Context, source, EditorAEmail, "Deneme gerekcesi", DateTime.UtcNow, Ct);
            Assert.Equal(0, lugat.Approved);
            await transaction.CommitAsync(Ct);
        }

        Assert.Equal("taslak", (await UnitRowAsync(anchor)).Durum);
        await AssertTextKeptAsync(anchor);
    }

    [Fact]
    public async Task The_unit_detail_marks_the_text_as_locked_but_the_flagless_source_stays_correctable()
    {
        (_, string locked) = await SeedLockedUnitAsync();
        string open = await SeedLockedSourceAsync(metinDegismez: false);
        (_, string correctable) = await SeedLockedUnitAsync(open);
        using HttpClient client = await ClientAsync();

        JsonElement lockedBody = await ApiFactory.ReadJsonAsync(await client.GetAsync("/api/v1/units/" + Uri.EscapeDataString(locked), Ct), Ct);
        JsonElement openBody = await ApiFactory.ReadJsonAsync(await client.GetAsync("/api/v1/units/" + Uri.EscapeDataString(correctable), Ct), Ct);

        Assert.False(lockedBody.GetProperty("duzeltilebilir").GetBoolean());
        Assert.True(lockedBody.GetProperty("metin_degismez").GetBoolean());
        Assert.Equal(CodePoints(NonNfc), CodePoints(lockedBody.GetProperty("metin").GetString()!));
        Assert.True(openBody.GetProperty("duzeltilebilir").GetBoolean());
        Assert.False(openBody.GetProperty("metin_degismez").GetBoolean());
    }

    [Fact]
    public async Task The_source_endpoints_carry_the_flag()
    {
        string locked = await SeedLockedSourceAsync();
        string open = await SeedLockedSourceAsync(metinDegismez: false);
        using HttpClient client = await ClientAsync();

        JsonElement lockedBody = await ApiFactory.ReadJsonAsync(await client.GetAsync("/api/v1/sources/" + locked, Ct), Ct);
        JsonElement list = await ApiFactory.ReadJsonAsync(await client.GetAsync("/api/v1/sources", Ct), Ct);

        Assert.True(lockedBody.GetProperty("metin_degismez").GetBoolean());
        JsonElement openItem = list.EnumerateArray().Single(s => s.GetProperty("slug").GetString() == open);
        Assert.False(openItem.GetProperty("metin_degismez").GetBoolean());
    }
}
