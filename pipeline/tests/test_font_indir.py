"""`scripts/fonts/indir.py` yol siniri testleri (CLAUDE.md kural 1). Ag kullanilmaz.

Reddetme testlerinde yazan islevler sahtelenir: denetim bozulsa bile proje disina yazilmaz.
"""

import hashlib
import importlib.util
import sys
from pathlib import Path
from types import ModuleType

import pytest

from mutalaa_pipeline.export.ortak import depo_koku

GORELI = ("data/gelen", ".tmp/a21/olcum", "data\\gelen")
DISARI = (
    "..",
    "../disari",
    "data/../../disari",
    "..\\disari",
    "/mutlak",
    "\\mutlak",
    "\\\\sunucu\\paylasim",
    "C:/disari",
    "C:disari",
)


def _yukle(monkeypatch: pytest.MonkeyPatch, ad: str) -> ModuleType:
    yol = depo_koku() / "scripts" / "fonts" / f"{ad}.py"
    spec = importlib.util.spec_from_file_location(f"scripts_fonts_{ad}", yol)
    assert spec is not None and spec.loader is not None
    modul = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, spec.name, modul)
    spec.loader.exec_module(modul)
    return modul


@pytest.fixture
def indir(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> ModuleType:
    modul = _yukle(monkeypatch, "indir")
    kok = tmp_path / "proje"
    kok.mkdir()
    monkeypatch.setattr(modul, "KOK", kok)
    monkeypatch.setattr(modul, "BEKLEME_SN", 0)
    monkeypatch.setattr(modul, "indir", lambda adres: b"sentetik")
    return modul


def _yazanlari_sahtele(monkeypatch: pytest.MonkeyPatch, modul: ModuleType) -> list[str]:
    cagrilar: list[str] = []
    for ad in ("dogrudan", "noto", "karsilastir"):
        monkeypatch.setattr(modul, ad, lambda *_, ad=ad: cagrilar.append(ad))
    return cagrilar


@pytest.mark.parametrize("yol", DISARI)
@pytest.mark.parametrize(
    ("kaynak", "bayrak"),
    [
        ("literata-font", "--kok"),
        ("literata-font", "--karsilastir"),
        ("noto-naskh-arabic-font", "--kok"),
    ],
)
def test_proje_disi_yol_reddedilir(
    indir: ModuleType,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    kaynak: str,
    bayrak: str,
    yol: str,
) -> None:
    cagrilar = _yazanlari_sahtele(monkeypatch, indir)
    assert indir.main(["--kaynak", kaynak, bayrak, yol]) == 2
    assert cagrilar == []
    assert "yol proje icinde ve goreli olmali" in capsys.readouterr().err


@pytest.mark.parametrize("bayrak", ["--kok", "--karsilastir"])
def test_isletim_sisteminin_mutlak_yolu_reddedilir(
    indir: ModuleType, monkeypatch: pytest.MonkeyPatch, tmp_path: Path, bayrak: str
) -> None:
    cagrilar = _yazanlari_sahtele(monkeypatch, indir)
    assert indir.main(["--kaynak", "literata-font", bayrak, str(tmp_path / "disari")]) == 2
    assert cagrilar == []


@pytest.mark.parametrize("tarih", ["", "..", "../../..", "2026-12-21/../..", "C:/disari"])
def test_tarih_yol_parcasi_olamaz(
    indir: ModuleType, monkeypatch: pytest.MonkeyPatch, tarih: str
) -> None:
    cagrilar = _yazanlari_sahtele(monkeypatch, indir)
    assert indir.main(["--kaynak", "literata-font", "--tarih", tarih]) == 2
    assert cagrilar == []


def test_noto_karsilastir_ile_indirilemez(
    indir: ModuleType, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    cagrilar = _yazanlari_sahtele(monkeypatch, indir)
    assert indir.main(["--kaynak", "noto-naskh-arabic-font", "--karsilastir", ".tmp/ara"]) == 2
    assert cagrilar == []
    assert "--karsilastir ile indirilemez" in capsys.readouterr().err


def test_goreli_yol_proje_kokune_yazar(
    indir: ModuleType, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.chdir(tmp_path)  # calisma dizini proje koku degil
    assert indir.main(["--kaynak", "literata-font", "--kok", "data/gelen"]) == 0
    assert indir.main(["--kaynak", "literata-font", "--karsilastir", ".tmp/ara"]) == 0
    kok = tmp_path / "proje"
    assert (kok / "data" / "gelen" / "literata-font" / "2026-12-21" / "SHA256SUMS").is_file()
    assert (kok / ".tmp" / "ara" / "OFL.txt").read_bytes() == b"sentetik"
    assert [p.name for p in tmp_path.iterdir()] == ["proje"]


def _iki_dosya(modul: ModuleType, ozet: str) -> None:
    dosyalar = (
        modul.Dosya("a.ttf", "a.ttf"),
        modul.Dosya("LICENSE", "LICENSE", taban="https://github.com/baska/", sha256=ozet),
    )
    modul.KAYNAKLAR["deneme-font"] = modul.Kaynak("https://github.com/taban/", dosyalar)


def test_dosyanin_kendi_tabani_kullanilir(
    indir: ModuleType, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    adresler: list[str] = []

    def al(adres: str) -> bytes:
        adresler.append(adres)
        return b"sentetik"

    monkeypatch.setattr(indir, "indir", al)
    _iki_dosya(indir, hashlib.sha256(b"sentetik").hexdigest())
    assert indir.main(["--kaynak", "deneme-font"]) == 0
    assert adresler == ["https://github.com/taban/a.ttf", "https://github.com/baska/LICENSE"]
    klasor = tmp_path / "proje" / "data" / "gelen" / "deneme-font" / "2026-12-21"
    assert {p.name for p in klasor.iterdir()} == {"a.ttf", "LICENSE", "SHA256SUMS"}


def test_ozet_tutmazsa_klasor_acilmaz(
    indir: ModuleType, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    _iki_dosya(indir, "0" * 64)
    assert indir.main(["--kaynak", "deneme-font"]) == 2
    assert "SHA-256 beklenenle tutmuyor: LICENSE" in capsys.readouterr().err
    assert list((tmp_path / "proje").iterdir()) == []


@pytest.mark.parametrize("yol", GORELI + DISARI)
def test_goreli_yol_check_fonts_ile_ayni(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, yol: str
) -> None:
    indir = _yukle(monkeypatch, "indir")
    check = _yukle(monkeypatch, "check_fonts")
    if yol in DISARI:
        with pytest.raises(indir.Hata):
            indir.goreli_yol(tmp_path, yol)
        with pytest.raises(check.GirdiHatasi):
            check.goreli_yol(tmp_path, yol)
    else:
        assert indir.goreli_yol(tmp_path, yol) == check.goreli_yol(tmp_path, yol)
