"""`export pg` hadis: birimler, konum, numara, inceleme ve degismez metin (A19; SENTETIK veri).

Zincir her testte gercek komutlarla sentetik EPUB'dan kurulur ve `mutalaa_test` veritabanina dis
islem icinde yuklenir; sonunda geri alinir. Veritabani yoksa atlanir
(`MUTALAA_DEGISMEZLIK_ZORUNLU=1` atlamayi hataya cevirir).
"""

import os
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from hadis_yardimci import HadisKoku, hadis_koku_kur
from test_hadis import SLUGLAR, basarili, zincir_kur

from mutalaa_pipeline.anchor import content_hash
from mutalaa_pipeline.config import Ayarlar, ayarlar_yukle
from mutalaa_pipeline.db import baglan
from mutalaa_pipeline.export import pg, pg_hadis
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku

KAYNAKLAR = (*SLUGLAR, "tecrid-shamela")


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
        kalinti = baglanti.execute(
            "SELECT (SELECT count(*) FROM icerik.unit WHERE source_id = ANY(%s))"
            " + (SELECT count(*) FROM icerik.source WHERE slug = ANY(%s))",
            (list(KAYNAKLAR), list(KAYNAKLAR)),
        ).fetchone()
        assert kalinti is not None
        if kalinti[0] != 0:
            baglanti.rollback()
            _yok("mutalaa_test icinde hadis kaynagi ya da birimi kalmis")
        yield baglanti
    finally:
        baglanti.rollback()
        baglanti.close()


@pytest.fixture
def kok(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> HadisKoku:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    for slug in SLUGLAR:
        basarili(k, "qa", "run", "--source", slug)
    return k


def yukle(k: HadisKoku, conn: psycopg.Connection, slug: str, **kw: object) -> int:
    return pg.komut_export_pg(
        ayarlar_yukle(k.config),
        depo_kok=depo_koku(),
        source=slug,
        baglanti=lambda: conn,
        **kw,  # type: ignore[arg-type]
    )


def tek(conn: psycopg.Connection, sorgu: str) -> list[tuple[object, ...]]:
    return conn.execute(sorgu).fetchall()


def test_yukleme_ve_ikinci_kosuda_degisiklik_yok(kok: HadisKoku, conn: psycopg.Connection) -> None:
    for slug in SLUGLAR:
        assert yukle(kok, conn, slug) == 0
    birimler = tek(
        conn,
        "SELECT source_id, kind::text, count(*) FROM icerik.unit WHERE source_id LIKE 'tecrid%'"
        " GROUP BY 1, 2 ORDER BY 1",
    )
    assert birimler == [
        ("tecrid-ar", "hadis", 4),
        ("tecrid-miras", "hadis_ceviri", 2),
        ("tecrid-naim", "hadis_ceviri", 2),
    ]
    # Inceleme yalniz ceviri birimlerine; Arapca icin metin tasiyan satir yok.
    assert tek(
        conn,
        "SELECT hedef_anahtar, onerilen ? 'uyari' FROM icerik.review WHERE hedef_tablo = 'unit'"
        " AND hedef_anahtar LIKE '%tecrid%' ORDER BY hedef_anahtar",
    ) == [
        ("ht:miras:tecrid:3", True),
        ("ht:miras:tecrid:4", False),
        ("ht:naim:tecrid:1", False),
        ("ht:naim:tecrid:2", False),
    ]
    assert tek(conn, "SELECT count(*) FROM icerik.hadith_location") == [(4,)]
    assert tek(
        conn,
        "SELECT count(*) FROM icerik.hadith_number_map WHERE system = 'tecrid-diyanet'",
    ) == [(4,)]
    assert tek(conn, "SELECT metin_degismez FROM icerik.source WHERE slug = 'tecrid-ar'") == [
        (True,)
    ]
    once = tek(
        conn,
        "SELECT anchor, content_hash, rev, updated_at FROM icerik.unit"
        " WHERE source_id LIKE 'tecrid%' ORDER BY anchor",
    )
    for slug in SLUGLAR:
        assert yukle(kok, conn, slug) == 0
    assert once == tek(
        conn,
        "SELECT anchor, content_hash, rev, updated_at FROM icerik.unit"
        " WHERE source_id LIKE 'tecrid%' ORDER BY anchor",
    )
    assert tek(
        conn,
        "SELECT count(*) FROM icerik.review WHERE hedef_anahtar LIKE '%tecrid%'",
    ) == [(4,)]


def test_degismez_metin_hicbir_yolla_degismez(kok: HadisKoku, conn: psycopg.Connection) -> None:
    assert yukle(kok, conn, "tecrid-ar") == 0
    bozuk = "Deneme bozulmus metin"
    conn.execute(
        "UPDATE icerik.unit SET metin = %s, content_hash = %s WHERE anchor = 'h:tecrid:2'",
        (bozuk, content_hash(bozuk)),
    )
    assert yukle(kok, conn, "tecrid-ar") == 1  # fark: islem geri alinir
    assert tek(conn, "SELECT metin FROM icerik.unit WHERE anchor = 'h:tecrid:2'") == [(bozuk,)]
    atamalar = pg_hadis.UPDATE_UNIT.split(" FROM ", 1)[0]
    assert "metin =" not in atamalar and "content_hash" not in atamalar


def test_ceviri_duzeltmesi_korunur(kok: HadisKoku, conn: psycopg.Connection) -> None:
    assert yukle(kok, conn, "tecrid-naim") == 0
    duzeltme = "Deneme editor duzeltmesi"
    conn.execute(
        "UPDATE icerik.unit SET metin = %s, content_hash = %s WHERE anchor = 'ht:naim:tecrid:1'",
        (duzeltme, content_hash(duzeltme)),
    )
    assert yukle(kok, conn, "tecrid-naim") == 0
    assert tek(conn, "SELECT metin FROM icerik.unit WHERE anchor = 'ht:naim:tecrid:1'") == [
        (duzeltme,)
    ]


def test_qa_raporu_olmadan_yukleme_yok(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, conn: psycopg.Connection
) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    assert yukle(k, conn, "tecrid-ar") == 1
    assert tek(conn, "SELECT count(*) FROM icerik.unit WHERE source_id = 'tecrid-ar'") == [(0,)]
