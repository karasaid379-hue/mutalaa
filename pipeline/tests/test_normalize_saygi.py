"""BC-92 (K-53 madde 7): saygi ifadesi isaretlerinin `ar_norm` acilimi.

Tablo `shared/data/arapca-saygi-acilimi.json` dosyasidir; `normalize_ar` calisma zamaninda bu
tabloyu okur, `unicodedata` acilimini kullanmaz. Test tabloyu `unicodedata` ile capraz denetler.
Kaynak yalniz ASCII'dir; Arapca karakterler `chr()` ve `\\N{...}` ile yazilir.
"""

import json
import re
import unicodedata
from collections.abc import Iterator
from itertools import pairwise

import pytest
import vektor_dosyalari as vd

from mutalaa_pipeline.normalize import arabic, normalize_ar, search_keys
from mutalaa_pipeline.normalize.arabic import (
    SAYGI_ACILIMI_YOLU,
    saygi_acilimi_coz,
    saygi_acilimlari,
)

_ESIK = 0.9
_TABLO = vd.VEKTOR_KOKU.parent / "data" / "arapca-saygi-acilimi.json"
_ARAPCA_BLOKLARI = (
    (0x0600, 0x06FF),
    (0x0750, 0x077F),
    (0x08A0, 0x08FF),
    (0xFB50, 0xFDFF),
    (0xFE70, 0xFEFF),
)
_BA = chr(0x0628)
_TA = chr(0x062A)


def _tablo() -> dict[str, object]:
    veri = json.loads(_TABLO.read_text(encoding="utf-8"))
    assert isinstance(veri, dict)
    return veri


def _girdiler() -> list[dict[str, object]]:
    liste = _tablo()["acilimlar"]
    assert isinstance(liste, list)
    return liste


def _dizgi(liste: object) -> str:
    assert isinstance(liste, list)
    return "".join(chr(int(str(k), 16)) for k in liste)


@pytest.fixture
def sahte_tablo(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Tablo yerine U+FD41 icin sentetik bir acilim koyar; onbellekler temizlenir."""
    arabic._acilim_cevirisi.cache_clear()
    monkeypatch.setattr(arabic, "saygi_acilimlari", lambda: {0xFD41: _BA + _TA})
    yield
    arabic._acilim_cevirisi.cache_clear()


# --- tablo dosyasi -------------------------------------------------------------------------


def test_tablo_dosyasi_yeri_ve_bicimi() -> None:
    assert SAYGI_ACILIMI_YOLU == "shared/data/arapca-saygi-acilimi.json"
    ham = _TABLO.read_bytes()
    assert not ham.startswith(b"\xef\xbb\xbf")
    assert b"\r" not in ham
    assert ham.endswith(b"\n")
    metin = ham.decode("utf-8")
    # Hicbir Arapca harf duz metin olarak yazilmaz: yalniz kod noktasi listeleri
    assert not any(bas <= ord(c) <= son for c in metin for bas, son in _ARAPCA_BLOKLARI)


def test_tablo_cozulur_ve_unicode_ile_capraz_denetlenir() -> None:
    tablo = saygi_acilimi_coz(_TABLO.read_text(encoding="utf-8"))
    assert tablo == saygi_acilimlari()
    unicode_girdileri = [g for g in _girdiler() if g["kaynak"] == "unicode"]
    assert {g["kod"] for g in unicode_girdileri} == {"U+FDFA", "U+FDFB"}
    for g in unicode_girdileri:
        isaret = int(str(g["kod"])[2:], 16)
        etiket, _, geri = unicodedata.decomposition(chr(isaret)).partition(" ")
        assert etiket == "<isolated>"
        assert g["acilim"] == geri.split()
        assert tablo[isaret] == unicodedata.normalize("NFKC", chr(isaret))


def test_tablo_girdileri_gecerli() -> None:
    gorulen: set[str] = set()
    for g in _girdiler():
        kod = str(g["kod"])
        assert re.fullmatch(r"U\+[0-9A-F]{4}", kod)
        assert kod not in gorulen
        gorulen.add(kod)
        assert g["kaynak"] in {"unicode", "tecrid-shamela"}
        liste = g["acilim"]
        assert isinstance(liste, list)
        assert all(re.fullmatch(r"[0-9A-F]{4}", str(k)) for k in liste)
        assert liste[0] != "0020"
        assert liste[-1] != "0020"
        assert "0020" in liste
        assert all(a != "0020" or b != "0020" for a, b in pairwise(liste))
        for k in liste:
            ch = chr(int(str(k), 16))
            assert ch == " " or unicodedata.category(ch) == "Lo"
        if g["kaynak"] == "tecrid-shamela":
            sayi, olculen, pay = g["sayi"], g["olculen"], g["pay"]
            assert isinstance(sayi, int)
            assert isinstance(olculen, int)
            assert isinstance(pay, float)
            assert 0 < sayi <= olculen
            assert round(sayi / olculen, 4) == pay
            assert pay >= _ESIK  # esik: tek yazilis payi en az %90
            assert 0xFD40 <= int(kod[2:], 16) <= 0xFD4F


def test_tabloya_girmeyenler_esigin_altindadir() -> None:
    girenler = {g["kod"] for g in _girdiler()}
    girmeyenler = _tablo()["tabloya_girmeyenler"]
    assert isinstance(girmeyenler, list)
    assert girmeyenler
    for g in girmeyenler:
        assert g["kod"] not in girenler
        adaylar = g["adaylar"]
        if g["olculen"]:
            assert adaylar[0]["sayi"] / g["olculen"] < _ESIK
        # tabloda olmayan isaret bugunku davranisa devam eder: ayirici
        isaret = chr(int(str(g["kod"])[2:], 16))
        assert normalize_ar(_BA + isaret + _BA) == _BA + " " + _BA


@pytest.mark.parametrize(
    ("metin", "mesaj"),
    [
        ('{"acilimlar": [{"kod": "FDFA", "acilim": ["0635"]}]}', "kod desene"),
        ('{"acilimlar": [{"kod": "U+FDFA", "acilim": []}]}', "acilim bos"),
        ('{"acilimlar": [{"kod": "U+FDFA", "acilim": ["x635"]}]}', "kod noktasi desene"),
        ('{"acilimlar": [{"kod": "U+FDFA", "acilim": ["635"]}]}', "kod noktasi desene"),
        (
            '{"acilimlar": [{"kod": "U+FDFA", "acilim": ["0635"]},'
            ' {"kod": "U+FDFA", "acilim": ["0635"]}]}',
            "yinelenen",
        ),
    ],
)
def test_bozuk_tablo_reddedilir(metin: str, mesaj: str) -> None:
    with pytest.raises(ValueError, match=mesaj):
        saygi_acilimi_coz(metin)


# --- normalize_ar davranisi ----------------------------------------------------------------


def test_tabloda_olan_isaretler_acilir() -> None:
    for g in _girdiler():
        isaret = chr(int(str(g["kod"])[2:], 16))
        acilim = _dizgi(g["acilim"])
        beklenen = acilim.translate(arabic._CEVIRI)
        assert normalize_ar(_BA + isaret + _BA) == f"{_BA} {beklenen} {_BA}"
        assert search_keys(_BA + isaret + _BA).ar_norm == f"{_BA} {beklenen} {_BA}"


def test_acilim_harfleri_normal_sozcuk_gibi_katlanir() -> None:
    """U+FDFA acilimindaki U+0649 `ar_norm`'da U+064A olur (elif maksura katlamasi)."""
    cikti = normalize_ar(chr(0xFDFA))
    assert "\N{ARABIC LETTER ALEF MAKSURA}" not in cikti
    assert cikti.split()[0] == "صلي"
    assert len(cikti.split()) == 4


def test_tabloda_olmayan_aralik_bosluk_olur() -> None:
    for kod in range(0xFD40, 0xFD50):
        if f"U+{kod:04X}" in {g["kod"] for g in _girdiler()}:
            continue
        assert normalize_ar(_BA + chr(kod) + _BA) == f"{_BA} {_BA}", f"U+{kod:04X}"


def test_bitisik_isaret_sozcukten_ayrilir_ve_idempotent() -> None:
    girdi = _BA + _TA + chr(0xFDFA) + " " + _BA + chr(0xFD42) + chr(0xFDFA)
    cikti = normalize_ar(girdi)
    assert cikti.startswith(_BA + _TA + " ")
    assert cikti.count("الله") == 3
    assert normalize_ar(cikti) == cikti
    assert "  " not in cikti


def test_girdi_degismez() -> None:
    girdi = _BA + chr(0xFDFA) + _TA
    kopya = str(girdi)
    normalize_ar(girdi)
    assert girdi == kopya
    assert chr(0xFDFA) in girdi  # kanonik metin korunur; yalniz arama anahtari acilir


def test_calisma_zamani_tabloyu_okur(sahte_tablo: None) -> None:
    """`normalize_ar` `unicodedata`'ya degil tabloya bagli: tablo degisince cikti degisir."""
    assert normalize_ar(_BA + chr(0xFD41) + _BA) == f"{_BA} {_BA}{_TA} {_BA}"
    # sahte tabloda U+FDFA yok: Lo olarak sozcuge dahil kalir (bugunku davranis degil, tablo yok)
    assert normalize_ar(_BA + chr(0xFDFA) + _BA) == _BA + chr(0xFDFA) + _BA
