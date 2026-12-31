"""`export pg --source medine-604-duzen`: Mushaf A satirlari, `page_map` yukleme (A26.2, K-59).

Dosya tarafi `pg_yapi` ile aynidir: kaynak kaydi (G-KAY), son `anchor --source medine-604-duzen`
calismasi (`page_lines.jsonl`), zincir (ingest mushaf-a ve tanzil-uthmani anchor -> ...), uc kapili
QA raporu ve satirlarin kati okunmasi.

Yazma kurali: satir silinmez, `review` acilmaz. Var olan satirda duzen (`line_type`, iki capa,
`start_mark_ayah`) degismisse ya da veritabanindaki bir satir staged'de yoksa islem geri alinir
(cikis 1). Turetilmis sutunlar (`centered`, `width_milli`, `data_version`) guncellenir: yazi tipi,
cizim listesi ya da ortalama karari degisince yeniden hesaplanir. Butun capalar `quran_word`
tablosunda olmalidir (baslik ve besmele satirinin ayeti dahil).
"""

from collections.abc import Sequence
from typing import Final

import psycopg

from mutalaa_pipeline import lineage
from mutalaa_pipeline.adimlar.anchor_mushaf_a import CIKTI_ADI, KELIME_KAYNAGI
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.export.pg import (
    Hazirlik,
    MushafSatiri,
    _anchor_calismasi,
    _bildirim,
    _capa_listesi,
    _capalar,
    _manifest_ozet,
    _qa_denetle,
    _zincir,
    _zincir_denetle,
)
from mutalaa_pipeline.export.pg_yapi import _capa_turu
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.staged import satirlari_oku

ALANLAR: Final = (
    "page",
    "line",
    "line_type",
    "centered",
    "start_anchor",
    "end_anchor",
    "start_mark_ayah",
    "width_milli",
    "source_id",
    "data_version",
)


def satirlari_coz(veri: bytes, source_id: str) -> list[MushafSatiri]:
    """`page_lines.jsonl` baytlarini kati okur; ileti yalniz satir numarasi ve alan adi tasir."""
    satirlar: list[MushafSatiri] = []
    gorulen: set[tuple[int, int]] = set()
    for s in satirlari_oku(veri, CIKTI_ADI):
        yer = f"{CIKTI_ADI} satir {s.no}"
        if set(s.veri) != set(ALANLAR):
            raise GirdiHatasi(f"{yer}: alan kumesi beklenen degil")
        tur, ortali = s.metin("line_type"), s.veri["centered"]
        if tur not in ("ayet", "sure_adi", "besmele") or not isinstance(ortali, bool):
            raise GirdiHatasi(f"{yer}: line_type ya da centered gecersiz")
        ayet_satiri = tur == "ayet"
        for alan in ("start_anchor", "end_anchor"):
            if (_capa_turu(s.metin(alan), yer).ilk is not None) != ayet_satiri:
                raise GirdiHatasi(f"{yer}: {alan} satir turune uymuyor")
        isaret = s.metin("start_mark_ayah") if s.veri["start_mark_ayah"] is not None else None
        if isaret is not None and (not ayet_satiri or _capa_turu(isaret, yer).ilk is not None):
            raise GirdiHatasi(f"{yer}: start_mark_ayah gecersiz")
        genislik = s.sayi("width_milli") if s.veri["width_milli"] is not None else None
        if (genislik is not None) != ayet_satiri or (genislik is not None and genislik < 1):
            raise GirdiHatasi(f"{yer}: width_milli yalniz ayet satirinda ve pozitif olmali")
        anahtar = (s.sayi("page"), s.sayi("line"))
        if min(anahtar) < 1 or anahtar in gorulen:
            raise GirdiHatasi(f"{yer}: page/line gecersiz ya da yinelenen")
        gorulen.add(anahtar)
        surum = s.metin("data_version")
        if s.metin("source_id") != source_id or not surum.startswith(f"{source_id}@"):
            raise GirdiHatasi(f"{yer}: source_id ya da data_version gecersiz")
        satirlar.append(
            MushafSatiri(
                page=anahtar[0],
                line=anahtar[1],
                line_type=tur,
                centered=ortali,
                start_anchor=s.metin("start_anchor"),
                end_anchor=s.metin("end_anchor"),
                start_mark_ayah=isaret,
                width_milli=genislik,
                source_id=source_id,
                data_version=surum,
            )
        )
    return satirlar


def hazirla(
    ctx: RunContext, source_id: str, run: str | None, ek_kaynaklar: Sequence[str]
) -> Hazirlik:
    """Veritabanina dokunmadan tum dosya onkosullarini denetler."""
    kaynak_idleri = (source_id, *ek_kaynaklar)
    kaynaklar = ctx.require_sources(kaynak_idleri)
    anchor_run_id, klasor, manifest = _anchor_calismasi(ctx, source_id, run)
    if not lineage.ciktilar_saglam(ctx.veri_kok, manifest):
        raise GirdiHatasi("anchor calistirmasinin ciktilari saglam degil")
    beklenen = _manifest_ozet(manifest, CIKTI_ADI)
    if beklenen is None:
        raise GirdiHatasi(f"anchor manifestinde {CIKTI_ADI} yok (once anchor --source)")
    veri = (klasor / CIKTI_ADI).read_bytes()
    sha = lineage.sha256_bayt(veri)
    if sha != beklenen:
        raise GirdiHatasi(f"{CIKTI_ADI} ozeti manifestle tutmuyor")
    zincir = _zincir(ctx, manifest)
    ingest, ham = _zincir_denetle(ctx, zincir, (*kaynak_idleri, KELIME_KAYNAGI))
    qa_rapor_id = _qa_denetle(ctx, source_id, anchor_run_id, sha)
    yol = lineage.goreli_yol(ctx.veri_kok, klasor / CIKTI_ADI)
    girdiler = [lineage.Girdi(yol, sha, anchor_run_id)]
    for slug in kaynak_idleri:
        girdiler += [lineage.Girdi(d["yol"], d["sha256"]) for d in ham[slug]]
    return Hazirlik(
        source_id=source_id,
        kaynak_idleri=kaynak_idleri,
        anchor_run_id=anchor_run_id,
        units_yol=yol,
        units_sha256=sha,
        satirlar=[],
        zincir=zincir,
        ingest=ingest,
        ham=ham,
        qa_rapor_id=qa_rapor_id,
        kaynaklar=kaynaklar,
        bildirimler={slug: _bildirim(ingest[slug], kaynaklar[slug]) for slug in kaynak_idleri},
        parmak=ctx.parmak_izi(girdiler),
        mushaf_satirlari=satirlari_coz(veri, source_id),
    )


# --- veritabani ----------------------------------------------------------------------------

STAGING: Final = (
    "CREATE TEMP TABLE staging_mushaf_a (page integer, line smallint, line_type text,"
    ' centered boolean, start_anchor text COLLATE "C", end_anchor text COLLATE "C",'
    ' start_mark_ayah text COLLATE "C", width_milli integer, source_id text, data_version text)'
    " ON COMMIT DROP"
)
STAGING_COPY: Final = f"COPY pg_temp.staging_mushaf_a ({', '.join(ALANLAR)}) FROM STDIN"
# Ayet satirinda kelime, baslik ve besmelede ayet capasi; ikisi de `quran_word`de karsilik bulur.
EKSIK_CAPA: Final = (
    "SELECT x.anchor FROM (SELECT start_anchor AS anchor FROM pg_temp.staging_mushaf_a"
    " UNION SELECT end_anchor FROM pg_temp.staging_mushaf_a"
    " UNION SELECT start_mark_ayah FROM pg_temp.staging_mushaf_a"
    " WHERE start_mark_ayah IS NOT NULL) x WHERE NOT EXISTS (SELECT 1 FROM icerik.quran_word w"
    " WHERE w.anchor = x.anchor OR w.anchor = x.anchor || ':1') ORDER BY x.anchor"
)
_ESLESME: Final = (
    " ON s.source_id = p.source_id AND p.volume IS NULL AND s.page = p.page AND s.line = p.line"
)
FARKLI: Final = (
    "SELECT p.page || '/' || p.line FROM icerik.page_map p JOIN pg_temp.staging_mushaf_a s"
    + _ESLESME
    + " WHERE (p.line_type, p.start_anchor, p.end_anchor, p.start_mark_ayah, p.start_offset,"
    " p.end_offset, p.glyphs::text) IS DISTINCT FROM (s.line_type, s.start_anchor, s.end_anchor,"
    " s.start_mark_ayah, NULL, NULL, NULL) ORDER BY p.page, p.line"
)
EKSIK: Final = (
    "SELECT p.page || '/' || coalesce(p.line::text, '-') FROM icerik.page_map p"
    " WHERE p.source_id = %s AND NOT EXISTS (SELECT 1 FROM pg_temp.staging_mushaf_a s"
    " WHERE s.source_id = p.source_id AND p.volume IS NULL AND s.page = p.page"
    " AND s.line = p.line) ORDER BY p.page, p.line"
)
GUNCELLE: Final = (
    "UPDATE icerik.page_map p SET centered = s.centered, width_milli = s.width_milli,"
    " data_version = s.data_version FROM pg_temp.staging_mushaf_a s"
    " WHERE s.source_id = p.source_id AND p.volume IS NULL AND s.page = p.page AND s.line = p.line"
    " AND (p.centered, p.width_milli, p.data_version)"
    " IS DISTINCT FROM (s.centered, s.width_milli, s.data_version)"
)
EKLE: Final = (
    "INSERT INTO icerik.page_map (page, line, line_type, centered, start_anchor, end_anchor,"
    " start_mark_ayah, width_milli, source_id, data_version)"
    " SELECT s.page, s.line, s.line_type, s.centered, s.start_anchor, s.end_anchor,"
    " s.start_mark_ayah, s.width_milli, s.source_id, s.data_version"
    " FROM pg_temp.staging_mushaf_a s WHERE NOT EXISTS (SELECT 1 FROM icerik.page_map p"
    " WHERE p.source_id = s.source_id AND p.volume IS NULL AND p.page = s.page"
    " AND p.line = s.line) ORDER BY s.page, s.line"
)


def yukle(conn: psycopg.Connection, h: Hazirlik) -> dict[str, int]:
    """`page_map` upsert'i; cagiran `conn.transaction()` icindedir."""
    conn.execute("DROP TABLE IF EXISTS pg_temp.staging_mushaf_a")
    conn.execute(STAGING)
    with conn.cursor() as imlec, imlec.copy(STAGING_COPY) as kopya:
        for s in h.mushaf_satirlari:
            kopya.write_row(tuple(getattr(s, alan) for alan in ALANLAR))
    for sorgu, param, neden in (
        (EKSIK_CAPA, (), "page_map capasi quran_word icinde yok"),
        (FARKLI, (), "var olan satirin duzeni degismis"),
        (EKSIK, (h.source_id,), "veritabanindaki satir staged icinde yok"),
    ):
        if liste := _capa_listesi(conn, sorgu, param):
            raise QaKaldi(f"{neden} ({len(liste)}): {_capalar(liste)}")
    guncellenen = conn.execute(GUNCELLE).rowcount
    eklenen = conn.execute(EKLE).rowcount
    return {
        "satir_staging": len(h.mushaf_satirlari),
        "satir_eklenen": eklenen,
        "satir_guncellenen": guncellenen,
        "satir_degismeyen": len(h.mushaf_satirlari) - eklenen - guncellenen,
    }
