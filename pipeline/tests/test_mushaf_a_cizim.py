"""Mushaf A cizim kurali (K-59): kapali liste ortak vektorle aynidir."""

import json

import pytest
from vektor_dosyalari import MUSHAF_A_CIZIM, VEKTOR_KOKU

from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.mushaf_a.cizim import SOZCUKLER, CizimHatasi, cizim_metni, esleme_var
from mutalaa_pipeline.mushaf_a.metin import metni_oku
from mutalaa_pipeline.mushaf_a.yollar import CORE

VEKTOR = VEKTOR_KOKU / MUSHAF_A_CIZIM
SATIRLAR = [json.loads(s) for s in VEKTOR.read_text(encoding="utf-8").splitlines()]


def test_kapali_liste_350_kelime() -> None:
    capalar = [s["input"]["capa"] for s in SATIRLAR]
    assert len(capalar) == len(set(capalar)) == 350
    assert set(SOZCUKLER) <= set(capalar)


def test_vektor() -> None:
    for s in SATIRLAR:
        capa, metin = s["input"]["capa"], s["input"]["metin"]
        assert cizim_metni(capa, metin) == s["expected"], s["id"]
        assert esleme_var(capa, metin), s["id"]


def test_gercek_metinde_baska_kelime_degismez() -> None:
    core = depo_koku() / CORE
    if not core.is_file():
        pytest.skip("core yok (git disi)")
    kelimeler = metni_oku(core).kelimeler.values()
    degisen = {k.capa: k.metin for k in kelimeler if esleme_var(k.capa, k.metin)}
    assert degisen == {s["input"]["capa"]: s["input"]["metin"] for s in SATIRLAR}


def test_durak_bitisir_secde_ayri_kalir() -> None:
    assert cizim_metni("q:2:1:1", "\u0628 \u06da") == "\u0628\u06da"
    assert cizim_metni("q:2:1:1", "\u0628 \u06e9") == "\u0628 \u06e9"
    assert not esleme_var("q:2:1:1", "\u0628 \u06da")


def test_metin_degisirse_cizilmez() -> None:
    with pytest.raises(CizimHatasi):
        cizim_metni("q:11:41:6", "\u0628")
