"""Mushaf A'nin cizdigi parcalar: `core` paketindeki kelimeler, ayet sonu isaretleri, besmele.

Metin degistirilmez; her kelimenin yaninda ekranda cizilen bicimi (`cizim.cizim_metni`) de durur.
"""

import re
import sqlite3
from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline.mushaf_a.cizim import cizim_metni

__all__ = [
    "Kelime",
    "Metin",
    "MetinHatasi",
    "ayet_sonu",
    "metni_kur",
    "metni_oku",
    "sure_adlari",
]


class MetinHatasi(ValueError):
    """`core` ya da ust veri beklenen bicimde degil."""


@dataclass(frozen=True)
class Kelime:
    capa: str
    metin: str  # unit.text dilimi (ardindaki isaretleriyle)
    cizim: str


@dataclass(frozen=True)
class Metin:
    kelimeler: dict[str, Kelime]  # okuma sirasinda
    son_kelime: dict[str, str]  # ayet capasi -> son kelimesinin capasi
    besmeleler: dict[str, str]  # ayet capasi -> basindaki numarasiz besmele


def ayet_capasi(kelime: str) -> str:
    return kelime.rsplit(":", 1)[0]


def ayet_sonu(no: int) -> str:
    """U+06DD ve Arap-Hint rakamlari (packages/reader-core `ayahEnd`, bosluksuz)."""
    return "\u06dd" + "".join(chr(0x0660 + int(r)) for r in str(no))


def sure_adlari(yol: Path) -> dict[int, str]:
    """Tanzil quran-data.xml: sure numarasi ve Arapca ad."""
    desen = re.compile(r'<sura index="([0-9]+)"[^>]*? name="([^"]+)"')
    return {int(no): ad for no, ad in desen.findall(yol.read_text(encoding="utf-8"))}


# Kelimenin ardinda, bosluklariyla: durak ve sekte (U+06D6-U+06DC), secde (U+06E9).
_ISARETLER: Final = re.compile("(?: [\u06d6-\u06dc\u06e9])*")


def metni_oku(core: Path) -> Metin:
    if not core.is_file():
        raise MetinHatasi(f"core yok: {core.name}")
    db = sqlite3.connect(f"{core.resolve().as_uri()}?mode=ro", uri=True)
    try:
        ayetler: dict[str, str] = dict(
            db.execute("SELECT anchor, text FROM unit WHERE anchor GLOB 'q:*'")
        )
        kelimeler: list[tuple[int, str, int, int]] = db.execute(
            "SELECT ayah_index, anchor, char_start, char_end FROM quran_word"
            " ORDER BY ayah_index, word"
        ).fetchall()
    finally:
        db.close()
    return metni_kur(ayetler, kelimeler)


def metni_kur(
    ayetler: Mapping[str, str], sirali_kelimeler: Iterable[tuple[int, str, int, int]]
) -> Metin:
    """`ayetler`: ayet capasi -> metin; kelimeler okuma sirasinda (ayah_index, capa, bas, son)."""
    satirlar: dict[int, list[tuple[str, int, int]]] = defaultdict(list)
    for sira, capa, bas, son in sirali_kelimeler:
        satirlar[sira].append((capa, bas, son))
    kelimeler: dict[str, Kelime] = {}
    son_kelime: dict[str, str] = {}
    besmeleler: dict[str, str] = {}
    for sira in sorted(satirlar):
        satir = satirlar[sira]
        ayet = ayet_capasi(satir[0][0])
        metin = ayetler[ayet]
        if satir[0][1] > 0:
            if metin[satir[0][1] - 1] != " ":
                raise MetinHatasi(f"besmeleden sonra bosluk yok: {ayet}")
            besmeleler[ayet] = metin[: satir[0][1] - 1]
        for i, (capa, bas, son) in enumerate(satir):
            sinir = satir[i + 1][1] - 1 if i + 1 < len(satir) else len(metin)
            if i + 1 < len(satir) and metin[sinir] != " ":
                raise MetinHatasi(f"kelimeler arasi bosluk degil: {capa}")
            if _ISARETLER.fullmatch(metin, son, sinir) is None:
                raise MetinHatasi(f"kelimenin ardinda isaret disinda karakter var: {capa}")
            dilim = metin[bas:sinir]
            kelimeler[capa] = Kelime(capa, dilim, cizim_metni(capa, dilim))
        son_kelime[ayet] = satir[-1][0]
    return Metin(kelimeler, son_kelime, besmeleler)
