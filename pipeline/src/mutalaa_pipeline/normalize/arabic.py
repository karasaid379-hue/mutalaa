"""Arapca arama anahtari `ar_norm` (K-36 madde 4, Arama 1.3).

Sira: saygi isareti acilimi, silme, birlestirme, sozcuklere bolme. Silme araligi disindaki
isaretler (U+0610-U+061A, U+08D3-U+08FF), Farsca harfler, Arapca-Hint rakamlar, sunum
bicimleri (NFKC yok) ve U+06C0 1.0'da degismez; yalin hemze (U+0621) korunur.

Saygi ifadesi isaretleri (K-53 madde 7, BC-92): `shared/data/arapca-saygi-acilimi.json`
tablosundaki tek kod noktali isaret, kod noktasi listesindeki acik yazilisa acilir; acilim iki
yaninda bosluk tasir, harfleri sonraki silme ve birlestirme kurallarindan normal sozcuk gibi
gecer. Tablo calisma zamaninda okunur (`unicodedata` kullanilmaz); tabloda olmayan isaret
(U+FD40-U+FD4F, `So`) sozcuk karakteri degildir ve ayirici olarak kalir. Bu modul yalniz arama
sutunu icindir; kanonik metin, `content_hash` ve ofsetler degismez (K-26).
"""

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Final

from mutalaa_pipeline.normalize.turkish import _kok_bul
from mutalaa_pipeline.normalize.unicode import (
    BOSLUK,
    harf_ya_da_rakam_var_mi,
    sozcuklere_bol,
    split_scripts,
)

SAYGI_ACILIMI_YOLU: Final = "shared/data/arapca-saygi-acilimi.json"
_KOD: Final = re.compile(r"U\+[0-9A-F]{4,6}")
_KOD_NOKTASI: Final = re.compile(r"[0-9A-F]{4,6}")

_SILINENLER: Final = frozenset(
    {
        *range(0x064B, 0x0660),
        0x0670,
        *range(0x06D6, 0x06EE),
        0x0640,
    }
)
_BIRLESTIRME: Final = {
    0x0623: 0x0627,  # elif uzerinde hemze
    0x0625: 0x0627,  # elif altinda hemze
    0x0622: 0x0627,  # elif uzerinde med
    0x0671: 0x0627,  # elif vasla
    0x0649: 0x064A,  # elif maksura
    0x0629: 0x0647,  # te marbuta
    0x0624: 0x0648,  # vav uzerinde hemze
    0x0626: 0x064A,  # ye uzerinde hemze
}
_CEVIRI: Final[dict[int, int | None]] = {**dict.fromkeys(_SILINENLER), **_BIRLESTIRME}


def saygi_acilimi_coz(metin: str) -> dict[int, str]:
    """Tablo dosyasinin icerigini `{isaret kod noktasi: acilim dizgisi}` olarak ayristirir.

    Bicim bozuksa (kod ya da kod noktasi desene uymuyor, yinelenen isaret, bos acilim, gecersiz
    kod noktasi) `ValueError` verir.
    """
    veri = json.loads(metin)
    sonuc: dict[int, str] = {}
    for girdi in veri["acilimlar"]:
        kod, liste = girdi["kod"], girdi["acilim"]
        if not isinstance(kod, str) or _KOD.fullmatch(kod) is None:
            raise ValueError(f"{SAYGI_ACILIMI_YOLU}: kod desene uymuyor")
        if not isinstance(liste, list) or not liste:
            raise ValueError(f"{SAYGI_ACILIMI_YOLU}: {kod}: acilim bos")
        if not all(isinstance(k, str) and _KOD_NOKTASI.fullmatch(k) for k in liste):
            raise ValueError(f"{SAYGI_ACILIMI_YOLU}: {kod}: kod noktasi desene uymuyor")
        isaret = int(kod[2:], 16)
        if isaret in sonuc:
            raise ValueError(f"{SAYGI_ACILIMI_YOLU}: {kod}: yinelenen isaret")
        sonuc[isaret] = "".join(chr(int(k, 16)) for k in liste)
    return sonuc


@lru_cache(maxsize=1)
def saygi_acilimlari() -> dict[int, str]:
    """`shared/data/arapca-saygi-acilimi.json`; ilk cagrida okunur ve onbellege alinir."""
    yol = _kok_bul(Path(__file__)) / SAYGI_ACILIMI_YOLU
    return saygi_acilimi_coz(yol.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _acilim_cevirisi() -> dict[int, str]:
    return {isaret: BOSLUK + acilim + BOSLUK for isaret, acilim in saygi_acilimlari().items()}


def ar_anahtari(ar_parca: str) -> str:
    acik = ar_parca.translate(_acilim_cevirisi())
    sozcukler = sozcuklere_bol(acik.translate(_CEVIRI), kesme_dahil=False)
    return BOSLUK.join(s for s in sozcukler if harf_ya_da_rakam_var_mi(s))


def normalize_ar(metin: str) -> str:
    """Arapca anahtar `ar_norm`; Turkce konumlar ayirici olur."""
    return ar_anahtari(split_scripts(metin).ar)
