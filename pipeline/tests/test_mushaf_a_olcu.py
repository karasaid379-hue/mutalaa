"""Mushaf A yerlesim kurali (K-59 madde 7): ortak vektor ve ogelerin sayimi."""

import json
from typing import Any, cast

import pytest
from vektor_dosyalari import MUSHAF_A_YERLESIM, VEKTOR_KOKU

from mutalaa_pipeline.mushaf_a.duzen import Oge
from mutalaa_pipeline.mushaf_a.metin import Kelime, Metin
from mutalaa_pipeline.mushaf_a.olcu import SUTUN, oge_genisligi, yerlestir

VEKTOR = VEKTOR_KOKU / MUSHAF_A_YERLESIM
SATIRLAR = [json.loads(s) for s in VEKTOR.read_text(encoding="utf-8").splitlines()]


@pytest.mark.parametrize("satir", SATIRLAR, ids=[s["id"] for s in SATIRLAR])
def test_vektor(satir: dict[str, dict[str, int]]) -> None:
    g, e = satir["input"], satir["expected"]
    y = yerlestir(g["genislik"], g["oge"], g["obek"], bool(g["ortali"]))
    assert y.olcek * 1e6 == pytest.approx(e["olcek_milyonda"], abs=0.5)
    assert y.ara * 1000 == pytest.approx(e["ara_binde"], abs=0.5)
    assert y.ek * 1000 == pytest.approx(e["ek_binde"], abs=0.5)


def test_satir_sutundan_tasmaz_ve_dolar() -> None:
    for s in SATIRLAR:
        g = s["input"]
        y = yerlestir(g["genislik"], g["oge"], g["obek"], g["ortali"])
        cizilen = g["genislik"] + (g["oge"] - 1) * (y.ara - 200) + (g["obek"] - 1) * y.ek
        assert y.olcek * cizilen <= SUTUN + 1e-6
        if not g["ortali"] and g["obek"] > 1:
            assert y.olcek * cizilen == pytest.approx(SUTUN)


class _Yaklastiran:
    """Her karakter 100 birim; son harften sonraki bosluk 30 birim yaklasir."""

    def genislik(self, metin: str) -> int:
        return 100 * len(metin) - 30 * metin.count("b ")


def test_ogenin_icindeki_bosluk_yaklastirilmaz() -> None:
    metin = Metin({"q:1:1:1": Kelime("q:1:1:1", "ab c", "ab c")}, {}, {})
    assert oge_genisligi(Oge("kelime", "q:1:1:1"), metin, cast(Any, _Yaklastiran())) == 400
