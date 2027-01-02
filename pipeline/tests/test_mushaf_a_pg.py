"""`export pg --source medine-604-duzen`: `page_map` upsert'i (A26.2, K-59; SENTETIK).

`mutalaa_test` icinde, dis islemde kosar ve sonunda geri alinir. Veritabani ya da A26.2 sutunlari
yoksa atlanir (`MUTALAA_DEGISMEZLIK_ZORUNLU=1` atlamayi hataya cevirir).
"""

import os
from collections.abc import Iterator
from dataclasses import replace
from types import SimpleNamespace
from typing import Any, cast

import psycopg
import pytest
from mushaf_a_yardimci import metin_kur

from mutalaa_pipeline.config import Ayarlar
from mutalaa_pipeline.db import baglan
from mutalaa_pipeline.export import pg_mushaf_a
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.export.pg import Hazirlik, MushafSatiri
from mutalaa_pipeline.ingest.medine_duzen import KAYNAK
from mutalaa_pipeline.runctx import QaKaldi

pytestmark = pytest.mark.veritabani


def _yok(neden: str) -> None:
    if os.environ.get("MUTALAA_DEGISMEZLIK_ZORUNLU") == "1":
        pytest.fail(neden)
    pytest.skip(neden)


@pytest.fixture
def conn() -> Iterator[psycopg.Connection]:
    try:
        baglanti = baglan(Ayarlar(), test=True)
    except GirdiHatasi as hata:
        _yok(f"test veritabani yok: {hata}")
        return
    try:
        sutun = baglanti.execute(
            "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'icerik'"
            " AND table_name = 'page_map' AND column_name IN ('start_mark_ayah', 'width_milli')"
        ).fetchone()
        if sutun != (2,):
            _yok("mutalaa_test semasi eski (scripts/test-db.ps1)")
        for slug, tur in (("test-mushaf-kelime", "kuran_metni"), (KAYNAK, "mushaf_duzeni")):
            baglanti.execute(
                "INSERT INTO icerik.source (slug, tur, baslik, atif_metni, surum)"
                " VALUES (%s, %s::icerik.source_kind, 'Deneme', 'Deneme', '1')",
                (slug, tur),
            )
        for sira, capa in enumerate(metin_kur().kelimeler, start=1):
            sure, ayet, no = capa.removeprefix("q:").split(":")
            baglanti.execute(
                "INSERT INTO icerik.quran_word (anchor, surah, ayah, word, ayah_index,"
                " text_uthmani, norm, char_start, char_end, source_id, data_version)"
                " VALUES (%s, %s, %s, %s, %s, 'x', 'x', 0, 1, 'test-mushaf-kelime', 'x@1')",
                (capa, sure, ayet, no, sira),
            )
        yield baglanti
    finally:
        baglanti.rollback()
        baglanti.close()


def _satir(**degisim: Any) -> MushafSatiri:
    varsayilan: dict[str, Any] = {
        "page": 1,
        "line": 2,
        "line_type": "ayet",
        "centered": False,
        "start_anchor": "q:1:1:1",
        "end_anchor": "q:1:2:1",
        "start_mark_ayah": None,
        "width_milli": 1500,
        "source_id": KAYNAK,
        "data_version": f"{KAYNAK}@1",
    }
    return MushafSatiri(**{**varsayilan, **degisim})


BASLIK = _satir(
    line=1,
    line_type="sure_adi",
    centered=True,
    start_anchor="q:1:1",
    end_anchor="q:1:1",
    width_milli=None,
)
SATIRLAR = [BASLIK, _satir(), _satir(line=3, start_anchor="q:2:1:1", end_anchor="q:2:1:2")]
SATIRLAR.append(
    _satir(line=4, start_anchor="q:2:2:1", end_anchor="q:2:2:2", start_mark_ayah="q:2:1")
)


def _yukle(conn: psycopg.Connection, satirlar: list[MushafSatiri]) -> dict[str, int]:
    h = cast(Hazirlik, SimpleNamespace(source_id=KAYNAK, mushaf_satirlari=satirlar))
    with conn.transaction():
        return pg_mushaf_a.yukle(conn, h)


def _oku(conn: psycopg.Connection) -> list[tuple[Any, ...]]:
    return conn.execute(
        "SELECT page, line, line_type, centered, start_anchor, end_anchor, start_mark_ayah,"
        " width_milli, volume, start_offset, end_offset, glyphs FROM icerik.page_map"
        " WHERE source_id = %s ORDER BY page, line",
        (KAYNAK,),
    ).fetchall()


def test_ilk_yukleme_ve_ikinci_kosu(conn: psycopg.Connection) -> None:
    assert _yukle(conn, SATIRLAR)["satir_eklenen"] == 4
    ilk = _oku(conn)
    bos = (None, None, None, None)
    assert ilk[0] == (1, 1, "sure_adi", True, "q:1:1", "q:1:1", None, None, *bos)
    assert ilk[3] == (1, 4, "ayet", False, "q:2:2:1", "q:2:2:2", "q:2:1", 1500, *bos)
    assert _yukle(conn, SATIRLAR) == {
        "satir_staging": 4,
        "satir_eklenen": 0,
        "satir_guncellenen": 0,
        "satir_degismeyen": 4,
    }
    assert _oku(conn) == ilk


def test_turetilmis_sutunlar_guncellenir(conn: psycopg.Connection) -> None:
    _yukle(conn, SATIRLAR)
    yeni = [*SATIRLAR[:1], replace(SATIRLAR[1], width_milli=1600, centered=True), *SATIRLAR[2:]]
    assert _yukle(conn, yeni)["satir_guncellenen"] == 1
    assert _oku(conn)[1][3:8] == (True, "q:1:1:1", "q:1:2:1", None, 1600)


@pytest.mark.parametrize(
    ("satirlar", "neden"),
    [
        ([SATIRLAR[0], replace(SATIRLAR[1], end_anchor="q:1:1:2"), *SATIRLAR[2:]], "duzeni"),
        ([*SATIRLAR[:3], replace(SATIRLAR[3], start_mark_ayah=None)], "duzeni"),
        (SATIRLAR[:3], "staged icinde yok"),
        ([*SATIRLAR, _satir(line=5, end_anchor="q:1:1:9")], "quran_word icinde yok"),
        ([*SATIRLAR, replace(BASLIK, line=5, start_anchor="q:9:1")], "quran_word icinde yok"),
    ],
    ids=["uc_degismis", "isaret_degismis", "satir_eksik", "kelime_yok", "sure_yok"],
)
def test_duzen_degisirse_hicbir_sey_yazilmaz(
    conn: psycopg.Connection, satirlar: list[MushafSatiri], neden: str
) -> None:
    _yukle(conn, SATIRLAR)
    once = _oku(conn)
    with pytest.raises(QaKaldi, match=neden):
        _yukle(conn, satirlar)
    assert _oku(conn) == once
