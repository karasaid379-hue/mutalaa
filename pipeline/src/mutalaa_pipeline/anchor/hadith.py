"""Hadis capalari (`h:`, `ht:`): kapali koleksiyon listesi, uretim ve cozme (K-53 madde 2 ve 5).

Ayristirma ve bicimleme `anchor.capa` uygulamasindadir; bu dosya onlari yeniden yazmaz, yalniz
koleksiyon adini dogrular. `n` projenin kalici hadis numarasidir (baski numarasi degil); ayni
numara ayni hadistir: `h:{koleksiyon}:{n}` <-> `ht:{ceviri}:{koleksiyon}:{n}`. Bu modul yalniz
`anchor` paketini ice aktarir (yaprak kitaplik).
"""

from typing import Final

from mutalaa_pipeline.anchor.capa import AnchorError, AnchorRef, H, Ht, format, parse

# K-53 madde 5: koleksiyon adlari kapali listedir.
KOLEKSIYONLAR: Final = (
    "tecrid",
    "buhari",
    "muslim",
    "ebu-davud",
    "tirmizi",
    "nesai",
    "ibn-mace",
)


def _koleksiyon(ad: str) -> str:
    if ad not in KOLEKSIYONLAR:
        raise AnchorError("BICIM", "bilinmeyen hadis koleksiyonu")
    return ad


def h_capa(koleksiyon: str, no: int) -> str:
    """`h:{koleksiyon}:{no}` (kanonik); gecersizse `AnchorError`."""
    capa = format(AnchorRef(H(_koleksiyon(koleksiyon), no)))
    parse(capa)
    return capa


def ht_capa(ceviri: str, koleksiyon: str, no: int) -> str:
    """`ht:{ceviri}:{koleksiyon}:{no}` (kanonik); gecersizse `AnchorError`."""
    capa = format(AnchorRef(Ht(ceviri, _koleksiyon(koleksiyon), no)))
    parse(capa)
    return capa


def h_coz(capa: str) -> tuple[str, int] | None:
    """Kanonik ve araliksiz `h:` capasinin `(koleksiyon, no)` degeri; degilse None."""
    ref = _kanonik(capa)
    if ref is None or not isinstance(ref.anchor, H) or ref.anchor.koleksiyon not in KOLEKSIYONLAR:
        return None
    return ref.anchor.koleksiyon, ref.anchor.no


def ht_coz(capa: str) -> tuple[str, str, int] | None:
    """Kanonik ve araliksiz `ht:` capasinin `(ceviri, koleksiyon, no)` degeri; degilse None."""
    ref = _kanonik(capa)
    if ref is None or not isinstance(ref.anchor, Ht) or ref.anchor.koleksiyon not in KOLEKSIYONLAR:
        return None
    return ref.anchor.ceviri, ref.anchor.koleksiyon, ref.anchor.no


def _kanonik(capa: str) -> AnchorRef | None:
    try:
        ref = parse(capa)
    except AnchorError:
        return None
    return ref if ref.span is None and format(ref) == capa else None
