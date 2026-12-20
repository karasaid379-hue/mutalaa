"""`export pg --source <hadis>`: hadis birimleri, konum, numara eslemesi, inceleme kuyrugu (A19).

`export/pg.py` ile ayni akis (dosya onkosullari -> tek veritabani islemi, advisory kilit).
Dosya tarafi: kaynak kaydi (G-KAY), son `anchor` calismasi, zincir (Arapca kaynakta tanigin
ingest'i de; Kutub-i Sitte'de girdi kaynaklarininki), QA raporu (kapilar:
Turkce karsiligi olan kaynakta bes, olmayanda dort; hadis-karsilik raporunun `karsilik_sha256`
degeri
koleksiyonun GUNCEL anchor calismalariyla ayni olmali) ve satirlarin kati okunmasi.

BIRIM KURALLARI (K-53 madde 1):

* Capa yoksa `metin_durumu = 'taslak'` ile eklenir.
* Arapca kaynak (`metin_degismez`): var olan capada `content_hash` ya da metin farki islemi geri
  alir (QA cikis 1); hicbir yol metni degistirmez ve metin tasiyan inceleme satiri acilmaz.
* Ceviri kaynagi: var olan capada metin, `content_hash` ve `rev` hicbir zaman yazilmaz; ozet
  farkliysa editor duzeltmesi ya da yeni kaynak surumudur (inceleme kurali meal ile aynidir).
* Turetilmis sutunlar (`ord`, `attrs`, arama sutunlari, `data_version`, `provenance`) yalniz
  `taslak` satirda ve ayni `content_hash` birimde guncellenir.
* Veritabaninda olup staged'de olmayan capa (capa durur kurali) ya da baska bir `source_id`
  altindaki capa islemi geri aldirir. Eksik capa denetimi kaynagin capa ailesiyledir
  (`h:{koleksiyon}:` ya da `ht:{ceviri}:{koleksiyon}:`): dolgu birimi gercek kaynagin
  `source_id` degerini tasir.

Ceviri birimlerinin her biri icin bir `unit`/`metin` incelemesi acilir (`onerilen = {metin,
content_hash, uyari?}`; zayif eslesmeler kuyrugun basindadir). `hadith_location` capaya (Arapca),
`hadith_number_map` `(collection, system, number, anchor)` anahtarina gore upsert edilir; hat
satir silmez, staged'de olmayan eski satirlar uyari olarak sayilir.

Iletiler yalniz sayi, capa ve alan adi tasir; metin yazilmaz.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Final

import psycopg
from psycopg.types.json import Jsonb

from mutalaa_pipeline import lineage
from mutalaa_pipeline.adimlar.hadis import (
    ANCHOR_ALANLARI,
    KONUM_ADI,
    KONUM_ALANLARI,
    NUMARA_ADI,
    NUMARA_ALANLARI,
    birim_numarasi,
)
from mutalaa_pipeline.anchor import content_hash
from mutalaa_pipeline.export import pg_meal
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.export.pg import (
    Hazirlik,
    _anchor_calismasi,
    _bildirim,
    _capa_listesi,
    _capalar,
    _qa_denetle,
    _zincir,
    _zincir_denetle,
    metinli_inceleme_denetle,
)
from mutalaa_pipeline.export.pg_yapi import _dosya_oku
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.lineage import OZET_DESENI, UNITS_ADI
from mutalaa_pipeline.qa.run_hadis import koleksiyon_capalari
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.staged import Satir, satirlari_oku


@dataclass(frozen=True)
class HadisSatiri:
    """Hadis `units.jsonl` satiri; `metin` yalniz veritabanina gider, iletilere girmez."""

    anchor: str
    kind: str
    ord: int
    metin: str
    content_hash: str
    attrs: dict[str, object]
    ar_norm: str | None
    tr_narrow: str | None
    tr_wide: str | None
    tr_stem: str | None
    data_version: str
    provenance: dict[str, object]
    source_id: str


@dataclass
class HadisYuk:
    kaynak: kayitlar.HadisKaynagi
    satirlar: list[HadisSatiri]
    konum: list[tuple[str, int | None, str | None, int | None, str | None, int]] = field(
        default_factory=list
    )
    numara: list[tuple[str, str, str, str, str, int]] = field(default_factory=list)


# --- okuma ------------------------------------------------------------------------------------


def _istege_bagli_metin(s: Satir, alan: str) -> str | None:
    deger = s.veri.get(alan)
    if deger is not None and (not isinstance(deger, str) or "\x00" in deger):
        raise GirdiHatasi(f"{s.etiket}: satir {s.no}: '{alan}' metin ya da bos olmali")
    return deger


def _istege_bagli_sayi(s: Satir, alan: str) -> int | None:
    deger = s.veri.get(alan)
    if deger is not None and type(deger) is not int:
        raise GirdiHatasi(f"{s.etiket}: satir {s.no}: '{alan}' tam sayi ya da bos olmali")
    return deger


def satirlari_oku_hadis(veri: bytes, kaynak: kayitlar.HadisKaynagi) -> list[HadisSatiri]:
    """`units.jsonl` baytlarini kati okur."""
    kind = kayitlar.KIND_AR if kaynak.ceviri is None else kayitlar.KIND_TR
    sonuc: list[HadisSatiri] = []
    gorulen: set[str] = set()
    for s in satirlari_oku(veri, UNITS_ADI):
        yer = f"{UNITS_ADI} satir {s.no}"
        if set(s.veri) != ANCHOR_ALANLARI:
            raise GirdiHatasi(f"{yer}: alan kumesi beklenen degil")
        capa = s.metin("anchor")
        n = birim_numarasi(kaynak, capa)
        if n is None or capa in gorulen or s.sayi("ord") != n:
            raise GirdiHatasi(f"{yer}: capa, yinelenme ya da ord gecersiz")
        gorulen.add(capa)
        source_id = s.metin("source_id")
        if (
            source_id not in kaynak.birim_kaynaklari
            or s.metin("kind") != kind
            or s.metin("role") != kayitlar.ROL
            or s.metin("metin_durumu") != kayitlar.METIN_DURUMU
        ):
            raise GirdiHatasi(f"{yer}: source_id, kind, role ya da metin_durumu gecersiz")
        metin = s.metin("text")
        if not metin or "\x00" in metin:
            raise GirdiHatasi(f"{yer}: text bos ya da NUL iceriyor")
        ozet = s.metin("content_hash")
        if OZET_DESENI.fullmatch(ozet) is None:
            raise GirdiHatasi(f"{yer}: content_hash bicimi gecersiz")
        sonuc.append(
            HadisSatiri(
                anchor=capa,
                kind=kind,
                ord=n,
                metin=metin,
                content_hash=ozet,
                attrs=dict(s.nesne("attrs")),
                ar_norm=_istege_bagli_metin(s, "ar_norm"),
                tr_narrow=_istege_bagli_metin(s, "tr_narrow"),
                tr_wide=_istege_bagli_metin(s, "tr_wide"),
                tr_stem=_istege_bagli_metin(s, "tr_stem"),
                data_version=s.metin("data_version"),
                provenance=dict(s.nesne("provenance")),
                source_id=source_id,
            )
        )
    return sonuc


def _konum(veri: bytes) -> list[tuple[str, int | None, str | None, int | None, str | None, int]]:
    sonuc = []
    for s in satirlari_oku(veri, KONUM_ADI):
        if set(s.veri) != KONUM_ALANLARI:
            raise GirdiHatasi(f"{KONUM_ADI} satir {s.no}: alan kumesi beklenen degil")
        sonuc.append(
            (
                s.metin("anchor"),
                _istege_bagli_sayi(s, "book_no"),
                _istege_bagli_metin(s, "book_name"),
                _istege_bagli_sayi(s, "bab_no"),
                _istege_bagli_metin(s, "bab_name"),
                s.sayi("ord"),
            )
        )
    return sonuc


def _numara(veri: bytes) -> list[tuple[str, str, str, str, str, int]]:
    sonuc = []
    for s in satirlari_oku(veri, NUMARA_ADI):
        if set(s.veri) != NUMARA_ALANLARI:
            raise GirdiHatasi(f"{NUMARA_ADI} satir {s.no}: alan kumesi beklenen degil")
        sonuc.append(
            (
                s.metin("collection"),
                s.metin("system"),
                s.metin("number"),
                s.metin("anchor"),
                s.metin("iliski"),
                s.sayi("ord"),
            )
        )
    return sonuc


def hazirla(
    ctx: RunContext, source_id: str, run: str | None, ek_kaynaklar: Sequence[str]
) -> Hazirlik:
    """Veritabanina dokunmadan tum dosya onkosullarini denetler."""
    kaynak = kayitlar.KAYNAKLAR[source_id]
    kaynak_idleri = (source_id, *ek_kaynaklar)
    kaynaklar = ctx.require_sources(kaynak_idleri)
    if kaynak.ceviri is not None:  # her ceviri birimi icin metinli inceleme acilir
        for slug in sorted(kaynak.birim_kaynaklari):
            metinli_inceleme_denetle(kaynaklar[slug])
    elif not kaynaklar[source_id].metin_degismez:
        raise GirdiHatasi(f"kaynak {source_id}: Arapca hadis metin_degismez olmali (K-53 m. 1)")
    anchor_run_id, klasor, manifest = _anchor_calismasi(ctx, source_id, run)
    if not lineage.ciktilar_saglam(ctx.veri_kok, manifest):
        raise GirdiHatasi("anchor calistirmasinin ciktilari saglam degil")
    bayt, sha = _dosya_oku(klasor, manifest, UNITS_ADI)
    zincir = _zincir(ctx, manifest)
    ingest, ham = _zincir_denetle(ctx, zincir, kaynak_idleri)
    _, _, karsilik = koleksiyon_capalari(ctx, kaynak, (satirlari_oku(bayt, UNITS_ADI), sha))
    qa_rapor_id = _qa_denetle(ctx, source_id, anchor_run_id, sha, {"karsilik_sha256": karsilik})
    satirlar = satirlari_oku_hadis(bayt, kaynak)
    bozuk = [s.anchor for s in satirlar if content_hash(s.metin) != s.content_hash]
    if bozuk:
        raise QaKaldi(f"staged content_hash metinle tutmuyor ({len(bozuk)}): {_capalar(bozuk)}")
    yuk = HadisYuk(kaynak, satirlar)
    yol = lineage.goreli_yol(ctx.veri_kok, klasor / UNITS_ADI)
    girdiler = [lineage.Girdi(yol, sha, anchor_run_id)]
    yapilar: list[tuple[str, str]] = []  # (dosya adi, ozet)
    if kaynak.konumlu:
        konum_bayt, konum_sha = _dosya_oku(klasor, manifest, KONUM_ADI)
        yuk.konum = _konum(konum_bayt)
        yapilar.append((KONUM_ADI, konum_sha))
    if kaynak.numarali:
        numara_bayt, numara_sha = _dosya_oku(klasor, manifest, NUMARA_ADI)
        yuk.numara = _numara(numara_bayt)
        yapilar.append((NUMARA_ADI, numara_sha))
    for ad, ozet in yapilar:
        girdiler.append(
            lineage.Girdi(lineage.goreli_yol(ctx.veri_kok, klasor / ad), ozet, anchor_run_id)
        )
    bildirimler = {slug: _bildirim(ingest[slug], kaynaklar[slug]) for slug in kaynak_idleri}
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
        bildirimler=bildirimler,
        parmak=ctx.parmak_izi(girdiler),
        hadis=yuk,
    )


# --- veritabani -------------------------------------------------------------------------------

STAGING: Final = (
    'CREATE TEMP TABLE staging_hadis (anchor text COLLATE "C", kind icerik.unit_kind,'
    " ord bigint, metin text, content_hash char(64), attrs jsonb, ar_norm text, tr_narrow text,"
    " tr_wide text, tr_stem text, data_version text, provenance jsonb, source_id text,"
    " onerilen jsonb, skor integer) ON COMMIT DROP"
)
STAGING_COPY: Final = (
    "COPY pg_temp.staging_hadis (anchor, kind, ord, metin, content_hash, attrs, ar_norm,"
    " tr_narrow, tr_wide, tr_stem, data_version, provenance, source_id, onerilen, skor)"
    " FROM STDIN"
)


def _meal_sorgusu(sorgu: str) -> str:
    """Inceleme kuyrugu kurallari meal ile aynidir; yalniz gecici tablo adlari degisir."""
    return sorgu.replace("staging_meal", "staging_hadis").replace("meal_durum", "hadis_durum")


INSERT_UNIT: Final = (
    "INSERT INTO icerik.unit (anchor, kind, role, source_id, ord, metin, attrs, content_hash,"
    " metin_durumu, ar_norm, tr_narrow, tr_wide, tr_stem, data_version, provenance, run_id)"
    " SELECT s.anchor, s.kind, 'govde', s.source_id, s.ord, s.metin, s.attrs, s.content_hash,"
    " 'taslak', s.ar_norm, s.tr_narrow, s.tr_wide, s.tr_stem, s.data_version, s.provenance,"
    " %s::uuid FROM pg_temp.staging_hadis s"
    " WHERE NOT EXISTS (SELECT 1 FROM icerik.unit u WHERE u.anchor = s.anchor)"
    " ORDER BY s.ord"
)
# metin, content_hash, rev, role, metin_durumu, status ve successors SET listesinde yok.
UPDATE_UNIT: Final = (
    "UPDATE icerik.unit u SET ord = s.ord, attrs = s.attrs, ar_norm = s.ar_norm,"
    " tr_narrow = s.tr_narrow, tr_wide = s.tr_wide, tr_stem = s.tr_stem,"
    " data_version = s.data_version, provenance = s.provenance, run_id = %s::uuid,"
    " updated_at = now() FROM pg_temp.staging_hadis s"
    " WHERE u.anchor = s.anchor AND u.source_id = s.source_id AND u.content_hash = s.content_hash"
    " AND u.metin_durumu = 'taslak'"
    " AND (u.ord, u.attrs, u.ar_norm, u.tr_narrow, u.tr_wide, u.tr_stem, u.data_version,"
    " u.provenance) IS DISTINCT FROM (s.ord, s.attrs, s.ar_norm, s.tr_narrow, s.tr_wide,"
    " s.tr_stem, s.data_version, s.provenance)"
)
KORUNAN: Final = (
    "SELECT count(*) FROM icerik.unit u JOIN pg_temp.staging_hadis s ON s.anchor = u.anchor"
    " WHERE u.metin_durumu <> 'taslak'"
)
KONUM_UPSERT: Final = (
    "INSERT INTO icerik.hadith_location AS t (anchor, book_no, book_name, bab_no, bab_name, ord)"
    " VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT (anchor) DO UPDATE SET"
    " book_no = excluded.book_no, book_name = excluded.book_name, bab_no = excluded.bab_no,"
    " bab_name = excluded.bab_name, ord = excluded.ord"
    " WHERE (t.book_no, t.book_name, t.bab_no, t.bab_name, t.ord) IS DISTINCT FROM"
    " (excluded.book_no, excluded.book_name, excluded.bab_no, excluded.bab_name, excluded.ord)"
)
NUMARA_UPSERT: Final = (
    "INSERT INTO icerik.hadith_number_map AS t (collection, system, number, anchor, iliski, ord)"
    " VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT (collection, system, number, anchor)"
    " DO UPDATE SET iliski = excluded.iliski, ord = excluded.ord"
    " WHERE (t.iliski, t.ord) IS DISTINCT FROM (excluded.iliski, excluded.ord)"
)
NUMARA_SAY: Final = (
    "SELECT count(*) FROM icerik.hadith_number_map WHERE collection = %s AND system = ANY (%s)"
)


def _staging_yukle(conn: psycopg.Connection, yuk: HadisYuk) -> None:
    conn.execute("DROP TABLE IF EXISTS pg_temp.staging_hadis")
    conn.execute(STAGING)
    ceviri = yuk.kaynak.ceviri is not None
    with conn.cursor() as imlec, imlec.copy(STAGING_COPY) as kopya:
        for s in yuk.satirlar:
            onerilen: dict[str, object] | None = None
            skor: int | None = None
            if ceviri:
                onerilen = {"metin": s.metin, "content_hash": s.content_hash}
                nedenler = s.attrs.get("eslesme_nedenleri")
                if nedenler:
                    onerilen["uyari"] = nedenler
                skor = 0 if s.attrs.get("eslesme") == "zayif" else 1
            kopya.write_row(
                (
                    s.anchor,
                    s.kind,
                    s.ord,
                    s.metin,
                    s.content_hash,
                    Jsonb(s.attrs),
                    s.ar_norm,
                    s.tr_narrow,
                    s.tr_wide,
                    s.tr_stem,
                    s.data_version,
                    Jsonb(s.provenance),
                    s.source_id,
                    Jsonb(onerilen) if onerilen is not None else None,
                    skor,
                )
            )


def capa_kaliplari(kaynak: kayitlar.HadisKaynagi) -> list[str]:
    """Kaynagin capa ailesi (`LIKE` kaliplari)."""
    onek = "h" if kaynak.ceviri is None else f"ht:{kaynak.ceviri}"
    return [f"{onek}:{koleksiyon}:%" for koleksiyon in kaynak.koleksiyonlar]


def _denetimler(conn: psycopg.Connection, kaynak: kayitlar.HadisKaynagi) -> None:
    baska = _capa_listesi(
        conn,
        "SELECT u.anchor FROM icerik.unit u JOIN pg_temp.staging_hadis s ON s.anchor = u.anchor"
        " WHERE u.source_id <> s.source_id ORDER BY u.anchor",
    )
    if baska:
        raise GirdiHatasi(f"capa baska bir source_id altinda ({len(baska)}): {_capalar(baska)}")
    eksik = _capa_listesi(
        conn,
        "SELECT u.anchor FROM icerik.unit u WHERE u.anchor LIKE ANY (%s) AND NOT EXISTS"
        " (SELECT 1 FROM pg_temp.staging_hadis s WHERE s.anchor = u.anchor) ORDER BY u.anchor",
        (capa_kaliplari(kaynak),),
    )
    if eksik:
        raise QaKaldi(
            f"onceki yuklemedeki capa staged icinde yok ({len(eksik)}): {_capalar(eksik)}"
        )
    bozuk = _capa_listesi(
        conn,
        "SELECT anchor FROM pg_temp.staging_hadis"
        " WHERE content_hash::text <> encode(sha256(convert_to(metin, 'UTF8')), 'hex')"
        " ORDER BY anchor",
    )
    if bozuk:
        raise QaKaldi(f"content_hash metnin SHA-256'si degil ({len(bozuk)}): {_capalar(bozuk)}")
    if kaynak.ceviri is None:  # degismez metin: var olan capada fark kabul edilmez
        fark = _capa_listesi(
            conn,
            "SELECT u.anchor FROM icerik.unit u JOIN pg_temp.staging_hadis s"
            " ON s.anchor = u.anchor WHERE u.content_hash <> s.content_hash"
            " OR convert_to(u.metin, 'UTF8') <> convert_to(s.metin, 'UTF8') ORDER BY u.anchor",
        )
        if fark:
            raise QaKaldi(f"degismez metinde fark ({len(fark)}; K-53 m. 1): {_capalar(fark)}")


def _say(conn: psycopg.Connection, sorgu: str, parametre: Sequence[object] = ()) -> int:
    satir = conn.execute(sorgu, parametre or None).fetchone()
    return int(satir[0]) if satir is not None else 0


def _inceleme(conn: psycopg.Connection) -> dict[str, int]:
    """Ceviri birimlerinin inceleme kuyrugu (meal kurallari; birimlerden ONCE cagrilir)."""
    durum = _meal_sorgusu(pg_meal.DURUM)
    conn.execute("DROP TABLE IF EXISTS pg_temp.hadis_durum")
    conn.execute(durum)
    adaylar = [str(r[0]) for r in conn.execute(_meal_sorgusu(pg_meal.ADAY_KILIT)).fetchall()]
    for capa in adaylar:
        conn.execute(pg_meal.KILIT_AL, (pg_meal.KILIT_ONEKI + capa,))
    if adaylar:
        conn.execute("DROP TABLE pg_temp.hadis_durum")
        conn.execute(durum)
    sayilar = {
        "korunan_duzeltilmis": _say(conn, _meal_sorgusu(pg_meal.SAY_KORUNAN_DUZELTILMIS)),
        "bekleyen_kaynak_farki": _say(conn, _meal_sorgusu(pg_meal.SAY_BEKLEYEN)),
        "review_kaynak_farki": _say(conn, _meal_sorgusu(pg_meal.SAY_KAYNAK_FARKI)),
    }
    sayilar["review_eklenen"] = conn.execute(_meal_sorgusu(pg_meal.INSERT_REVIEW)).rowcount
    return sayilar


def yukle(conn: psycopg.Connection, ctx: RunContext, h: Hazirlik) -> dict[str, int]:
    """Birimler, inceleme, konum ve numara; cagiran `conn.transaction()` icindedir."""
    yuk = h.hadis
    assert yuk is not None
    ceviri = yuk.kaynak.ceviri is not None
    if ceviri:  # K-53 madde 1: SQL'den once
        for slug in sorted(yuk.kaynak.birim_kaynaklari):
            metinli_inceleme_denetle(h.kaynaklar[slug])
    _staging_yukle(conn, yuk)
    _denetimler(conn, yuk.kaynak)
    sayilar = {"staging": len(yuk.satirlar), "korunan": _say(conn, KORUNAN)}
    if ceviri:
        sayilar.update(_inceleme(conn))
    sayilar["eklenen"] = conn.execute(INSERT_UNIT, (ctx.run_id,)).rowcount
    sayilar["guncellenen"] = conn.execute(UPDATE_UNIT, (ctx.run_id,)).rowcount
    sayilar["degismeyen"] = len(yuk.satirlar) - sayilar["eklenen"] - sayilar["guncellenen"]
    if yuk.kaynak.konumlu:
        with conn.cursor() as imlec:
            imlec.executemany(KONUM_UPSERT, yuk.konum)
            sayilar["konum_yazilan"] = max(imlec.rowcount, 0)
    if yuk.kaynak.numarali:
        with conn.cursor() as imlec:
            imlec.executemany(NUMARA_UPSERT, yuk.numara)
            sayilar["numara_yazilan"] = max(imlec.rowcount, 0)
        eski = 0
        for koleksiyon in yuk.kaynak.koleksiyonlar:
            sistemler = sorted({sistem for c, sistem, *_ in yuk.numara if c == koleksiyon})
            yazilan = sum(1 for c, *_ in yuk.numara if c == koleksiyon)
            eski += _say(conn, NUMARA_SAY, (koleksiyon, sistemler)) - yazilan
        sayilar["eski_numara_satiri"] = eski
        if eski:
            ctx.uyar(f"{eski} numara satiri staged'de yok (hat satir silmez)")
    if sayilar.get("bekleyen_kaynak_farki"):
        ctx.uyar(
            f"{sayilar['bekleyen_kaynak_farki']} birimde acik inceleme var: yeni surum bekliyor"
        )
    return sayilar
