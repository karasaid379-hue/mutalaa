"""Harf birlesmesi olcusu (A26.1 madde 2), sentetik kutularla; `olcum` grubu ister."""

from typing import Any, cast

import pytest

skia = pytest.importorskip("skia")

from mutalaa_pipeline.mushaf_a import birlesme as b  # noqa: E402


class _Yollar:
    """Iki harf: soldaki 0-100, sagdaki 0-100 arasinda; `sag` dikeyde `kayma` kadar asagida."""

    def __init__(self, kayma: int) -> None:
        self.kutular = {"sol": (0, 0, 100, 40), "sag": (0, kayma, 100, 40 + kayma)}

    def glif_yolu(self, ad: str) -> Any:
        yol = skia.Path()
        yol.addRect(skia.Rect.MakeLTRB(*self.kutular[ad]))
        return yol


def _olc(kayma: int) -> int | None:
    return b._basamak(cast(Any, _Yollar(kayma)), "sol", "sag", 100, 0)


def test_basamak_ve_kopma() -> None:
    assert _olc(0) == 0
    assert _olc(20) == 20
    assert _olc(60) is None  # murekkepler karsilasmiyor


def test_bakilacaklar_kopani_ve_buyuk_basamagi_icerir() -> None:
    liste = [
        b.Birlesme("a.fina.10_0_1", "b.init", 1, "q:1:1:1", 20),
        b.Birlesme("a.fina.20_0_1", "b.init", 5, "q:1:1:2", 16),
        b.Birlesme("c.fina", "d.init", 9, "q:1:1:3", b.GOZLE - 1),
        b.Birlesme("e.fina", "f.init", 1, "q:1:1:4", None),
    ]
    assert sorted(b.ornekler(liste)) == ["q:1:1:1", "q:1:1:4"]
