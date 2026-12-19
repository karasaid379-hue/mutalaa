using System.Globalization;
using Microsoft.Data.Sqlite;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Releases.Gate;
using Mutalaa.Domain.Tests.Support;
using Mutalaa.Infrastructure.Packs;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Publisher.Tests;

/// <summary>
/// Hadis paketleri (A19.9; K-04, K-53): kaynak eslemesi, istege bagli Turkce kaynaklar, numara ve atif kaynaklari, birim etiketi (HadithLabels) ve paket
/// icinde Arapca ile Turkce birimin ayni numarayla bulunmasi (h:X:N -> ht:*:X:N). Girdi tamamen sentetiktir ("Deneme paragrafi N", uydurma Arapca harf
/// dizisi); gercek hadis metni yoktur. Docker gerektirmez.
/// </summary>
public class HadisPackTests
{
    private const string TecridPack = "hadis-tecrid";
    private const string KutubPack = "hadis-kutub-i-sitte";

    private static PackCatalog Catalog => PackCatalog.Default;

    // ---------------------------------------------------------------- etiket

    [Theory]
    [InlineData("h:tecrid:15", "Tecrîd-i Sarîh")]
    [InlineData("h:buhari:15", "Buhârî")]
    [InlineData("h:muslim:15", "Müslim")]
    [InlineData("h:ebu-davud:15", "Ebû Dâvûd")]
    [InlineData("h:tirmizi:15", "Tirmizî")]
    [InlineData("h:nesai:15", "Nesâî")]
    [InlineData("h:ibn-mace:15", "İbn Mâce")]
    public void Label_names_every_collection_in_turkish_in_any_culture(string anchor, string name)
    {
        foreach (bool turkish in new[] { false, true })
        {
            CultureScope.For(turkish, () => Assert.Equal(name + " › Hadis 15", HadithLabels.Build(HadithUnit(anchor, "x"))));
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Label_adds_the_header_path_and_gives_a_translation_the_label_of_its_arabic_hadith(bool turkish)
    {
        CultureScope.For(turkish, () =>
        {
            const string Attrs = "{\"baslik_yolu\":[\"Deneme kitabı 1\",\"Deneme bâbı 2\"]}";
            UnitRow arabic = HadithUnit("h:buhari:1234", "hadis-ahmedbaset") with { Attrs = Attrs };
            UnitRow translation = HadithUnit("ht:sofuoglu:buhari:1234", "buhari-sofuoglu") with { Attrs = Attrs };

            // Binlik ayraci yok; numara capadan gelir.
            Assert.Equal("Buhârî › Deneme kitabı 1 › Deneme bâbı 2 › Hadis 1234", HadithLabels.Build(arabic));
            Assert.Equal(HadithLabels.Build(arabic), HadithLabels.Build(translation));
        });
    }

    [Theory]
    [InlineData("{bozuk")]
    [InlineData("[1]")]
    [InlineData("{\"baslik_yolu\":\"metin\"}")]
    [InlineData("{}")]
    public void Label_falls_back_to_collection_and_number_when_attrs_cannot_be_read(string attrs)
    {
        UnitRow unit = HadithUnit("h:muslim:7", "hadis-ahmedbaset") with { Attrs = attrs };

        Assert.Equal("Müslim › Hadis 7", HadithLabels.Build(unit));
    }

    [Theory]
    [InlineData("h:test-ornek:1")]
    [InlineData("k:test-kucuk:bolum-1:p1")]
    [InlineData("gecersiz")]
    public void Label_of_an_unknown_collection_or_a_non_hadith_anchor_is_the_anchor_itself(string anchor)
    {
        Assert.Equal(anchor, HadithLabels.Build(HadithUnit(anchor, "x")));
    }

    // ---------------------------------------------------------------- birlestirme

    [Fact]
    public void Kutub_pack_takes_arabic_and_loaded_translations_and_does_not_need_the_others()
    {
        EditorialSnapshot snapshot = Snapshot();

        PackContent pack = Assemble(KutubPack, BuildFlavor.Dev, snapshot, out GateResult gate);

        Assert.False(gate.Rejected, gate.Report.ToJson());
        Assert.Equal(
            ["h:buhari:1", "h:buhari:2", "h:muslim:1", "ht:deneme-bir:buhari:1", "ht:deneme-bir:buhari:2", "ht:deneme-iki:muslim:1"],
            pack.Units.Select(u => u.Anchor).Order(StringComparer.Ordinal));
        Assert.Equal("Buhârî › Deneme kitabı 1 › Hadis 1", pack.Units.Single(u => u.Anchor == "h:buhari:1").Label);
        Assert.Equal("Müslim › Hadis 1", pack.Units.Single(u => u.Anchor == "ht:deneme-iki:muslim:1").Label);

        // Yuklenmeyen Turkce kaynaklar kunyede yok; numara kaynagi (hadis-fawaz-ar) birim vermez ama her zaman listelenir.
        string[] expected = ["buhari-sofuoglu", "hadis-ahmedbaset", "hadis-fawaz-ar", "muslim-davudoglu"];
        Assert.Equal(expected, pack.PackSources.Select(s => s.SourceId).Order(StringComparer.Ordinal));
        Assert.Equal(expected, pack.Attributions.Select(s => s.SourceId).Order(StringComparer.Ordinal));
        Assert.Equal(pack.Units.Count, pack.UnitSearch.Count);
    }

    [Fact]
    public void Kutub_pack_enters_with_the_arabic_text_alone_while_no_translation_is_loaded()
    {
        EditorialSnapshot snapshot = With(
            Snapshot(),
            units: [HadithUnit("h:buhari:1", "hadis-ahmedbaset")],
            sources: [Src("hadis-ahmedbaset", "hadis"), Src("hadis-fawaz-ar", "hadis")]);

        PackContent pack = Assemble(KutubPack, BuildFlavor.Dev, snapshot, out GateResult gate);

        Assert.False(gate.Rejected, gate.Report.ToJson());
        Assert.Equal(["h:buhari:1"], pack.Units.Select(u => u.Anchor));
    }

    [Theory]
    [InlineData("hadis-ahmedbaset")]
    [InlineData("hadis-fawaz-ar")]
    public void Kutub_pack_without_its_arabic_or_numbering_source_is_rejected_with_p01(string missing)
    {
        EditorialSnapshot basis = Snapshot();
        EditorialSnapshot snapshot = With(
            basis,
            units: [.. basis.Units.Where(u => u.SourceId != missing)],
            sources: [.. basis.Sources.Where(s => s.Slug != missing)]);

        GateResult gate = PackTestData.Evaluate(BuildFlavor.Dev, WithCore(snapshot));

        Assert.True(gate.Rejected);
        Assert.Contains(gate.Report.Violations, v => v.Rule == GateRule.P01 && v.Subject == missing);
    }

    [Fact]
    public void Tecrid_pack_takes_naim_and_miras_and_never_the_units_of_the_witness()
    {
        EditorialSnapshot snapshot = Snapshot();

        PackContent pack = Assemble(TecridPack, BuildFlavor.Dev, snapshot, out GateResult gate);

        Assert.False(gate.Rejected, gate.Report.ToJson());
        Assert.Equal(
            ["h:tecrid:1", "h:tecrid:600", "ht:miras:tecrid:600", "ht:naim:tecrid:1"],
            pack.Units.Select(u => u.Anchor).Order(StringComparer.Ordinal));
        Assert.Equal("Tecrîd-i Sarîh › Hadis 600", pack.Units.Single(u => u.Anchor == "ht:miras:tecrid:600").Label);

        // Tanik kaynak satiri var ama pakete satir vermez: kunyede yok.
        Assert.Equal(["tecrid-ar", "tecrid-miras", "tecrid-naim"], pack.PackSources.Select(s => s.SourceId).Order(StringComparer.Ordinal));
    }

    [Fact]
    public void Tecrid_pack_lists_the_witness_only_when_a_link_row_names_it_as_its_data_source()
    {
        EditorialSnapshot basis = Snapshot();
        EditorialSnapshot snapshot = With(
            basis,
            xrefs: [PackTestData.Xref("h:tecrid:1", "h:buhari:1", "atif", "aday", evidenceSource: "tecrid-shamela")]);

        PackContent pack = Assemble(TecridPack, BuildFlavor.Dev, snapshot, out GateResult gate);

        Assert.False(gate.Rejected, gate.Report.ToJson());
        Assert.Single(pack.Xrefs);
        Assert.Contains("tecrid-shamela", pack.Attributions.Select(a => a.SourceId));
    }

    [Fact]
    public void Attrs_of_a_merged_translation_reach_the_pack_unchanged()
    {
        const string Attrs = "{\"kapsar\":[\"h:tecrid:2\"]}";
        EditorialSnapshot basis = Snapshot();
        EditorialSnapshot snapshot = With(
            basis,
            units: [.. basis.Units.Select(u => u.Anchor == "ht:naim:tecrid:1" ? u with { Attrs = Attrs } : u)]);

        PackContent pack = Assemble(TecridPack, BuildFlavor.Dev, snapshot, out _);

        Assert.Equal(Attrs, pack.Units.Single(u => u.Anchor == "ht:naim:tecrid:1").Attrs);
    }

    // ---------------------------------------------------------------- gorunurluk

    [Fact]
    public void Public_drops_unapproved_hadith_units_with_p10_and_candidate_mappings_with_p07()
    {
        EditorialSnapshot basis = Snapshot();
        EditorialSnapshot snapshot = With(
            basis,
            units: [.. basis.Units.Select(u => u.Anchor.StartsWith("ht:", StringComparison.Ordinal) ? u with { MetinDurumu = "taslak" } : u)],
            xrefs: [PackTestData.Xref("h:tecrid:1", "h:buhari:1", "atif", "aday")]);

        PackContent pack = Assemble(KutubPack, BuildFlavor.Public, snapshot, out GateResult gate);

        Assert.False(gate.Rejected, gate.Report.ToJson());
        Assert.All(pack.Units, u => Assert.StartsWith("h:", u.Anchor, StringComparison.Ordinal));
        Assert.Contains(gate.Report.Rows, r => r.Kind == GateSubjectKind.Birim && r.Id == "buhari-sofuoglu" && r.Rule == GateRule.P10);
        Assert.Contains(gate.Report.Rows, r => r.Kind == GateSubjectKind.Baglanti && r.Rule == GateRule.P07 && r.Decision == GateDecision.Girmedi);
    }

    // ---------------------------------------------------------------- paket dosyasi: h:X:N -> ht:*:X:N

    [Theory]
    [InlineData(KutubPack, "h:buhari:1", "ht:deneme-bir:buhari:1")]
    [InlineData(KutubPack, "h:buhari:2", "ht:deneme-bir:buhari:2")]
    [InlineData(KutubPack, "h:muslim:1", "ht:deneme-iki:muslim:1")]
    [InlineData(TecridPack, "h:tecrid:1", "ht:naim:tecrid:1")]
    [InlineData(TecridPack, "h:tecrid:600", "ht:miras:tecrid:600")]
    public async Task Reader_goes_from_an_arabic_hadith_to_its_translation_with_the_pack_schema_alone(string packId, string arabic, string translation)
    {
        CancellationToken ct = TestContext.Current.CancellationToken;
        using PackTestData.TempDir temp = new();
        EditorialSnapshot snapshot = Snapshot();
        PackContent content = Assemble(packId, BuildFlavor.Dev, snapshot, out _);

        PackFile file = await new SqlitePackWriter(PackTestData.Definitions())
            .WriteAsync(content, new PackWriteRequest(temp.Path, "2026.12.0", "2026.12.14-abcdef0", WithCore(snapshot).Sources), ct);

        SqliteConnectionStringBuilder builder = new() { DataSource = file.Path, Pooling = false, Mode = SqliteOpenMode.ReadOnly };
        await using SqliteConnection connection = new(builder.ConnectionString);
        await connection.OpenAsync(ct);
        await using SqliteCommand command = connection.CreateCommand();

        // "h:{koleksiyon}:{n}" -> "ht:*:{koleksiyon}:{n}": ceviri kimligini bilmeye gerek yok, ek tablo yok.
        command.CommandText = "SELECT anchor FROM unit WHERE kind = 'hadis_ceviri' AND anchor GLOB 'ht:*:' || substr($arabic, 3) ORDER BY anchor";
        command.Parameters.AddWithValue("$arabic", arabic);

        List<string> found = [];
        await using (SqliteDataReader reader = await command.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                found.Add(reader.GetString(0));
            }
        }

        Assert.Equal([translation], found);
    }

    // ---------------------------------------------------------------- sentetik anlik goruntu

    private static SourceRow Src(string slug, string tur) => PackTestData.Source(slug, tur, atifMetni: "Sentetik atif (" + slug + ")", baslik: "Deneme " + slug);

    private static UnitRow HadithUnit(string anchor, string source, long ord = 1) =>
        PackTestData.Unit(
            anchor,
            source,
            anchor.StartsWith("ht:", StringComparison.Ordinal) ? "hadis_ceviri" : "hadis",
            "Deneme paragrafı " + ord.ToString(CultureInfo.InvariantCulture),
            ord: ord);

    /// <summary>
    /// Altı kitaptan iki koleksiyon (buhari, muslim) ve tecrid: Arapca birimler, ayni numarali sentetik ceviriler (ceviri kimlikleri "deneme-bir" ve
    /// "deneme-iki" uydurmadir), numara kaynagi (birimsiz) ve tanik (bir birimli: pakete girmemelidir). Obur Turkce kaynaklarin satiri da yoktur.
    /// </summary>
    private static EditorialSnapshot Snapshot() => new()
    {
        Sources =
        [
            Src("hadis-ahmedbaset", "hadis"),
            Src("hadis-fawaz-ar", "hadis"),
            Src("buhari-sofuoglu", "hadis_ceviri"),
            Src("muslim-davudoglu", "hadis_ceviri"),
            Src("tecrid-ar", "hadis"),
            Src("tecrid-naim", "hadis_ceviri"),
            Src("tecrid-miras", "hadis_ceviri"),
            Src("tecrid-shamela", "hadis"),
        ],
        Units =
        [
            HadithUnit("h:buhari:1", "hadis-ahmedbaset", 1) with { Attrs = "{\"baslik_yolu\":[\"Deneme kitabı 1\"]}" },
            HadithUnit("h:buhari:2", "hadis-ahmedbaset", 2),
            HadithUnit("h:muslim:1", "hadis-ahmedbaset", 3),
            HadithUnit("ht:deneme-bir:buhari:1", "buhari-sofuoglu", 1),
            HadithUnit("ht:deneme-bir:buhari:2", "buhari-sofuoglu", 2),
            HadithUnit("ht:deneme-iki:muslim:1", "muslim-davudoglu", 3),
            HadithUnit("h:tecrid:1", "tecrid-ar", 1),
            HadithUnit("h:tecrid:600", "tecrid-ar", 600),
            HadithUnit("ht:naim:tecrid:1", "tecrid-naim", 1),
            HadithUnit("ht:miras:tecrid:600", "tecrid-miras", 600),
            HadithUnit("h:tecrid:601", "tecrid-shamela", 601),
        ],
    };

    private static EditorialSnapshot With(
        EditorialSnapshot source,
        IReadOnlyList<SourceRow>? sources = null,
        IReadOnlyList<UnitRow>? units = null,
        IReadOnlyList<XrefRow>? xrefs = null) => new()
        {
            Sources = sources ?? source.Sources,
            Units = units ?? source.Units,
            Xrefs = xrefs ?? source.Xrefs,
        };

    // Hadis paketleri core'a baglidir (P-13): sentetik core birimleri ve yapi satirlari eklenir, core'un baglantilari eklenmez.
    private static EditorialSnapshot WithCore(EditorialSnapshot hadith)
    {
        EditorialSnapshot core = PackTestData.Snapshot();
        return new EditorialSnapshot
        {
            Sources = [.. core.Sources, .. hadith.Sources],
            Units = [.. core.Units, .. hadith.Units],
            QuranWords = core.QuranWords,
            QuranMarkers = core.QuranMarkers,
            PageMaps = core.PageMaps,
            Xrefs = hadith.Xrefs,
        };
    }

    private static PackContent Assemble(string packId, BuildFlavor flavor, EditorialSnapshot snapshot, out GateResult gate)
    {
        EditorialSnapshot data = WithCore(snapshot);
        gate = PackTestData.Evaluate(flavor, data, Catalog);
        return PackAssembler.Assemble(Catalog.Get(packId), flavor, data, gate, Catalog);
    }
}
