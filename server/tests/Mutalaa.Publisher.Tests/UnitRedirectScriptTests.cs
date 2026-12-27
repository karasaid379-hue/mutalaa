using System.Text.Json.Nodes;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Text;
using Mutalaa.Publisher.Tests.Support;

namespace Mutalaa.Publisher.Tests;

/// <summary>scripts/sql/unit-redirect.sql (K-47 madde 5): beklenti, tek islem, yineleme, geri donus ve kesin sinirlar. Docker: gercek postgres:18 psql'i.</summary>
public sealed class UnitRedirectScriptTests(PostgresFixture postgres) : IAsyncLifetime
{
    private const string A = "k:deneme:bolum-1:p1";
    private const string B = "k:deneme:bolum-1:p2";
    private const string C = "k:deneme:bolum-1:p3";
    private const string D = "k:deneme:bolum-1:p4";
    private const string Ayah = "q:1:1";

    /// <summary>BMP disi bir harf tasir: 13 kod noktasi, 14 UTF-16 birimi. Sinirlar kod noktasidir.</summary>
    private static readonly string Astral = "Deneme metin" + char.ConvertFromUtf32(0x1D49C);

    private static readonly Dictionary<string, string> Texts = new(StringComparer.Ordinal)
    {
        [A] = Astral,
        [B] = "Deneme iki",
        [C] = "Deneme uc",
        [D] = "Deneme dort",
        [Ayah] = "Deneme bes",
    };

    private TestDatabase _db = null!;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static readonly (string, string) Active = ("etkin", "null");

    public async ValueTask InitializeAsync()
    {
        _db = await postgres.CreateDatabaseAsync("redirect", Ct);
        await _db.MigrateAsync(Ct);
        await _db.ExecuteAsync(
            """
            INSERT INTO icerik.source (slug, tur, baslik, surum, atif_metni)
            VALUES ('deneme', 'kitap', 'Sentetik kaynak (test)', '1', 'Sentetik test verisi (Mutalaa).')
            """,
            Ct);
        foreach ((string anchor, string text) in Texts)
        {
            await _db.ExecuteAsync(
                """
                INSERT INTO icerik.unit (anchor, kind, source_id, ord, metin, marks, content_hash, metin_durumu, attrs, data_version, updated_at)
                VALUES (@a, @k::icerik.unit_kind, 'deneme', 1, @m, '[]'::jsonb, @h, 'onayli', '{}'::jsonb, 'test', '2026-01-01T00:00:00Z')
                """,
                Ct,
                ("a", anchor),
                ("k", anchor == Ayah ? "ayet" : "kitap"),
                ("m", text),
                ("h", ContentHash.Compute(text)));
        }
    }

    public ValueTask DisposeAsync() => _db.DisposeAsync();

    private static JsonObject Row(string anchor, (string, string) next, (string, string)? old = null, int? oldLength = null) =>
        RedirectScript.Row(anchor, ContentHash.Compute(Texts[anchor]), old ?? Active, next, oldLength);

    private static string Nav(string target) => "[{\"anchor\":\"" + target + "\"}]";

    private static string Item(string target, int from, int to, int delta) =>
        FormattableString.Invariant($$"""{"anchor":"{{target}}","from":{{from}},"to":{{to}},"delta":{{delta}}}""");

    private static string Range(string target, int from, int to, int delta) => "[" + Item(target, from, to, delta) + "]";

    private Task SetTextAsync(string anchor, string text, bool withHash = true) => _db.ExecuteAsync(
        "UPDATE icerik.unit SET metin = @m, content_hash = coalesce(@h, content_hash) WHERE anchor = @a",
        Ct,
        ("a", anchor),
        ("m", text),
        ("h", withHash ? ContentHash.Compute(text) : null));

    private Task<RedirectScriptResult> RunAsync(string document, string? direction = null) => RedirectScript.RunAsync(postgres, _db, document, direction, Ct);

    /// <summary>Butun birimlerin betigin dokunabilecegi ve dokunmamasi gereken sutunlari.</summary>
    private async Task<string[]> StateAsync() =>
        [.. await _db.ColumnAsync("SELECT anchor || '|' || status || '|' || coalesce(successors::text, '-') || '|' || metin || '|' || content_hash || '|' || updated_at FROM icerik.unit ORDER BY anchor", Ct)];

    private async Task AssertRefusedAsync(string document, string message, string? direction = null)
    {
        string[] before = await StateAsync();

        RedirectScriptResult result = await RunAsync(document, direction);

        Assert.Equal(3, result.ExitCode);
        Assert.Contains(message, result.Error, StringComparison.Ordinal);
        Assert.Equal(before, await StateAsync());
    }

    [Fact]
    public async Task A_retirement_and_a_split_are_written_once_reported_and_can_be_undone()
    {
        string[] original = await StateAsync();
        string document = RedirectScript.Document(
            Row(A, ("kullanim_disi", "[{\"anchor\":\"" + B + "\",\"from\":0,\"to\":10,\"delta\":0},{\"anchor\":\"" + C + "\"}]")),
            Row(D, ("etkin", Range(C, 11, 20, -11)), oldLength: 20));

        RedirectScriptResult first = await RunAsync(document);

        Assert.True(first.ExitCode == 0, first.Error);
        Assert.Equal((2, 0), (first.Changed, first.AlreadyThere));
        Assert.Equal("ileri", (string)first.Report!["yon"]!);
        JsonNode a = first.Report["satirlar"]![0]!;
        Assert.Equal(A, (string)a["anchor"]!);
        Assert.True((bool)a["degisti"]!);
        Assert.Equal("etkin", (string)a["onceki"]!["status"]!);
        Assert.Null(a["onceki"]!["successors"]);
        Assert.Equal("kullanim_disi", (string)a["sonraki"]!["status"]!);
        Assert.Equal(B, (string)a["sonraki"]!["successors"]![0]!["anchor"]!);
        Assert.Equal(
            ["kullanim_disi|" + B + "|2", "etkin|" + C + "|1"],
            await _db.ColumnAsync("SELECT status || '|' || (successors->0->>'anchor') || '|' || jsonb_array_length(successors) FROM icerik.unit WHERE successors IS NOT NULL ORDER BY anchor", Ct));
        Assert.Equal(2L, await _db.ScalarAsync<long>("SELECT count(*) FROM icerik.unit WHERE updated_at > '2026-01-02'", Ct));

        // Ikinci calistirma: 0 satir, hicbir sutun (updated_at dahil) degismez.
        string[] written = await StateAsync();
        RedirectScriptResult second = await RunAsync(document, "ileri");
        Assert.Equal((0L, 0, 2), (second.ExitCode, second.Changed, second.AlreadyThere));
        Assert.Equal(written, await StateAsync());

        // Ters yon: onceki degerler geri gelir; o da yinelenebilir.
        RedirectScriptResult back = await RunAsync(document, "geri");
        Assert.True(back.ExitCode == 0, back.Error);
        Assert.Equal((2, 0), (back.Changed, back.AlreadyThere));
        Assert.Equal(original.Select(WithoutTime), (await StateAsync()).Select(WithoutTime));
        Assert.Equal((0, 2), ((await RunAsync(document, "geri")) is { } again ? (again.Changed, again.AlreadyThere) : default));

        static string WithoutTime(string row) => row[..row.LastIndexOf('|')];
    }

    [Fact]
    public async Task A_half_applied_input_writes_only_the_missing_rows()
    {
        JsonObject a = Row(A, ("kullanim_disi", Nav(B)));
        Assert.Equal(1, (await RunAsync(RedirectScript.Document(a))).Changed);

        RedirectScriptResult both = await RunAsync(RedirectScript.Document(a, Row(D, ("kullanim_disi", Nav(C)))));

        Assert.Equal((0L, 1, 1), (both.ExitCode, both.Changed, both.AlreadyThere));
    }

    [Fact]
    public async Task One_failed_expectation_undoes_the_whole_input()
    {
        JsonObject good = Row(D, ("kullanim_disi", Nav(C)));
        (string, string) next = ("kullanim_disi", Nav(B));

        JsonObject hash = Row(A, next);
        hash["content_hash"] = new string('0', 64);
        await AssertRefusedAsync(RedirectScript.Document(good, hash), A + ": content_hash tutmuyor");
        await AssertRefusedAsync(RedirectScript.Document(good, Row(A, next, old: ("etkin", Nav(C)))), A + ": beklenen eski deger tutmuyor");
        await AssertRefusedAsync(RedirectScript.Document(good, Row(A, next, old: ("kullanim_disi", Nav(C)))), A + ": beklenen eski deger tutmuyor");
        await AssertRefusedAsync(RedirectScript.Document(good, RedirectScript.Row("k:deneme:bolum-1:p99", new string('0', 64), Active, next)), "p99: birim yok");

        // Geri yonde de: veritabani "yeni" degerde degilse hicbir sey yazilmaz.
        await AssertRefusedAsync(RedirectScript.Document(good, Row(A, next, old: ("etkin", Nav(C)))), "beklenen eski deger tutmuyor", "geri");

        JsonNode count = JsonNode.Parse(RedirectScript.Document(good))!;
        count["satir_sayisi"] = 2;
        await AssertRefusedAsync(count.ToJsonString(), "satir sayisi tutmuyor");
    }

    [Theory]
    [InlineData(0, 13, -3, false)]
    [InlineData(3, 13, -3, true)]
    [InlineData(4, 14, -4, false)]
    [InlineData(0, 11, 0, false)]
    [InlineData(3, 5, -4, false)]
    [InlineData(-1, 5, 1, false)]
    [InlineData(5, 5, 0, false)]
    [InlineData(6, 5, 0, false)]
    public async Task Ranges_are_checked_strictly_in_code_points(int from, int to, int delta, bool accepted)
    {
        // A 13 kod noktasi (14 UTF-16 birimi), B 10 kod noktasi. (0, 13, -3) baslangici sifirin altina tasir, (3, 13, -3) tam oturur,
        // (4, 14, -4) yalniz UTF-16 uzunluguyla gecerdi.
        string document = RedirectScript.Document(Row(A, ("kullanim_disi", Range(B, from, to, delta))));

        if (accepted)
        {
            Assert.Equal(1, (await RunAsync(document)).Changed);
        }
        else
        {
            await AssertRefusedAsync(document, A + ": aralik sinir disi");
        }
    }

    [Theory]
    [InlineData(7, false)]
    [InlineData(6, true)]
    [InlineData(0, true)]
    public async Task A_merge_with_a_delta_that_misses_the_text_is_written_with_a_warning(int delta, bool warned)
    {
        // Hedef "Deneme " (7 kod noktasi) + A'nin metnidir; A'nin son harfi BMP disidir, dilimler kod noktasiyla alinir.
        await SetTextAsync(B, "Deneme " + Astral);

        RedirectScriptResult result = await RunAsync(RedirectScript.Document(Row(A, ("kullanim_disi", Range(B, 0, 13, delta)))));

        Assert.True(result.ExitCode == 0, result.Error);
        Assert.Equal(1, result.Changed);
        if (warned)
        {
            Assert.Contains("WARNING", result.Error, StringComparison.Ordinal);
            Assert.Contains(A + ": tasinan dilim hedefteki dilimle tutmuyor", result.Error, StringComparison.Ordinal);
        }
        else
        {
            Assert.DoesNotContain("WARNING", result.Error, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task A_split_needs_the_length_of_the_text_before_the_split()
    {
        (string, string) next = ("etkin", Range(C, 11, 20, -11));
        await AssertRefusedAsync(RedirectScript.Document(Row(D, next)), "eski_uzunluk zorunlu");
        await AssertRefusedAsync(RedirectScript.Document(Row(D, next, oldLength: 19)), "aralik sinir disi");
        // D'nin kalan metni 11 kod noktasi: 5'ten baslayan aralik eski uzunluga gore sinir icindedir ama kalan metni de tasirdi.
        await AssertRefusedAsync(RedirectScript.Document(Row(D, ("etkin", Range(C, 5, 11, -5)), oldLength: 20)), "kalan metnin icinde basliyor");
        // Ortadan bir parca tasinmis, son iki kod noktasi hicbir yere gitmemis: bolme sondan yapilir.
        await AssertRefusedAsync(RedirectScript.Document(Row(D, ("etkin", Range(C, 11, 18, -11)), oldLength: 20)), "sonuna uzanmiyor");
        // Ayet hedefine aralik tasinmaz.
        await AssertRefusedAsync(RedirectScript.Document(Row(D, ("etkin", Range(Ayah, 11, 20, -11)), oldLength: 20)), "ayet hedefine aralik tasinmaz");
        Assert.Equal(1, (await RunAsync(RedirectScript.Document(Row(D, next, oldLength: 20)))).Changed);

        // Geri cekilen birimde uzunluk satirdaki metindir.
        await AssertRefusedAsync(RedirectScript.Document(Row(A, ("kullanim_disi", Nav(B)), oldLength: 14)), "eski_uzunluk 14, metin 13");
    }

    [Fact]
    public async Task A_split_unit_can_be_split_again_and_then_retired_with_its_old_items_kept()
    {
        string first = Item(C, 11, 20, -11);
        string second = Item(B, 6, 11, -6);
        Assert.Equal(1, (await RunAsync(RedirectScript.Document(Row(D, ("etkin", "[" + first + "]"), oldLength: 20)))).Changed);

        // Ikinci bolme: kalan metin 6 kod noktasi; eski oge (to 20) bu uzunlugu asar ve yine de listede kalir.
        await SetTextAsync(D, "Deneme");
        string again = RedirectScript.Document(RedirectScript.Row(
            D, ContentHash.Compute("Deneme"), ("etkin", "[" + first + "]"), ("etkin", "[" + first + "," + second + "]"), oldLength: 11));
        RedirectScriptResult split = await RunAsync(again);
        Assert.True(split.ExitCode == 0, split.Error);

        string retire = RedirectScript.Document(RedirectScript.Row(
            D, ContentHash.Compute("Deneme"), ("etkin", "[" + first + "," + second + "]"),
            ("kullanim_disi", "[" + first + "," + second + "," + Item(A, 0, 6, 0) + "]")));
        RedirectScriptResult retired = await RunAsync(retire);
        Assert.True(retired.ExitCode == 0, retired.Error);
        Assert.Equal(1, retired.Changed);
    }

    [Fact]
    public async Task A_content_hash_that_does_not_match_the_text_is_refused()
    {
        // Metin kisaltilmis, ozet eski kalmis: girdideki ozet saklananla tutar ama metne uymaz.
        await SetTextAsync(D, "Deneme", withHash: false);
        await AssertRefusedAsync(RedirectScript.Document(Row(D, ("kullanim_disi", Nav(C)))), D + ": content_hash metne uymuyor");

        await SetTextAsync(C, "Deneme", withHash: false);
        await AssertRefusedAsync(RedirectScript.Document(Row(A, ("kullanim_disi", Nav(C)))), "hedefin content_hash degeri metne uymuyor: " + C);
    }

    [Fact]
    public async Task A_unit_of_unchangeable_text_can_be_retired_but_not_split()
    {
        await _db.ExecuteAsync("UPDATE icerik.source SET metin_degismez = true WHERE slug = 'deneme'", Ct);

        await AssertRefusedAsync(RedirectScript.Document(Row(D, ("etkin", Range(C, 11, 20, -11)), oldLength: 20)), "bolunemez");
        Assert.Equal(1, (await RunAsync(RedirectScript.Document(Row(D, ("kullanim_disi", Nav(C)))))).Changed);
    }

    [Theory]
    [InlineData("kullanim_disi", "null", "yonlendirmesi yok")]
    [InlineData("kullanim_disi", "[]", "listesi bos")]
    [InlineData("etkin", "[]", "listesi bos")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p1\"}]", "kendisine")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p99\"}]", "hedef birim yok")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p2\"},{\"anchor\":\"k:deneme:bolum-1:p2\"}]", "iki kez")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p2\",\"from\":0,\"to\":5}]", "birlikte verilir")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p2\",\"from\":0,\"to\":\"5\",\"delta\":0}]", "tamsayi")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p2\",\"from\":0,\"to\":2.5,\"delta\":0}]", "tamsayi")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p2\",\"not\":1}]", "oge gecersiz")]
    [InlineData("kullanim_disi", "[5]", "oge gecersiz")]
    [InlineData("kullanim_disi", "[{\"anchor\":\"k:deneme:bolum-1:p2\",\"from\":0,\"to\":5,\"delta\":0},{\"anchor\":\"k:deneme:bolum-1:p3\",\"from\":4,\"to\":6,\"delta\":0}]", "ortusuyor")]
    [InlineData("yok", "null", "degeri gecersiz")]
    public async Task A_value_that_breaks_the_contract_is_refused(string status, string successors, string message) =>
        await AssertRefusedAsync(RedirectScript.Document(Row(A, (status, successors))), message);

    [Fact]
    public async Task Quran_verses_unreadable_input_and_wrong_arguments_are_refused()
    {
        await AssertRefusedAsync(RedirectScript.Document(Row(Ayah, ("kullanim_disi", Nav(B)))), "ayetinin capasi sabittir");
        string good = RedirectScript.Document(Row(A, ("kullanim_disi", Nav(B))));
        await AssertRefusedAsync(good, "yon ileri ya da geri olmali", "yanlis");
        await AssertRefusedAsync("{bozuk", "json");
        await AssertRefusedAsync("{\"satir_sayisi\":0,\"satirlar\":[]}", "satir sayisi tutmuyor");
        await AssertRefusedAsync(RedirectScript.Document(Row(A, ("kullanim_disi", Nav(B))), Row(A, ("kullanim_disi", Nav(C)))), "iki kez var");
        await AssertRefusedAsync(RedirectScript.Document(Row(A, Active)), "ayni");

        RedirectScriptResult missing = await RedirectScript.RunAsync(postgres, _db, good, null, Ct, withInput: false);
        Assert.Equal(3, missing.ExitCode);
        Assert.Contains("girdi verilmedi", missing.Error, StringComparison.Ordinal);
    }
}
