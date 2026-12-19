using System.Net;
using System.Text.Json;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Content;

namespace Mutalaa.Api.Tests;

/// <summary>
/// /api/v1/units hadis suzgecleri (koleksiyon, numara_sistemi, numara, kitap_no, bab_no) ve birim ayrintisindaki <c>hadis</c> alani (K-53 madde 2 ve 3;
/// Docker'li). Metinler, numaralar ve kitap adlari sentetiktir; gercek hadis metni yoktur.
/// </summary>
public class UnitHadithEndpointsTests(EditorialDatabase<UnitHadithEndpointsTests> fixture)
    : EditorApiTestBase<UnitHadithEndpointsTests>(fixture), IClassFixture<EditorialDatabase<UnitHadithEndpointsTests>>
{
    private const string Arabic = "test-hadis-ar";
    private const string TurkishOne = "test-hadis-tr1";
    private const string TurkishTwo = "test-hadis-tr2";

    // Iki koleksiyon (test-a, test-b), Arapca (h:) ve iki ceviri (ht:) birim. Numaralama: kaynak-baski (1:1) ve diyanet (birlesik: 7 -> iki hadis).
    private async Task<HttpClient> SeedAsync()
    {
        HttpClient client = await LoginEditorAsync();
        await Db.ExecuteAsync("TRUNCATE icerik.hadith_number_map, icerik.hadith_location", Ct);
        await SeedSourceAsync(Arabic, SourceKind.Hadis, s => s.MetinDegismez = true);
        await SeedSourceAsync(TurkishOne, SourceKind.HadisCeviri);
        await SeedSourceAsync(TurkishTwo, SourceKind.HadisCeviri);

        await SeedUnitAsync(Arabic, "h:test-a:1", "بسبس أ", UnitKind.Hadis, 1);
        await SeedUnitAsync(Arabic, "h:test-a:2", "بسبس ب", UnitKind.Hadis, 2);
        await SeedUnitAsync(Arabic, "h:test-b:1", "بسبس ت", UnitKind.Hadis, 3);
        await SeedUnitAsync(TurkishOne, "ht:deneme-bir:test-a:1", "Deneme paragrafı 1", UnitKind.HadisCeviri, 1);
        await SeedUnitAsync(TurkishOne, "ht:deneme-bir:test-a:2", "Deneme paragrafı 2", UnitKind.HadisCeviri, 2);
        await SeedUnitAsync(TurkishTwo, "ht:deneme-iki:test-a:1", "Deneme paragrafı 3", UnitKind.HadisCeviri, 1);
        await SeedUnitAsync(TurkishOne, "ht:deneme-bir:test-b:1", "Deneme paragrafı 4", UnitKind.HadisCeviri, 3);

        await Map("test-a", "kaynak-baski", "1", "h:test-a:1");
        await Map("test-a", "kaynak-baski", "2", "h:test-a:2");
        await Map("test-a", "diyanet", "7", "h:test-a:1", "birlesik", 0);
        await Map("test-a", "diyanet", "7", "h:test-a:2", "birlesik", 1);
        await Map("test-b", "kaynak-baski", "1", "h:test-b:1");

        await Place("h:test-a:1", 1, "Deneme kitabı 1", 1, "Deneme bâbı 1");
        await Place("h:test-a:2", 1, "Deneme kitabı 1", null, null);
        await Place("h:test-b:1", 1, "Başka kitap", 4, "Başka bâb");
        return client;
    }

    private Task Map(string collection, string system, string number, string anchor, string iliski = "tam", int ord = 0) =>
        Db.ExecuteAsync(
            "INSERT INTO icerik.hadith_number_map (collection, system, number, anchor, iliski, ord) VALUES (@c, @s, @n, @a, @i, @o)",
            Ct,
            ("c", collection),
            ("s", system),
            ("n", number),
            ("a", anchor),
            ("i", iliski),
            ("o", ord));

    private Task Place(string anchor, int? bookNo, string? bookName, int? babNo, string? babName) =>
        Db.ExecuteAsync(
            "INSERT INTO icerik.hadith_location (anchor, book_no, book_name, bab_no, bab_name, ord) VALUES (@a, @bn, @bm, @cn, @cm, 1)",
            Ct,
            ("a", anchor),
            ("bn", bookNo),
            ("bm", bookName),
            ("cn", babNo),
            ("cm", babName));

    private static async Task<string[]> AnchorsAsync(HttpClient client, string query)
    {
        using HttpResponseMessage response = await client.GetAsync("/api/v1/units" + query, Ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        JsonElement list = await ReadAsync(response);
        return [.. list.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("anchor").GetString()!)];
    }

    private static async Task<JsonElement> DetailAsync(HttpClient client, string anchor)
    {
        using HttpResponseMessage response = await client.GetAsync("/api/v1/units/" + Uri.EscapeDataString(anchor), Ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await ReadAsync(response);
    }

    // Suzgecler

    [Fact]
    public async Task The_collection_filter_takes_arabic_and_translated_units_of_that_collection_only()
    {
        using HttpClient client = await SeedAsync();

        string[] a = await AnchorsAsync(client, "?koleksiyon=test-a");
        string[] b = await AnchorsAsync(client, "?koleksiyon=test-b");

        Assert.Equal(
            ["h:test-a:1", "h:test-a:2", "ht:deneme-bir:test-a:1", "ht:deneme-bir:test-a:2", "ht:deneme-iki:test-a:1"],
            a.Order(StringComparer.Ordinal));
        Assert.Equal(["h:test-b:1", "ht:deneme-bir:test-b:1"], b.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task The_number_filter_follows_the_number_map_including_a_merged_number_and_never_matches_other_collections()
    {
        using HttpClient client = await SeedAsync();

        // Birlesik numara: ayni (sistem, numara) iki hadise gider.
        Assert.Equal(["h:test-a:1", "h:test-a:2"], (await AnchorsAsync(client, "?koleksiyon=test-a&numara_sistemi=diyanet&numara=7")).Order(StringComparer.Ordinal));
        Assert.Equal(["h:test-a:2"], await AnchorsAsync(client, "?koleksiyon=test-a&numara_sistemi=kaynak-baski&numara=2"));
        Assert.Empty(await AnchorsAsync(client, "?koleksiyon=test-a&numara_sistemi=diyanet&numara=8"));

        // Numara yalniz sistemsiz ya da yalniz sistemli de verilebilir.
        Assert.Equal(["h:test-a:1", "h:test-b:1"], (await AnchorsAsync(client, "?numara=1")).Order(StringComparer.Ordinal));
        Assert.Equal(["h:test-a:1", "h:test-a:2"], (await AnchorsAsync(client, "?numara_sistemi=diyanet")).Order(StringComparer.Ordinal));

        // Numara satiri baska koleksiyonun hadisini getirmez.
        Assert.Equal(["h:test-b:1"], await AnchorsAsync(client, "?koleksiyon=test-b&numara=1"));
    }

    [Fact]
    public async Task The_book_and_bab_filters_read_the_location_table_and_need_a_collection()
    {
        using HttpClient client = await SeedAsync();

        Assert.Equal(["h:test-a:1", "h:test-a:2"], (await AnchorsAsync(client, "?koleksiyon=test-a&kitap_no=1")).Order(StringComparer.Ordinal));
        Assert.Equal(["h:test-a:1"], await AnchorsAsync(client, "?koleksiyon=test-a&kitap_no=1&bab_no=1"));
        Assert.Equal(["h:test-b:1"], await AnchorsAsync(client, "?koleksiyon=test-b&bab_no=4"));
        Assert.Empty(await AnchorsAsync(client, "?koleksiyon=test-a&bab_no=4"));
    }

    [Fact]
    public async Task Hadith_filters_combine_with_source_and_prefix_and_keep_paging_stable()
    {
        using HttpClient client = await SeedAsync();

        Assert.Equal(["ht:deneme-iki:test-a:1"], await AnchorsAsync(client, "?source=" + TurkishTwo + "&koleksiyon=test-a"));
        Assert.Equal(["h:test-a:1", "h:test-a:2"], (await AnchorsAsync(client, "?prefix=h:&koleksiyon=test-a")).Order(StringComparer.Ordinal));

        using HttpResponseMessage first = await client.GetAsync("/api/v1/units?koleksiyon=test-a&limit=2", Ct);
        JsonElement page = await ReadAsync(first);
        string cursor = page.GetProperty("next_cursor").GetString()!;
        using HttpResponseMessage second = await client.GetAsync("/api/v1/units?koleksiyon=test-a&limit=2&cursor=" + Uri.EscapeDataString(cursor), Ct);
        JsonElement rest = await ReadAsync(second);

        string[] all =
        [
            .. page.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("anchor").GetString()!),
            .. rest.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("anchor").GetString()!),
        ];
        Assert.Equal(4, all.Length);
        Assert.Equal(all.Length, all.Distinct(StringComparer.Ordinal).Count());
    }

    [Theory]
    [InlineData("koleksiyon=Test-A")]
    [InlineData("koleksiyon=test_a")]
    [InlineData("koleksiyon=test%25")]
    [InlineData("koleksiyon=-test")]
    [InlineData("kitap_no=1")]
    [InlineData("bab_no=1")]
    [InlineData("koleksiyon=test-a&kitap_no=-1")]
    [InlineData("koleksiyon=test-a&bab_no=-1")]
    [InlineData("numara=a%00b")]
    public async Task Invalid_hadith_filters_are_400_validation_problems(string query)
    {
        using HttpClient client = await SeedAsync();

        using HttpResponseMessage response = await client.GetAsync("/api/v1/units?" + query, Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task A_non_numeric_book_number_is_a_binding_error_not_a_server_error()
    {
        using HttpClient client = await SeedAsync();

        using HttpResponseMessage response = await client.GetAsync("/api/v1/units?koleksiyon=test-a&kitap_no=bir", Ct);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    // Ayrinti

    [Fact]
    public async Task An_arabic_hadith_detail_carries_place_numbers_and_every_loaded_translation()
    {
        using HttpClient client = await SeedAsync();

        JsonElement unit = await DetailAsync(client, "h:test-a:1");

        Assert.True(unit.GetProperty("metin_degismez").GetBoolean());
        Assert.False(unit.GetProperty("duzeltilebilir").GetBoolean());
        JsonElement hadith = unit.GetProperty("hadis");
        Assert.Equal(["konum", "numaralar", "karsiliklar"], hadith.EnumerateObject().Select(p => p.Name));
        JsonElement place = hadith.GetProperty("konum");
        Assert.Equal(["kitap_no", "kitap_adi", "bab_no", "bab_adi"], place.EnumerateObject().Select(p => p.Name));
        Assert.Equal(1, place.GetProperty("kitap_no").GetInt32());
        Assert.Equal("Deneme kitabı 1", place.GetProperty("kitap_adi").GetString());
        Assert.Equal(1, place.GetProperty("bab_no").GetInt32());
        Assert.Equal("Deneme bâbı 1", place.GetProperty("bab_adi").GetString());

        // Numaralar (sistem, numara, ord) sirasiyla; birlesik numara iliskisiyle gelir.
        JsonElement[] numbers = [.. hadith.GetProperty("numaralar").EnumerateArray()];
        Assert.Equal(["diyanet:7:birlesik", "kaynak-baski:1:tam"], numbers.Select(n => $"{n.GetProperty("sistem").GetString()}:{n.GetProperty("numara").GetString()}:{n.GetProperty("iliski").GetString()}"));

        Assert.Equal(
            ["ht:deneme-bir:test-a:1", "ht:deneme-iki:test-a:1"],
            hadith.GetProperty("karsiliklar").EnumerateArray().Select(a => a.GetString()));
    }

    [Fact]
    public async Task A_translation_detail_shows_the_place_and_numbers_of_its_arabic_hadith_and_points_back_to_it()
    {
        using HttpClient client = await SeedAsync();

        JsonElement unit = await DetailAsync(client, "ht:deneme-iki:test-a:1");

        Assert.False(unit.GetProperty("metin_degismez").GetBoolean());
        JsonElement hadith = unit.GetProperty("hadis");
        Assert.Equal("Deneme kitabı 1", hadith.GetProperty("konum").GetProperty("kitap_adi").GetString());
        Assert.Equal(2, hadith.GetProperty("numaralar").GetArrayLength());
        Assert.Equal(["h:test-a:1"], hadith.GetProperty("karsiliklar").EnumerateArray().Select(a => a.GetString()));
    }

    [Fact]
    public async Task A_hadith_without_location_rows_has_a_null_place_and_a_hadith_without_a_loaded_counterpart_has_none()
    {
        using HttpClient client = await SeedAsync();
        await Db.ExecuteAsync("DELETE FROM icerik.hadith_location WHERE anchor = 'h:test-a:2'", Ct);
        await SeedUnitAsync(TurkishOne, "ht:deneme-bir:test-a:9", "Deneme paragrafı 9", UnitKind.HadisCeviri, 9);

        JsonElement arabicWithoutPlace = (await DetailAsync(client, "h:test-a:2")).GetProperty("hadis");
        JsonElement orphan = (await DetailAsync(client, "ht:deneme-bir:test-a:9")).GetProperty("hadis");

        Assert.Equal(JsonValueKind.Null, arabicWithoutPlace.GetProperty("konum").ValueKind);
        Assert.Equal(2, arabicWithoutPlace.GetProperty("numaralar").GetArrayLength());
        Assert.Equal(JsonValueKind.Null, orphan.GetProperty("konum").ValueKind);
        Assert.Equal(0, orphan.GetProperty("numaralar").GetArrayLength());
        Assert.Equal(0, orphan.GetProperty("karsiliklar").GetArrayLength());
    }

    [Fact]
    public async Task A_missing_bab_is_a_null_field_inside_the_place()
    {
        using HttpClient client = await SeedAsync();

        JsonElement place = (await DetailAsync(client, "h:test-a:2")).GetProperty("hadis").GetProperty("konum");

        Assert.Equal(1, place.GetProperty("kitap_no").GetInt32());
        Assert.Equal(JsonValueKind.Null, place.GetProperty("bab_no").ValueKind);
        Assert.Equal(JsonValueKind.Null, place.GetProperty("bab_adi").ValueKind);
    }
}
