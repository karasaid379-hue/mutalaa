"""Mushaf A yazim kiyasi: iskelet ve istisna kaydi (K-59, A26.1 madde 3)."""

import json

from mutalaa_pipeline.mushaf_a.metin import Kelime, Metin
from mutalaa_pipeline.mushaf_a.yazim import ISTISNA, iskelet, yazim_farklari


def _metin(**kelimeler: str) -> Metin:
    return Metin({c: Kelime(c, m, m) for c, m in kelimeler.items()}, {}, {})


def test_iskelet_harekeyi_yok_sayar_hemzeyi_sayar() -> None:
    assert iskelet("\u0622\u064e") == iskelet("\u0627\u0653") == "\u0627"
    assert iskelet("\u0628\u0640\u0650 \u06d6") == "\u0628"
    assert iskelet("\u0623\u064e") == iskelet("\u0627\u0654") == "\u0627\u0654"
    assert iskelet("\u06dd\u0661") == ""


def test_yalniz_harf_farki_bildirilir() -> None:
    metin = _metin(a="\u0671\u0628", b="\u0628\u064e")
    assert yazim_farklari(metin, {"a": "\u0627\u0628", "b": "\u0628\u064f"}) == [
        {"capa": "a", "tanzil": "0671 0628", "duzen": "0627 0628"}
    ]


def test_istisna_kaydi() -> None:
    kayit = json.loads(ISTISNA.read_text(encoding="utf-8"))
    assert [k["capa"] for k in kayit] == ["q:11:13:3", "q:80:25:1"]
