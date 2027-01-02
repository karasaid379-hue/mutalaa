"""Harekelerin ust uste binmesi: glif ciftlerinin ortak alani (yazi tipi birimi kare).

Yalniz olcum icindir (`uv run --group olcum`); hat ve uygulama kullanmaz.
"""

from functools import lru_cache
from typing import Any, Final

import numpy as np
import skia
import uharfbuzz as hb

from mutalaa_pipeline.mushaf_a.sekil import Sekillendirici

__all__ = ["EN_AZ_ALAN", "Cakismalar"]

EN_AZ_ALAN: Final = 400  # 1000 birimlik em'de 20 x 20; altindaki temas goze carpmaz
_OLCEK: Final = 0.1


def _alan(yol: Any) -> float:
    b = yol.getBounds()
    if b.isEmpty():
        return 0.0
    tuval = np.zeros((int(b.height() * _OLCEK) + 3, int(b.width() * _OLCEK) + 3, 4), np.uint8)
    c = skia.Canvas(tuval)
    c.scale(_OLCEK, _OLCEK)
    c.translate(-b.left() + 5, -b.top() + 5)
    c.drawPath(yol, skia.Paint(AntiAlias=True, Color=0xFFFFFFFF))
    return float(tuval[:, :, 3].sum()) / 255 / _OLCEK**2


class Cakismalar:
    def __init__(self, sek: Sekillendirici) -> None:
        self.sek = sek
        self._no = {ad: i for i, ad in enumerate(sek.sira)}
        f: Any = hb.DrawFuncs()
        f.set_move_to_func(lambda x, y, p: p.moveTo(x, -y))
        f.set_line_to_func(lambda x, y, p: p.lineTo(x, -y))
        f.set_quadratic_to_func(lambda a, b, x, y, p: p.quadTo(a, -b, x, -y))
        f.set_cubic_to_func(lambda a, b, c, d, x, y, p: p.cubicTo(a, -b, c, -d, x, -y))
        f.set_close_path_func(lambda p: p.close())
        self._cizici = f
        self.bul = lru_cache(maxsize=None)(self._bul)
        self.glif_yolu = lru_cache(maxsize=None)(self._glif_yolu)
        self.kelime_yolu = lru_cache(maxsize=None)(self._kelime_yolu)

    def _glif_yolu(self, ad: str) -> Any:
        yol = skia.Path()
        self.sek.font.draw_glyph(self._no[ad], self._cizici, yol)
        return yol

    def _kelime_yolu(self, metin: str) -> Any:
        yol = skia.Path()
        for g in self.sek.sekil(metin):
            yol.addPath(self.glif_yolu(g.ad), g.x, -g.y)
        return yol

    def komsu(self, sagdaki: str, soldaki: str, ara: float) -> int:
        """Aralarinda `ara` birim bosluk olan iki ogenin ortak alani."""
        sol = self.kelime_yolu(soldaki)
        sag = skia.Path(self.kelime_yolu(sagdaki))
        sag.offset(self.sek.genislik(soldaki) + ara, 0)
        if not sol.getBounds().intersects(sag.getBounds()):
            return 0
        ortak = skia.Op(sol, sag, skia.kIntersect_PathOp)
        return round(_alan(ortak)) if ortak is not None else 0

    def _bul(self, metin: str) -> tuple[tuple[str, str, int], ...]:
        """En az biri isaret olan ve ortak alani esigi asan glif ciftleri."""
        yollar: list[tuple[str, bool, Any]] = []
        for g in self.sek.sekil(metin):
            yol = skia.Path(self.glif_yolu(g.ad))
            yol.offset(g.x, -g.y)
            yollar.append((g.ad, g.ad in self.sek.isaretler, yol))
        bulunan: list[tuple[str, str, int]] = []
        for i, (ad1, isaret1, yol1) in enumerate(yollar):
            for ad2, isaret2, yol2 in yollar[i + 1 :]:
                if not (isaret1 or isaret2):
                    continue
                if not yol1.getBounds().intersects(yol2.getBounds()):
                    continue
                ortak = skia.Op(yol1, yol2, skia.kIntersect_PathOp)
                alan = _alan(ortak) if ortak is not None else 0.0
                if alan > EN_AZ_ALAN:
                    bulunan.append((ad1, ad2, round(alan)))
        return tuple(bulunan)
