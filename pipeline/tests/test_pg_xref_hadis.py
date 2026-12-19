"""`export pg --source xref-hadis-esleme|xref-hadis-atif` (A19.8; SENTETIK dunya).

Staged calismalar sentetik girdilerle gercek `enrich` ve `qa run` komutlariyla kurulur; birimler
`mutalaa_test` veritabanina SQL ile eklenir ve her test dis islem icinde geri alinir. Veritabani
yoksa atlanir (`MUTALAA_DEGISMEZLIK_ZORUNLU=1` atlamayi hataya cevirir). Hadis metni yoktur.
"""

import json
import os
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import psycopg
import pytest
from test_hadis_atif import hedef_kur, tablo_yaz
from test_hadis_esleme import calistir, config_yaz, girdi_kur

from mutalaa_pipeline.config import Ayarlar, ayarlar_yukle
from mutalaa_pipeline.db import baglan
from mutalaa_pipeline.export import pg
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku

ESLEME = "xref-hadis-esleme"
ATIF = "xref-hadis-atif"
TABAN = "hadis-ahmedbaset"
TECRID = "tecrid-ar"
MEAL = "elmalili-meal"
METINLER = [
    "Deneme paragrafi 1 (Buhârî, Îman 2) deneme sonu.",
    "Deneme paragrafi 2 Buhârî, Salât 99 ve Buhârî (No. 5).",
    "Deneme paragrafi 3 (Tecrid Tercemesi, c. 2, s. 7).",
    "Deneme paragrafi 4 Buhârî, Bilinmez 3.",
    "Deneme paragrafi 5, atifsiz.",
]
SAYI_ESLEME = 3
SAYI_ATIF = 4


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
            "SELECT (SELECT count(*) FROM icerik.xref)"
            " + (SELECT count(*) FROM icerik.unit WHERE source_id = ANY(%s))"
            " + (SELECT count(*) FROM icerik.source WHERE slug = ANY(%s))",
            ([TABAN, TECRID, MEAL], [TABAN, TECRID, MEAL]),
        ).fetchone()
        assert kalinti is not None
        if kalinti[0] != 0:
            baglanti.rollback()
            _yok("mutalaa_test icinde xref, hadis ya da meal kaydi kalmis")
        yield baglanti
    finally:
        baglanti.rollback()
        baglanti.close()


def ozet_kodu(n: int) -> str:
    return f"{n:064d}"


def tohumla(conn: psycopg.Connection) -> None:
    for slug, tur in ((TABAN, "hadis"), (TECRID, "hadis"), (MEAL, "meal")):
        conn.execute(
            "INSERT INTO icerik.source (slug, tur, baslik, surum, atif_metni)"
            " VALUES (%s, %s::icerik.source_kind, 'Deneme', '1', 'Deneme atif')",
            (slug, tur),
        )
    birimler = (
        [(f"h:buhari:{n}", "hadis", TABAN, n) for n in range(1, 6)]
        + [(f"h:tecrid:{n}", "hadis", TECRID, n) for n in range(1, 4)]
        + [(f"meal:elmalili:2:{n}", "meal", MEAL, n) for n in range(1, 6)]
    )
    for capa, tur, slug, n in birimler:
        metin = METINLER[n - 1] if tur == "meal" else f"Deneme birimi {n}"
        conn.execute(
            "INSERT INTO icerik.unit (anchor, kind, role, source_id, ord, metin, content_hash,"
            " data_version) VALUES (%s, %s::icerik.unit_kind, 'govde', %s, %s, %s, %s, 'deneme')",
            (capa, tur, slug, n, metin, ozet_kodu(n)),
        )


@dataclass
class Dunya:
    tmp: Path
    veri: Path
    config: Path
    conn: psycopg.Connection

    def komut(self, *arguman: str) -> int:
        return calistir(self.config, *arguman)[0]

    def enrich(self) -> None:
        assert self.komut("enrich", "hadith-map", "--from", "tecrid", "--to", "buhari") == 0
        assert self.komut("enrich", "hadith-refs", "--target", MEAL) == 0

    def qa(self, kaynak: str) -> int:
        return self.komut("qa", "run", "--source", kaynak)

    def yukle(self, kaynak: str, *, dry_run: bool = False) -> int:
        return pg.komut_export_pg(
            ayarlar_yukle(self.config),
            depo_kok=depo_koku(),
            source=kaynak,
            dry_run=dry_run,
            baglanti=lambda: self.conn,
        )

    def hepsi(self, kaynak: str) -> int:
        assert self.qa(kaynak) == 0
        return self.yukle(kaynak)

    def sayilar(self, kaynak: str) -> dict[str, int]:
        raporlar = [
            json.loads(p.read_bytes()) for p in sorted((self.veri / "reports").glob("*.json"))
        ]
        yuklemeler = [
            r
            for r in raporlar
            if r.get("komut") == "export pg" and r["parametreler"]["source"] == kaynak
        ]
        assert yuklemeler
        sayilar = yuklemeler[-1]["sayilar"]
        assert isinstance(sayilar, dict)
        return sayilar


@pytest.fixture
def d(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, conn: psycopg.Connection) -> Dunya:
    veri = girdi_kur(tmp_path)
    hedef_kur(veri, METINLER)
    tablo_yaz(tmp_path, monkeypatch)
    tohumla(conn)
    dunya = Dunya(tmp_path, veri, config_yaz(tmp_path, veri), conn)
    dunya.enrich()
    return dunya


def say(conn: psycopg.Connection, sorgu: str, *param: object) -> int:
    satir = conn.execute(sorgu, param).fetchone()  # type: ignore[arg-type]
    assert satir is not None
    return int(satir[0])


def goruntu(conn: psycopg.Connection) -> list[tuple[object, ...]]:
    return [
        tuple(s)
        for s in conn.execute(
            "SELECT * FROM icerik.xref ORDER BY src_anchor, dst_anchor, id"
        ).fetchall()
    ]


def test_esleme_ilk_yukleme_aday_satirlari_yazar(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.hepsi(ESLEME) == 0
    satirlar = conn.execute(
        "SELECT type::text, origin::text, status::text, src_anchor, dst_anchor, src_span, dst_span,"
        " score, confidence, evidence FROM icerik.xref ORDER BY src_anchor"
    ).fetchall()
    assert len(satirlar) == SAYI_ESLEME
    for tur, origin, durum, src, dst, src_span, dst_span, skor, guven, kanit in satirlar:
        assert (tur, origin, durum) == ("atif", "hat", "aday")
        assert src.startswith("h:tecrid:") and dst.startswith("h:buhari:")
        assert src_span is None and dst_span is None
        assert 0.95 <= guven <= 1 and 0 < skor <= 1  # binde / 1000
        assert kanit["iliski"] == "muhtasar-asli" and kanit["guven_binde"] == round(guven * 1000)
    s = d.sayilar(ESLEME)
    assert s["xref_eklenen"] == SAYI_ESLEME and s["xref_guncellenen"] == 0
    assert say(conn, "SELECT count(*) FROM icerik.review") == 0  # review acilmaz
    assert say(conn, "SELECT count(*) FROM icerik.xref_gate") == 0  # xref_gate yazilmaz
    assert say(conn, "SELECT count(*) FROM icerik.source") == 3  # kaynak satiri yazilmaz


def test_atif_ilk_yukleme_span_ve_cozum(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.hepsi(ATIF) == 0
    satirlar = conn.execute(
        "SELECT src_anchor, dst_anchor, lower(src_span), upper(src_span), confidence,"
        " evidence ->> 'cozum', (evidence ->> 'unresolved')::boolean, status::text"
        " FROM icerik.xref ORDER BY src_anchor, dst_anchor"
    ).fetchall()
    assert [(s[0], s[1], s[5], s[6]) for s in satirlar] == [
        ("meal:elmalili:2:1", "h:buhari:2", "bab", False),
        ("meal:elmalili:2:2", "h:buhari:4", "kitap", True),
        ("meal:elmalili:2:2", "h:buhari:5", "numara", False),
        ("meal:elmalili:2:3", "h:tecrid:1", "cilt", True),
    ]
    assert all(s[7] == "aday" for s in satirlar)
    for src, _, bas, son, _, _, _, _ in satirlar:
        no = int(src.rsplit(":", 1)[1])
        assert 0 <= bas < son <= len(METINLER[no - 1])
    assert d.sayilar(ATIF)["xref_cozulmemis"] == 2
    assert say(conn, "SELECT count(*) FROM icerik.review") == 0


@pytest.mark.parametrize("kaynak", [ESLEME, ATIF])
def test_ikinci_yukleme_sifir_degisiklik(d: Dunya, conn: psycopg.Connection, kaynak: str) -> None:
    assert d.hepsi(kaynak) == 0
    ilk = goruntu(conn)
    assert d.hepsi(kaynak) == 0
    s = d.sayilar(kaynak)
    assert s["xref_eklenen"] == 0 and s["xref_guncellenen"] == 0
    assert s["xref_ayni_kalan"] == (SAYI_ESLEME if kaynak == ESLEME else SAYI_ATIF)
    assert goruntu(conn) == ilk


def test_yeni_enrich_calismasi_ayni_girdi_sifir_degisiklik(
    d: Dunya, conn: psycopg.Connection
) -> None:
    assert d.hepsi(ESLEME) == 0
    ilk = goruntu(conn)
    assert d.komut("enrich", "hadith-map", "--from", "tecrid", "--to", "buhari", "--force") == 0
    assert d.hepsi(ESLEME) == 0
    assert d.sayilar(ESLEME)["xref_eklenen"] == 0
    assert goruntu(conn) == ilk


@pytest.mark.parametrize("kaynak", [ESLEME, ATIF])
def test_dry_run_hicbir_sey_yazmaz(d: Dunya, conn: psycopg.Connection, kaynak: str) -> None:
    assert d.qa(kaynak) == 0
    assert d.yukle(kaynak, dry_run=True) == 0
    assert say(conn, "SELECT count(*) FROM icerik.xref") == 0
    s = d.sayilar(kaynak)
    assert s["xref_eklenen"] == (SAYI_ESLEME if kaynak == ESLEME else SAYI_ATIF)


def test_onayli_ve_red_satirlara_dokunulmaz(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.hepsi(ESLEME) == 0
    conn.execute(
        "UPDATE icerik.xref SET status = 'onayli', confidence = 0.5 WHERE src_anchor = 'h:tecrid:1'"
    )
    conn.execute(
        "UPDATE icerik.xref SET status = 'red', confidence = 0.4 WHERE src_anchor = 'h:tecrid:2'"
    )
    once = goruntu(conn)
    assert d.komut("enrich", "hadith-map", "--from", "tecrid", "--to", "buhari", "--force") == 0
    assert d.hepsi(ESLEME) == 0
    s = d.sayilar(ESLEME)
    assert s["xref_korunan_onayli"] == 1 and s["xref_korunan_red"] == 1
    assert s["xref_eklenen"] == 0 and s["xref_guncellenen"] == 0
    assert goruntu(conn) == once  # reddedilen yeniden eklenmez


def test_aday_turetilmis_sutunlari_degisince_guncellenir_id_ve_status_korunur(
    d: Dunya, conn: psycopg.Connection
) -> None:
    assert d.hepsi(ESLEME) == 0
    kimlikler = conn.execute("SELECT src_anchor, id FROM icerik.xref ORDER BY 1").fetchall()
    conn.execute("UPDATE icerik.xref SET confidence = 0.1, score = 0.1")
    assert d.hepsi(ESLEME) == 0
    s = d.sayilar(ESLEME)
    assert s["xref_guncellenen"] == SAYI_ESLEME and s["xref_eklenen"] == 0
    assert conn.execute("SELECT src_anchor, id FROM icerik.xref ORDER BY 1").fetchall() == kimlikler
    assert say(conn, "SELECT count(*) FROM icerik.xref WHERE confidence < 0.9") == 0


def test_editor_satirina_dokunulmaz_ve_silme_yok(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.hepsi(ESLEME) == 0
    conn.execute("UPDATE icerik.xref SET origin = 'editor' WHERE src_anchor = 'h:tecrid:3'")
    conn.execute(
        "INSERT INTO icerik.xref (src_anchor, dst_anchor, type, score, confidence, evidence,"
        " origin, status, data_version) VALUES ('h:tecrid:2', 'h:buhari:5', 'atif', 0.9, 0.9,"
        " jsonb_build_object('iliski', 'muhtasar-asli'), 'hat', 'aday', 'eski')"
    )
    assert d.hepsi(ESLEME) == 0
    s = d.sayilar(ESLEME)
    assert s["xref_korunan_editor"] == 1
    assert s["onceki_aday_artik"] == 1  # staged'de yok: sayilir, silinmez
    assert say(conn, "SELECT count(*) FROM icerik.xref WHERE data_version = 'eski'") == 1


def test_qa_raporu_yoksa_yukleme_yapilmaz(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.yukle(ESLEME) == 1
    assert say(conn, "SELECT count(*) FROM icerik.xref") == 0


def test_enrich_calismasi_yoksa_cikis_2(tmp_path: Path, conn: psycopg.Connection) -> None:
    veri = tmp_path / "bos"
    veri.mkdir()
    dunya = Dunya(tmp_path, veri, config_yaz(tmp_path, veri), conn)
    assert dunya.yukle(ESLEME) == 2
    assert dunya.yukle(ATIF) == 2


def test_birim_ozeti_degismisse_yukleme_durur(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.qa(ESLEME) == 0
    conn.execute(
        "UPDATE icerik.unit SET content_hash = %s WHERE anchor = 'h:buhari:3'", ("f" * 64,)
    )
    assert d.yukle(ESLEME) == 1
    assert say(conn, "SELECT count(*) FROM icerik.xref") == 0


def test_hedef_birimi_yoksa_yukleme_durur(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.qa(ESLEME) == 0
    conn.execute("DELETE FROM icerik.unit WHERE anchor = 'h:buhari:4'")
    assert d.yukle(ESLEME) == 1
    assert say(conn, "SELECT count(*) FROM icerik.xref") == 0


def test_src_span_birim_metnine_sigmazsa_durur(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.qa(ATIF) == 0
    conn.execute("UPDATE icerik.unit SET metin = 'kisa' WHERE anchor = 'meal:elmalili:2:1'")
    assert d.yukle(ATIF) == 1
    assert say(conn, "SELECT count(*) FROM icerik.xref") == 0


def test_yuklenen_satirlar_metin_tasimaz(d: Dunya, conn: psycopg.Connection) -> None:
    assert d.hepsi(ATIF) == 0
    kanitlar = " ".join(
        str(k[0]) for k in conn.execute("SELECT evidence FROM icerik.xref").fetchall()
    )
    assert not any(m in kanitlar for m in METINLER[:3])
