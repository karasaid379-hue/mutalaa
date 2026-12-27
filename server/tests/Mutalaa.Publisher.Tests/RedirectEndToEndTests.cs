using System.Text.Json;
using Mutalaa.Api.Tests.Support;
using Mutalaa.Domain.Releases;
using Mutalaa.Domain.Text;
using Mutalaa.Infrastructure.Manifests;
using Mutalaa.Publisher.Tests.Support;

namespace Mutalaa.Publisher.Tests;

/// <summary>
/// BC-51 uctan uca (gercek postgres:18 + SeaweedFS): bir birim yazma yordamiyla geri cekilir, bir baskasi bolunur; yayimlanir, depodaki paketten okunur ve
/// sonraki yayinlarda da cozulur. Metinler sentetiktir.
/// </summary>
public class RedirectEndToEndTests(PostgresFixture postgres, SeaweedFixture seaweed)
{
    private const string Pack = EndToEndData.SentetikPack;
    private const string Target = EndToEndData.SentetikApproved;
    private const string Gone = "k:hadis-sentetik:bolum-1:p10";
    private const string Split = "k:hadis-sentetik:bolum-1:p11";
    private const string Second = "k:hadis-sentetik:bolum-1:p12";

    private const string GoneText = "Deneme paragrafi 10 (geri cekilecek).";
    // Iki yarida BMP disi bir harf (U+1D49C) ve onceden birlesik karsiligi olmayan bir birlesik isaret (U+0353): kod noktasi sayisi UTF-16
    // uzunlugundan farklidir.
    private const string FirstHalf = "Deneme paragrafi 11 \U0001D49C.";
    private const string SecondHalf = "Deneme ikinci yari\u0353.";
    private const string Whole = FirstHalf + " " + SecondHalf;

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private static Task InsertAsync(EndToEndHarness harness, string anchor, string text, int ord) => harness.Database.ExecuteAsync(
        """
        INSERT INTO icerik.unit (anchor, kind, source_id, ord, metin, marks, content_hash, metin_durumu, tr_wide, attrs, data_version)
        VALUES (@a, 'kitap'::icerik.unit_kind, 'hadis-sentetik', @o, @m, '[]'::jsonb, @h, 'onayli'::icerik.metin_durumu, 'deneme', '{}'::jsonb, 'test')
        """,
        Ct,
        ("a", anchor),
        ("o", (long)ord),
        ("m", text),
        ("h", ContentHash.Compute(text)));

    private static async Task PublishAsync(EndToEndHarness harness, string flavor)
    {
        CliResult result = await harness.RunCliAsync("publish", "--flavor", flavor);
        Assert.True(result.Code == 0, result.Out + result.Error);
        Assert.Equal(0, (await harness.RunCliAsync("verify", "--flavor", flavor)).Code);
    }

    /// <summary>Capayi paketten cozer: birimse kendisi, unit_redirect satiriysa ilk hedefi (zincir boyunca).</summary>
    private static string Resolve(PackDb pack, string anchor)
    {
        for (int hop = 0; hop <= 8; hop++)
        {
            if (pack.Scalar<long>("SELECT count(*) FROM unit WHERE anchor = $a", ("$a", anchor)) == 1)
            {
                return anchor;
            }

            using JsonDocument successors = JsonDocument.Parse(pack.Scalar<string>("SELECT successors FROM unit_redirect WHERE anchor = $a", ("$a", anchor)));
            anchor = successors.RootElement[0].GetProperty("anchor").GetString()!;
        }

        throw new InvalidOperationException("Zincir uzun.");
    }

    private static void AssertRedirects(PackDb pack)
    {
        Assert.Equal(2, pack.Scalar<int>("PRAGMA user_version"));
        Assert.Equal([Gone], pack.Column("SELECT anchor FROM unit_redirect"));
        Assert.Equal(0, pack.Scalar<long>("SELECT count(*) FROM unit_redirect r JOIN unit u ON u.anchor = r.anchor"));
        Assert.Equal(Target, Resolve(pack, Gone));

        // Bolunen birim etkindir; tasinan aralik yeni birimde ayni metni gosterir (kod noktasi ofsetleri).
        Assert.Equal(FirstHalf, pack.Scalar<string>("SELECT text FROM unit WHERE anchor = $a", ("$a", Split)));
        using JsonDocument moved = JsonDocument.Parse(pack.Scalar<string>("SELECT successors FROM unit WHERE anchor = $a", ("$a", Split)));
        JsonElement item = Assert.Single(moved.RootElement.EnumerateArray());
        Assert.Equal(Second, item.GetProperty("anchor").GetString());
        (int from, int to, int delta) = (item.GetProperty("from").GetInt32(), item.GetProperty("to").GetInt32(), item.GetProperty("delta").GetInt32());
        string target = pack.Scalar<string>("SELECT text FROM unit WHERE anchor = $a", ("$a", Second));
        Assert.Equal(CodePointOffsets.Slice(Whole, from, to), CodePointOffsets.Slice(target, from + delta, to + delta));
    }

    [Fact]
    public async Task A_retired_and_a_split_unit_are_published_read_from_the_pack_and_still_resolve_two_releases_later()
    {
        await using EndToEndHarness harness = await EndToEndHarness.CreateAsync(postgres, seaweed);
        await InsertAsync(harness, Gone, GoneText, 10);
        await InsertAsync(harness, Split, Whole, 11);
        await PublishAsync(harness, "dev");
        await PublishAsync(harness, "public");

        // Bolme: once metin ve yeni birim, sonra yonlendirme (yordamin sirasi).
        await harness.ChangeUnitAsync(Split, FirstHalf, Ct);
        await InsertAsync(harness, Second, SecondHalf, 12);
        int from = CodePointOffsets.CodePointCount(FirstHalf) + 1;
        int whole = CodePointOffsets.CodePointCount(Whole);
        Assert.NotEqual(Whole.Length, whole);
        string document = RedirectScript.Document(
            RedirectScript.Row(Gone, ContentHash.Compute(GoneText), ("etkin", "null"), ("kullanim_disi", "[{\"anchor\":\"" + Target + "\"}]")),
            RedirectScript.Row(
                Split,
                ContentHash.Compute(FirstHalf),
                ("etkin", "null"),
                ("etkin", FormattableString.Invariant($$"""[{"anchor":"{{Second}}","from":{{from}},"to":{{whole}},"delta":{{-from}}}]""")),
                oldLength: whole));
        RedirectScriptResult written = await RedirectScript.RunAsync(postgres, harness.Database, document, "ileri", Ct);
        Assert.True(written.ExitCode == 0, written.Error);
        Assert.Equal(2, written.Changed);

        foreach (BuildFlavor flavor in new[] { BuildFlavor.Dev, BuildFlavor.Public })
        {
            await PublishAsync(harness, flavor.ToLabel());
            using PackDb pack = await harness.OpenPackAsync(flavor, Pack, Ct);
            AssertRedirects(pack);
        }

        Release second = await harness.GetReleaseAsync(BuildFlavor.Dev, (await harness.ReadManifestAsync(BuildFlavor.Dev, Ct)).Release, Ct);
        Assert.Contains(EndToEndHarness.GateRows(second), r => r is { Kind: "yonlendirme", Id: EndToEndData.Sentetik, Decision: "girdi", Rule: null, Reason: "uygun", Count: 1 });

        // Iki yayin daha: paket her seferinde yeniden derlenir, onceki yayinin yonlendirmesi kaybolmaz.
        for (int i = 1; i <= 2; i++)
        {
            await harness.ChangeUnitAsync(Target, FormattableString.Invariant($"Deneme paragrafi 1 (duzeltme {i})."), Ct);
            await PublishAsync(harness, "dev");
        }

        Manifest manifest = await harness.ReadManifestAsync(BuildFlavor.Dev, Ct);
        Assert.Equal((2, manifest.Release), manifest.Packs.Where(p => p.PackId == Pack).Select(p => (p.SchemaVersion, p.Version)).Single());
        using (PackDb pack = await harness.OpenPackAsync(BuildFlavor.Dev, Pack, Ct))
        {
            AssertRedirects(pack);
        }

        // Metin tasimayan paket turunde tablo yoktur; surum yine 2'dir.
        using (PackDb kelime = await harness.OpenPackAsync(BuildFlavor.Dev, EndToEndData.KelimeKokPack, Ct))
        {
            Assert.Equal(2, kelime.Scalar<int>("PRAGMA user_version"));
            Assert.Empty(kelime.Column("SELECT name FROM sqlite_master WHERE name = 'unit_redirect'"));
        }

        // Onceki yayinin capalari unit_redirect'i de kapsar: yonlendirme kaydi veritabanindan silinirse yayin durur.
        await harness.Database.ExecuteAsync("DELETE FROM icerik.unit WHERE anchor = @a", Ct, ("a", Gone));
        CliResult lost = await harness.RunCliAsync("publish", "--flavor", "dev");
        Assert.Equal(2, lost.Code);
        Assert.Contains("IHLAL [-] " + Gone + ": capa-kayboldu:satir-yok", lost.Out, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_redirect_the_gate_refuses_is_undone_with_the_same_script_in_the_other_direction()
    {
        await using EndToEndHarness harness = await EndToEndHarness.CreateAsync(postgres, seaweed);
        await InsertAsync(harness, Gone, GoneText, 10);
        await PublishAsync(harness, "public");

        // Hedef taslak: dev'de kapsamda, public'te degil.
        string document = RedirectScript.Document(RedirectScript.Row(
            Gone, ContentHash.Compute(GoneText), ("etkin", "null"), ("kullanim_disi", "[{\"anchor\":\"" + EndToEndData.SentetikDraft + "\"}]")));
        Assert.Equal(1, (await RedirectScript.RunAsync(postgres, harness.Database, document, "ileri", Ct)).Changed);
        await PublishAsync(harness, "dev");

        CliResult rejected = await harness.RunCliAsync("publish", "--flavor", "public");
        Assert.Equal(2, rejected.Code);
        Assert.Contains("IHLAL [-] " + Gone + ": yonlendirme-gecersiz:hedef-kapsam-disi:" + EndToEndData.SentetikDraft, rejected.Out, StringComparison.Ordinal);

        Assert.Equal(1, (await RedirectScript.RunAsync(postgres, harness.Database, document, "geri", Ct)).Changed);
        await PublishAsync(harness, "public");
        await PublishAsync(harness, "dev");
        foreach (BuildFlavor flavor in new[] { BuildFlavor.Dev, BuildFlavor.Public })
        {
            using PackDb pack = await harness.OpenPackAsync(flavor, Pack, Ct);
            Assert.Equal(Gone, Resolve(pack, Gone));
            Assert.Empty(pack.Column("SELECT anchor FROM unit_redirect"));
        }
    }
}
