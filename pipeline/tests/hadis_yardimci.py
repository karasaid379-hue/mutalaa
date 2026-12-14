# ruff: noqa: RUF001
"""Hadis hatti testlerinin SENTETIK verisi: ic ice EPUB, Shamela HTM, kilit ve yapilandirma.

Hicbir metin hadis degildir: Arapca parcalar ebced dizileri ("abjad hawwaz ..."), Turkce parcalar
"Deneme tercumesi ..." yer tutucularidir.
"""

import io
import json
import zipfile
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

import pytest

from mutalaa_pipeline import lineage
from mutalaa_pipeline.adimlar import hadis as hadis_adimlari
from mutalaa_pipeline.ingest import hadis as hadis_ingest

TARIH = "2026-12-13"
EPUB_ADI = "Tecridi_Sarih_epub.zip"
HTM_ZIP_ADI = "1145Htm.zip"
# NFC bunu U+0623'e birlestirir; degismez metinde oldugu gibi kalmalidir.
AYRIK_HEMZE = "أ"
ARAPCA = {
    1: "ابجد هوز حطي كلمن سعفص قرشت ثخذ ضظغ " + AYRIK_HEMZE + "بجد",
    2: "قرشت ثخذ ضظغ لامن نون سين عين فاء صاد قاف راء",
    3: "شين تاء ثاء خاء ذال ضاد ظاء غين حرف حرف حرف دال",
    4: "جيم حاء دال ذال راء زاي سين شين صاد ضاد طاء ظاء",
}
TERCUME = {
    1: "Deneme tercümesi bir: " + "uydurma sözcükler dizisi " * 3,
    2: "Deneme tercümesi iki: " + "başka uydurma sözcükler " * 3,
    3: "Deneme tercümesi üç: " + "işaretsiz yer tutucu paragraf " * 3,
    4: "Deneme tercümesi dört: " + "son yer tutucu paragraf " * 3,
}


def p(sinif: str, ic: str) -> str:
    return f'<p class="{sinif}">{ic}</p>'


def kod(harf: str, sinif: str = "arabic-kısaltma") -> str:
    return f'<span class="{sinif}">{harf}</span>'


def hadis_blogu(no: int, arapca: str, tercume: str, *, sonrasi: str = "") -> str:
    """Numara basligi, Arapca blok, tercume basligi ve govde."""
    return (
        p("kitapickapak2", str(no))
        + p("ortayazi", "•")
        + p("Hadis-metni", arapca)
        + p("ortayazi", "Hadîs-i Şerîfin Tercümesi")
        + p("normalnesil", tercume)
        + sonrasi
    )


def varsayilan_govde() -> str:
    """Dort hadis: ozel kod, dipnot, yinelenen blok, isaretsiz tercume ve serh ayraci."""
    bir = hadis_blogu(
        1,
        f'{ARAPCA[1]} <sup class="_st-Simge">7</sup>{kod("s")} <span class="idebold">12 </span>'
        f"{kod('d')} {kod('d', 'arabic-ra')}",
        TERCUME[1] + "{B12, B13 Buhârî, Deneme}",
        sonrasi=p("resim", "……")
        + p("normalnesil", '<a class="_idFootnoteAnchor">5</a> Deneme dipnotu'),
    )
    iki = hadis_blogu(2, ARAPCA[2], TERCUME[2] + "{B14 Buhârî, Deneme}")
    uc = hadis_blogu(
        3,
        ARAPCA[3],
        TERCUME[3],
        sonrasi=p("ortayazi", "İZAHI") + p("normalnesil", "Deneme serhi alınmaz."),
    )
    dort = hadis_blogu(
        4,
        ARAPCA[4],
        TERCUME[4] + "{B15 Buhârî, Deneme}",
        sonrasi=p("normalnesil", "Deneme serhi ikinci."),
    )
    return (
        '<h1 class="baslik">KİTÂB-I DENEME</h1>'
        '<h1 class="baslik">Deneme Bâbı</h1>' + bir + iki + iki + uc + dort
    )


def _zip(uyeler: Sequence[tuple[str, bytes]]) -> bytes:
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as z:
        for ad, veri in uyeler:
            z.writestr(ad, veri)
    return tampon.getvalue()


def epub(govde: str) -> bytes:
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
        '<rootfiles><rootfile full-path="OEBPS/content.opf"'
        ' media-type="application/oebps-package+xml"/></rootfiles></container>'
    )
    opf = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0">'
        '<manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest>'
        '<spine><itemref idref="a"/></spine></package>'
    )
    xhtml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        f'<html xmlns="http://www.w3.org/1999/xhtml"><head/><body>{govde}</body></html>'
    )
    return _zip(
        [
            ("META-INF/container.xml", container.encode("utf-8")),
            ("OEBPS/content.opf", opf.encode("utf-8")),
            ("OEBPS/a.xhtml", xhtml.encode("utf-8")),
        ]
    )


def dis_zip(govde: str | None = None) -> bytes:
    return _zip([("tecrid-i_sarih_2.epub", epub(govde or varsayilan_govde()))])


def htm_zip(satirlar: Sequence[str] | None = None) -> bytes:
    """Sentetik Shamela HTM'i (windows-1256): on yazida numarali liste, sonra dort hadis."""
    if satirlar is None:
        satirlar = [
            "1 - تنبيه اول",
            "2 - تنبيه ثاني",
            *(f"{n} - {ARAPCA[n]} (بخاري: {11 + n})" for n in (1, 2, 3, 4)),
            "5 - زيادة لا تقابلها اي كلمة من النص الاساسي ابدا مطلقا",
        ]
    govde = "".join(f"<p>{s}</p>" for s in satirlar)
    return _zip([("deneme.htm", f"<html><body>{govde}</body></html>".encode("cp1256"))])


@dataclass
class HadisKoku:
    veri_kok: Path
    config: Path
    capa_kilidi: Path


def hadis_koku_kur(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    *,
    govde: str | None = None,
    sayi: int = 4,
    naim_son: int = 2,
    ek: str = "",
) -> HadisKoku:
    """Gelen dosyalar, gecici kilitler ve yapilandirma; depo koku gercek depodur."""
    veri = tmp_path / "data"
    dosyalar = {
        ("tecrid-diyanet-2019", EPUB_ADI): dis_zip(govde),
        ("tecrid-ar", HTM_ZIP_ADI): htm_zip(),
    }
    kayitlar = []
    for (klasor, ad), bayt in dosyalar.items():
        hedef = veri / "gelen" / klasor / TARIH
        hedef.mkdir(parents=True)
        (hedef / ad).write_bytes(bayt)
        kayitlar.append(
            {
                "klasor": klasor,
                "ad": ad,
                "boyut": len(bayt),
                "sha256": lineage.sha256_bayt(bayt),
                "url": "https://ornek.invalid/" + ad,
            }
        )
    kilit = tmp_path / "hadis.lock.json"
    kilit.write_text(json.dumps({"surum": 1, "dosyalar": kayitlar}), encoding="utf-8")
    capa_kilidi = tmp_path / "hadis_capa.lock.json"
    config = tmp_path / "mutalaa.toml"
    config.write_text(
        f"[genel]\nveri_kok = {json.dumps(veri.as_posix())}\n"
        f"[hadis.tecrid]\nhadis_sayisi = {sayi}\nnaim_son = {naim_son}\n{ek}",
        encoding="utf-8",
    )
    monkeypatch.setattr(hadis_ingest, "KILIT_DOSYASI", kilit)
    monkeypatch.setattr(hadis_adimlari, "CAPA_KILIDI", capa_kilidi)
    return HadisKoku(veri, config, capa_kilidi)
