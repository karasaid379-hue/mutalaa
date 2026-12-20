using System.Globalization;
using System.Text.Json;
using Mutalaa.Domain.Anchors;
using Mutalaa.Infrastructure.Releases;

namespace Mutalaa.Infrastructure.Packs;

/// <summary>
/// Hadis birim etiketi (<c>unit.label</c>): "Buhârî › {kitap} › {bâb} › Hadis 52". Parcalar koleksiyonun Turkce adi (kapali liste; K-53 madde 5), birimin
/// <c>attrs.baslik_yolu</c> dizisi (gorunen baslik zinciri; Risale etiketiyle ayni alan) ve capanin hadis numarasidir. <c>h:</c> ve <c>ht:</c> birimi ayni
/// kuralla etiketlenir: ayni numara ayni hadistir (K-53 madde 3), cevirmen kunyeden okunur. attrs okunamazsa etiket koleksiyon adi ve numaraya iner.
/// Listede olmayan koleksiyonda ya da hadis capasi olmayan birimde ad uydurulmaz: etiket capa metnidir. Sonuc cihazin yerel ayarina bagli degildir.
/// </summary>
public static class HadithLabels
{
    private static readonly Dictionary<string, string> CollectionNames = new(StringComparer.Ordinal)
    {
        ["tecrid"] = "Tecrîd-i Sarîh",
        ["buhari"] = "Buhârî",
        ["muslim"] = "Müslim",
        ["ebu-davud"] = "Ebû Dâvûd",
        ["tirmizi"] = "Tirmizî",
        ["nesai"] = "Nesâî",
        ["ibn-mace"] = "İbn Mâce",
    };

    public static string Build(UnitRow unit)
    {
        ArgumentNullException.ThrowIfNull(unit);

        if (!AnchorRef.TryParse(unit.Anchor, out AnchorRef? anchor)
            || anchor.Kind is not (AnchorKind.H or AnchorKind.Ht)
            || !CollectionNames.TryGetValue(anchor.Koleksiyon, out string? name))
        {
            return unit.Anchor;
        }

        List<string> parts = [name];
        AddHeadingPath(unit.Attrs, parts);
        parts.Add(string.Create(CultureInfo.InvariantCulture, $"Hadis {anchor.No}"));
        return string.Join(RisaleLabels.Separator, parts);
    }

    private static void AddHeadingPath(string? attrs, List<string> parts)
    {
        if (string.IsNullOrWhiteSpace(attrs))
        {
            return;
        }

        try
        {
            using JsonDocument document = JsonDocument.Parse(attrs);
            if (document.RootElement.ValueKind == JsonValueKind.Object)
            {
                RisaleLabels.AddHeadingPath(document.RootElement, parts);
            }
        }
        catch (JsonException)
        {
            // Okunamayan attrs etiketi bozmaz: koleksiyon adi ve numara yeter.
        }
    }
}
