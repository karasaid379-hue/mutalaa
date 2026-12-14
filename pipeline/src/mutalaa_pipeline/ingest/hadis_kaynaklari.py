"""Hadis kaynaklari kayit tablosu (A19; K-53). Yaprak modul: agir ice aktarma yok.

Her kaynak bir koleksiyona baglidir. Arapca kaynak (`ceviri is None`) `h:` birimlerini, konumu ve
numara eslemesini uretir; ceviri kaynagi `ht:{ceviri}:{koleksiyon}:{n}` birimlerini. Tanik kaynagi
birim yuklemez: yalniz numara eslemesinde okunur. Kutub-i Sitte kaynaklari ayni tabloya eklenir.
Turkce cevirilerin numara araligi burada degil `mutalaa.toml` `[hadis.*]` bolumundedir.
"""

from dataclasses import dataclass
from typing import Final

KIND_AR: Final = "hadis"
KIND_TR: Final = "hadis_ceviri"
ROL: Final = "govde"
METIN_DURUMU: Final = "taslak"

KARSILIK_KAPISI: Final = "hadis-karsilik"
HADIS_KAPILARI: Final = ("G-KAY", "G-BUT", "G-CAP", "G-NOR", KARSILIK_KAPISI)

TECRID_AR: Final = "tecrid-ar"
TECRID_NAIM: Final = "tecrid-naim"
TECRID_MIRAS: Final = "tecrid-miras"
TECRID_TANIK: Final = "tecrid-shamela"


@dataclass(frozen=True)
class HadisKaynagi:
    slug: str
    koleksiyon: str
    ceviri: str | None  # None: Arapca metin kaynagi
    gelen: str  # data/gelen/<gelen>/<tarih>/
    dosya: str
    tanik: str | None = None  # numara tanigi (yalniz Arapca kaynakta)
    numara_sistemi: str | None = None  # taban numaralama (yalniz Arapca kaynakta)


@dataclass(frozen=True)
class TanikKaynagi:
    slug: str
    koleksiyon: str
    gelen: str
    dosya: str
    numara_sistemi: str


_EPUB_GELEN: Final = "tecrid-diyanet-2019"
_EPUB: Final = "Tecridi_Sarih_epub.zip"

KAYNAKLAR: Final = {
    k.slug: k
    for k in (
        HadisKaynagi(
            TECRID_AR,
            "tecrid",
            None,
            _EPUB_GELEN,
            _EPUB,
            tanik=TECRID_TANIK,
            numara_sistemi="tecrid-diyanet",
        ),
        HadisKaynagi(TECRID_NAIM, "tecrid", "naim", _EPUB_GELEN, _EPUB),
        HadisKaynagi(TECRID_MIRAS, "tecrid", "miras", _EPUB_GELEN, _EPUB),
    )
}
# Tanik zip'i Shamela indirme klasorundedir (eski `tecrid-ar` gelen klasoru).
TANIKLAR: Final = {
    TECRID_TANIK: TanikKaynagi(
        TECRID_TANIK, "tecrid", "tecrid-ar", "1145Htm.zip", numara_sistemi="risale-2009"
    )
}
# Tercumedeki kaynak isaretinden okunan Buhari numaralarinin sistem adi.
BUHARI_SISTEMI: Final = "buhari"


def hadis_mi(source_id: object) -> bool:
    """Birim ureten hadis kaynagi mi (tanik degil)."""
    return source_id in KAYNAKLAR


def tanik_mi(source_id: object) -> bool:
    return source_id in TANIKLAR


def kayitli_mi(source_id: object) -> bool:
    return hadis_mi(source_id) or tanik_mi(source_id)


def arapca_kaynak(koleksiyon: str) -> HadisKaynagi:
    return next(k for k in KAYNAKLAR.values() if k.koleksiyon == koleksiyon and k.ceviri is None)


def ceviri_kaynaklari(koleksiyon: str) -> tuple[HadisKaynagi, ...]:
    return tuple(
        k for k in KAYNAKLAR.values() if k.koleksiyon == koleksiyon and k.ceviri is not None
    )
