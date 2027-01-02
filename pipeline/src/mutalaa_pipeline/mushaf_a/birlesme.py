"""Bitisik harflerin birlesmesi (A26.1 madde 2): cizgi kopuyor ya da basamak yapiyor mu?

Yazi tipinin surum kaydi `wght=400` icin 637 bulgu yazar, yerlerini vermez. Burada ayni tur denetim
bizim metinle yapilir. Bitisme glif adindan bellidir: sagdaki `.init`/`.medi`, soldaki
`.medi`/`.fina`. Birlesme cizgisinin iki yaninda murekkep araliklari kiyaslanir.

Yalniz olcum icindir (`uv run --group olcum`).
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from itertools import pairwise
from typing import Any, Final

import skia

from mutalaa_pipeline.mushaf_a.cakisma import Cakismalar

__all__ = ["EN_COK_BASAMAK", "GOZLE", "Birlesme", "bicim", "birlesmeler", "ornekler"]

_YAN: Final = 6  # birlesme cizgisinden uzaklik
_ADIM: Final = 2
# Gozle bakildi (2026-12-30): 15 ve ustundeki 46 bicimin hepsi harfin dogal egimidir, kopma yok.
GOZLE: Final = 15
EN_COK_BASAMAK: Final = 30
_ROLLER: Final = frozenset({"isol", "init", "medi", "fina"})
_UZATMA: Final = re.compile(r"\.-?[0-9]+_[0-9]+_[0-9]+$")


@dataclass
class Birlesme:
    sol: str
    sag: str
    sayi: int
    ornek: str  # ilk kelimenin capasi
    basamak: int | None  # None: iki yandaki murekkep karsilasmiyor (kopma)


def _rol(ad: str) -> str | None:
    return next((p for p in ad.split(".")[1:] if p in _ROLLER), None)


def bicim(b: Birlesme) -> tuple[str, str]:
    """Uzatma degiskeleri (`.10_0_10623`) ayni bicim sayilir."""
    return _UZATMA.sub("", b.sol), _UZATMA.sub("", b.sag)


def _araliklar(yollar: tuple[Any, Any], x: float, ust: int, alt: int) -> list[tuple[int, int]]:
    bulunan: list[tuple[int, int]] = []
    bas: int | None = None
    for y in range(ust, alt, _ADIM):
        icinde = any(yol.contains(x, y) for yol in yollar)
        if icinde and bas is None:
            bas = y
        elif not icinde and bas is not None:
            bulunan.append((bas, y))
            bas = None
    return bulunan


def _basamak(cak: Cakismalar, sol: str, sag: str, dx: int, dy: int) -> int | None:
    a = cak.glif_yolu(sol)
    b = skia.Path(cak.glif_yolu(sag))
    b.offset(dx, -dy)
    ust = int(min(a.getBounds().top(), b.getBounds().top())) - 2
    alt = int(max(a.getBounds().bottom(), b.getBounds().bottom())) + 3
    farklar = [
        max(abs(s[0] - g[0]), abs(s[1] - g[1]))
        for s in _araliklar((a, b), dx - _YAN, ust, alt)
        for g in _araliklar((a, b), dx + _YAN, ust, alt)
        if min(s[1], g[1]) > max(s[0], g[0])
    ]
    return min(farklar, default=None)


def birlesmeler(kelimeler: Iterable[tuple[str, str]], cak: Cakismalar) -> list[Birlesme]:
    """`kelimeler`: (capa, cizim metni). Ayni glif cifti ve kayma bir kez olculur."""
    bulunan: dict[tuple[str, str, int, int], Birlesme] = {}
    for capa, metin in kelimeler:
        govde = [g for g in cak.sek.sekil(metin) if g.ad not in cak.sek.isaretler]
        for sol, sag in pairwise(govde):  # HarfBuzz sagdan sola: soldaki once
            if _rol(sol.ad) not in ("medi", "fina") or _rol(sag.ad) not in ("init", "medi"):
                continue
            anahtar = (sol.ad, sag.ad, sag.x - sol.x, sag.y - sol.y)
            if (b := bulunan.get(anahtar)) is not None:
                b.sayi += 1
                continue
            bulunan[anahtar] = Birlesme(sol.ad, sag.ad, 1, capa, _basamak(cak, *anahtar))
    return list(bulunan.values())


def ornekler(liste: Iterable[Birlesme]) -> list[str]:
    """Basamagi `GOZLE` ve ustunde olan her bicimden bir kelime (telefonda bakilir)."""
    sirali = sorted(liste, key=lambda b: (-(b.basamak or 0), -b.sayi))
    secilen: dict[tuple[str, str], str] = {}
    for b in sirali:
        if b.basamak is None or b.basamak >= GOZLE:
            secilen.setdefault(bicim(b), b.ornek)
    return list(dict.fromkeys(secilen.values()))
