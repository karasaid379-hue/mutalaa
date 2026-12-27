using System.Diagnostics.CodeAnalysis;
using System.Text.Json;
using Mutalaa.Domain.Anchors;

namespace Mutalaa.Domain.Releases.Gate;

/// <summary>
/// successors dizisinin bir ogesi (K-47 madde 4; Capa semasi 6). Anchor hedef birimdir. [From, To) eski metindeki aralik, Delta hedefe tasima farkidir;
/// hepsi Unicode kod noktasidir. Ucu birlikte varsa aralik tasinir, ucu birlikte yoksa oge yalniz gezinmedir.
/// Malformed: oge nesne degil, anchor dizgisi yok, alan turu yanlis (tamsayi olmayan sayi dahil) ya da sozlesmede olmayan bir alan tasiyor.
/// </summary>
public sealed record GateSuccessor(string Anchor, long? From = null, long? To = null, long? Delta = null, bool Malformed = false)
{
    /// <summary>from, to ve delta birlikte var.</summary>
    [MemberNotNullWhen(true, nameof(From), nameof(To), nameof(Delta))]
    public bool HasRange => From is not null && To is not null && Delta is not null;

    /// <summary>Uclunun bir ya da iki alani var: veri hatasi.</summary>
    public bool HasPartialRange => !HasRange && (From is not null || To is not null || Delta is not null);
}

/// <summary>
/// successors alaninin okunmasi ve tek basina (oteki birimlere bakmadan) denetlenebilen kurallari. Yayin kapisi (GateEvaluator) ve uretilen paketin
/// oz denetimi (PackSelfCheck) ayni islevleri kullanir; hedefin kapsami, dongu ve zincir uzunlugu yalniz kapidadir.
/// </summary>
public static class GateSuccessors
{
    /// <summary>En uzun yonlendirme zinciri: 8 gecis kabul, 9 gecis ret (K-47 madde 4).</summary>
    public const int MaxHops = 8;

    /// <summary>
    /// jsonb metnini okur. Bos dizgi, SQL NULL ve JSON null "alan yok" demektir (sonuc null, donus true); dizi disindaki deger ve bozuk JSON false doner.
    /// Bozuk oge dizi okumasini durdurmaz: Malformed isaretlenir ve kapi reddeder.
    /// </summary>
    public static bool TryParse(string? json, out IReadOnlyList<GateSuccessor>? successors)
    {
        successors = null;
        if (string.IsNullOrWhiteSpace(json))
        {
            return true;
        }

        try
        {
            using JsonDocument document = JsonDocument.Parse(json);
            JsonElement root = document.RootElement;
            if (root.ValueKind == JsonValueKind.Null)
            {
                return true;
            }

            if (root.ValueKind != JsonValueKind.Array)
            {
                return false;
            }

            List<GateSuccessor> items = new(root.GetArrayLength());
            foreach (JsonElement item in root.EnumerateArray())
            {
                items.Add(ParseItem(item));
            }

            successors = items;
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    /// <summary>
    /// Listenin kendi icindeki kusurlari; sira kararlidir (oge sirasi, sonra ortusme). Bos sonuc: liste yapisal olarak gecerli.
    /// Gerekceler: "bos-liste", "oge-bozuk", "eksik-uclu", "aralik-gecersiz", "hedef-gecersiz:{hedef}", "hedef-yineleniyor:{hedef}",
    /// "aralik-ortusuyor" ve kendini gosteren hedef icin "dongu:{capa}>{capa}".
    /// </summary>
    public static IReadOnlyList<string> FindDefects(string sourceAnchor, IReadOnlyList<GateSuccessor> successors)
    {
        ArgumentNullException.ThrowIfNull(sourceAnchor);
        ArgumentNullException.ThrowIfNull(successors);

        if (successors.Count == 0)
        {
            return [GateReasons.YonlendirmeBosListe];
        }

        List<string> defects = [];
        HashSet<string> targets = new(StringComparer.Ordinal);
        List<(long From, long To)> ranges = [];

        void Add(string defect)
        {
            if (!defects.Contains(defect, StringComparer.Ordinal))
            {
                defects.Add(defect);
            }
        }

        foreach (GateSuccessor item in successors)
        {
            if (item.Malformed)
            {
                Add(GateReasons.YonlendirmeOgeBozuk);
                continue;
            }

            if (!IsUnitAnchor(item.Anchor))
            {
                Add(GateReasons.YonlendirmeHedefGecersiz + ":" + item.Anchor);
            }
            else if (string.Equals(item.Anchor, sourceAnchor, StringComparison.Ordinal))
            {
                Add(GateReasons.YonlendirmeDongu + ":" + sourceAnchor + ">" + sourceAnchor);
            }

            if (!targets.Add(item.Anchor))
            {
                Add(GateReasons.YonlendirmeHedefYineleniyor + ":" + item.Anchor);
            }

            if (item.HasPartialRange)
            {
                Add(GateReasons.YonlendirmeEksikUclu);
            }
            else if (item.HasRange)
            {
                if (IsValidRange(item.From.Value, item.To.Value, item.Delta.Value))
                {
                    ranges.Add((item.From.Value, item.To.Value));
                }
                else
                {
                    Add(GateReasons.YonlendirmeAralikGecersiz);
                }
            }
        }

        // Yari acik araliklar: [0, 5) ile [5, 9) ortusmez.
        ranges.Sort();
        for (int i = 1; i < ranges.Count; i++)
        {
            if (ranges[i].From < ranges[i - 1].To)
            {
                Add(GateReasons.YonlendirmeAralikOrtusuyor);
                break;
            }
        }

        return defects;
    }

    /// <summary>Hedef: gecerli, kanonik yazilmis ve birim duzeyinde capa (kelime, cumle, ayet araligi, konu ve "@" araligi hedef olamaz).</summary>
    public static bool IsUnitAnchor(string anchor) =>
        AnchorRef.TryParse(anchor, out AnchorRef? parsed)
        && parsed.Kind is not (AnchorKind.Qa or AnchorKind.Konu)
        && string.Equals(parsed.UnitOf().ToString(), anchor, StringComparison.Ordinal);

    /// <summary>Hedef metnin uzunlugu disindaki sinirlar: 0 &lt;= from &lt; to ve 0 &lt;= from + delta. Tasma taklit sonuc uretmez.</summary>
    private static bool IsValidRange(long from, long to, long delta) =>
        from >= 0 && to > from && to <= int.MaxValue && delta >= -from && delta <= int.MaxValue;

    private static GateSuccessor ParseItem(JsonElement item)
    {
        GateSuccessor malformed = new(string.Empty, Malformed: true);
        if (item.ValueKind != JsonValueKind.Object)
        {
            return malformed;
        }

        string? anchor = null;
        long? from = null;
        long? to = null;
        long? delta = null;
        foreach (JsonProperty property in item.EnumerateObject())
        {
            switch (property.Name)
            {
                case "anchor" when property.Value.ValueKind == JsonValueKind.String:
                    anchor = property.Value.GetString();
                    break;
                case "from" when TryInteger(property.Value, out long value):
                    from = value;
                    break;
                case "to" when TryInteger(property.Value, out long value):
                    to = value;
                    break;
                case "delta" when TryInteger(property.Value, out long value):
                    delta = value;
                    break;
                default:
                    return malformed;
            }
        }

        return string.IsNullOrEmpty(anchor) ? malformed : new GateSuccessor(anchor, from, to, delta);
    }

    private static bool TryInteger(JsonElement value, out long number)
    {
        number = 0;
        return value.ValueKind == JsonValueKind.Number && value.TryGetInt64(out number);
    }
}
