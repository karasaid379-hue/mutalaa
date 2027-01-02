"""Baski taramasi (A26.1 madde 6): izlenen JSON'lar ve saf islevler. Tarama dosyasi gerekmez."""

import json
import re
from pathlib import Path

import numpy as np
import pytest

from mutalaa_pipeline.mushaf_a import tarama
from mutalaa_pipeline.mushaf_a.yollar import ortalananlar

DUZEN = Path(__file__).parents[2] / "data/gelen/medine-604-duzen/2026-11-08/mushaf/QPC1"
OZET = re.compile("[0-9a-f]{64}")


def test_goruntu_eslemesi_tam() -> None:
    veri = json.loads(tarama.TARAMA.read_text(encoding="utf-8"))
    assert veri["zip_sha256"] == tarama.ZIP_SHA256
    sayfalar, diger = veri["sayfalar"], veri["diger"]
    assert [s["sayfa"] for s in sayfalar] == list(range(1, 605))
    assert all(s["goruntu"] == s["sayfa"] + tarama.KAYMA for s in sayfalar)
    assert len(diger) == 23
    assert all(d["tur"] for d in diger)
    siralar = [s["goruntu"] for s in sayfalar] + [d["goruntu"] for d in diger]
    assert sorted(siralar) == list(range(tarama.GORUNTU))
    assert all(OZET.fullmatch(k["sha256"]) for k in sayfalar + diger)
    assert len({s["sha256"] for s in sayfalar}) == 604
    for s in sayfalar:
        x0, y0, x1, y1 = s["kirpma"]
        assert 0 <= x0 < x1 and 0 <= y0 < y1
        assert s["dondurme"] == 0 and abs(s["egim"]) < 1
        if s["sayfa"] > 2:
            assert 1235 <= x1 - x0 <= 1250 and 1980 <= y1 - y0 <= 2001


def test_ortali_kararlari() -> None:
    kararlar = json.loads(tarama.ORTALI.read_text(encoding="utf-8"))
    yerler = [(k["sayfa"], k["satir"]) for k in kararlar]
    assert yerler == sorted(set(yerler))
    assert all(set(k) == {"sayfa", "satir", "ortali", "gerekce", "kaynak"} for k in kararlar)
    assert all(k["gerekce"] and k["kaynak"] in {"kural", "elle"} for k in kararlar)
    assert all(k["ortali"] for k in kararlar if k["kaynak"] == "kural")
    beklenen = {(1, s) for s in range(2, 9)} | {(2, s) for s in range(3, 9)}
    beklenen |= {(600, 9), (602, 5), (602, 15), (603, 10), (604, 9), (604, 14), (604, 15)}
    assert ortalananlar() == beklenen


@pytest.mark.skipif(not DUZEN.is_dir(), reason="satir duzeni bu makinede yok")
def test_ortali_satirlar_ayet_satiri() -> None:
    ayetler = {(s.page, s.line) for s in tarama.duzeni_oku(DUZEN) if s.kind == "ayet"}
    kararlar = json.loads(tarama.ORTALI.read_text(encoding="utf-8"))
    assert {(k["sayfa"], k["satir"]) for k in kararlar} <= ayetler


@pytest.mark.parametrize(
    ("sol", "sag", "karar"),
    [
        (0.0, 0.0, "tam"),
        (-0.012, 0.009, "tam"),
        (0.0, 0.011, "elle"),
        (0.038, -0.002, "elle"),
        (0.02, 0.02, "elle"),
        (0.08, 0.077, "ortali"),
        (0.10, 0.06, "elle"),  # orta kaymasi %2
    ],
)
def test_karar_kurali(sol: float, sag: float, karar: str) -> None:
    assert tarama.karar_ver(sol, sag) == karar


def test_egik_cizgi_aykiri_noktaya_ragmen_bulunur() -> None:
    koyu = np.zeros((2000, 800), dtype=np.bool_)
    for y in range(2000):
        x = 100 + round(0.01 * y)
        koyu[y, x - 1 : x + 3] = True
    koyu[600:900, 200:204] = True  # baslik kutusunun kenari
    noktalar = tarama.yan_cizgi(koyu, -1, 400, range(0, 1880, 60))
    egim, sabit = tarama.dogru_uydur(noktalar)
    assert egim == pytest.approx(0.01, abs=0.001)
    assert sabit == pytest.approx(101, abs=3)


def test_cizgi_yoksa_hata() -> None:
    noktalar = tarama.yan_cizgi(np.zeros((2000, 800), dtype=np.bool_), 1, 400, range(0, 1880, 60))
    assert noktalar.shape == (0, 2)
    with pytest.raises(tarama.TaramaHatasi):
        tarama.dogru_uydur(noktalar)


def _sentetik_sayfa() -> np.ndarray:
    """Bir baslik bandi ve iki satir; ikinci satirin solunda bir ayet isareti."""
    a = np.full((520, 1000, 3), 250, dtype=np.int16)
    for x0, x1 in ((40, 350), (650, 960)):
        a[40:150, x0:x1] = (180, 150, 110)
    for y in (240, 370):
        a[y : y + 20, 130:970] = 20
    a[320:345, 40:100] = a[415:440, 40:100] = (180, 150, 110)
    return a


def test_satirlar_basliklar_ve_isaretler() -> None:
    a = _sentetik_sayfa()
    murekkep, renk = a.max(axis=2) < tarama.MUREKKEP, tarama.dolu_renk(a)
    satirlar = tarama.satirlari_bul(murekkep, renk)
    assert [s.baslik for s in satirlar] == [True, False, False]
    assert [s.merkez for s in satirlar] == pytest.approx([95, 250, 380], abs=3)
    assert tarama.isaretleri_bul(renk, satirlar[1].merkez) == ()  # alt satirin ucu sayilmaz
    assert tarama.isaretleri_bul(renk, satirlar[2].merkez) == pytest.approx((70.0,), abs=1)


def test_ince_kenar_dolu_renk_sayilmaz() -> None:
    a = np.full((60, 60, 3), 250, dtype=np.int16)
    a[20:40, 20:23] = (170, 145, 120)  # harf kenarindaki orta ton
    assert not tarama.dolu_renk(a).any()


def test_yan_bosluk_komsu_satiri_saymaz() -> None:
    murekkep = np.zeros((300, 1000), dtype=np.bool_)
    murekkep[140:160, 100:950] = True
    murekkep[210:230, 0:1000] = True
    assert tarama.yan_bosluk(murekkep, 150) == pytest.approx((0.1, 0.05))
    with pytest.raises(tarama.TaramaHatasi):
        tarama.yan_bosluk(murekkep, 50)
