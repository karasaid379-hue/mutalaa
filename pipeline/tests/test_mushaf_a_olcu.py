"""Mushaf A yerlesim kurali (K-59 madde 7): ortak vektor ve ogelerin sayimi."""

import json

import pytest
from vektor_dosyalari import MUSHAF_A_YERLESIM, VEKTOR_KOKU

from mutalaa_pipeline.mushaf_a.olcu import SUTUN, yerlestir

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
