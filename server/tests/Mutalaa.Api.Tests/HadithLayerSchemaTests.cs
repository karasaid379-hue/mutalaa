using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Anchors;
using Mutalaa.Domain.Content;
using Npgsql;

namespace Mutalaa.Api.Tests;

/// <summary>
/// AddHadithLayer (K-53 madde 1 ve 2): <c>source.metin_degismez</c> (boolean, NOT NULL, varsayilan false) ve <c>hadith_number_map</c>
/// anahtari <c>(collection, system, number, anchor)</c> ile <c>iliski</c> (tam, parca, birlesik) ve <c>ord</c> sutunlari; mevcut verinin
/// korunmasi ve geri alma (Docker'li, Testcontainers postgres:18.6-trixie). Numara ve capalar sentetiktir.
/// </summary>
public class HadithLayerSchemaTests(EditorialDatabase<HadithLayerSchemaTests> fixture, PostgresFixture postgres)
    : IClassFixture<EditorialDatabase<HadithLayerSchemaTests>>
{
    private const string Unique = "23505";
    private const string Check = "23514";
    private const string PreviousMigration = "20261115110352_AddLugatAnlam";

    private TestDatabase Db => fixture.Database;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static Task<int> AddMapAsync(RollbackSession session, string system, string number, string anchor, string extraColumns = "", string extraValues = "") =>
        session.ExecuteAsync(
            "INSERT INTO icerik.hadith_number_map (collection, system, number, anchor" + extraColumns + ") VALUES ('test-koleksiyon', @sys, @n, @a" + extraValues + ")",
            Ct,
            ("sys", system),
            ("n", number),
            ("a", anchor));

    [Fact]
    public async Task The_number_map_has_the_documented_columns_defaults_and_key()
    {
        IReadOnlyList<string> columns = await Db.ColumnAsync(
            "SELECT column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') "
            + "FROM information_schema.columns WHERE table_schema = 'icerik' AND table_name = 'hadith_number_map' ORDER BY ordinal_position",
            Ct);

        Assert.Equal(
            [
                "collection text NO ",
                "system text NO ",
                "number text NO ",
                "anchor text NO ",
                "iliski text NO 'tam'::text",
                "ord integer NO 0",
            ],
            columns);
        Assert.Equal(
            "PRIMARY KEY (collection, system, number, anchor)",
            await Db.ScalarAsync<string>("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'hadith_number_map_pkey'", Ct));
    }

    [Fact]
    public async Task The_source_flag_is_a_not_null_boolean_that_defaults_to_false()
    {
        Assert.Equal(
            "boolean NO false",
            await Db.ScalarAsync<string>(
                "SELECT data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') FROM information_schema.columns "
                + "WHERE table_schema = 'icerik' AND table_name = 'source' AND column_name = 'metin_degismez'",
                Ct));

        await using RollbackSession session = await Db.OpenRollbackSessionAsync(Ct);
        string slug = TestData.UniqueSlug();
        await session.ExecuteAsync("INSERT INTO icerik.source (slug, tur, baslik, surum, atif_metni) VALUES (@s, 'hadis', 'Deneme kaynagi', '1', 'Deneme atfi')", Ct, ("s", slug));
        Assert.False(await session.ScalarAsync<bool>("SELECT metin_degismez FROM icerik.source WHERE slug = @s", Ct, ("s", slug)));
    }

    [Fact]
    public async Task One_number_may_point_to_several_hadiths_and_one_hadith_to_several_numbers()
    {
        await using RollbackSession session = await Db.OpenRollbackSessionAsync(Ct);

        // Birlesik numara: ayni (sistem, numara) iki capaya; ayni capa iki sisteme; bolunmus hadis parca ve ord ile.
        await AddMapAsync(session, "tecrid-diyanet", "7", "h:test:7", ", iliski, ord", ", 'birlesik', 0");
        await AddMapAsync(session, "tecrid-diyanet", "7", "h:test:8", ", iliski, ord", ", 'birlesik', 1");
        await AddMapAsync(session, "risale-2009", "7", "h:test:7");
        await AddMapAsync(session, "kaynak-baski", "9", "h:test:9", ", iliski, ord", ", 'parca', 0");
        await AddMapAsync(session, "kaynak-baski", "10", "h:test:9", ", iliski, ord", ", 'parca', 1");

        Assert.Equal(5L, await session.ScalarAsync<long>("SELECT count(*) FROM icerik.hadith_number_map WHERE collection = 'test-koleksiyon'", Ct));
        Assert.Equal("tam 0", await session.ScalarAsync<string>(
            "SELECT iliski || ' ' || ord FROM icerik.hadith_number_map WHERE system = 'risale-2009' AND number = '7'", Ct));
    }

    [Fact]
    public async Task The_full_key_is_unique()
    {
        await using RollbackSession session = await Db.OpenRollbackSessionAsync(Ct);
        await AddMapAsync(session, "sunnah-com", "1", "h:test:1");

        PostgresException duplicate = await Assert.ThrowsAsync<PostgresException>(() => AddMapAsync(session, "sunnah-com", "1", "h:test:1", ", ord", ", 3"));

        Assert.Equal(Unique, duplicate.SqlState);
        Assert.Equal("hadith_number_map_pkey", duplicate.ConstraintName);
    }

    [Theory]
    [InlineData("TAM")]
    [InlineData("bolunmus")]
    [InlineData("")]
    public async Task An_unknown_relation_is_refused(string iliski)
    {
        await using RollbackSession session = await Db.OpenRollbackSessionAsync(Ct);

        PostgresException error = await Assert.ThrowsAsync<PostgresException>(
            () => session.ExecuteAsync(
                "INSERT INTO icerik.hadith_number_map (collection, system, number, anchor, iliski) VALUES ('test-koleksiyon', 'darussalam', '1', 'h:test:1', @i)",
                Ct,
                ("i", iliski)));

        Assert.Equal(Check, error.SqlState);
        Assert.Equal("hadith_number_map_iliski_check", error.ConstraintName);
    }

    [Fact]
    public async Task The_ef_model_round_trips_the_relation_the_order_and_the_source_flag()
    {
        await using RollbackSession session = await Db.OpenRollbackSessionAsync(Ct);
        Source source = TestData.NewSource();
        source.Tur = SourceKind.Hadis;
        source.MetinDegismez = true;
        session.Context.Sources.Add(source);
        session.Context.HadithNumberMaps.Add(new HadithNumberMap
        {
            Collection = "test-koleksiyon",
            System = "tecrid-diyanet",
            Number = "12",
            Anchor = AnchorRef.Parse("h:test:12"),
            Iliski = HadithNumberRelations.Birlesik,
            Ord = 2,
        });
        session.Context.HadithNumberMaps.Add(new HadithNumberMap
        {
            Collection = "test-koleksiyon",
            System = "tecrid-diyanet",
            Number = "12",
            Anchor = AnchorRef.Parse("h:test:13"),
        });
        await session.Context.SaveChangesAsync(Ct);
        session.Context.ChangeTracker.Clear();

        Assert.True(await session.Context.Sources.Where(s => s.Slug == source.Slug).Select(s => s.MetinDegismez).SingleAsync(Ct));
        List<HadithNumberMap> rows = await session.Context.HadithNumberMaps
            .Where(m => m.Collection == "test-koleksiyon" && m.Number == "12")
            .OrderBy(m => m.Ord)
            .ToListAsync(Ct);
        Assert.Equal(["h:test:13 tam 0", "h:test:12 birlesik 2"], rows.Select(r => $"{r.Anchor} {r.Iliski} {r.Ord.ToString(System.Globalization.CultureInfo.InvariantCulture)}"));
    }

    [Fact]
    public async Task Migrating_from_AddLugatAnlam_keeps_existing_rows_and_down_restores_the_previous_key()
    {
        await using TestDatabase fresh = await postgres.CreateDatabaseAsync("hadithlayer", Ct);
        await using (DbSession before = fresh.OpenSession())
        {
            await before.Context.GetService<IMigrator>().MigrateAsync(PreviousMigration, Ct);
        }

        string slug = TestData.UniqueSlug();
        await fresh.ExecuteAsync("INSERT INTO icerik.source (slug, tur, baslik, surum, atif_metni) VALUES (@s, 'hadis', 'Deneme kaynagi', '1', 'Deneme atfi')", Ct, ("s", slug));
        await fresh.ExecuteAsync("INSERT INTO icerik.hadith_number_map (collection, system, number, anchor) VALUES ('test-koleksiyon', 'kaynak-baski', '1', 'h:test:1')", Ct);

        await fresh.MigrateAsync(Ct);

        Assert.False(await fresh.ScalarAsync<bool>("SELECT metin_degismez FROM icerik.source WHERE slug = @s", Ct, ("s", slug)));
        Assert.Equal("h:test:1 tam 0", await fresh.ScalarAsync<string>("SELECT anchor || ' ' || iliski || ' ' || ord FROM icerik.hadith_number_map", Ct));

        await using (DbSession down = fresh.OpenSession())
        {
            await down.Context.GetService<IMigrator>().MigrateAsync(PreviousMigration, Ct);
            Assert.Equal(PreviousMigration, (await down.Context.Database.GetAppliedMigrationsAsync(Ct)).Last());
        }

        Assert.Equal(1L, await fresh.ScalarAsync<long>("SELECT count(*) FROM icerik.hadith_number_map", Ct));
        Assert.Equal(1L, await fresh.ScalarAsync<long>("SELECT count(*) FROM icerik.source WHERE slug = @s", Ct, ("s", slug)));
        Assert.Equal(0L, await fresh.ScalarAsync<long>(
            "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'icerik' AND column_name IN ('metin_degismez', 'iliski', 'ord') AND table_name IN ('source', 'hadith_number_map')", Ct));
        Assert.Equal(
            "PRIMARY KEY (collection, system, number)",
            await fresh.ScalarAsync<string>("SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'hadith_number_map_pkey'", Ct));
    }
}
