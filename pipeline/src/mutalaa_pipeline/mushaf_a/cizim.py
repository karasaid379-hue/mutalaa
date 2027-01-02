"""Mushaf A'da bir kelimenin EKRANDA cizilen metni (K-59).

Saklanan Tanzil metni degismez (K-26): kopyalama, arama, capa, ofset ve ekran okuyucu her zaman
`unit.text`i kullanir. Yazi tipi baska bir kodlama icin yapildigindan cizimde uc kural uygulanir:

1. Durak ve sekte isareti (U+06D6-U+06DC) kelimeye bosluksuz bitisir. Secde isareti (U+06E9)
   bosluguyla ayri kalir.
2. Kucuk mimden (iklab) onceki tenvin tek hareke cizilir; basili mushaf da boyledir.
3. `SOZCUKLER` tablosundaki kelimelerde yazarin kod noktalari kullanilir.

2 ve 3 kapali bir listedir: sonuc `shared/test-vectors/mushaf-a/cizim.jsonl` ile birebir aynidir ve
metin kapisi listeyi `core`dan yeniden uretip karsilastirir. TypeScript karsiligi
`packages/reader-core/src/mushaf-a/drawn-word.ts`.
"""

import re
from typing import Final

__all__ = ["SOZCUKLER", "CizimHatasi", "cizim_metni", "esleme_var"]

_DURAKTAN_ONCE: Final = re.compile(" (?=[\u06d6-\u06dc])")
_IKLAB: Final = re.compile("[\u064b-\u064d](?=[\u06e2\u06ed])")
_TEK_HAREKE: Final = str.maketrans("\u064b\u064c\u064d", "\u064e\u064f\u0650")

# capa -> (Tanzil parcasi, cizilen parca)
SOZCUKLER: Final[dict[str, tuple[str, str]]] = {
    # Hemze, kucuk elifin ustune biniyor.
    "q:2:72:4": ("\u0670\u0654", "\u0670\u034f\u0654"),
    # Tenvin; durak isaretine, noktaya ya da hemzeye degiyor (yazar burada acik tenvin kullanir).
    "q:2:125:11": ("\u064b", "\u08f0"),
    "q:11:65:11": ("\u064d", "\u08f2"),
    "q:36:58:4": ("\u064d", "\u08f2"),
    # Isaret yazi tipinde yok; ayni bicimin karsiligi.
    "q:11:41:6": ("\u06ea", "\u065c"),
    "q:12:11:6": ("\u06eb", "\u06ec"),
    # Tatvil uzerindeki kucuk vav ve kucuk elif komsusuna biniyor.
    "q:17:7:12": ("\u0640\u06e5", "\u034f\u08f3"),
    "q:43:58:2": ("\u0640\u0670", "\u0670"),
    # Sukun, harfin yerine sekte isaretinin ustune cikiyor.
    "q:69:28:4": ("\u0652\u06dc", "\u0652\u034f\u06dc"),
    "q:75:27:2": ("\u0652\u06dc", "\u0652\u034f\u06dc"),
    "q:83:14:2": ("\u0652\u06dc", "\u0652\u034f\u06dc"),
}


class CizimHatasi(ValueError):
    """Tablodaki kelimenin metni beklenen parcayi tam bir kez tasimiyor."""


def _bitistir(metin: str) -> str:
    return _DURAKTAN_ONCE.sub("", metin)


def cizim_metni(capa: str, metin: str) -> str:
    """`metin`: kelimenin `unit.text` dilimi, ardindaki isaretleriyle (sonraki boslugu haric)."""
    cizilen = _bitistir(metin)
    if (ozel := SOZCUKLER.get(capa)) is not None:
        if cizilen.count(ozel[0]) != 1:
            raise CizimHatasi(f"cizim tablosu metinle uyusmuyor: {capa}")
        cizilen = cizilen.replace(*ozel)
    return _IKLAB.sub(lambda m: m[0].translate(_TEK_HAREKE), cizilen)


def esleme_var(capa: str, metin: str) -> bool:
    """Kapali listeye giren kelime: bitistirme disinda bir isaret degisiyor."""
    return cizim_metni(capa, metin) != _bitistir(metin)
