using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Mutalaa.Api.Validation;
using Mutalaa.Domain.Anchors;
using Mutalaa.Infrastructure.Persistence;

namespace Mutalaa.Api.Endpoints;

/// <summary>hadith_number_map satiri (K-53 madde 2): bir hadisin bir baski numarasi. Iliski tam, parca ya da birlesik; Ord ayni numaranin satir sirasi.</summary>
public sealed record HadithNumberInfo(string Sistem, string Numara, string Iliski, int Ord);

/// <summary>hadith_location satiri: Arapca hadisin kitap ve bab konumu. Alanlar kaynakta yoksa null (bab hep olmayabilir).</summary>
public sealed record HadithPlaceInfo(int? KitapNo, string? KitapAdi, int? BabNo, string? BabAdi);

/// <summary>
/// Hadis birimi ayrintisi (K-53 madde 3). Konum ve numaralar Arapca hadisin capasina (<c>h:{koleksiyon}:{n}</c>) baglidir; <c>ht:</c> birimi ayni numarayla
/// ayni hadistir, bu yuzden ikisi de ayni konumu ve numaralari gosterir. Karsiliklar: <c>h:</c> birimi icin yuklu butun Turkce birimlerin capasi
/// (<c>ht:*:{koleksiyon}:{n}</c>), <c>ht:</c> birimi icin yuklu Arapca birimin capasi; capa Ordinal sirali. Yeni uc ve yeni tablo yoktur.
/// </summary>
public sealed record HadithDetail(HadithPlaceInfo? Konum, IReadOnlyList<HadithNumberInfo> Numaralar, IReadOnlyList<string> Karsiliklar);

/// <summary>
/// Birim liste suzgeci (hadis): <c>koleksiyon</c> capanin koleksiyonuyla (<c>h:</c> ve <c>ht:</c>; Turkce birimleri de getirir). <c>numara_sistemi</c> ve <c>numara</c>
/// hadith_number_map ile, <c>kitap_no</c> ve <c>bab_no</c> hadith_location ile suzer; ikisi de YALNIZ Arapca <c>h:</c> birimlerini dondurur (iki tablo da yalniz <c>h:</c>
/// capalarini tutar; ht: birimi bu suzgeclerde cikmaz). Turkce birimin numaralari ve konumu birim ayrintisindaki <c>hadis.numaralar</c> ve <c>hadis.konum</c> alanindadir.
/// Kitap ve bab numarasi koleksiyona gore anlamli oldugundan <c>koleksiyon</c> gerekir. Suzgecler birbiriyle ve <c>source</c>, <c>prefix</c>, <c>q</c> ile VE'lenir.
/// </summary>
internal sealed record HadithFilter(string? Koleksiyon, string? Sistem, string? Numara, int? KitapNo, int? BabNo)
{
    public const int MaxTextLength = 128;

    // Koleksiyon slug'i capa gramerindeki slug'tir: kucuk harf ASCII, rakam, tire; en cok 64.
    private static readonly Regex CollectionPattern = new("^[a-z0-9]+(-[a-z0-9]+)*$", RegexOptions.CultureInvariant | RegexOptions.ExplicitCapture);

    public bool Any => Koleksiyon is not null || Sistem is not null || Numara is not null || KitapNo is not null || BabNo is not null;

    public bool FilterNumber => Sistem is not null || Numara is not null;

    public bool FilterLocation => KitapNo is not null || BabNo is not null;

    /// <summary>"h:{koleksiyon}:%" (null: koleksiyon suzgeci yok).</summary>
    public string? ArabicPattern => Koleksiyon is null ? null : "h:" + Koleksiyon + ":%";

    /// <summary>"ht:%:{koleksiyon}:%"; ceviri kimliginde ':' olmaz (capa grameri).</summary>
    public string? TranslationPattern => Koleksiyon is null ? null : "ht:%:" + Koleksiyon + ":%";

    public static HadithFilter From(string? koleksiyon, string? sistem, string? numara, int? kitapNo, int? babNo, IDictionary<string, string[]> errors)
    {
        string? collection = Empty(koleksiyon);
        string? system = Empty(sistem);
        string? number = Empty(numara);

        if (collection is not null && (collection.Length > 64 || !CollectionPattern.IsMatch(collection)))
        {
            errors["koleksiyon"] = ["koleksiyon küçük harf ASCII, rakam ve tireden oluşan en çok 64 karakterlik bir ad olmalı."];
        }

        CheckText(errors, "numara_sistemi", system);
        CheckText(errors, "numara", number);

        if (kitapNo is < 0)
        {
            errors["kitap_no"] = ["kitap_no sıfır ya da pozitif bir tamsayı olmalı."];
        }

        if (babNo is < 0)
        {
            errors["bab_no"] = ["bab_no sıfır ya da pozitif bir tamsayı olmalı."];
        }

        // Kitap ve bab numaralari koleksiyona gore anlamlidir (Buhari'nin 3. kitabi ile Muslim'in 3. kitabi ayri sey): koleksiyonsuz suzgec anlamsiz sonuc verirdi.
        if ((kitapNo is not null || babNo is not null) && collection is null && !errors.ContainsKey("koleksiyon"))
        {
            errors["koleksiyon"] = ["kitap_no ve bab_no ile birlikte koleksiyon verilmeli."];
        }

        return new HadithFilter(collection, system, number, kitapNo, babNo);

        static string? Empty(string? value) => string.IsNullOrEmpty(value) ? null : value;

        static void CheckText(IDictionary<string, string[]> errors, string field, string? value)
        {
            if (value is null || !WritableText.Check(errors, field, value))
            {
                return;
            }

            if (value.Length > MaxTextLength)
            {
                errors[field] = [$"{field} en çok {MaxTextLength.ToString(CultureInfo.InvariantCulture)} karakter olabilir."];
            }
        }
    }
}

public static partial class UnitEndpoints
{
    /// <summary>Hadis capasi (<c>h:</c> ya da <c>ht:</c>) olmayan birimde null; aksi hâlde konum, numaralar ve karsilik capalari.</summary>
    private static async Task<HadithDetail?> LoadHadithAsync(IcerikDbContext db, AnchorRef anchor, CancellationToken cancellationToken)
    {
        if (anchor.Kind is not (AnchorKind.H or AnchorKind.Ht))
        {
            return null;
        }

        // ht:{ceviri}:{koleksiyon}:{n} ve h:{koleksiyon}:{n} ayni hadistir (K-53 madde 3): konum ve numaralar Arapca capadan okunur.
        string arabicText = string.Create(CultureInfo.InvariantCulture, $"h:{anchor.Koleksiyon}:{anchor.No}");
        AnchorRef arabic = AnchorRef.Parse(arabicText);

        HadithPlaceInfo? place = await db.HadithLocations
            .AsNoTracking()
            .Where(l => l.Anchor == arabic)
            .Select(l => new HadithPlaceInfo(l.BookNo, l.BookName, l.BabNo, l.BabName))
            .FirstOrDefaultAsync(cancellationToken);

        List<HadithNumberInfo> numbers = await db.HadithNumberMaps
            .AsNoTracking()
            .Where(m => m.Anchor == arabic)
            .Select(m => new HadithNumberInfo(m.System, m.Number, m.Iliski, m.Ord))
            .ToListAsync(cancellationToken);
        numbers.Sort(static (a, b) =>
        {
            int c = string.CompareOrdinal(a.Sistem, b.Sistem);
            c = c != 0 ? c : string.CompareOrdinal(a.Numara, b.Numara);
            return c != 0 ? c : a.Ord.CompareTo(b.Ord);
        });

        List<string> counterparts;
        if (anchor.Kind == AnchorKind.H)
        {
            // "ht:%:{koleksiyon}:{n}": ceviri kimligi ':' icermez; koleksiyon slug'inda LIKE ozel karakteri yoktur ('-' ozel degil).
            string pattern = string.Create(CultureInfo.InvariantCulture, $"ht:%:{anchor.Koleksiyon}:{anchor.No}");
            List<AnchorRef> translations = await db.Units
                .FromSql($"SELECT * FROM icerik.unit WHERE anchor LIKE {pattern}::text ESCAPE '\\'")
                .AsNoTracking()
                .Select(u => u.Anchor)
                .ToListAsync(cancellationToken);
            counterparts = [.. translations.Select(a => a.ToString())];
        }
        else
        {
            bool exists = await db.Units.AsNoTracking().AnyAsync(u => u.Anchor == arabic, cancellationToken);
            counterparts = exists ? [arabicText] : [];
        }

        counterparts.Sort(StringComparer.Ordinal);
        return new HadithDetail(place, numbers, counterparts);
    }
}
