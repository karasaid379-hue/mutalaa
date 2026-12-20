using Mutalaa.Domain.Anchors;

namespace Mutalaa.Domain.Content;

/// <summary>
/// icerik.hadith_number_map satiri (Editoryal veritabani 11; hadis_numara_esleme; K-53 madde 2).
/// Kalici hadis kimligi capadir (<c>h:{koleksiyon}:{n}</c>, <c>ht:{ceviri}:{koleksiyon}:{n}</c>); baski numaralari yalniz bu tabloda durur.
/// Anahtar <c>(collection, system, number, anchor)</c>: bir numara birden cok hadise (birlesik), bir hadis birden cok numaraya baglanabilir;
/// bolunmus hadisin parcalari <see cref="Ord"/> sirasiyla tutulur.
/// System ozelligi sinif icinde System ad alanini gizler; sinifa kod eklenirse global::System kullanilir.
/// </summary>
public sealed class HadithNumberMap
{
    public required string Collection { get; set; }

    /// <summary>
    /// Numaralama sistemi; ornekler: <c>kaynak-baski</c>, <c>sunnah-com</c>, <c>darussalam</c>, <c>tecrid-diyanet</c>, <c>risale-2009</c>.
    /// Kesin liste A19 Kapi 1'de K-53'e yazilir.
    /// </summary>
    public required string System { get; set; }

    public required string Number { get; set; }

    public required AnchorRef Anchor { get; set; }

    /// <summary>Numara ile hadis arasindaki iliski: <see cref="HadithNumberRelations"/> (<c>tam</c>, <c>parca</c>, <c>birlesik</c>). Varsayilan <c>tam</c>.</summary>
    public string Iliski { get; set; } = HadithNumberRelations.Tam;

    /// <summary>Ayni numaraya bagli birden cok satirda sira (birlesik numaranin hadisleri, bolunmus hadisin parcalari). Varsayilan 0.</summary>
    public int Ord { get; set; }
}

/// <summary>hadith_number_map.iliski degerleri (K-53 madde 2); CHECK kisitiyla ayni liste.</summary>
public static class HadithNumberRelations
{
    /// <summary>Numara hadisin tamamini karsilar.</summary>
    public const string Tam = "tam";

    /// <summary>Numara bolunmus bir hadisin bir parcasidir.</summary>
    public const string Parca = "parca";

    /// <summary>Numara birden cok hadisi birlestirir (Naim'in birlestirdigi numara gibi).</summary>
    public const string Birlesik = "birlesik";
}
