using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.Sqlite;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Releases;
using Mutalaa.Infrastructure.Manifests;
using Mutalaa.Infrastructure.Packs;
using Mutalaa.Infrastructure.Releases;
using Mutalaa.Infrastructure.Storage;
using Mutalaa.Publisher.Tests.Support;

namespace Mutalaa.Publisher.Tests;

/// <summary>A26 "Eski ve yeni core" tablosu, dosya duzeyinde: yazici (yeni uretim) ve oz denetim (yayimlanmis paket). Docker gerektirmez.</summary>
public class MushafCorePackTests
{
    /// <summary>Durum -> (bozma SQL'i, page_line maddesinin ayrintisinda beklenen parca).</summary>
    private static readonly Dictionary<string, (string Sql, string Detail)> Broken = new(StringComparer.Ordinal)
    {
        ["page_line yok"] = ("DROP TABLE page_line", "tablo-yok:page_line"),
        ["page_layout yok"] = ("DROP TABLE page_layout", "tablo-yok:page_layout"),
        ["page_layout bos"] = ("DELETE FROM page_layout", MushafCodes.LayoutNotSingle),
        ["page_layout iki satir"] =
        (
            "PRAGMA ignore_check_constraints = ON; INSERT INTO page_layout SELECT 2, layout, source, source_commit, font_sha256, font_wght, harfbuzz, direction, script, language, features, word_separator, text_rule FROM page_layout",
            MushafCodes.LayoutNotSingle
        ),
        ["duzen kimligi yanlis"] = ("UPDATE page_layout SET layout = 'deneme-duzen'", MushafCodes.LayoutIdentity),
        ["yazi tipi ozeti yanlis"] = ("UPDATE page_layout SET font_sha256 = '" + new string('0', 64) + "'", MushafCodes.FontDigest),
        ["kaynak commit'i yanlis"] = ("UPDATE page_layout SET source_commit = '" + new string('0', 40) + "'", MushafCodes.SourceCommit),
        ["bir satir eksik"] = ("DELETE FROM page_line WHERE line = 1", MushafCodes.LineTotal),
        ["iki tablo da bos"] = ("DELETE FROM page_line; DELETE FROM page_layout", MushafCodes.NoLayout),
    };

    public static TheoryData<string> Cases => [.. Broken.Keys];

    private static PackContent Core(BuildFlavor flavor = BuildFlavor.Dev)
    {
        EditorialSnapshot snapshot = PackTestData.Snapshot();
        return PackAssembler.Assemble(PackCatalog.Default.Get("core"), flavor, snapshot, PackTestData.Evaluate(flavor, snapshot), PackCatalog.Default);
    }

    private static SourceRow[] Sources() => [.. PackTestData.Snapshot().Sources.Where(s => s.Slug.StartsWith("tanzil-", StringComparison.Ordinal)), MushafTestData.Source()];

    private static Task<PackFile> WriteAsync(PackContent content, string directory) =>
        new SqlitePackWriter(PackTestData.Definitions()).WriteAsync(content, PackTestData.Request(directory, "2026.11.0", Sources()), TestContext.Current.CancellationToken);

    private static PackSelfCheckReport Check(string path, MushafLayout layout, bool published)
    {
        PackDefinitions definitions = PackTestData.Definitions();
        return PackSelfCheck.RunOnFile(
            path,
            new PackSelfCheckExpectations(
                "core",
                "2026.11.0",
                definitions.ExpectedTables(definitions.Resolve("core")),
                new Dictionary<string, string>(StringComparer.Ordinal) { ["pack_id"] = "core" },
                Sources(),
                Mushaf: layout,
                AllowsMissingMushaf: published));
    }

    private static void Execute(string path, string sql)
    {
        using SqliteConnection connection = new(new SqliteConnectionStringBuilder { DataSource = path, Pooling = false }.ConnectionString);
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        command.ExecuteNonQuery();
    }

    [Fact]
    public async Task A_new_core_with_both_tables_is_written_and_passes_in_both_modes()
    {
        using PackTestData.TempDir temp = new();
        PackContent core = MushafTestData.Attach(Core());

        PackFile file = await WriteAsync(core, temp.Path);

        Assert.True(file.SelfCheck.Passed, file.SelfCheck.ToJson());
        Assert.Contains(file.SelfCheck.Items, i => i is { Name: "page_line", Passed: true });
        Assert.All([true, false], published => Assert.True(Check(file.Path, core.Mushaf, published).Passed));
        MushafLayoutData read = PackInspector.ReadMushaf(file.Path, MushafTestData.Slug);
        Assert.Equal(core.PageLines, read.Lines.OrderBy(l => l.Page).ThenBy(l => l.Line));
        Assert.Equal(core.PageLayouts, read.Layouts);
        Assert.Equal(MushafLayout.Default.SourceCommit, read.SourceVersion);
    }

    [Fact]
    public async Task A_new_core_without_lines_or_with_the_real_counts_is_not_written()
    {
        using PackTestData.TempDir temp = new();
        PackContent core = Core();

        PackWriteException empty = await Assert.ThrowsAsync<PackWriteException>(() => WriteAsync(core, temp.Path));
        PackWriteException wrongCounts = await Assert.ThrowsAsync<PackWriteException>(() => WriteAsync(MushafTestData.Attach(core) with { Mushaf = MushafLayout.Default }, temp.Path));

        Assert.Contains(MushafCodes.NoLayout, empty.Report!.ToJson(), StringComparison.Ordinal);
        Assert.Contains(MushafCodes.LineTotal, wrongCounts.Report!.ToJson(), StringComparison.Ordinal);
        Assert.Empty(Directory.GetFiles(temp.Path));
    }

    [Fact]
    public async Task A_published_core_without_both_tables_is_accepted_only_as_a_published_pack()
    {
        using PackTestData.TempDir temp = new();
        PackContent core = MushafTestData.Attach(Core());
        PackFile file = await WriteAsync(core, temp.Path);
        Execute(file.Path, "DROP TABLE page_line; DROP TABLE page_layout");

        Assert.True(Check(file.Path, core.Mushaf, published: true).Passed);
        PackSelfCheckReport production = Check(file.Path, core.Mushaf, published: false);
        Assert.Equal(["page_line", "tables"], production.Items.Where(i => !i.Passed).Select(i => i.Name).Order(StringComparer.Ordinal));
        Assert.True(PackInspector.ReadMushaf(file.Path, MushafTestData.Slug).IsEmpty);
    }

    [Theory]
    [MemberData(nameof(Cases))]
    public async Task A_half_or_broken_core_is_rejected_as_a_new_and_as_a_published_pack(string name)
    {
        (string sql, string detail) = Broken[name];
        using PackTestData.TempDir temp = new();
        PackContent core = MushafTestData.Attach(Core());
        PackFile file = await WriteAsync(core, temp.Path);
        Execute(file.Path, sql);

        foreach (bool published in new[] { false, true })
        {
            SelfCheckItem item = Check(file.Path, core.Mushaf, published).Items.Single(i => i.Name == "page_line");
            Assert.False(item.Passed);
            Assert.Contains(detail, item.Detail, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void Layout_rows_stay_out_of_page_map_and_bring_their_own_attribution()
    {
        MushafTestData data = MushafTestData.Build(["q:1:1:1", "q:1:2:1", "q:1:3:1"], wordsPerLine: 1);
        EditorialSnapshot basis = PackTestData.Snapshot();
        EditorialSnapshot snapshot = new()
        {
            Sources = [.. basis.Sources, MushafTestData.Source()],
            Units = basis.Units,
            QuranWords = basis.QuranWords,
            QuranMarkers = basis.QuranMarkers,
            PageMaps = [.. basis.PageMaps, .. data.EditorialRows()],
            Xrefs = basis.Xrefs,
        };
        PackCatalog catalog = data.Catalog();
        PackContent core = PackAssembler.Assemble(catalog.Get("core"), BuildFlavor.Dev, snapshot, PackTestData.Evaluate(BuildFlavor.Dev, snapshot, catalog), catalog);
        PackContent before = Core();

        Assert.Equal(before.PageMaps, core.PageMaps);
        Assert.Equal(data.Lines, core.PageLines);
        Assert.Equal([data.Layout.ToRow()], core.PageLayouts);
        Assert.Equal(["medine-604-duzen"], core.PackSources.Select(s => s.SourceId).Except(before.PackSources.Select(s => s.SourceId)));
        Assert.Equal("Atif (duzen)", core.Attributions.Single(a => a.SourceId == MushafTestData.Slug).RequiredCredit);
        Assert.NotEqual(PackDigest.Compute(before), PackDigest.Compute(core));

        // Ozet, satirin turunu, ortalanmasini, isaretini ve genisligini de kapsar; oteki kaynaklarin ozeti degismez.
        string Digest(IReadOnlyList<PageMapRow> rows, string slug) => SourceDigests.Compute(new EditorialSnapshot { PageMaps = rows }, [slug])[slug];
        IReadOnlyList<PageMapRow> rows = data.EditorialRows();
        int ayah = rows.ToList().FindIndex(r => r.LineType == MushafLineKinds.Ayah);
        Func<PageMapRow, PageMapRow>[] changes = [r => r with { Centered = true }, r => r with { WidthMilli = 1 }, r => r with { StartMarkAyah = "q:1:9" }, r => r with { LineType = "besmele" }];
        Assert.All(changes, change => Assert.NotEqual(Digest(rows, MushafTestData.Slug), Digest([.. rows.Select((r, i) => i == ayah ? change(r) : r)], MushafTestData.Slug)));
        Assert.Equal(Digest(basis.PageMaps, "tanzil-ust-veri"), Digest(snapshot.PageMaps, "tanzil-ust-veri"));
    }
}

/// <summary>
/// Ayni tablo yayin akisinda (Docker: gercek postgres:18 ve SeaweedFS, komut satiri): yeni uretim, dogrulama, terfi ve geri alma.
/// </summary>
public class MushafReleaseFlowTests(PostgresFixture postgres, SeaweedFixture seaweed)
{
    private const string Slug = "medine-604-duzen";

    private static async Task DeleteLinesAsync(EndToEndHarness harness, CancellationToken ct)
    {
        await harness.Database.ExecuteAsync("CREATE TABLE icerik.deneme_yedek AS SELECT * FROM icerik.page_map WHERE source_id = @s", ct, ("s", Slug));
        await harness.Database.ExecuteAsync("DELETE FROM icerik.page_map WHERE source_id = @s", ct, ("s", Slug));
    }

    private static Task RestoreLinesAsync(EndToEndHarness harness, CancellationToken ct) => harness.Database.ExecuteAsync(
        """
        INSERT INTO icerik.page_map (source_id, volume, page, line, start_anchor, end_anchor, line_type, centered, start_mark_ayah, width_milli, data_version)
        SELECT source_id, volume, page, line, start_anchor, end_anchor, line_type, centered, start_mark_ayah, width_milli, data_version FROM icerik.deneme_yedek
        """,
        ct);

    /// <summary>Yayimlanmis core'u SQL ile degistirir, manifesti yeniden imzalar. dropSource: kaynak ozeti A26.2 oncesindeki gibi yayin satirindan da cikar.</summary>
    private static async Task RewriteCoreAsync(EndToEndHarness harness, BuildFlavor flavor, string sql, bool dropSource, CancellationToken ct)
    {
        string label = flavor.ToLabel();
        Manifest manifest = await harness.ReadManifestAsync(flavor, ct);
        ManifestPack core = manifest.Packs.Single(p => p.PackId == "core");
        string key = StorageKeys.Pack(label, "core", core.Version);
        string path = Path.Combine(harness.Directory.Path, $"core-{label}-{Guid.NewGuid():N}.db");
        await File.WriteAllBytesAsync(path, (await harness.Reader.GetAsync(key, ct))!, ct);
        using (SqliteConnection connection = new(new SqliteConnectionStringBuilder { DataSource = path, Pooling = false }.ConnectionString))
        {
            connection.Open();
            using SqliteCommand command = connection.CreateCommand();
            command.CommandText = sql;
            command.ExecuteNonQuery();
        }

        byte[] bytes = await File.ReadAllBytesAsync(path, ct);
        string sha = Convert.ToHexStringLower(SHA256.HashData(bytes));
        await harness.Reader.PutPackAsync(key, path, sha, replaceExisting: true, ct);
        string local = Path.Combine(harness.OutDir, label, core.Version, $"core-{core.Version}.db");
        Assert.True(File.Exists(local), local);
        await File.WriteAllBytesAsync(local, bytes, ct);

        Manifest changed = ManifestBuilder.Build(
            label,
            manifest.Release,
            harness.Clock.GetUtcNow(),
            harness.Storage.PublicBaseUrl,
            manifest.Packs.Select(p => new ManifestPackInput(
                p.PackId,
                p.Version,
                p.PackId == "core" ? sha : p.Sha256,
                p.PackId == "core" ? bytes.Length : p.SizeBytes,
                p.MinAppVersion,
                p.DependsOn,
                p.SchemaVersion,
                p.Title,
                p.Bundled)));
        byte[] signed = ManifestSigner.Sign(ManifestJson.Write(changed), harness.Keys[flavor]);
        await harness.Reader.PutManifestAsync(StorageKeys.Manifest(label), signed, ct);
        await harness.Reader.PutManifestAsync(StorageKeys.ManifestHistory(label, manifest.Release), signed, ct);
        await harness.Database.ExecuteAsync(
            "UPDATE icerik.release SET manifest = @m::jsonb, ozetler = CASE WHEN @d THEN ozetler #- ARRAY['kaynaklar', @s] ELSE ozetler END #- ARRAY['paketler', 'core'] WHERE surum = @v AND derleme = @f::icerik.derleme_turu",
            ct,
            ("m", Encoding.UTF8.GetString(signed)),
            ("d", dropSource),
            ("s", Slug),
            ("v", manifest.Release),
            ("f", label));
    }

    private static async Task<int> TableCountAsync(EndToEndHarness harness, BuildFlavor flavor, CancellationToken ct)
    {
        using PackDb db = await harness.OpenPackAsync(flavor, "core", ct);
        return db.Scalar<int>("SELECT count(*) FROM sqlite_master WHERE name IN ('page_line', 'page_layout')");
    }

    [Theory]
    [InlineData("DELETE FROM icerik.page_map WHERE source_id = 'medine-604-duzen'", MushafCodes.NoLayout)]
    [InlineData("DELETE FROM icerik.page_map WHERE source_id = 'medine-604-duzen' AND page = 2 AND line = 3", MushafCodes.PageLineCount)]
    [InlineData("UPDATE icerik.page_map SET data_version = 'medine-604-duzen@baska' WHERE source_id = 'medine-604-duzen' AND page = 2 AND line = 3", MushafCodes.DataVersion)]
    [InlineData("UPDATE icerik.source SET surum = 'baska' WHERE slug = 'medine-604-duzen'", MushafCodes.SourceCommit)]
    public async Task New_production_stops_with_exit_2_in_every_flavor_and_the_preview_agrees(string sql, string code)
    {
        CancellationToken ct = TestContext.Current.CancellationToken;
        await using EndToEndHarness harness = await EndToEndHarness.CreateAsync(postgres, seaweed);
        await harness.Database.ExecuteAsync(sql, ct);

        int id = 0;
        foreach (BuildFlavor flavor in Enum.GetValues<BuildFlavor>())
        {
            Assert.Equal(2, (await harness.RunCliAsync("publish", "--flavor", flavor.ToLabel())).Code);
            Release row = (await harness.Releases.GetAsync(++id, ct))!;
            Assert.Equal(ReleaseStatus.Basarisiz, row.Durum);
            Assert.Contains(EndToEndHarness.Violations(row), v => v.Rule is null && v.Subject.StartsWith("core ", StringComparison.Ordinal) && v.Reason == "mushaf-a:" + code);

            GatePlan preview = await GatePlanner.PlanAsync(
                new GatePlanRequest(
                    harness.Database.ConnectionString,
                    flavor,
                    [],
                    harness.Catalog,
                    Path.GetFullPath(harness.SourcesDir),
                    Path.GetFullPath(harness.RawDir),
                    PromoteFrom: null,
                    new StoreBackedPackResolver(harness.Reader, Path.Combine(harness.Directory.Path, "onceki")),
                    SkipAssembly: true),
                ct);
            Assert.Equal(
                EndToEndHarness.Violations(row).Select(v => (v.Subject, v.Reason)),
                preview.Report.Violations.Select(v => (v.Subject, v.Reason)));
        }

        Assert.Empty(await harness.AllKeysAsync(ct));
    }

    [Fact]
    public async Task A_published_core_without_the_tables_is_verified_promoted_and_restored_by_rollback()
    {
        CancellationToken ct = TestContext.Current.CancellationToken;
        await using EndToEndHarness harness = await EndToEndHarness.CreateAsync(postgres, seaweed);

        // A26.2 oncesinin internal yayini: core'da iki tablo da yok, veritabaninda ne duzen kaynagi ne satiri var.
        Assert.Equal(0, (await harness.RunCliAsync("publish", "--flavor", "internal")).Code);
        await RewriteCoreAsync(harness, BuildFlavor.Internal, "DROP TABLE page_line; DROP TABLE page_layout;", dropSource: true, ct);
        await DeleteLinesAsync(harness, ct);
        await harness.Database.ExecuteAsync("CREATE TABLE icerik.deneme_kaynak AS SELECT * FROM icerik.source WHERE slug = @s", ct, ("s", Slug));
        await harness.Database.ExecuteAsync("DELETE FROM icerik.source WHERE slug = @s", ct, ("s", Slug));
        CliResult legacy = await harness.RunCliAsync("verify", "--flavor", "internal");
        Assert.True(legacy.Code == 0, legacy.Out);

        // Ayni durumda yeni uretim durur, terfi gecer ve public core da tablosuz olur.
        Assert.Equal(2, (await harness.RunCliAsync("publish", "--flavor", "internal")).Code);
        CliResult promoted = await harness.RunCliAsync("promote", "--from", "internal", "--to", "public");
        Assert.True(promoted.Code == 0, promoted.Out + promoted.Error);
        Assert.Equal(0, await TableCountAsync(harness, BuildFlavor.Public, ct));
        Assert.Equal(0, (await harness.RunCliAsync("verify", "--flavor", "public")).Code);

        // Satirlar gelince yeni yayin iki tabloyu tasir; tablosuz yayina geri alma ve dogrulamasi gecer.
        await harness.Database.ExecuteAsync("INSERT INTO icerik.source SELECT * FROM icerik.deneme_kaynak", ct);
        await RestoreLinesAsync(harness, ct);
        Assert.Equal(0, (await harness.RunCliAsync("publish", "--flavor", "internal")).Code);
        Assert.Equal(2, await TableCountAsync(harness, BuildFlavor.Internal, ct));
        Assert.Equal(0, (await harness.RunCliAsync("rollback", "--flavor", "internal", "--to", "2026.11.0")).Code);
        Assert.Equal(0, await TableCountAsync(harness, BuildFlavor.Internal, ct));
        Assert.Equal(0, (await harness.RunCliAsync("verify", "--flavor", "internal")).Code);
    }

    [Fact]
    public async Task A_release_with_lines_cannot_be_promoted_after_its_lines_are_gone()
    {
        CancellationToken ct = TestContext.Current.CancellationToken;
        await using EndToEndHarness harness = await EndToEndHarness.CreateAsync(postgres, seaweed);
        Assert.Equal(0, (await harness.RunCliAsync("publish", "--flavor", "internal")).Code);
        await DeleteLinesAsync(harness, ct);

        Assert.Equal(2, (await harness.RunCliAsync("promote", "--from", "internal", "--to", "public")).Code);
        Assert.Contains(EndToEndHarness.Violations((await harness.Releases.GetAsync(2, ct))!), v => v.Reason == "mushaf-a:" + MushafCodes.NoLayout);

        await RestoreLinesAsync(harness, ct);
        Assert.Equal(0, (await harness.RunCliAsync("promote", "--from", "internal", "--to", "public")).Code);
        Assert.Equal(2, await TableCountAsync(harness, BuildFlavor.Public, ct));
    }

    [Theory]
    [InlineData("DROP TABLE page_line")]
    [InlineData("DROP TABLE page_layout")]
    [InlineData("DELETE FROM page_layout")]
    [InlineData("UPDATE page_layout SET font_sha256 = replace(font_sha256, '3', '4')")]
    [InlineData("DELETE FROM page_line WHERE page = 2 AND line = 3")]
    public async Task A_published_core_with_a_missing_or_broken_table_fails_verification_with_exit_3(string sql)
    {
        CancellationToken ct = TestContext.Current.CancellationToken;
        await using EndToEndHarness harness = await EndToEndHarness.CreateAsync(postgres, seaweed);
        Assert.Equal(0, (await harness.RunCliAsync("publish", "--flavor", "dev")).Code);
        await RewriteCoreAsync(harness, BuildFlavor.Dev, sql, dropSource: false, ct);

        CliResult verified = await harness.RunCliAsync("verify", "--flavor", "dev");

        Assert.Equal(3, verified.Code);
        Assert.Contains("BULGU [oz-denetim]", verified.Out, StringComparison.Ordinal);
        Assert.Contains("page_line", verified.Out, StringComparison.Ordinal);
    }
}
