"""Turkce hadis cikaricilarinin sertlestirmesi (A19.8 inceleme bulgulari); SENTETIK girdiler.

Davranis degismez: kilitli birimlerin `content_hash` degerleri bu duzeltmelerle ayni kalir.
"""

import io
import re
import zipfile
from pathlib import Path

import pytest

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest import hadith_tr_ebu_davud as ebu
from mutalaa_pipeline.ingest import hadith_tr_muslim as muslim
from mutalaa_pipeline.ingest import hadith_tr_nesai as nesai

INGEST = Path(muslim.__file__).resolve().parent


def test_turkce_cikaricilarda_d_sinifi_yok() -> None:
    """`\\d` Unicode rakamlarini da eser; kural `[0-9]` (CLAUDE.md kural 6)."""
    for yol in sorted(INGEST.glob("hadith_tr*.py")):
        metin = yol.read_text(encoding="utf-8")
        assert re.search(r"\\d", metin) is None, yol.name


def test_ebu_davud_tire_sonu_ve_dipnot_no_harf_oncesi() -> None:
    assert ebu._TIRE_SONU.search("deneme-\nkosu") is not None  # harften sonra
    assert ebu._TIRE_SONU.search("deneme5-\nkosu") is None  # rakamdan sonra degil
    assert ebu._TIRE_SONU.search("deneme_-\nkosu") is None  # alt cizgiden sonra degil
    assert ebu._DIPNOT_NO.search("denemer12") is None  # harften hemen sonra: dipnot degil
    assert ebu._DIPNOT_NO.search("deneme r12") is not None  # bosluktan sonra: dipnot
    assert ebu._DIPNOT_NO.search("deneme5r12") is not None  # rakamdan sonra: dipnot
    assert ebu._DIPNOT_NO.search(" f123 ") is not None


def test_muslim_ucluk_davranisi_kilitli_str_lower() -> None:
    """`_ucluk` `str.lower()` kullanir; `tr_kucuk` `ht:davudoglu:muslim:422` icin `tanik` sinyalini
    ekler (yuklu birimin `attrs.sinyaller` degeri degisir). Karar gelene kadar davranis kilitlidir.
    """
    uc = muslim._ucluk("\u0130ki Iki Deneme")
    assert uc == {("i\u0307ki", "iki", "deneme")}


def _epub(bolum: bytes) -> bytes:
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:'
            'container"><rootfiles><rootfile full-path="o.opf"/></rootfiles></container>',
        )
        z.writestr(
            "o.opf",
            '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf"><manifest>'
            '<item id="b" href="b.xhtml"/></manifest><spine><itemref idref="b"/></spine></package>',
        )
        z.writestr("b.xhtml", bolum)
    return tampon.getvalue()


def test_nesai_epub_gecerli_utf8_paragraf_verir() -> None:
    ham = _epub(b"<html><body><p>Deneme paragrafi 1</p><p>Deneme paragrafi 2</p></body></html>")
    assert nesai.paragraflar(ham) == ["Deneme paragrafi 1", "Deneme paragrafi 2"]


def test_nesai_epub_gecersiz_utf8_girdi_hatasi() -> None:
    ham = _epub(b"<html><body><p>Deneme \xff\xfe paragrafi</p></body></html>")
    with pytest.raises(GirdiHatasi, match="UTF-8 degil"):
        nesai.paragraflar(ham)


def test_muslim_davudoglu_rakam_olmayan_fuad_cokmez() -> None:
    p = [(1, "1- (5) Bize Deneme paragrafi bir."), (1, "2- (\u0665) Bize Deneme paragrafi iki.")]
    b = muslim.davudoglu_birimleri(p)  # ASCII disi rakam desene girmez; hata vermez
    assert b[0].fuad == 5
