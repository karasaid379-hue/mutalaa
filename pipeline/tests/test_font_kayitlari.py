# ruff: noqa: RUF001
"""A21.0 yazi tipi kaynak kayitlari testleri (K-42, K-54 madde 2).

Kayitlar gercek depo kayitlaridir (`pipeline/sources/*.toml`). `notice_text`, uygulamaya
konan depodaki bildirim dosyasiyla (`apps/mobile/assets/fonts/notices/`) bayt bayt ayni
olmalidir; bu denetim atlanmaz. `data/gelen/` altindaki indirmeleri (git disi) isteyen testler
klasor yoksa atlanir. Yazi tipi baytlari ve bildirim metni testte yazilmaz; yalniz dosyalardan
okunur.
"""

import hashlib
import re
import tomllib
from dataclasses import dataclass
from pathlib import Path

import pytest

from mutalaa_pipeline import sources
from mutalaa_pipeline.enums import SourceKind
from mutalaa_pipeline.export.ortak import depo_koku

TAM_SHA = re.compile(r"[0-9a-f]{40}")
OZET_SATIRI = re.compile(r"([0-9a-f]{64}) \*(.+)")


@dataclass(frozen=True)
class Font:
    slug: str
    klasor: str  # data/gelen/ altinda
    bildirim: str
    ttf: tuple[str, ...]

    @property
    def depo_bildirimi(self) -> str:
        """`apps/mobile/assets/fonts/notices/` altindaki ad (`<aile>-<bildirim>`)."""
        ad = f"{self.ttf[0].split('-')[0]}-{self.bildirim}"
        return ad if ad.endswith(".txt") else f"{ad}.txt"


def _ttf(onek: str, *agirliklar: str) -> tuple[str, ...]:
    return tuple(f"{onek}-{a}.ttf" for a in agirliklar)


LATIN6 = ("Regular", "Italic", "Medium", "SemiBold", "Bold", "BoldItalic")
ARAPCA4 = ("Regular", "Medium", "SemiBold", "Bold")

FONTLAR = (
    Font("literata-font", "literata-font/2026-12-21", "OFL.txt", _ttf("Literata", *LATIN6)),
    Font(
        "ibm-plex-sans-font",
        "ibm-plex-sans-font/2026-12-21",
        "license.txt",
        _ttf("IBMPlexSans", *LATIN6),
    ),
    Font("amiri-font", "amiri-font/2026-12-21", "OFL.txt", _ttf("Amiri", "Regular", "Bold")),
    Font(
        "amiri-quran-font",
        "amiri-quran-font/2026-11-10",
        "OFL.txt",
        _ttf("AmiriQuran", "Regular"),
    ),
    Font(
        "noto-naskh-arabic-font",
        "noto-naskh-arabic-font/2026-12-21",
        "OFL.txt",
        _ttf("NotoNaskhArabic", *ARAPCA4),
    ),
    Font(
        "scheherazade-new-font",
        "scheherazade-new-font/2026-12-21",
        "OFL.txt",
        _ttf("ScheherazadeNew", *ARAPCA4),
    ),
    Font(
        "digitalkhatt-old-madina-font",
        "digitalkhatt-old-madina-font/2026-12-30",
        "LICENSE",
        ("DigitalKhattOldMadina-VF.ttf",),
    ),
)
SLUGLAR = [f.slug for f in FONTLAR]


def _kayit(slug: str) -> tuple[dict[str, object], sources.Kaynak]:
    yol = sources.kaynak_dizini(depo_koku()) / f"{slug}.toml"
    ham = tomllib.loads(yol.read_bytes().decode("utf-8"))
    sonuc = sources.oku(yol)
    assert sonuc.hatalar == [] and sonuc.kaynak is not None
    return ham, sonuc.kaynak


def _klasor(font: Font) -> Path:
    yol = depo_koku() / "data" / "gelen" / font.klasor
    if not yol.is_dir():
        pytest.skip("data/gelen altinda indirme klasoru yok")
    return yol


def _font(slug: str) -> Font:
    return next(f for f in FONTLAR if f.slug == slug)


def _bildirim_dizini() -> Path:
    return depo_koku() / "apps" / "mobile" / "assets" / "fonts" / "notices"


@pytest.mark.parametrize("slug", SLUGLAR)
def test_font_kaydi_gecerli_ve_sabit_adresli(slug: str) -> None:
    ham, kaynak = _kayit(slug)
    assert kaynak.tur is SourceKind.FONT
    assert kaynak.surum is not None and TAM_SHA.search(kaynak.surum)
    assert kaynak.kaynak_url is not None and kaynak.kaynak_url.startswith("https://")
    assert kaynak.atif_url is not None and TAM_SHA.search(kaynak.atif_url)
    assert kaynak.atif_metni.startswith("Yazı tipi: ")
    assert kaynak.notlar is not None
    assert set(ham) <= {
        "slug",
        "tur",
        "baslik",
        "surum",
        "kaynak_url",
        "atif_metni",
        "atif_url",
        "notice_text",
        "notlar",
    }


@pytest.mark.parametrize("slug", SLUGLAR)
def test_notice_text_depodaki_bildirimle_bayt_bayt_ayni(slug: str) -> None:
    _, kaynak = _kayit(slug)
    assert kaynak.notice_text is not None
    bildirim = (_bildirim_dizini() / _font(slug).depo_bildirimi).read_bytes()
    assert kaynak.notice_text.encode("utf-8") == bildirim


def test_her_bildirim_dosyasi_bir_font_kaydina_baglidir() -> None:
    adlar = {p.name for p in _bildirim_dizini().glob("*.txt")}
    assert adlar == {f.depo_bildirimi for f in FONTLAR}


@pytest.mark.parametrize("slug", SLUGLAR)
def test_depodaki_bildirim_indirmeyle_bayt_bayt_ayni(slug: str) -> None:
    font = _font(slug)
    indirilen = (_klasor(font) / font.bildirim).read_bytes()
    assert (_bildirim_dizini() / font.depo_bildirimi).read_bytes() == indirilen


@pytest.mark.parametrize("slug", SLUGLAR)
def test_klasor_ozetleri_dosyalarla_tutar(slug: str) -> None:
    font = _font(slug)
    klasor = _klasor(font)
    satirlar = (klasor / "SHA256SUMS").read_bytes().decode("utf-8")
    assert "\r" not in satirlar
    ozetler = {}
    for satir in satirlar.split("\n"):
        if satir:
            eslesme = OZET_SATIRI.fullmatch(satir)
            assert eslesme is not None
            ozetler[eslesme.group(2)] = eslesme.group(1)
    assert set(ozetler) == {*font.ttf, font.bildirim}
    for ad, ozet in ozetler.items():
        assert hashlib.sha256((klasor / ad).read_bytes()).hexdigest() == ozet
    assert {p.name for p in klasor.iterdir()} == {*ozetler, "SHA256SUMS"}


@pytest.mark.parametrize("slug", SLUGLAR)
def test_notlar_dosya_adlarini_ve_bayt_sayilarini_tasir(slug: str) -> None:
    font = _font(slug)
    klasor = _klasor(font)
    _, kaynak = _kayit(slug)
    assert kaynak.notlar is not None
    for ad in font.ttf:
        bayt = (klasor / ad).stat().st_size
        assert ad in kaynak.notlar, ad
        assert f"{bayt:,}".replace(",", ".") in kaynak.notlar, ad
