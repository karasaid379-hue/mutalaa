namespace Mutalaa.Domain.Content;

/// <summary>
/// Metin degistirilebilirligi (K-26, K-48 madde 5, K-53 madde 1). Iki tur degismez metin vardir:
/// <list type="bullet">
/// <item>Kur'an metni: ayet birimi ya da <c>kuran_metni</c> kaynagi (Tanzil bayt bayt saklanir). Bu birimde metin incelemesinin
/// hicbir onayi verilemez (durum onayi da 422 <c>degistirilemez-metin</c>; bugunku davranis).</item>
/// <item>Kaynagi <c>metin_degismez</c> olan birim (hazir Arapca hadis): metni degistiren karar ve duzeltme 422 alir; metni
/// degistirmeyen durum onayi serbesttir ve metne hic dokunmaz (NFC dahil).</item>
/// </list>
/// </summary>
public static class TextMutability
{
    /// <summary>Birimin metni degistirilemez mi: ayet birimi, <c>kuran_metni</c> kaynagi ya da kaynagi <c>metin_degismez</c>.</summary>
    public static bool IsImmutable(UnitKind kind, SourceKind sourceKind, bool metinDegismez) =>
        IsQuranText(kind, sourceKind) || metinDegismez;

    /// <summary>Kur'an metni mi (ayet birimi ya da <c>kuran_metni</c> kaynagi): metin incelemesinin hicbir onayi verilemez.</summary>
    public static bool IsQuranText(UnitKind kind, SourceKind sourceKind) =>
        kind == UnitKind.Ayet || sourceKind == SourceKind.KuranMetni;
}
