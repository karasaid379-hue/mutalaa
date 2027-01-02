"""Satirin genisligi ve sutuna yerlesmesi (K-59 geometri). Uzunluklar em'in binde biridir.

Dogal genislik satirda cizilen her seydir: kelimeler, ayet sonu isaretleri ve ogeler arasindaki
normal bosluklar (yazi tipinin bosluk glifi). Ek bosluk bu degere girmez.

Yerlesim uygulamadaki `rowLayout` ile aynidir (packages/reader-core/src/mushaf-a/row-layout.ts);
ortak vektor: `shared/test-vectors/mushaf-a/yerlesim.jsonl`.
"""

from dataclasses import dataclass
from typing import Final

from mutalaa_pipeline.mushaf_a.duzen import Oge, Satir
from mutalaa_pipeline.mushaf_a.metin import Metin, ayet_sonu
from mutalaa_pipeline.mushaf_a.sekil import Sekillendirici

__all__ = [
    "ARA",
    "EN_COK_EK",
    "EN_COK_KUCULME",
    "EN_DAR_ARA",
    "SUTUN",
    "Olcu",
    "Yerlesim",
    "oge_genisligi",
    "oge_metni",
    "olc",
    "yerlestir",
]

SUTUN: Final = 17_200  # temel yazi boyutunda sutunun genisligi
ARA: Final = 200  # yazi tipinin bosluk glifi
EN_DAR_ARA: Final = 150  # 100'de komsu kelimeler birbirine degiyor
# Olculen en buyuk degerlerin hemen ustu: veri degisirse kapi durdurur.
EN_COK_KUCULME: Final = 0.16
EN_COK_EK: Final = 2_400


@dataclass(frozen=True)
class Olcu:
    page: int
    line: int
    width_milli: int
    oge: int
    obek: int  # isaret onundeki kelimeyle tek obek; satir basindaki isaret kendi basina


@dataclass(frozen=True)
class Yerlesim:
    olcek: float  # yazi boyutunun temel boyuta orani
    ara: float  # butun ogeler arasindaki bosluk
    ek: float  # yalniz obekler arasina eklenen bosluk


def oge_metni(oge: Oge, metin: Metin) -> str:
    if oge.tur == "kelime":
        return metin.kelimeler[oge.capa].cizim
    return ayet_sonu(int(oge.capa.rsplit(":", 1)[1]))


def oge_genisligi(oge: Oge, metin: Metin, sek: Sekillendirici) -> int:
    """Telefondaki genislik. Android metni bosluklardan bolup cizer: ogenin icindeki bosluk (secde
    isaretinden once, birlesik kelimede) komsu harfe yaklastirilmaz. Bugun yalniz `q:27:26:8`i
    etkiler (150 birim; telefonda olculdu, 2026-12-31)."""
    parcalar = oge_metni(oge, metin).split(" ")
    bosluk = (len(parcalar) - 1) * sek.genislik(" ")
    return sum(sek.genislik(p) for p in parcalar) + bosluk


def olc(satir: Satir, ogeler: tuple[Oge, ...], metin: Metin, sek: Sekillendirici) -> Olcu:
    birim = sum(oge_genisligi(o, metin, sek) for o in ogeler)
    genislik = round(birim * 1000 / sek.upem) + (len(ogeler) - 1) * ARA
    obek = sum(o.tur == "kelime" for o in ogeler) + (ogeler[0].tur == "isaret")
    return Olcu(satir.page, satir.line, genislik, len(ogeler), obek)


def yerlestir(genislik: int, oge: int, obek: int, ortali: bool) -> Yerlesim:
    """Genis satirda once bosluk `EN_DAR_ARA`ya kadar daralir, sonra yazi kuculur. Dar satirda
    kalan yer obekler arasina esit dagilir; ortalanan satir dogal genisliginde kalir."""
    kalan = SUTUN - genislik
    if kalan >= 0:
        ek = 0.0 if ortali or obek < 2 else kalan / (obek - 1)
        return Yerlesim(1.0, ARA, ek)
    aralik = oge - 1
    en_dar = genislik - aralik * (ARA - EN_DAR_ARA)
    if en_dar <= SUTUN:
        return Yerlesim(1.0, ARA + kalan / aralik, 0.0)
    return Yerlesim(SUTUN / en_dar, EN_DAR_ARA, 0.0)
