using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Reviews;

namespace Mutalaa.Api.Tests;

/// <summary>
/// POST /api/v1/lugat/sources/{source_id}/approve ve GET /lugat/sources/{source_id} (K-52 madde 17; Docker'li): kapsam (yalniz kaynakli,
/// tanimli aday), If-Match ozeti (428, 400, 412), yetki, tek islemde toplu onay, tanimin bayt bayt kalmasi, acik review satirlarinin kapanmasi
/// ve tek ozet review satiri. Basliksoz ve tanimlar sentetiktir ("deneme-sozcuk", "Deneme tanim N"); gercek lugat metni yoktur.
/// </summary>
public class LugatSourceApprovalEndpointsTests(EditorialDatabase<LugatSourceApprovalEndpointsTests> fixture)
    : ApiTestBase<LugatSourceApprovalEndpointsTests>(fixture), IClassFixture<EditorialDatabase<LugatSourceApprovalEndpointsTests>>
{
    private const string Kaynak = "test-lugat-kaynak";
    private const string Other = "test-lugat-baska";
    private const string Frekans = "test-lugat-frekans";
    private const string Reason = "Deneme toplu onay gerekcesi";

    // NFC'ye cevrilmemis (ayrik e + birlesik vurgu) sentetik tanim: onay tanimi bayt bayt birakmali.
    private const string Decomposed = "Deneme tanim é";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private sealed record Madde(string Source, string Basliksoz, short AnlamNo, string? Tanim, string Status, string Origin, string Hash)
    {
        public string Key => ReviewTargets.LugatKey(Source, AnlamNo, Basliksoz);
    }

    private async Task ResetAsync()
    {
        await Db.ExecuteAsync("TRUNCATE icerik.review, icerik.lugat_madde, icerik.source CASCADE", Ct);
        foreach (string slug in new[] { Kaynak, Other, Frekans })
        {
            await Db.ExecuteAsync(
                """
                INSERT INTO icerik.source (slug, tur, baslik, surum, atif_metni)
                VALUES (@s, 'sozluk', 'Deneme lugat', '1', 'Deneme atif')
                """,
                Ct,
                ("s", slug));
        }
    }

    private async Task<Madde> SeedMaddeAsync(
        string source,
        string basliksoz,
        string? tanim,
        string status = "aday",
        string origin = "kaynak",
        short anlamNo = 1,
        short duzey = 1)
    {
        string hash = LugatMaddeText.ComputeHash(basliksoz, tanim);
        await Db.ExecuteAsync(
            """
            INSERT INTO icerik.lugat_madde (source_id, basliksoz, basliksoz_norm, anlam_no, tanim_tr, duzey, status, origin, version, content_hash, data_version)
            VALUES (@s, @b, @b, @n, @t, @d, @st::icerik.xref_status, @o, '1', @h, 'test')
            """,
            Ct,
            ("s", source),
            ("b", basliksoz),
            ("n", anlamNo),
            ("t", (object?)tanim ?? DBNull.Value),
            ("d", duzey),
            ("st", status),
            ("o", origin),
            ("h", hash));
        return new Madde(source, basliksoz, anlamNo, tanim, status, origin, hash);
    }

    private async Task<long> SeedReviewAsync(string key, string durum = "acik")
    {
        return await Db.ScalarAsync<long>(
            """
            INSERT INTO icerik.review (hedef_tablo, hedef_anahtar, alan, eylem, onerilen, koken, oneren, durum, inceleyen)
            VALUES ('lugat_madde', @k, 'tanim_tr', 'oner', '{"siklik":3}'::jsonb, 'hat', 'hat', @durum::icerik.inceleme_durumu,
                    CASE WHEN @durum = 'acik' THEN NULL ELSE 'gonderen@example.test' END)
            RETURNING id
            """,
            Ct,
            ("k", key),
            ("durum", durum));
    }

    private static string DigestOf(string source, IEnumerable<Madde> maddeler) =>
        LugatSourceApproval.ComputeDigest(source, maddeler.Select(m => new LugatSourceItem(m.AnlamNo, m.Basliksoz, m.Hash)));

    private static string Etag(string digest) => "\"" + digest + "\"";

    private static HttpRequestMessage Approve(string source, string? ifMatch, object? body)
    {
        HttpRequestMessage request = new(HttpMethod.Post, $"/api/v1/lugat/sources/{source}/approve")
        {
            Content = body is null ? null : JsonContent.Create(body),
        };
        if (ifMatch is not null)
        {
            request.Headers.TryAddWithoutValidation("If-Match", ifMatch);
        }

        return request;
    }

    private static object Body(string? gerekce = Reason) => new { gerekce };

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

    private async Task<(string? Tanim, string Hash, string Version, string Origin, string Status)> RowAsync(Madde madde)
    {
        await using Npgsql.NpgsqlConnection connection = await Db.OpenRawConnectionAsync(Ct);
        await using Npgsql.NpgsqlCommand command = new(
            "SELECT tanim_tr, content_hash, version, origin, status::text FROM icerik.lugat_madde WHERE source_id = @s AND basliksoz = @b AND anlam_no = @n",
            connection);
        command.Parameters.AddWithValue("s", madde.Source);
        command.Parameters.AddWithValue("b", madde.Basliksoz);
        command.Parameters.AddWithValue("n", madde.AnlamNo);
        await using Npgsql.NpgsqlDataReader reader = await command.ExecuteReaderAsync(Ct);
        Assert.True(await reader.ReadAsync(Ct));
        return (reader.IsDBNull(0) ? null : reader.GetString(0), reader.GetString(1), reader.GetString(2), reader.GetString(3), reader.GetString(4));
    }

    private async Task<(string Durum, string Eylem, string? Inceleyen, string? Gerekce, bool Incelendi)> ReviewAsync(long id)
    {
        await using Npgsql.NpgsqlConnection connection = await Db.OpenRawConnectionAsync(Ct);
        await using Npgsql.NpgsqlCommand command = new(
            "SELECT durum::text, eylem, inceleyen, gerekce, incelendi_at IS NOT NULL FROM icerik.review WHERE id = @id",
            connection);
        command.Parameters.AddWithValue("id", id);
        await using Npgsql.NpgsqlDataReader reader = await command.ExecuteReaderAsync(Ct);
        Assert.True(await reader.ReadAsync(Ct));
        return (reader.GetString(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetString(3), reader.GetBoolean(4));
    }

    private Task<int> CountAsync(string sql) => Db.ScalarAsync<int>(sql, Ct);

    private Task<int> ApprovedCountAsync() => CountAsync("SELECT count(*)::int FROM icerik.lugat_madde WHERE status = 'onayli'");

    private Task<int> SummaryCountAsync() => CountAsync("SELECT count(*)::int FROM icerik.review WHERE hedef_tablo = 'source'");

    // --- basari ---

    [Fact]
    public async Task An_admin_approves_only_defined_kaynak_candidates_of_the_source_closes_their_open_reviews_and_writes_one_summary_row()
    {
        await ResetAsync();
        Madde a = await SeedMaddeAsync(Kaynak, "deneme-sozcuk-a", Decomposed);
        Madde a2 = await SeedMaddeAsync(Kaynak, "deneme-sozcuk-a", "Deneme tanim 2", anlamNo: 2);
        Madde colon = await SeedMaddeAsync(Kaynak, "deneme:iki-nokta", "Deneme tanim 3");
        Madde level4 = await SeedMaddeAsync(Kaynak, "deneme-duzey-4", "Deneme tanim 4", duzey: 4);
        Madde legacy = await SeedMaddeAsync(Kaynak, "deneme-eski-anahtar", "Deneme tanim 5");
        Madde blank = await SeedMaddeAsync(Kaynak, "deneme-bos-tanim", " \t ");
        Madde editor = await SeedMaddeAsync(Kaynak, "deneme-editor", "Deneme editor tanimi", origin: "editor");
        Madde approved = await SeedMaddeAsync(Kaynak, "deneme-onayli", "Deneme tanim 6", status: "onayli");
        Madde rejected = await SeedMaddeAsync(Kaynak, "deneme-red", "Deneme tanim 7", status: "red");
        Madde hat = await SeedMaddeAsync(Kaynak, "deneme-hat", null, origin: "hat");
        Madde otherSource = await SeedMaddeAsync(Other, "deneme-sozcuk-a", "Deneme tanim 8");

        long rA = await SeedReviewAsync(a.Key);
        long rA2 = await SeedReviewAsync(a2.Key, durum: "uzmanda");
        long rColon = await SeedReviewAsync(colon.Key);
        long rLegacy = await SeedReviewAsync(Kaynak + ":" + legacy.Basliksoz);
        long rClosed = await SeedReviewAsync(approved.Key, durum: "onaylandi");
        long rBlank = await SeedReviewAsync(blank.Key);
        long rEditor = await SeedReviewAsync(editor.Key);
        long rHat = await SeedReviewAsync(hat.Key);
        long rOther = await SeedReviewAsync(otherSource.Key);

        Madde[] scope = [a, a2, colon, level4, legacy];
        string digest = DigestOf(Kaynak, scope);
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(digest), Body()), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement result = await ReadAsync(response);
        Assert.Equal(Kaynak, result.GetProperty("source_id").GetString());
        Assert.Equal(5, result.GetProperty("onaylanan_madde_sayisi").GetInt32());
        Assert.Equal(4, result.GetProperty("kapatilan_review_sayisi").GetInt32());
        Assert.Equal(digest, result.GetProperty("ozet").GetString());
        long summaryId = result.GetProperty("review_id").GetInt64();

        // Kapsamdakiler onayli; tanim, ozet ve koken bayt bayt ayni (NFC yok), surum +1.
        foreach (Madde m in scope)
        {
            var row = await RowAsync(m);
            Assert.Equal("onayli", row.Status);
            Assert.Equal(m.Tanim, row.Tanim);
            Assert.Equal(m.Hash, row.Hash);
            Assert.Equal("kaynak", row.Origin);
            Assert.Equal("2", row.Version);
        }

        Assert.Equal(Decomposed, (await RowAsync(a)).Tanim);
        Assert.False(Decomposed.IsNormalized(NormalizationForm.FormC));

        // Kapsam disindakiler degismedi.
        foreach (Madde m in new[] { blank, editor, approved, rejected, hat, otherSource })
        {
            var row = await RowAsync(m);
            Assert.Equal(m.Status, row.Status);
            Assert.Equal(m.Tanim, row.Tanim);
            Assert.Equal(m.Hash, row.Hash);
            Assert.Equal(m.Origin, row.Origin);
            Assert.Equal("1", row.Version);
        }

        // Acik (ve uzmanda) review satirlari karar deseniyle kapandi; baskalari acik kaldi.
        foreach (long id in new[] { rA, rA2, rColon, rLegacy })
        {
            var review = await ReviewAsync(id);
            Assert.Equal("onaylandi", review.Durum);
            Assert.Equal("onayla", review.Eylem);
            Assert.Equal(ReleaseTestKit.AdminEmail, review.Inceleyen);
            Assert.Equal(Reason, review.Gerekce);
            Assert.True(review.Incelendi);
        }

        foreach (long id in new[] { rBlank, rEditor, rHat, rOther })
        {
            Assert.Equal("acik", (await ReviewAsync(id)).Durum);
        }

        var untouched = await ReviewAsync(rClosed);
        Assert.Equal("onaylandi", untouched.Durum);
        Assert.Equal("gonderen@example.test", untouched.Inceleyen);

        // Tek ozet review satiri.
        Assert.Equal(1, await SummaryCountAsync());
        await using (Npgsql.NpgsqlConnection connection = await Db.OpenRawConnectionAsync(Ct))
        await using (Npgsql.NpgsqlCommand command = new(
            "SELECT id, hedef_anahtar, alan, eylem, durum::text, koken::text, oneren, inceleyen, gerekce, incelendi_at, onceki->>'ozet', (onceki->>'onaylanacak_madde_sayisi')::int, onerilen->>'status', (onerilen->>'kapatilan_review_sayisi')::int FROM icerik.review WHERE hedef_tablo = 'source'",
            connection))
        await using (Npgsql.NpgsqlDataReader reader = await command.ExecuteReaderAsync(Ct))
        {
            Assert.True(await reader.ReadAsync(Ct));
            Assert.Equal(summaryId, reader.GetInt64(0));
            Assert.Equal("lugat:" + Kaynak, reader.GetString(1));
            Assert.Equal("status", reader.GetString(2));
            Assert.Equal("onayla", reader.GetString(3));
            Assert.Equal("onaylandi", reader.GetString(4));
            Assert.Equal("editor", reader.GetString(5));
            Assert.Equal(ReleaseTestKit.AdminEmail, reader.GetString(6));
            Assert.Equal(ReleaseTestKit.AdminEmail, reader.GetString(7));
            Assert.Equal(Reason, reader.GetString(8));
            Assert.False(reader.IsDBNull(9));
            Assert.Equal(digest, reader.GetString(10));
            Assert.Equal(5, reader.GetInt32(11));
            Assert.Equal("onayli", reader.GetString(12));
            Assert.Equal(4, reader.GetInt32(13));
        }

        // Ayrinti: onaylanacak madde kalmadi, ozet bos kapsamin ozeti.
        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/lugat/sources/{Kaynak}", Ct);
        JsonElement body = await ReadAsync(detail);
        Assert.Equal(0, body.GetProperty("onaylanacak_madde_sayisi").GetInt64());
        Assert.Equal(6, body.GetProperty("onayli_madde_sayisi").GetInt64());
        Assert.Equal(DigestOf(Kaynak, []), body.GetProperty("ozet").GetString());
    }

    [Fact]
    public async Task A_second_call_with_the_same_digest_finds_nothing_to_approve_and_writes_no_second_summary_row()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string etag = Etag(DigestOf(Kaynak, [m]));

        using HttpResponseMessage first = await admin.SendAsync(Approve(Kaynak, etag, Body()), Ct);
        using HttpResponseMessage second = await admin.SendAsync(Approve(Kaynak, etag, Body()), Ct);

        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(second, HttpStatusCode.UnprocessableEntity));
        Assert.Equal(1, await SummaryCountAsync());
        Assert.Equal("2", (await RowAsync(m)).Version);
    }

    [Fact]
    public async Task Two_concurrent_approvals_of_the_same_source_produce_exactly_one_success_and_one_summary_row()
    {
        await ResetAsync();
        Madde[] maddeler =
        [
            await SeedMaddeAsync(Kaynak, "deneme-sozcuk-1", "Deneme tanim 1"),
            await SeedMaddeAsync(Kaynak, "deneme-sozcuk-2", "Deneme tanim 2"),
            await SeedMaddeAsync(Kaynak, "deneme-sozcuk-3", "Deneme tanim 3"),
        ];
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string etag = Etag(DigestOf(Kaynak, maddeler));

        HttpResponseMessage[] responses = await Task.WhenAll(
            admin.SendAsync(Approve(Kaynak, etag, Body()), Ct),
            admin.SendAsync(Approve(Kaynak, etag, Body()), Ct));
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
    public async Task A_source_at_real_scale_is_approved_in_one_request_with_set_based_writes()
    {
        // lugat-rnk (76.293) ve lugat-sozluk-rganeyev (1.999) toplamina yakin sentetik madde ve her birine acik review satiri.
        const int Count = 78_292;
        await ResetAsync();
        await Db.ExecuteAsync(
            """
            INSERT INTO icerik.lugat_madde (source_id, basliksoz, basliksoz_norm, anlam_no, tanim_tr, duzey, status, origin, version, content_hash, data_version)
            SELECT @s, 'deneme-' || g, 'deneme-' || g, 1, 'Deneme tanim ' || g, 1, 'aday', 'kaynak', '1',
                   encode(sha256(convert_to('deneme-' || g || E'\n' || 'Deneme tanim ' || g, 'UTF8')), 'hex'), 'test'
            FROM generate_series(1, @n) AS g
            """,
            Ct,
            ("s", Kaynak),
            ("n", Count));
        await Db.ExecuteAsync(
            """
            INSERT INTO icerik.review (hedef_tablo, hedef_anahtar, alan, eylem, koken, oneren)
            SELECT 'lugat_madde', @s || ':1:deneme-' || g, 'tanim_tr', 'oner', 'hat', 'hat' FROM generate_series(1, @n) AS g
            """,
            Ct,
            ("s", Kaynak),
            ("n", Count));
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/lugat/sources/{Kaynak}", Ct);
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);
        Assert.Equal(Count, (await ReadAsync(detail)).GetProperty("onaylanacak_madde_sayisi").GetInt64());
        string etag = detail.Headers.ETag!.Tag;

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, etag, Body()), Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement result = await ReadAsync(response);
        Assert.Equal(Count, result.GetProperty("onaylanan_madde_sayisi").GetInt32());
        Assert.Equal(Count, result.GetProperty("kapatilan_review_sayisi").GetInt32());
        Assert.Equal(Count, await ApprovedCountAsync());
        Assert.Equal(0, await CountAsync("SELECT count(*)::int FROM icerik.review WHERE durum = 'acik'"));
    }

    // --- kapsam disi kaynak (422) ---

    [Fact]
    public async Task A_source_without_kaynak_items_returns_422_and_its_undefined_candidates_stay_aday()
    {
        await ResetAsync();
        Madde hat = await SeedMaddeAsync(Frekans, "deneme-sozcuk", null, origin: "hat");
        long review = await SeedReviewAsync(hat.Key);
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Frekans, Etag(DigestOf(Frekans, [])), Body()), Ct);

        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(response, HttpStatusCode.UnprocessableEntity));
        Assert.Equal("aday", (await RowAsync(hat)).Status);
        Assert.Equal("acik", (await ReviewAsync(review)).Durum);
        Assert.Equal(0, await SummaryCountAsync());

        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/lugat/sources/{Frekans}", Ct);
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);
        Assert.Equal(0, (await ReadAsync(detail)).GetProperty("kaynak_madde_sayisi").GetInt64());
    }

    [Fact]
    public async Task A_source_whose_kaynak_items_are_all_decided_or_blank_returns_422_onaylanacak_birim_yok()
    {
        await ResetAsync();
        await SeedMaddeAsync(Kaynak, "deneme-onayli", "Deneme tanim 1", status: "onayli");
        await SeedMaddeAsync(Kaynak, "deneme-bos", " ");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf(Kaynak, [])), Body()), Ct);

        Assert.Equal("onaylanacak-birim-yok", await CodeAsync(response, HttpStatusCode.UnprocessableEntity));
        Assert.Equal(1, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    // --- If-Match ---

    [Fact]
    public async Task A_missing_if_match_returns_428_and_a_malformed_one_returns_400()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string digest = DigestOf(Kaynak, [m]);

        using HttpResponseMessage missing = await admin.SendAsync(Approve(Kaynak, null, Body()), Ct);
        Assert.Equal("surum-gerekli", await CodeAsync(missing, HttpStatusCode.PreconditionRequired));

        foreach (string bad in new[] { "*", "W/" + Etag(digest), digest, Etag(digest.ToUpperInvariant()), Etag(digest) + ", " + Etag(digest), "\"123\"" })
        {
            using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, bad, Body()), Ct);
            Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        }

        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task A_digest_that_does_not_match_returns_412_and_approves_nothing()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        long review = await SeedReviewAsync(m.Key);
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(new string('0', 64)), Body()), Ct);

        Assert.Equal("surum-uyusmazligi", await CodeAsync(response, HttpStatusCode.PreconditionFailed));
        Assert.Equal("aday", (await RowAsync(m)).Status);
        Assert.Equal("acik", (await ReviewAsync(review)).Durum);
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task An_item_added_or_a_hash_changed_after_the_client_read_the_digest_returns_412()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        string readDigest = DigestOf(Kaynak, [m]);

        await SeedMaddeAsync(Kaynak, "deneme-yeni", "Deneme tanim 2");
        using HttpResponseMessage added = await admin.SendAsync(Approve(Kaynak, Etag(readDigest), Body()), Ct);
        Assert.Equal("surum-uyusmazligi", await CodeAsync(added, HttpStatusCode.PreconditionFailed));

        await Db.ExecuteAsync("DELETE FROM icerik.lugat_madde WHERE basliksoz = 'deneme-yeni'", Ct);
        await Db.ExecuteAsync("UPDATE icerik.lugat_madde SET content_hash = @h WHERE basliksoz = @b", Ct, ("h", new string('9', 64)), ("b", m.Basliksoz));
        using HttpResponseMessage changed = await admin.SendAsync(Approve(Kaynak, Etag(readDigest), Body()), Ct);
        Assert.Equal("surum-uyusmazligi", await CodeAsync(changed, HttpStatusCode.PreconditionFailed));

        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    // --- yetki, dogrulama, bulunamadi ---

    [Fact]
    public async Task An_editor_gets_403_and_an_anonymous_caller_401_and_nothing_changes()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);
        using HttpClient anonymous = Factory.CreateApiClient();
        string etag = Etag(DigestOf(Kaynak, [m]));

        using HttpResponseMessage forbidden = await editor.SendAsync(Approve(Kaynak, etag, Body()), Ct);
        using HttpResponseMessage unauthorized = await anonymous.SendAsync(Approve(Kaynak, etag, Body()), Ct);

        Assert.Equal("yetki-yok", await CodeAsync(forbidden, HttpStatusCode.Forbidden));
        Assert.Equal("oturum-acilamadi", await CodeAsync(unauthorized, HttpStatusCode.Unauthorized));
        Assert.Equal(0, await ApprovedCountAsync());
        Assert.Equal(0, await SummaryCountAsync());
    }

    [Fact]
    public async Task An_unknown_source_returns_404_for_the_detail_and_the_approval()
    {
        await ResetAsync();
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage approve = await admin.SendAsync(Approve("test-yok", Etag(DigestOf("test-yok", [])), Body()), Ct);
        using HttpResponseMessage detail = await admin.GetAsync("/api/v1/lugat/sources/test-yok", Ct);

        Assert.Equal("bulunamadi", await CodeAsync(approve, HttpStatusCode.NotFound));
        Assert.Equal("bulunamadi", await CodeAsync(detail, HttpStatusCode.NotFound));
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"gerekce":"   "}""")]
    [InlineData("""{"gerekce":"Deneme","bilinmeyen":1}""")]
    [InlineData("""{"gerekce":1}""")]
    public async Task An_invalid_body_returns_400_dogrulama_and_changes_nothing(string json)
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        using HttpRequestMessage request = new(HttpMethod.Post, $"/api/v1/lugat/sources/{Kaynak}/approve")
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json"),
        };
        request.Headers.TryAddWithoutValidation("If-Match", Etag(DigestOf(Kaynak, [m])));

        using HttpResponseMessage response = await admin.SendAsync(request, Ct);

        Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        Assert.Equal(0, await ApprovedCountAsync());
    }

    [Fact]
    public async Task A_gerekce_over_2000_code_points_returns_400()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);

        using HttpResponseMessage response = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf(Kaynak, [m])), Body(new string('a', 2001))), Ct);

        Assert.Equal("dogrulama", await CodeAsync(response, HttpStatusCode.BadRequest));
        Assert.Equal(0, await ApprovedCountAsync());
    }

    // --- okuma ucu ve inceleme listesi ---

    [Fact]
    public async Task The_detail_returns_counts_and_the_scope_digest_as_etag_and_body_for_an_editor()
    {
        await ResetAsync();
        Madde a = await SeedMaddeAsync(Kaynak, "deneme-sozcuk-a", "Deneme tanim 1");
        Madde b = await SeedMaddeAsync(Kaynak, "deneme-sozcuk-b", "Deneme tanim 2", anlamNo: 2);
        await SeedMaddeAsync(Kaynak, "deneme-onayli", "Deneme tanim 3", status: "onayli");
        await SeedMaddeAsync(Kaynak, "deneme-editor", "Deneme tanim 4", origin: "editor");
        await SeedMaddeAsync(Other, "deneme-sozcuk-a", "Deneme tanim 5");
        using HttpClient editor = await ReleaseTestKit.EditorAsync(Factory, Ct);

        using HttpResponseMessage response = await editor.GetAsync($"/api/v1/lugat/sources/{Kaynak}", Ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement body = await ReadAsync(response);
        string digest = DigestOf(Kaynak, [a, b]);
        Assert.Equal(Kaynak, body.GetProperty("source_id").GetString());
        Assert.Equal(3, body.GetProperty("kaynak_madde_sayisi").GetInt64());
        Assert.Equal(2, body.GetProperty("onaylanacak_madde_sayisi").GetInt64());
        Assert.Equal(1, body.GetProperty("onayli_madde_sayisi").GetInt64());
        Assert.Equal(digest, body.GetProperty("ozet").GetString());
        Assert.Equal(Etag(digest), response.Headers.ETag?.Tag);
    }

    [Fact]
    public async Task The_summary_row_appears_in_the_review_list_and_cannot_be_decided()
    {
        await ResetAsync();
        Madde m = await SeedMaddeAsync(Kaynak, "deneme-sozcuk", "Deneme tanim 1");
        using HttpClient admin = await ReleaseTestKit.AdminAsync(Factory, Ct);
        using HttpResponseMessage approved = await admin.SendAsync(Approve(Kaynak, Etag(DigestOf(Kaynak, [m])), Body()), Ct);
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        long id = (await ReadAsync(approved)).GetProperty("review_id").GetInt64();

        using HttpResponseMessage list = await admin.GetAsync("/api/v1/reviews?hedef_tablo=source&durum=onaylandi", Ct);
        using HttpResponseMessage detail = await admin.GetAsync($"/api/v1/reviews/{id}", Ct);

        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        JsonElement items = (await ReadAsync(list)).GetProperty("items");
        Assert.Equal(1, items.GetArrayLength());
        Assert.Equal("lugat:" + Kaynak, items[0].GetProperty("hedef_anahtar").GetString());
        Assert.Equal(HttpStatusCode.OK, detail.StatusCode);

        using HttpRequestMessage decision = new(HttpMethod.Post, $"/api/v1/reviews/{id}/decision")
        {
            Content = JsonContent.Create(new { karar = "reddedildi", gerekce = "Deneme" }),
        };
        decision.Headers.TryAddWithoutValidation("If-Match", "\"" + (await Db.ScalarAsync<string>("SELECT xmin::text FROM icerik.review WHERE id = @id", Ct, ("id", id))) + "\"");
        using HttpResponseMessage decided = await admin.SendAsync(decision, Ct);
        Assert.Equal("inceleme-desteklenmiyor", await CodeAsync(decided, HttpStatusCode.UnprocessableEntity));
    }
}
