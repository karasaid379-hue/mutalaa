"""DigitalKhatt Old Madina ile sekillendirme (HarfBuzz) ve olcum profili (K-59)."""

import hashlib
import io
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Final

import uharfbuzz as hb
from fontTools.ttLib import TTFont

__all__ = ["FONT_ADI", "FONT_SHA256", "PROFIL", "FontHatasi", "Glif", "Sekillendirici", "fontu_oku"]

FONT_ADI: Final = "DigitalKhattOldMadina-VF.ttf"
FONT_SHA256: Final = "3d9e680655a5412816abb4f75fc3df9bd8f42ab69c0af686a3478f2aa526ba37"
PROFIL: Final[dict[str, object]] = {
    "yon": "rtl",
    "script": "Arab",
    "dil": "ar",
    "wght": 400,
    "ozellikler": [],
    "ayirici": "U+0020",
    "harfbuzz": hb.version_string(),
}


class FontHatasi(ValueError):
    """Yazi tipi yok ya da ozeti baska."""


@dataclass(frozen=True)
class Glif:
    ad: str
    x: int
    y: int
    ilerleme: int


def fontu_oku(klasor: Path) -> bytes:
    yol = klasor / FONT_ADI
    if not yol.is_file():
        raise FontHatasi(f"yazi tipi yok: {FONT_ADI}")
    veri = yol.read_bytes()
    if hashlib.sha256(veri).hexdigest() != FONT_SHA256:
        raise FontHatasi("yazi tipinin SHA-256 ozeti tutmuyor")
    return veri


class Sekillendirici:
    """Metni glif dizisine cevirir. Konumlar yazi tipi birimindedir (`upem`)."""

    def __init__(self, veri: bytes) -> None:
        self.tt = TTFont(io.BytesIO(veri))
        self.cmap: dict[int, str] = self.tt.getBestCmap()
        self.sira: list[str] = self.tt.getGlyphOrder()
        siniflar: dict[str, int] = self.tt["GDEF"].table.GlyphClassDef.classDefs
        self.isaretler: Final = frozenset(ad for ad, sinif in siniflar.items() if sinif == 3)
        self.font: Any = hb.Font(hb.Face(veri))
        self.font.set_variations({"wght": 400.0})
        self.upem: int = self.font.face.upem
        self.sekil = lru_cache(maxsize=None)(self._sekil)

    def _sekil(self, metin: str) -> tuple[Glif, ...]:
        tampon: Any = hb.Buffer()
        tampon.add_str(metin)
        tampon.direction = "rtl"
        tampon.script = "Arab"
        tampon.language = "ar"
        hb.shape(self.font, tampon, {})
        kalem = 0
        glifler: list[Glif] = []
        for g, k in zip(tampon.glyph_infos, tampon.glyph_positions, strict=True):
            x, y = kalem + k.x_offset, k.y_offset
            glifler.append(Glif(self.sira[g.codepoint], x, y, k.x_advance))
            kalem += k.x_advance
        return tuple(glifler)

    def genislik(self, metin: str) -> int:
        return sum(g.ilerleme for g in self.sekil(metin))
