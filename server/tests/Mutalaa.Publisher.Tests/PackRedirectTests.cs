using Microsoft.Data.Sqlite;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Infrastructure.Packs;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Publisher.Tests;

/// <summary>
/// Yonlendirmenin pakete yazilmasi ve paketten okunmasi (K-47 madde 3-6): birlestirici, ozet, yazici, oz denetim ve eski sema. Docker gerektirmez.
/// </summary>
public class PackRedirectTests
{
    private const string P1 = "k:test-kucuk:bolum-1:p1";
    private const string P2 = "k:test-kucuk:bolum-1:p2";
    private const string P3 = "k:test-kucuk:bolum-1:p3";
    private const string ToP1 = "[{\"anchor\": \"" + P1 + "\"}]";
    private const string Split = "[{\"to\": 9, \"from\": 4, \"delta\": -4, \"anchor\": \"" + P1 + "\"}]";

    private static EditorialSnapshot With(params UnitRow[] extra)
    {
        EditorialSnapshot s = PackTestData.Snapshot();
        return new EditorialSnapshot
        {
            Sources = s.Sources,
            Units = [.. s.Units, .. extra],
            QuranWords = s.QuranWords,
            QuranMarkers = s.QuranMarkers,
            PageMaps = s.PageMaps,
            Xrefs = s.Xrefs,
        };
    }

    private static UnitRow Gone(string anchor, string successors) =>
        PackTestData.Unit(anchor, "test-kucuk", metin: "Deneme geri cekilen metin", status: "kullanim_disi", successors: successors);

    private static PackContent Assemble(EditorialSnapshot snapshot, BuildFlavor flavor = BuildFlavor.Dev)
    {
        GateResult gate = PackTestData.Evaluate(flavor, snapshot);
        Assert.False(gate.Rejected, gate.Report.ToJson());
        return PackAssembler.Assemble(PackCatalog.Default.Get("test-kucuk"), flavor, snapshot, gate, PackCatalog.Default);
    }

    private static Task<PackFile> WriteAsync(PackContent content, string directory) =>
        new SqlitePackWriter(PackTestData.Definitions()).WriteAsync(content, PackTestData.Request(directory), TestContext.Current.CancellationToken);

    private static PackContent Content(
        BuildFlavor flavor = BuildFlavor.Dev,
        IReadOnlyList<PackUnitRow>? units = null,
        IReadOnlyList<PackUnitRedirectRow>? redirects = null)
    {
        PackContent small = PackTestData.SmallContent(flavor);
        return new PackContent
        {
            PackId = small.PackId,
            Flavor = flavor,
            PackSources = small.PackSources,
            Attributions = small.Attributions,
            Units = units ?? small.Units,
            UnitRedirects = redirects ?? [],
        };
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
    public async Task A_retired_unit_becomes_a_redirect_row_and_a_split_unit_keeps_its_row_and_successors()
    {
        PackContent content = Assemble(With(Gone(P2, ToP1), PackTestData.Unit(P3, "test-kucuk", successors: Split)));

        Assert.Equal([P1, P3], content.Units.Select(u => u.Anchor).Order(StringComparer.Ordinal));
        Assert.Equal([P1, P3], content.UnitSearch.Select(u => u.Anchor).Order(StringComparer.Ordinal));
        Assert.Equal([new PackUnitRedirectRow(P2, ToP1)], content.UnitRedirects);
        Assert.Equal(Split, content.Units.Single(u => u.Anchor == P3).Successors);

        using PackTestData.TempDir temp = new();
        PackFile file = await WriteAsync(content, temp.Path);

        Assert.Equal("1 yonlendirme, 1 bolunme", file.SelfCheck.Items.Single(i => i.Name == "unit_redirect").Detail);
        Assert.Equal([new PackRedirectInfo(P2, ToP1)], PackInspector.ReadRedirects(file.Path));
        Assert.Equal([P1, P3], PackInspector.ReadUnitAnchors(file.Path));
        Assert.Equal([P1, P2, P3], PackInspector.ReadAnchors(file.Path));

        // Geri cekilen metin pakette hicbir yerde yoktur.
        Assert.DoesNotContain("geri cekilen", System.Text.Encoding.UTF8.GetString(await File.ReadAllBytesAsync(file.Path, TestContext.Current.CancellationToken)), StringComparison.Ordinal);
    }

    [Fact]
    public void A_json_null_is_written_as_no_successors()
    {
        PackContent content = Assemble(With(PackTestData.Unit(P2, "test-kucuk", successors: "null")));

        Assert.Null(content.Units.Single(u => u.Anchor == P2).Successors);
        Assert.Empty(content.UnitRedirects);
    }

    [Fact]
    public async Task A_pack_whose_units_are_all_retired_is_still_written_with_its_redirects()
    {
        EditorialSnapshot s = PackTestData.Snapshot();
        EditorialSnapshot snapshot = new()
        {
            Sources = s.Sources,
            Units = [.. s.Units.Where(u => u.Anchor != P1), Gone(P1, "[{\"anchor\":\"q:1:1\"}]")],
            QuranWords = s.QuranWords,
            QuranMarkers = s.QuranMarkers,
            PageMaps = s.PageMaps,
        };
        PackContent content = Assemble(snapshot);
        Assert.Empty(content.Units);
        Assert.Equal(["test-kucuk"], content.PackSources.Select(p => p.SourceId));

        using PackTestData.TempDir temp = new();
        PackFile file = await WriteAsync(content, temp.Path);

        Assert.True(file.SelfCheck.Passed, file.SelfCheck.ToJson());
        Assert.Equal([P1], PackInspector.ReadAnchors(file.Path));
    }

    [Fact]
    public void Redirect_rows_are_part_of_the_pack_digest_and_come_right_after_the_units()
    {
        PackContent none = Content();
        PackContent one = Content(redirects: [new PackUnitRedirectRow("k:test-kucuk:bolum-1:p9", ToP1)]);
        PackContent other = Content(redirects: [new PackUnitRedirectRow("k:test-kucuk:bolum-1:p9", "[{\"anchor\": \"" + P3 + "\"}]")]);

        Assert.Equal(3, new[] { none, one, other }.Select(PackDigest.Compute).Distinct(StringComparer.Ordinal).Count());
        Assert.Equal(["pack_source", "attribution", "unit", "unit_redirect"], PackRows.Enumerate(one).Select(r => r.Table).Distinct(StringComparer.Ordinal));
        Assert.Equal(["anchor", "successors"], PackTables.Columns("unit_redirect"));
    }

    [Fact]
    public async Task An_unapproved_row_that_leaks_into_a_public_pack_stops_the_write_and_is_fine_elsewhere()
    {
        using PackTestData.TempDir temp = new();

        // SmallContent'in p2 satiri approved = 0: suzmeden kacmis satiri temsil eder.
        PackWriteException ex = await Assert.ThrowsAsync<PackWriteException>(() => WriteAsync(Content(BuildFlavor.Public), temp.Path));

        Assert.Equal(["unit_approved"], ex.Report!.Items.Where(i => !i.Passed).Select(i => i.Name));
        Assert.Equal("public-onaysiz-birim:1", ex.Report.Items.Single(i => !i.Passed).Detail);
        Assert.Empty(Directory.GetFiles(Path.Combine(temp.Path, "public", "2026.11.0")));

        foreach (BuildFlavor flavor in new[] { BuildFlavor.Dev, BuildFlavor.Internal })
        {
            Assert.True((await WriteAsync(Content(flavor), temp.Path)).SelfCheck.Passed);
        }

        PackUnitRow[] approved = [.. Content().Units.Where(u => u.Approved == 1)];
        Assert.True((await WriteAsync(Content(BuildFlavor.Public, approved), temp.Path)).SelfCheck.Passed);
    }

    [Theory]
    [InlineData(P1, ToP1, "iki-tabloda:1")]
    [InlineData("k:test-kucuk:bolum-1:p9", "[]", "bos-liste")]
    [InlineData("k:test-kucuk:bolum-1:p9", "null", "bos-liste")]
    [InlineData("k:test-kucuk:bolum-1:p9", "{}", "okunamadi")]
    [InlineData("k:test-kucuk:bolum-1:p9", "[{\"anchor\":\"k:test-kucuk:bolum-1:p1\",\"from\":0}]", "eksik-uclu")]
    [InlineData("k:test-kucuk:bolum-1:p9", "[{\"anchor\":\"bozuk\"}]", "hedef-gecersiz:bozuk")]
    public async Task A_broken_redirect_row_fails_the_self_check(string anchor, string successors, string expected)
    {
        using PackTestData.TempDir temp = new();

        PackWriteException ex = await Assert.ThrowsAsync<PackWriteException>(() => WriteAsync(Content(redirects: [new PackUnitRedirectRow(anchor, successors)]), temp.Path));

        SelfCheckItem item = Assert.Single(ex.Report!.Items, i => !i.Passed);
        Assert.Equal("unit_redirect", item.Name);
        Assert.Contains(expected, item.Detail, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_schema_1_pack_is_still_read_and_verified_and_a_schema_2_text_pack_without_the_table_is_broken()
    {
        using PackTestData.TempDir temp = new();
        PackDefinitions definitions = PackTestData.Definitions();
        PackType type = definitions.Resolve("test-kucuk");
        PackFile file = await WriteAsync(Content(), temp.Path);
        Dictionary<string, string> meta = new(StringComparer.Ordinal) { ["pack_id"] = "test-kucuk" };

        PackSelfCheckReport Check(int schema) => PackSelfCheck.RunOnFile(
            file.Path,
            new PackSelfCheckExpectations("test-kucuk", "2026.11.0", definitions.ExpectedTables(type, schema), meta, [PackTestData.Source("test-kucuk")], schema));

        Assert.True(Check(2).Passed, Check(2).ToJson());

        // Tablo silinirse sema 2 paketi bozuktur; user_version 1 ise eski semanin gecerli paketidir.
        Execute(file.Path, "DROP TABLE unit_redirect");
        Assert.Equal(["tables"], Check(2).Items.Where(i => !i.Passed).Select(i => i.Name));

        Execute(file.Path, "PRAGMA user_version = 1");
        Assert.True(Check(1).Passed, Check(1).ToJson());
        Assert.Equal(["user_version", "tables"], Check(2).Items.Where(i => !i.Passed).Select(i => i.Name));
        Assert.Equal([P1, P2, P3], PackInspector.ReadAnchors(file.Path));
        Assert.Empty(PackInspector.ReadRedirects(file.Path));

        // Sema 1 paketinde tablo olamaz.
        Execute(file.Path, "CREATE TABLE unit_redirect(anchor TEXT PRIMARY KEY, successors TEXT NOT NULL)");
        Assert.Equal(["tables"], Check(1).Items.Where(i => !i.Passed).Select(i => i.Name));
    }
}
