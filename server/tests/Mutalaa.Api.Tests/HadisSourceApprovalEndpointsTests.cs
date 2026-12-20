using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Reviews;
using Mutalaa.Domain.Text;

namespace Mutalaa.Api.Tests;

/// <summary>
/// POST ve GET /api/v1/hadis/sources/{source_id} (K-53 madde 8; Docker'li): kapsam (yalniz etkin taslak hadis birimleri), girmeyenler (OCR metni,
/// zayif eslesme, uyarili acik inceleme), If-Match ozeti (428, 400, 412), govde dogrulamasi (koleksiyon ve sayi), yetki, tek islemde toplu onay,
/// metnin ve ozetin bayt bayt kalmasi (<c>metin_degismez</c> kaynakta da), acik review satirlarinin kapanmasi ve tek ozet review satiri. Metinler
/// sentetiktir ("Deneme paragrafi N", "بسبس"); gercek hadis metni yoktur.
/// </summary>
public class HadisSourceApprovalEndpointsTests(EditorialDatabase<HadisSourceApprovalEndpointsTests> fixture)
    : ApiTestBase<HadisSourceApprovalEndpointsTests>(fixture), IClassFixture<EditorialDatabase<HadisSourceApprovalEndpointsTests>>
{
    private const string Kaynak = "test-hadis-kaynak";
    private const string Baska = "test-hadis-baska";
    private const string Arapca = "test-hadis-arapca";
    private const string Kuran = "test-hadis-kuran";
    private const string Reason = "Deneme toplu durum onayi gerekcesi";

    // NFC'ye cevrilmemis (ayrik e + birlesik vurgu) sentetik metin: onay metni bayt bayt birakmali.
    private const string Decomposed = "Deneme paragrafi é";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed record Birim(string Source, string Anchor, string Metin, string Hash);

    private async Task ResetAsync()
    {
        await Db.ExecuteAsync("TRUNCATE icerik.review, icerik.unit, icerik.source CASCADE", Ct);
        foreach ((string slug, string tur, bool degismez) in new[]
        {
            (Kaynak, "hadis_ceviri", false),
            (Baska, "hadis_ceviri", false),
            (Arapca, "hadis", true),
            (Kuran, "kuran_metni", false),
        })
        {
            await Db.ExecuteAsync(
                """
                INSERT INTO icerik.source (slug, tur, baslik, surum, atif_metni, metin_degismez)
                VALUES (@s, @t::icerik.source_kind, 'Deneme hadis kaynagi', '1', 'Deneme atif', @d)
                """,
                Ct,
                ("s", slug),
                ("t", tur),
                ("d", degismez));
        }
    }

    private async Task<Birim> SeedUnitAsync(
        string source,
        string anchor,
        string metin = "Deneme paragrafi",
        string kind = "hadis_ceviri",
        string? attrs = null,
        string metinDurumu = "taslak",
        long ord = 1)
    {
        string hash = ContentHash.Compute(metin);
        await Db.ExecuteAsync(
            """
            INSERT INTO icerik.unit (anchor, kind, source_id, ord, metin, attrs, content_hash, data_version, metin_durumu)
            VALUES (@a, @k::icerik.unit_kind, @s, @o, @m, COALESCE(@attrs::jsonb, '{}'::jsonb), @h, 'test', @md::icerik.metin_durumu)
            """,
            Ct,
            ("a", anchor),
            ("k", kind),
            ("s", source),
            ("o", ord),
            ("m", metin),
            ("attrs", (object?)attrs ?? DBNull.Value),
            ("h", hash),
            ("md", metinDurumu));
        return new Birim(source, anchor, metin, hash);
    }

    private async Task<long> SeedReviewAsync(string anchor, string durum = "acik", string? uyariJson = null)
    {
        string onerilen = uyariJson is null
            ? """{"metin":"Deneme paragrafi","content_hash":"x"}"""
            : $$"""{"metin":"Deneme paragrafi","content_hash":"x","uyari":{{uyariJson}}}""";
        return await Db.ScalarAsync<long>(
            """
            INSERT INTO icerik.review (hedef_tablo, hedef_anahtar, alan, eylem, onerilen, koken, oneren, durum, inceleyen)
            VALUES ('unit', @k, 'metin', 'oner', @o::jsonb, 'hat', 'hat', @durum::icerik.inceleme_durumu,
                    CASE WHEN @durum = 'onaylandi' THEN 'onceki@example.test' ELSE NULL END)
            RETURNING id
            """,
            Ct,
            ("k", anchor),
            ("o", onerilen),
            ("durum", durum));
    }

    private static string DigestOf(IEnumerable<Birim> birimler) =>
        HadisSourceApproval.ComputeDigest(birimler.Select(b => (b.Anchor, b.Hash)));

    private static string Etag(string digest) => "\"" + digest + "\"";

    private static HttpRequestMessage Approve(string source, string? ifMatch, string json)
    {
        HttpRequestMessage request = new(HttpMethod.Post, $"/api/v1/hadis/sources/{source}")
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json"),
        };
        if (ifMatch is not null)
        {
            request.Headers.TryAddWithoutValidation("If-Match", ifMatch);
        }

        return request;
    }

    private static string Body(string? koleksiyon, long? sayi, string? gerekce = Reason) =>
        JsonSerializer.Serialize(new Dictionary<string, object?>
        {
            ["koleksiyon"] = koleksiyon,
            ["sayi"] = sayi,
            ["gerekce"] = gerekce,
        });

    private static async Task<JsonElement> ReadAsync(HttpResponseMessage response) => await ApiFactory.ReadJsonAsync(response, Ct);

    private static async Task<string> CodeAsync(HttpResponseMessage response, HttpStatusCode status)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        JsonElement body = await ReadAsync(response);
        string type = body.GetProperty("type").GetString()!;
        Assert.StartsWith("urn:mutalaa:problem:", type, StringComparison.Ordinal);
        string code = type["urn:mutalaa:problem:".Length..];
        Assert.Equal(code, body.GetProperty("kod").GetString());
        return code;
    }

    /// <summary>Durum ve guncelleme zamani disindaki butun sutunlarin ozeti: onay bunlara dokunmamali.</summary>
    private Task<string> FingerprintAsync(string anchor) =>
        Db.ScalarAsync<string>(
            """
            SELECT md5(row(anchor, kind, role, source_id, ord, ayah_range, metin, marks, sentences, attrs, content_hash, rev, status, successors,
                           tr_narrow, tr_wide, tr_stem, ar_norm, data_version, provenance, run_id, created_at)::text)
            FROM icerik.unit WHERE anchor = @a
            """,
            Ct,
            ("a", anchor));

    private Task<string> DurumAsync(string anchor) =>
        Db.ScalarAsync<string>("SELECT metin_durumu::text FROM icerik.unit WHERE anchor = @a", Ct, ("a", anchor));

    private Task<string> ReviewDurumAsync(long id) =>
        Db.ScalarAsync<string>("SELECT durum::text FROM icerik.review WHERE id = @id", Ct, ("id", id));

    private Task<int> CountAsync(string sql) => Db.ScalarAsync<int>(sql, Ct);

    private Task<int> ApprovedCountAsync() => CountAsync("SELECT count(*)::int FROM icerik.unit WHERE metin_durumu = 'onayli'");

    private Task<int> SummaryCountAsync() => CountAsync("SELECT count(*)::int FROM icerik.review WHERE hedef_tablo = 'source'");

    // --- basari ---

    [Fact]
    public async Task An_editor_approves_only_the_clean_draft_hadith_units_of_the_source_and_leaves_ocr_weak_and_warned_units_as_draft()
    {
        await ResetAsync();
        Birim a = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1", Decomposed);
        Birim b = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", "Deneme paragrafi 2");
        Birim c = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3", "Deneme paragrafi 3");
        Birim closedWarning = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:8", "Deneme paragrafi 8");
        Birim emptyWarning = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:9", "Deneme paragrafi 9", attrs: """{"kalite_uyarilari":[]}""");
        Birim qualityOnly = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:13", "Deneme paragrafi 13", attrs: """{"kalite_uyarilari":["kisa"]}""");
        Birim ocr = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:4", "Deneme paragrafi 4", attrs: """{"kalite_uyarilari":["ocr_metni","kisa"]}""");
        Birim weak = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:5", "Deneme paragrafi 5", attrs: """{"eslesme":"zayif","eslesme_nedenleri":["tek_sinyal"]}""");
        Birim warned = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:6", "Deneme paragrafi 6");
        Birim weakAttrOnly = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:7", "Deneme paragrafi 7", attrs: """{"eslesme":"zayif"}""");
        Birim onayli = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:10", "Deneme paragrafi 10", metinDurumu: "onayli");
        Birim incelemede = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:11", "Deneme paragrafi 11", metinDurumu: "incelemede");
        Birim retired = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:12", "Deneme paragrafi 12");
        await Db.ExecuteAsync("UPDATE icerik.unit SET status = 'kullanim_disi', successors = '[]'::jsonb WHERE anchor = @a", Ct, ("a", retired.Anchor));
        Birim otherKind = await SeedUnitAsync(Kaynak, "rn:test-kitap:p1", "Deneme paragrafi 13", kind: "risale");
        Birim otherSource = await SeedUnitAsync(Baska, "ht:deneme:test-a:20", "Deneme paragrafi 20");

        long rA = await SeedReviewAsync(a.Anchor);
        long rB = await SeedReviewAsync(b.Anchor, durum: "uzmanda");
        long rClosedWarning = await SeedReviewAsync(closedWarning.Anchor, durum: "onaylandi", uyariJson: """["tek_sinyal"]""");
        long rEmptyWarning = await SeedReviewAsync(emptyWarning.Anchor, uyariJson: "[]");
        long rOcr = await SeedReviewAsync(ocr.Anchor);
        long rQuality = await SeedReviewAsync(qualityOnly.Anchor);
        long rWeak = await SeedReviewAsync(weak.Anchor, uyariJson: """["tek_sinyal"]""");
        long rWarned = await SeedReviewAsync(warned.Anchor, uyariJson: """["isaretsiz"]""");
        long rOther = await SeedReviewAsync(otherSource.Anchor);

        Birim[] scope = [a, b, c, closedWarning, emptyWarning];
        Birim[] stay = [ocr, qualityOnly, weak, warned, weakAttrOnly, onayli, incelemede, retired, otherKind, otherSource];
        Dictionary<string, string> before = [];
        foreach (Birim u in scope.Concat(stay))
        {
            before[u.Anchor] = await FingerprintAsync(u.Anchor);
        }

        string digest = DigestOf(scope);
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage response = await editor.SendAsync(Approve(Kaynak, Etag(digest), Body("test-a", 5)), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement result = await ReadAsync(response);
        Assert.Equal(Kaynak, result.GetProperty("source_id").GetString());
        Assert.Equal(5, result.GetProperty("onaylanan_birim_sayisi").GetInt32());
        Assert.Equal(3, result.GetProperty("kapatilan_review_sayisi").GetInt32());
        Assert.Equal(digest, result.GetProperty("ozet").GetString());
        long summaryId = result.GetProperty("review_id").GetInt64();

        // Kapsamdakiler onayli; metin, ozet, rev, attrs ve butun ote sutunlar bayt bayt ayni.
        foreach (Birim u in scope)
        {
            Assert.Equal("onayli", await DurumAsync(u.Anchor));
            Assert.Equal(before[u.Anchor], await FingerprintAsync(u.Anchor));
            Assert.Equal(u.Metin, await Db.ScalarAsync<string>("SELECT metin FROM icerik.unit WHERE anchor = @a", Ct, ("a", u.Anchor)));
            Assert.Equal(u.Hash, (await Db.ScalarAsync<string>("SELECT content_hash FROM icerik.unit WHERE anchor = @a", Ct, ("a", u.Anchor))).Trim());
        }

        Assert.False(Decomposed.IsNormalized(NormalizationForm.FormC));

        // Girmeyenler ve baska kaynak, tur, durum: degismedi.
        Assert.Equal("taslak", await DurumAsync(ocr.Anchor));
        Assert.Equal("taslak", await DurumAsync(qualityOnly.Anchor));
        Assert.Equal("taslak", await DurumAsync(weak.Anchor));
        Assert.Equal("taslak", await DurumAsync(warned.Anchor));
        Assert.Equal("taslak", await DurumAsync(weakAttrOnly.Anchor));
        Assert.Equal("onayli", await DurumAsync(onayli.Anchor));
        Assert.Equal("incelemede", await DurumAsync(incelemede.Anchor));
        Assert.Equal("taslak", await DurumAsync(retired.Anchor));
        Assert.Equal("taslak", await DurumAsync(otherKind.Anchor));
        Assert.Equal("taslak", await DurumAsync(otherSource.Anchor));
        foreach (Birim u in stay)
        {
            Assert.Equal(before[u.Anchor], await FingerprintAsync(u.Anchor));
        }

        // Acik (ve uzmanda) review satirlari karar deseniyle kapandi; girmeyenlerin ve baska kaynagin satirlari acik kaldi.
        foreach (long id in new[] { rA, rB, rEmptyWarning })
        {
            Assert.Equal("onaylandi", await ReviewDurumAsync(id));
            Assert.Equal("onayla", await Db.ScalarAsync<string>("SELECT eylem FROM icerik.review WHERE id = @id", Ct, ("id", id)));
            Assert.Equal(ReleaseTestKit.EditorEmail, await Db.ScalarAsync<string>("SELECT inceleyen FROM icerik.review WHERE id = @id", Ct, ("id", id)));
            Assert.Equal(Reason, await Db.ScalarAsync<string>("SELECT gerekce FROM icerik.review WHERE id = @id", Ct, ("id", id)));
            Assert.True(await Db.ScalarAsync<bool>("SELECT incelendi_at IS NOT NULL FROM icerik.review WHERE id = @id", Ct, ("id", id)));
        }

        foreach (long id in new[] { rOcr, rQuality, rWeak, rWarned, rOther })
        {
            Assert.Equal("acik", await ReviewDurumAsync(id));
        }

        Assert.Equal("onceki@example.test", await Db.ScalarAsync<string>("SELECT inceleyen FROM icerik.review WHERE id = @id", Ct, ("id", rClosedWarning)));

        // Tek ozet review satiri.
        Assert.Equal(1, await SummaryCountAsync());
        Assert.Equal("hadis:" + Kaynak, await Db.ScalarAsync<string>("SELECT hedef_anahtar FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal("status", await Db.ScalarAsync<string>("SELECT alan FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal("onayla", await Db.ScalarAsync<string>("SELECT eylem FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal("onaylandi", await ReviewDurumAsync(summaryId));
        Assert.Equal("editor", await Db.ScalarAsync<string>("SELECT koken::text FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(ReleaseTestKit.EditorEmail, await Db.ScalarAsync<string>("SELECT oneren FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(ReleaseTestKit.EditorEmail, await Db.ScalarAsync<string>("SELECT inceleyen FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(Reason, await Db.ScalarAsync<string>("SELECT gerekce FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(digest, await Db.ScalarAsync<string>("SELECT onceki->>'ozet' FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(5, await Db.ScalarAsync<int>("SELECT (onceki->>'onaylanacak_birim_sayisi')::int FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(5, await Db.ScalarAsync<int>("SELECT (onceki->'girmeyen'->>'toplam')::int FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(1, await Db.ScalarAsync<int>("SELECT (onceki->'girmeyen'->>'ocr')::int FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(2, await Db.ScalarAsync<int>("SELECT (onceki->'girmeyen'->>'kalite_uyarisi')::int FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal("onayli", await Db.ScalarAsync<string>("SELECT onerilen->>'status' FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));
        Assert.Equal(3, await Db.ScalarAsync<int>("SELECT (onerilen->>'kapatilan_review_sayisi')::int FROM icerik.review WHERE id = @id", Ct, ("id", summaryId)));

        // Onizleme: onaylanacak kalmadi, girmeyenler nedenleriyle ayni.
        using HttpResponseMessage detail = await editor.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);
        JsonElement body = await ReadAsync(detail);
        Assert.Equal(0, body.GetProperty("sayi").GetInt32());
        Assert.Equal(6, body.GetProperty("onayli_birim_sayisi").GetInt32());
        Assert.Equal(DigestOf([]), body.GetProperty("ozet").GetString());
    }

    [Fact]
    public async Task A_metin_degismez_source_is_approved_without_touching_text_hash_or_any_other_column()
    {
        await ResetAsync();

        // Ayrik harf ve isaret dizisi (NFC'ye cevrilmemis) sentetik Arapca benzeri metin; kaynak bayrakli.
        const string Metin = "بَسْبَس deneme";
        Birim a = await SeedUnitAsync(Arapca, "h:test-a:1", Metin, kind: "hadis");
        Birim b = await SeedUnitAsync(Arapca, "h:test-b:1", "بسبس 2", kind: "hadis");
        Birim done = await SeedUnitAsync(Arapca, "h:test-b:2", "بسبس 3", kind: "hadis", metinDurumu: "onayli");
        Assert.True(await Db.ScalarAsync<bool>("SELECT metin_degismez FROM icerik.source WHERE slug = @s", Ct, ("s", Arapca)));
        string fa = await FingerprintAsync(a.Anchor);
        string fb = await FingerprintAsync(b.Anchor);
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        // Iki koleksiyon: onizlemede koleksiyon bos, govdede de bos.
        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/hadis/sources/{Arapca}", Ct);
        JsonElement preview = await ReadAsync(detail);
        Assert.Equal(JsonValueKind.Null, preview.GetProperty("koleksiyon").ValueKind);
        Assert.Equal(["test-a", "test-b"], preview.GetProperty("koleksiyonlar").EnumerateArray().Select(e => e.GetString()).ToArray());
        Assert.True(preview.GetProperty("metin_degismez").GetBoolean());

        using HttpResponseMessage response = await admin.SendAsync(Approve(Arapca, Etag(DigestOf([a, b])), Body(null, 2, gerekce: null)), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("onayli", await DurumAsync(a.Anchor));
        Assert.Equal("onayli", await DurumAsync(b.Anchor));
        Assert.Equal(fa, await FingerprintAsync(a.Anchor));
        Assert.Equal(fb, await FingerprintAsync(b.Anchor));
        Assert.Equal(Metin, await Db.ScalarAsync<string>("SELECT metin FROM icerik.unit WHERE anchor = @a", Ct, ("a", a.Anchor)));
        Assert.Equal(a.Hash, (await Db.ScalarAsync<string>("SELECT content_hash FROM icerik.unit WHERE anchor = @a", Ct, ("a", a.Anchor))).Trim());
        Assert.Equal(1, await Db.ScalarAsync<int>("SELECT rev FROM icerik.unit WHERE anchor = @a", Ct, ("a", a.Anchor)));
        Assert.Equal(3, await ApprovedCountAsync());
        Assert.Equal(1, await SummaryCountAsync());

        // Gerekce verilmediginde varsayilan metin yazilir.
        Assert.Contains("K-53 madde 8", await Db.ScalarAsync<string>("SELECT gerekce FROM icerik.review WHERE hedef_tablo = 'source'", Ct), StringComparison.Ordinal);
        Assert.Equal(done.Hash, (await Db.ScalarAsync<string>("SELECT content_hash FROM icerik.unit WHERE anchor = @a", Ct, ("a", done.Anchor))).Trim());
    }

    [Fact]
    public async Task A_second_call_with_the_same_digest_finds_nothing_to_approve_and_writes_no_second_summary_row()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string etag = Etag(DigestOf([u]));

        using HttpResponseMessage first = await admin.SendAsync(Approve(Kaynak, etag, Body("test-a", 1)), Ct);
        using HttpResponseMessage second = await admin.SendAsync(Approve(Kaynak, etag, Body("test-a", 1)), Ct);

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(second, HttpStatusCode.UnprocessableEntity));
        Assert.Equal(1, await SummaryCountAsync());
        Assert.Equal(1, await ApprovedCountAsync());
    }

    [Fact]
    public async Task Two_concurrent_approvals_of_the_same_source_produce_exactly_one_success_and_one_summary_row()
    {
        await ResetAsync();
        Birim[] birimler =
        [
            await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1"),
            await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2"),
            await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3"),
        ];
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string etag = Etag(DigestOf(birimler));

        HttpResponseMessage[] responses = await Task.WhenAll(
            admin.SendAsync(Approve(Kaynak, etag, Body("test-a", 3)), Ct),
            admin.SendAsync(Approve(Kaynak, etag, Body("test-a", 3)), Ct));
        try
        {
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
            HttpResponseMessage loser = Assert.Single(responses, r => r.StatusCode != HttpStatusCode.OK);
            Assert.Equal("onaylanacak-birim-yok", await CodeAsync(loser, HttpStatusCode.UnprocessableEntity));
            Assert.Equal(1, await SummaryCountAsync());
            Assert.Equal(3, await ApprovedCountAsync());
        }
        finally
        {
            foreach (HttpResponseMessage response in responses)
            {
                response.Dispose();
            }
        }
    }

    [Fact]
    public async Task A_unit_approved_one_by_one_between_the_preview_and_the_post_makes_the_digest_stale()
    {
        await ResetAsync();
        Birim a = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        Birim b = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string readDigest = DigestOf([a, b]);

        await Db.ExecuteAsync("UPDATE icerik.unit SET metin_durumu = 'onayli' WHERE anchor = @a", Ct, ("a", b.Anchor));

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(readDigest), Body("test-a", 2)), Ct);

        Assert.Equal("surum-uyusmazligi", await CodeAsync(response, HttpStatusCode.PreconditionFailed));
        Assert.Equal("taslak", await DurumAsync(a.Anchor));
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task A_source_at_real_scale_is_approved_in_one_request_with_set_based_writes()
    {
        // Kutub-i Sitte Arapcasi (34.178) ve Turkce kaynaklarin en buyugu (7.143) civarinda sentetik birim ve her birine acik review satiri.
        const int Count = 35_000;
        await ResetAsync();
        await Db.ExecuteAsync(
            """
            INSERT INTO icerik.unit (anchor, kind, source_id, ord, metin, content_hash, data_version)
            SELECT 'ht:deneme:test-a:' || g, 'hadis_ceviri', @s, g, 'Deneme paragrafi ' || g,
                   encode(sha256(convert_to('Deneme paragrafi ' || g, 'UTF8')), 'hex'), 'test'
            FROM generate_series(1, @n) AS g
            """,
            Ct,
            ("s", Kaynak),
            ("n", Count));
        await Db.ExecuteAsync(
            """
            INSERT INTO icerik.review (hedef_tablo, hedef_anahtar, alan, eylem, onerilen, koken, oneren)
            SELECT 'unit', 'ht:deneme:test-a:' || g, 'metin', 'oner', '{"metin":"x","content_hash":"x"}'::jsonb, 'hat', 'hat' FROM generate_series(1, @n) AS g
            """,
            Ct,
            ("n", Count));
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);
        Assert.Equal(Count, (await ReadAsync(detail)).GetProperty("sayi").GetInt32());
        string etag = detail.Headers.ETag!.Tag;

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, etag, Body("test-a", Count)), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement result = await ReadAsync(response);
        Assert.Equal(Count, result.GetProperty("onaylanan_birim_sayisi").GetInt32());
        Assert.Equal(Count, result.GetProperty("kapatilan_review_sayisi").GetInt32());
        Assert.Equal(Count, await ApprovedCountAsync());
        Assert.Equal(0, await CountAsync("SELECT count(*)::int FROM icerik.review WHERE durum = 'acik'"));
    }

    // --- girmeyenler ---

    [Fact]
    public async Task A_source_whose_draft_units_are_all_ocr_weak_or_warned_returns_422_and_nothing_changes()
    {
        await ResetAsync();
        Birim ocr = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1", attrs: """{"kalite_uyarilari":["ocr_metni"]}""");
        Birim weak = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", attrs: """{"eslesme":"zayif"}""");
        Birim warned = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3");
        await SeedReviewAsync(warned.Anchor, uyariJson: """["uzunluk_orani"]""");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf([])), Body("test-a", 0)), Ct);

        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(response, HttpStatusCode.UnprocessableEntity));
        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
        Assert.Equal(1, await CountAsync("SELECT count(*)::int FROM icerik.review WHERE durum = 'acik'"));
        foreach (Birim u in new[] { ocr, weak, warned })
        {
            Assert.Equal("taslak", await DurumAsync(u.Anchor));
        }
    }

    [Fact]
    public async Task The_preview_counts_each_exclusion_reason_separately_and_each_excluded_unit_once()
    {
        await ResetAsync();
        Birim ok = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", attrs: """{"kalite_uyarilari":["ocr_metni"]}""");
        await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3", attrs: """{"kalite_uyarilari":["ocr_metni"],"eslesme":"zayif"}""");
        Birim both = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:4", attrs: """{"kalite_uyarilari":["ocr_metni"],"eslesme":"zayif"}""");
        await SeedReviewAsync(both.Anchor, uyariJson: """["tek_sinyal"]""");
        Birim weak = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:5", attrs: """{"eslesme":"zayif"}""");
        await SeedReviewAsync(weak.Anchor, durum: "uzmanda", uyariJson: """["tek_sinyal"]""");
        Birim warned = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:6");
        await SeedReviewAsync(warned.Anchor, uyariJson: """["isaretsiz"]""");
        await SeedUnitAsync(Kaynak, "ht:deneme:test-a:7", metinDurumu: "onayli");
        await SeedUnitAsync(Kaynak, "ht:deneme:test-a:8", attrs: """{"kalite_uyarilari":["kisa"]}""");
        await SeedUnitAsync(Kaynak, "ht:deneme:test-a:9", attrs: """{"kalite_uyarilari":["ocr_metni","kisa","cumle_sonu_yok"]}""");
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage response = await editor.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement body = await ReadAsync(response);
        Assert.Equal(Kaynak, body.GetProperty("source_id").GetString());
        Assert.Equal("test-a", body.GetProperty("koleksiyon").GetString());
        Assert.False(body.GetProperty("metin_degismez").GetBoolean());
        Assert.Equal(9, body.GetProperty("hadis_birim_sayisi").GetInt32());
        Assert.Equal(8, body.GetProperty("taslak_birim_sayisi").GetInt32());
        Assert.Equal(1, body.GetProperty("onayli_birim_sayisi").GetInt32());
        Assert.Equal(1, body.GetProperty("sayi").GetInt32());
        JsonElement excluded = body.GetProperty("girmeyen");
        Assert.Equal(4, excluded.GetProperty("ocr").GetInt32());
        Assert.Equal(2, excluded.GetProperty("kalite_uyarisi").GetInt32());
        Assert.Equal(3, excluded.GetProperty("zayif").GetInt32());
        Assert.Equal(3, excluded.GetProperty("acik_uyari").GetInt32());
        Assert.Equal(7, excluded.GetProperty("toplam").GetInt32());
        string digest = DigestOf([ok]);
        Assert.Equal(digest, body.GetProperty("ozet").GetString());
        Assert.Equal(Etag(digest), response.Headers.ETag?.Tag);
    }

    [Fact]
    public async Task A_source_without_hadis_units_returns_422_and_its_other_kinds_stay_draft()
    {
        await ResetAsync();
        Birim risale = await SeedUnitAsync(Kaynak, "rn:test-kitap:p1", kind: "risale");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf([])), Body(null, 0)), Ct);

        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(response, HttpStatusCode.UnprocessableEntity));
        Assert.Equal("taslak", await DurumAsync(risale.Anchor));
        Assert.Equal(0, await SummaryCountAsync());

        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);
        JsonElement body = await ReadAsync(detail);
        Assert.Equal(0, body.GetProperty("hadis_birim_sayisi").GetInt32());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("koleksiyon").ValueKind);
    }

    [Fact]
    public async Task A_quran_text_source_cannot_be_approved_through_this_endpoint()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kuran, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kuran, Etag(DigestOf([u])), Body("test-a", 1)), Ct);

        Assert.Equal("degistirilemez-metin", await CodeAsync(response, HttpStatusCode.UnprocessableEntity));
        Assert.Equal("taslak", await DurumAsync(u.Anchor));
        Assert.Equal(0, await SummaryCountAsync());
    }

    // --- govde dogrulamasi: koleksiyon ve sayi ---

    [Theory]
    [InlineData("test-a", 4, "sayi")]
    [InlineData("test-b", 3, "koleksiyon")]
    [InlineData(null, 3, "koleksiyon")]
    public async Task A_collection_or_count_that_differs_from_the_preview_returns_400_with_the_field_and_changes_nothing(string? koleksiyon, long sayi, string field)
    {
        await ResetAsync();
        Birim[] birimler =
        [
            await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1"),
            await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2"),
            await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3"),
        ];
        long review = await SeedReviewAsync(birimler[0].Anchor);
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf(birimler)), Body(koleksiyon, sayi)), Ct);

        Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        JsonElement errors = (await ReadAsync(response)).GetProperty("errors");
        Assert.True(errors.TryGetProperty(field, out _));
        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal("acik", await ReviewDurumAsync(review));
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Theory]
    [InlineData("""{"koleksiyon":"test-a"}""")]
    [InlineData("""{"koleksiyon":"test-a","sayi":null}""")]
    [InlineData("""{"koleksiyon":"test-a","sayi":-1}""")]
    [InlineData("""{"koleksiyon":"test-a","sayi":"3"}""")]
    [InlineData("""{"koleksiyon":"test-a","sayi":3,"gerekce":"   "}""")]
    [InlineData("""{"koleksiyon":"test-a","sayi":3,"gerekce":1}""")]
    [InlineData("""{"koleksiyon":"test-a","sayi":3,"bilinmeyen":1}""")]
    public async Task An_invalid_body_returns_400_dogrulama_and_changes_nothing(string json)
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf([u])), json), Ct);

        Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task A_gerekce_over_2000_code_points_returns_400()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf([u])), Body("test-a", 1, new string('a', 2001))), Ct);

        Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        Assert.Equal(0, await ApprovedCountAsync());
    }

    // --- If-Match ---

    [Fact]
    public async Task A_missing_if_match_returns_428_and_a_malformed_one_returns_400()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string digest = DigestOf([u]);

        using HttpResponseMessage missing = await admin.SendAsync(Approve(Kaynak, null, Body("test-a", 1)), Ct);
        Assert.Equal("surum-gerekli", await CodeAsync(missing, HttpStatusCode.PreconditionRequired));

        foreach (string bad in new[] { "*", "W/" + Etag(digest), digest, Etag(digest.ToUpperInvariant()), Etag(digest) + ", " + Etag(digest), "\"123\"" })
        {
            using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, bad, Body("test-a", 1)), Ct);
            Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        }

        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task A_digest_that_does_not_match_returns_412_and_approves_nothing()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        long review = await SeedReviewAsync(u.Anchor);
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(new string('0', 64)), Body("test-a", 1)), Ct);

        Assert.Equal("surum-uyusmazligi", await CodeAsync(response, HttpStatusCode.PreconditionFailed));
        Assert.Equal("taslak", await DurumAsync(u.Anchor));
        Assert.Equal("acik", await ReviewDurumAsync(review));
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task A_unit_added_or_a_hash_changed_after_the_client_read_the_digest_returns_412()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string readDigest = DigestOf([u]);

        await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", "Deneme paragrafi 2");
        using HttpResponseMessage added = await admin.SendAsync(Approve(Kaynak, Etag(readDigest), Body("test-a", 1)), Ct);
        Assert.Equal("surum-uyusmazligi", await CodeAsync(added, HttpStatusCode.PreconditionFailed));

        await Db.ExecuteAsync("DELETE FROM icerik.unit WHERE anchor = 'ht:deneme:test-a:2'", Ct);
        await Db.ExecuteAsync("UPDATE icerik.unit SET content_hash = @h WHERE anchor = @a", Ct, ("h", new string('9', 64)), ("a", u.Anchor));
        using HttpResponseMessage changed = await admin.SendAsync(Approve(Kaynak, Etag(readDigest), Body("test-a", 1)), Ct);
        Assert.Equal("surum-uyusmazligi", await CodeAsync(changed, HttpStatusCode.PreconditionFailed));

        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    // --- yetki, bulunamadi ---

    [Fact]
    public async Task An_expert_gets_403_and_an_anonymous_caller_401_and_nothing_changes()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient uzman = await ReleaseTestKit.UzmanAsync(Factory, Ct);
        using HttpClient anonymous = Factory.CreateApiClient();
        string etag = Etag(DigestOf([u]));

        using HttpResponseMessage forbidden = await uzman.SendAsync(Approve(Kaynak, etag, Body("test-a", 1)), Ct);
        using HttpResponseMessage unauthorized = await anonymous.SendAsync(Approve(Kaynak, etag, Body("test-a", 1)), Ct);
        using HttpResponseMessage forbiddenGet = await uzman.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);
        using HttpResponseMessage unauthorizedGet = await anonymous.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);

        Assert.Equal("yetki-yok", await CodeAsync(forbidden, HttpStatusCode.Forbidden));
        Assert.Equal("oturum-acilamadi", await CodeAsync(unauthorized, HttpStatusCode.Unauthorized));
        Assert.Equal("yetki-yok", await CodeAsync(forbiddenGet, HttpStatusCode.Forbidden));
        Assert.Equal("oturum-acilamadi", await CodeAsync(unauthorizedGet, HttpStatusCode.Unauthorized));
        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task An_unknown_source_returns_404_for_the_preview_and_the_approval()
    {
        await ResetAsync();
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage approve = await editor.SendAsync(Approve("test-yok", Etag(DigestOf([])), Body(null, 0)), Ct);
        using HttpResponseMessage detail = await editor.GetAsync("/api/v1/hadis/sources/test-yok", Ct);

        Assert.Equal("bulunamadi", await CodeAsync(approve, HttpStatusCode.NotFound));
        Assert.Equal("bulunamadi", await CodeAsync(detail, HttpStatusCode.NotFound));
    }

    // --- inceleme listesi ---

    [Fact]
    public async Task The_summary_row_appears_in_the_review_list_and_cannot_be_decided()
    {
        await ResetAsync();
        Birim u = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        using HttpResponseMessage approved = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf([u])), Body("test-a", 1)), Ct);
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        long id = (await ReadAsync(approved)).GetProperty("review_id").GetInt64();

        using HttpResponseMessage list = await admin.GetAsync("/api/v1/reviews?hedef_tablo=source&durum=onaylandi", Ct);
        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/reviews/{id}", Ct);

        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        JsonElement items = (await ReadAsync(list)).GetProperty("items");
        Assert.Equal(1, items.GetArrayLength());
        Assert.Equal("hadis:" + Kaynak, items[0].GetProperty("hedef_anahtar").GetString());
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);

        using HttpRequestMessage decision = new(HttpMethod.Post, $"/api/v1/reviews/{id}/decision")
        {
            Content = JsonContent.Create(new { karar = "reddedildi", gerekce = "Deneme" }),
        };
        decision.Headers.TryAddWithoutValidation("If-Match", "\"" + (await Db.ScalarAsync<string>("SELECT xmin::text FROM icerik.review WHERE id = @id", Ct, ("id", id))) + "\"");
        using HttpResponseMessage decided = await admin.SendAsync(decision, Ct);
        Assert.Equal("inceleme-desteklenmiyor", await CodeAsync(decided, HttpStatusCode.UnprocessableEntity));
    }

    // --- kalite uyarisi (attrs.kalite_uyarilari bos degilse birim toplu onaya girmez) ---

    // Hattin yazdigi OCR disi degerlerin tamami (yerel veritabaninda sayilanlar ve ocr_uyarilari icindeki aksan_yok).
    [Theory]
    [InlineData("kisa")]
    [InlineData("uzun")]
    [InlineData("cumle_sonu_yok")]
    [InlineData("yerlesim_kaymasi")]
    [InlineData("kucuk_harfle_basliyor")]
    [InlineData("arapca_karisik")]
    [InlineData("bozuk_karakter")]
    [InlineData("aksan_yok")]
    [InlineData("yedek_tarama")]
    [InlineData("farkli_bicem")]
    [InlineData("davudoglu_dolgu")]
    [InlineData("elle_duzeltildi")]
    [InlineData("numara_onarildi")]
    [InlineData("varyant_paylasimli")]
    [InlineData("kismi_turkce")]
    [InlineData("kaynak_bas_eksik")]
    [InlineData("kaynak_metni_uyusmuyor")]
    [InlineData("tekrar_lafiz_farkli")]
    [InlineData("tekrar_metni_daha_uzun")]
    public async Task A_unit_with_any_single_quality_warning_stays_out_of_the_bulk_approval(string warning)
    {
        await ResetAsync();
        Birim clean = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1", "Deneme paragrafi 1");
        Birim warned = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", "Deneme paragrafi 2", attrs: $$"""{"kalite_uyarilari":["{{warning}}"]}""");
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage preview = await editor.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);
        JsonElement body = await ReadAsync(preview);
        Assert.Equal(1, body.GetProperty("sayi").GetInt32());
        Assert.Equal(2, body.GetProperty("taslak_birim_sayisi").GetInt32());
        JsonElement excluded = body.GetProperty("girmeyen");
        Assert.Equal(0, excluded.GetProperty("ocr").GetInt32());
        Assert.Equal(1, excluded.GetProperty("kalite_uyarisi").GetInt32());
        Assert.Equal(0, excluded.GetProperty("zayif").GetInt32());
        Assert.Equal(0, excluded.GetProperty("acik_uyari").GetInt32());
        Assert.Equal(1, excluded.GetProperty("toplam").GetInt32());
        Assert.Equal(DigestOf([clean]), body.GetProperty("ozet").GetString());

        using HttpResponseMessage response = await editor.SendAsync(Approve(Kaynak, Etag(DigestOf([clean])), Body("test-a", 1)), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("onayli", await DurumAsync(clean.Anchor));
        Assert.Equal("taslak", await DurumAsync(warned.Anchor));
    }

    [Fact]
    public async Task A_unit_with_both_ocr_and_quality_warnings_is_counted_once_and_a_second_call_changes_nothing()
    {
        await ResetAsync();
        Birim clean = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1", "Deneme paragrafi 1");
        Birim both = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", "Deneme paragrafi 2", attrs: """{"kalite_uyarilari":["ocr_metni","kisa","uzun"]}""");
        Birim ocrOnly = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3", "Deneme paragrafi 3", attrs: """{"kalite_uyarilari":["ocr_metni"]}""");
        Birim emptyList = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:4", "Deneme paragrafi 4", attrs: """{"kalite_uyarilari":[]}""");
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage preview = await editor.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);
        JsonElement excluded = (await ReadAsync(preview)).GetProperty("girmeyen");
        Assert.Equal(2, excluded.GetProperty("ocr").GetInt32());
        Assert.Equal(1, excluded.GetProperty("kalite_uyarisi").GetInt32());
        Assert.Equal(2, excluded.GetProperty("toplam").GetInt32());

        string digest = DigestOf([clean, emptyList]);
        using HttpResponseMessage first = await editor.SendAsync(Approve(Kaynak, Etag(digest), Body("test-a", 2)), Ct);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal(2, (await ReadAsync(first)).GetProperty("onaylanan_birim_sayisi").GetInt32());
        Assert.Equal(2, await ApprovedCountAsync());

        using HttpResponseMessage second = await editor.SendAsync(Approve(Kaynak, Etag(digest), Body("test-a", 2)), Ct);

        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(second, HttpStatusCode.UnprocessableEntity));
        Assert.Equal(2, await ApprovedCountAsync());
        Assert.Equal(1, await SummaryCountAsync());
        Assert.Equal("taslak", await DurumAsync(both.Anchor));
        Assert.Equal("taslak", await DurumAsync(ocrOnly.Anchor));
    }

    [Fact]
    public async Task A_quality_warning_value_that_is_not_an_array_also_keeps_the_unit_out()
    {
        await ResetAsync();
        Birim clean = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:1", "Deneme paragrafi 1");
        Birim scalar = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:2", "Deneme paragrafi 2", attrs: """{"kalite_uyarilari":"kisa"}""");
        Birim nullValue = await SeedUnitAsync(Kaynak, "ht:deneme:test-a:3", "Deneme paragrafi 3", attrs: """{"kalite_uyarilari":null}""");
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage preview = await editor.GetAsync($"/api/v1/hadis/sources/{Kaynak}", Ct);

        JsonElement body = await ReadAsync(preview);
        Assert.Equal(2, body.GetProperty("sayi").GetInt32());
        Assert.Equal(1, body.GetProperty("girmeyen").GetProperty("kalite_uyarisi").GetInt32());
        Assert.Equal(DigestOf([clean, nullValue]), body.GetProperty("ozet").GetString());
        Assert.Equal("taslak", await DurumAsync(scalar.Anchor));
    }

    // --- hat ile sozlesme ---

    [Fact]
    public void The_pipeline_writes_the_quality_warning_values_the_gate_tests_cover()
    {
        string hadithTr = RepoFiles.ReadUtf8(RepoFiles.PathOf("pipeline/src/mutalaa_pipeline/ingest/hadith_tr.py"));
        foreach (string value in new[] { "kisa", "uzun", "cumle_sonu_yok", "yerlesim_kaymasi", "kucuk_harfle_basliyor" })
        {
            Assert.Contains($"\"{value}\"", hadithTr, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void The_ocr_and_weak_markers_are_the_values_the_pipeline_writes()
    {
        // OCR isareti: her OCR'li Turkce birimde attrs.kalite_uyarilari icinde (ocr_uyarilari ve Buhari OCR dolgusu).
        string ocr = RepoFiles.ReadUtf8(RepoFiles.PathOf("pipeline/src/mutalaa_pipeline/ingest/hadith_tr_ocr.py"));
        Assert.Contains($"uyari = [\"{HadisSourceApproval.OcrMark}\"]", ocr, StringComparison.Ordinal);
        string buhari = RepoFiles.ReadUtf8(RepoFiles.PathOf("pipeline/src/mutalaa_pipeline/ingest/hadith_tr_buhari.py"));
        Assert.Contains($"(\"{HadisSourceApproval.OcrMark}\", *ek_uyari)", buhari, StringComparison.Ordinal);

        // Zayif eslesme: attrs.eslesme = "zayif" ve inceleme satirindaki onerilen.uyari.
        string load = RepoFiles.ReadUtf8(RepoFiles.PathOf("pipeline/src/mutalaa_pipeline/adimlar/hadis.py"));
        Assert.Contains($"attrs[\"eslesme\"] = \"{HadisSourceApproval.WeakLabel}\"", load, StringComparison.Ordinal);
        string export = RepoFiles.ReadUtf8(RepoFiles.PathOf("pipeline/src/mutalaa_pipeline/export/pg_hadis.py"));
        Assert.Contains("onerilen[\"uyari\"] = nedenler", export, StringComparison.Ordinal);
    }
}
