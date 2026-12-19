"""`export pg --source xref-hadis-esleme|xref-hadis-atif`: hadis `xref` adaylari (A19.8; K-53).

`--source` adlari staged klasorleri (`staged/xref-hadis-esleme/{run_id}/`,
`staged/xref-hadis-atif/{run_id}/`, adim `enrich`) ve advisory kilit adlaridir; icerik kaynagi
degildir (`xref-atif-iktibas` deseni). Bu yukleme `source` satiri yazmaz. Sablon
`export/pg_risale_atif.py`'dir (yalniz `xref`, `review` yok); akis: dosya onkosullari (kaynak
kayitlari G-KAY, son `enrich` calismasi ve ciktilari, QA raporu: G-KAY, G-BUT, G-CAP, satirlarin
kati okunmasi) -> tek veritabani islemi (advisory kilit, staging + COPY).

* `xref-hadis-esleme`: Tecrid hadisinden Buhari hadisine `muhtasar-asli` eslemesi (K-53 madde 4;
  `enrich hadith-map`). Satirlar `h:tecrid:N` -> `h:buhari:M`, `src_span` ve `dst_span` bostur.
* `xref-hadis-atif`: metin birimlerindeki hadis atiflari (`enrich hadith-refs`). `src_span` atifin
  birim metnindeki `[bas, son)` kod noktasi araligidir; `dst_anchor` hadis capasidir. Kitap ve
  cilt duzeyinde cozulen atifta `evidence.unresolved = true`, `evidence.cozum = 'kitap'|'cilt'`.

PUAN VE GUVEN BINDE TAM SAYIDIR. Staged JSON ondalik sayi tasimaz (`staged.satirlari_oku` kati
okur), bu yuzden `score_binde` ve `confidence_binde` 0..1000 tam sayidir ve veritabaninda
`xref.score = score_binde / 1000`, `xref.confidence = confidence_binde / 1000` (`real`, 0..1)
olur; `evidence` ayni nedenle `guven_binde` ve `kapsama` (binde) tasir, ondalik alan tasimaz.
Ornek: 0,95 guven `950`, 0,8 `800`, 0,7 `700` olarak yazilir. K-53 madde 4 esikleri (0,95 / 0,8 /
en cok 0,7) bu olcekte 950 / 800 / 700'dur.

YAZMA KURALLARI (Baglanti modeli §4 madde 3; K-27; K-47; Icerik hatti kurallari)

* Upsert `ON CONFLICT ON CONSTRAINT xref_natural_key` (`type, src_anchor, src_span, dst_anchor,
  dst_span`; NULLS NOT DISTINCT). Yeni satir `type = 'atif'`, `origin = 'hat'`, `status =
  'aday'` girer; ADAY DISINDA SATIR YAZILMAZ.
* Var olan satirda YALNIZ `origin = 'hat' AND status = 'aday'` ise YALNIZ turetilmis sutunlar
  (`score`, `confidence`, `evidence`, `data_version`) guncellenir ve yalniz degeri farkliysa:
  ikinci kosu 0 degisiklik. `onayli`, `red` ve `origin <> 'hat'` satira HIC yazilmaz (sayilir).
* Onkosul (K-47): `src_anchor` ve `dst_anchor` birimleri `icerik.unit`te olmali, `evidence.src_hash`
  ve `evidence.dst_hash` birimlerin guncel `content_hash` ilk 16 haneyle uyusmali, atifta `src_span`
  kaynak birim metnine (kod noktasi) sigmali. Biri tutmazsa islem geri alinir (cikis 1).
* Silme YOK: staged'de artik bulunmayan `hat` + `aday` satir yalniz sayilir
  (`onceki_aday_artik`).
* `xref_gate` satiri ve yeni `xref_type` degeri yazilmaz (kapi kaydi ve alt tur ayri karardir).
* `review` kaydi acilmaz (Risale atif dizini deseni); adaylar `xref_queue` indeksiyle okunur.
* `--dry-run` baglanir, her seyi yapar ve geri alir; hicbir sey yazilmaz.

Iletiler ve rapor yalniz sayi ve capa tasir; metin yazilmaz. Sayaclar: `xref_staging`,
`xref_eklenen`, `xref_guncellenen`, `xref_ayni_kalan`, `xref_korunan_onayli`, `xref_korunan_red`,
`xref_korunan_editor`, `onceki_aday_artik`, `xref_cozulmemis`.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Final

import psycopg
from psycopg.types.json import Jsonb
from psycopg.types.range import Range

from mutalaa_pipeline import lineage
from mutalaa_pipeline.adimlar.enrich_hadith_refs import DOSYA as ATIF_DOSYASI
from mutalaa_pipeline.enrich.hadith_map import DOSYA as ESLEME_DOSYASI
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.export.pg import Hazirlik, _capa_listesi, _capalar, _qa_denetle
from mutalaa_pipeline.export.pg_yapi import _dosya_oku
from mutalaa_pipeline.qa.checks.xref_hadis import (
    ATIF,
    ESLEME,
    GEREKLI_KAYITLAR,
    KAPI_ISLEVLERI,
    HadisXrefGirdisi,
)
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.staged import Satir, satirlari_oku

ENRICH_ADIMI: Final = "enrich"
DOSYALAR: Final = {ESLEME: ESLEME_DOSYASI, ATIF: ATIF_DOSYASI}
BINDE: Final = 1000
CONSTRAINT: Final = "xref_natural_key"
ESLEME_YONTEMI: Final = "muhtasar-asli"
ATIF_YONTEMI: Final = "hadis-atif-gramer"


@dataclass(frozen=True)
class HadisXref:
    """Dogrulanmis `xref` aday satiri (binde puanlarla); metin tasimaz."""

    src_anchor: str
    src_span: tuple[int, int] | None
    dst_anchor: str
    score_binde: int
    confidence_binde: int
    evidence: dict[str, object]
    data_version: str


@dataclass
class HadisXrefHazirlik(Hazirlik):
    """`Hazirlik` + dogrulanmis hadis xref satirlari ve (atifta) taranan kaynak."""

    hadis_xref: list[HadisXref] = field(default_factory=list)
    hedef: str | None = None


# --- satirlari okuma -----------------------------------------------------------------------


def _aralik(deger: object) -> tuple[int, int] | None:
    if isinstance(deger, list) and len(deger) == 2:
        return int(str(deger[0])), int(str(deger[1]))
    return None


def satirlari_coz(satirlar: Sequence[Satir]) -> list[HadisXref]:
    """Kapilardan gecmis satirlari tipli nesnelere cevirir (alanlar G-BUT ile dogrulanmistir)."""
    sonuc: list[HadisXref] = []
    for s in satirlar:
        v = s.veri
        kanit = v["evidence"]
        assert isinstance(kanit, dict)
        sonuc.append(
            HadisXref(
                src_anchor=str(v["src_anchor"]),
                src_span=_aralik(v["src_span"]),
                dst_anchor=str(v["dst_anchor"]),
                score_binde=int(str(v["score_binde"])),
                confidence_binde=int(str(v["confidence_binde"])),
                evidence=dict(kanit),
                data_version=str(v["data_version"]),
            )
        )
    return sonuc


def _kapi_denetle(girdi: HadisXrefGirdisi) -> None:
    """Dosya duzeyi kati denetim (QA raporu zaten gecti; ikinci savunma). Iletide metin yok."""
    for kapi, islev in KAPI_ISLEVLERI.items():
        sonuc = islev(girdi)
        if sonuc.bulgular:
            raise GirdiHatasi(f"{girdi.kaynak}: {kapi} dosya denetimi kaldi: {sonuc.bulgular[0]}")


# --- hazirlik ------------------------------------------------------------------------------


def hazirla(
    ctx: RunContext, source_id: str, run: str | None, ek_kaynaklar: Sequence[str]
) -> Hazirlik:
    """Veritabanina dokunmadan tum dosya onkosullarini denetler."""
    if source_id not in DOSYALAR:
        raise GirdiHatasi(f"{source_id}: hadis xref yuklemesi icin tanimli degil")
    dosya = DOSYALAR[source_id]
    kayitlar = ctx.require_sources((*GEREKLI_KAYITLAR, *ek_kaynaklar))
    klasor_ust = ctx.staged_kaynak_dizini(source_id)
    if run is not None:
        if lineage.RUN_ID_DESENI.fullmatch(run) is None:
            raise GirdiHatasi("--run bir UUID degil")
        secilen = next((k for k in lineage.calismalar(klasor_ust) if k[0] == run), None)
        if secilen is None or secilen[2].get("adim") != ENRICH_ADIMI:
            raise GirdiHatasi("--run icin manifestli enrich calistirmasi yok")
    else:
        secilen = lineage.son_basarili(klasor_ust, ENRICH_ADIMI)
        if secilen is None:
            raise GirdiHatasi(
                "manifestli enrich calistirmasi yok"
                f" (once enrich {'hadith-map' if source_id == ESLEME else 'hadith-refs'})"
            )
    enrich_run_id, klasor, manifest = secilen
    if not lineage.ciktilar_saglam(ctx.veri_kok, manifest):
        raise GirdiHatasi("enrich calistirmasinin ciktilari saglam degil")
    veri, sha = _dosya_oku(klasor, manifest, dosya)
    qa_rapor_id = _qa_denetle(ctx, source_id, enrich_run_id, sha)  # uc kapi; kalirsa yukleme yok
    ayrintilar = manifest.get("ayrintilar")
    surum = ayrintilar.get("data_version") if isinstance(ayrintilar, dict) else None
    hedef = ayrintilar.get("hedef") if isinstance(ayrintilar, dict) else None
    if not isinstance(surum, str):
        raise GirdiHatasi("enrich manifestinde data_version yok")
    if source_id == ATIF:
        if not isinstance(hedef, str):
            raise GirdiHatasi("enrich manifestinde hedef yok")
        ctx.require_sources(hedef)
    satirlar = satirlari_oku(veri, dosya)
    sayilar = ayrintilar.get("sayilar") if isinstance(ayrintilar, dict) else None
    manifest_satir = sayilar.get("satir") if isinstance(sayilar, dict) else None
    girdi = HadisXrefGirdisi(
        kaynak=source_id,
        kayitlar=kayitlar,
        satirlar=satirlar,
        manifest_satir=manifest_satir if isinstance(manifest_satir, int) else None,
        data_version=surum,
    )
    _kapi_denetle(girdi)
    yol = lineage.goreli_yol(ctx.veri_kok, klasor / dosya)
    return HadisXrefHazirlik(
        source_id=source_id,
        kaynak_idleri=(),
        anchor_run_id=enrich_run_id,
        units_yol=yol,
        units_sha256=sha,
        satirlar=[],
        zincir=[],
        ingest={},
        ham={},
        qa_rapor_id=qa_rapor_id,
        kaynaklar=dict(kayitlar),
        bildirimler={},
        parmak=ctx.parmak_izi([lineage.Girdi(yol, sha, enrich_run_id)]),
        hadis_xref=satirlari_coz(satirlar),
        hedef=hedef if isinstance(hedef, str) else None,
    )


# --- veritabani ----------------------------------------------------------------------------

STAGING: Final = (
    "CREATE TEMP TABLE staging_xref (sira integer, type icerik.xref_type,"
    ' src_anchor text COLLATE "C", src_span int4range, dst_anchor text COLLATE "C",'
    " dst_span int4range, score real, confidence real, evidence jsonb, data_version text)"
    " ON COMMIT DROP"
)
STAGING_COPY: Final = (
    "COPY pg_temp.staging_xref (sira, type, src_anchor, src_span, dst_anchor, dst_span, score,"
    " confidence, evidence, data_version) FROM STDIN"
)
STAGING_ANALIZ: Final = "ANALYZE pg_temp.staging_xref"
# Dogal anahtar eslesmesi (NULL'lar eslesir: xref_natural_key NULLS NOT DISTINCT).
ESLES: Final = (
    "x.type = s.type AND x.src_anchor = s.src_anchor AND x.src_span IS NOT DISTINCT FROM s.src_span"
    " AND x.dst_anchor = s.dst_anchor AND x.dst_span IS NOT DISTINCT FROM s.dst_span"
)
TUREV: Final = "(x.score, x.confidence, x.evidence, x.data_version)"
TUREV_S: Final = "(s.score, s.confidence, s.evidence, s.data_version)"
# K-47: iki ucta da birim olmali; staged ozetleri guncel content_hash ile tutmali.
EKSIK_SRC: Final = (
    "SELECT DISTINCT s.src_anchor FROM pg_temp.staging_xref s WHERE NOT EXISTS"
    " (SELECT 1 FROM icerik.unit u WHERE u.anchor = s.src_anchor) ORDER BY s.src_anchor"
)
EKSIK_DST: Final = (
    "SELECT DISTINCT s.dst_anchor FROM pg_temp.staging_xref s WHERE NOT EXISTS"
    " (SELECT 1 FROM icerik.unit u WHERE u.anchor = s.dst_anchor) ORDER BY s.dst_anchor"
)
OZET_SRC: Final = (
    "SELECT DISTINCT s.src_anchor FROM pg_temp.staging_xref s JOIN icerik.unit u ON"
    " u.anchor = s.src_anchor WHERE s.evidence ->> 'src_hash' <> left(u.content_hash, 16)"
    " ORDER BY s.src_anchor"
)
OZET_DST: Final = (
    "SELECT DISTINCT s.dst_anchor FROM pg_temp.staging_xref s JOIN icerik.unit u ON"
    " u.anchor = s.dst_anchor WHERE s.evidence ->> 'dst_hash' <> left(u.content_hash, 16)"
    " ORDER BY s.dst_anchor"
)
# src_span kaynak birim metnine sigmali (kod noktasi: char_length).
SPAN_TASAN: Final = (
    "SELECT s.src_anchor FROM pg_temp.staging_xref s JOIN icerik.unit u ON u.anchor = s.src_anchor"
    " WHERE s.src_span IS NOT NULL AND upper(s.src_span) > char_length(u.metin)"
    " ORDER BY s.sira"
)
# Yazimdan ONCE sayaclar: yeni, guncellenecek, ayni, korunan onayli, red, editor aday.
SAYAC: Final = (
    "SELECT count(*) FILTER (WHERE x.id IS NULL),"
    " count(*) FILTER (WHERE x.origin = 'hat' AND x.status = 'aday'"
    f" AND {TUREV} IS DISTINCT FROM {TUREV_S}),"
    " count(*) FILTER (WHERE x.origin = 'hat' AND x.status = 'aday'"
    f" AND {TUREV} IS NOT DISTINCT FROM {TUREV_S}),"
    " count(*) FILTER (WHERE x.status = 'onayli'),"
    " count(*) FILTER (WHERE x.status = 'red'),"
    " count(*) FILTER (WHERE x.status = 'aday' AND x.origin <> 'hat')"
    f" FROM pg_temp.staging_xref s LEFT JOIN icerik.xref x ON {ESLES}"
)
# Staged'de artik bulunmayan onceki `hat` + `aday` satirlar; kapsam bu uretimin satirlaridir.
ARTIK_ESLEME: Final = (
    "SELECT count(*) FROM icerik.xref x WHERE x.type = 'atif' AND x.origin = 'hat'"
    " AND x.status = 'aday' AND x.evidence ->> 'iliski' = '" + ESLEME_YONTEMI + "'"
    " AND NOT EXISTS (SELECT 1 FROM pg_temp.staging_xref s WHERE " + ESLES + ")"
)
ARTIK_ATIF: Final = (
    "SELECT count(*) FROM icerik.xref x WHERE x.type = 'atif' AND x.origin = 'hat'"
    " AND x.status = 'aday' AND x.evidence ->> 'yontem' = '" + ATIF_YONTEMI + "'"
    " AND EXISTS (SELECT 1 FROM icerik.unit u WHERE u.anchor = x.src_anchor"
    " AND u.source_id = %s)"
    " AND NOT EXISTS (SELECT 1 FROM pg_temp.staging_xref s WHERE " + ESLES + ")"
)
# Yalniz yeni satir ekler; var olan satirda yalniz `hat` + `aday` ve yalniz turetilmis sutunlar.
UPSERT: Final = (
    "INSERT INTO icerik.xref AS x (src_anchor, src_span, dst_anchor, dst_span, type, score,"
    " confidence, evidence, origin, status, data_version)"
    " SELECT s.src_anchor, s.src_span, s.dst_anchor, s.dst_span, s.type, s.score, s.confidence,"
    " s.evidence, 'hat', 'aday', s.data_version FROM pg_temp.staging_xref s ORDER BY s.sira"
    f" ON CONFLICT ON CONSTRAINT {CONSTRAINT} DO UPDATE SET score = EXCLUDED.score,"
    " confidence = EXCLUDED.confidence, evidence = EXCLUDED.evidence,"
    " data_version = EXCLUDED.data_version"
    " WHERE x.origin = 'hat' AND x.status = 'aday'"
    " AND (x.score, x.confidence, x.evidence, x.data_version) IS DISTINCT FROM"
    " (EXCLUDED.score, EXCLUDED.confidence, EXCLUDED.evidence, EXCLUDED.data_version)"
)


def _aralik_degeri(aralik: tuple[int, int] | None) -> Range[int] | None:
    return None if aralik is None else Range(aralik[0], aralik[1], "[)")


def _staging_yukle(conn: psycopg.Connection, satirlar: Sequence[HadisXref]) -> None:
    conn.execute("DROP TABLE IF EXISTS pg_temp.staging_xref")
    conn.execute(STAGING)
    with conn.cursor() as imlec, imlec.copy(STAGING_COPY) as kopya:
        for sira, s in enumerate(satirlar, start=1):
            kopya.write_row(
                (
                    sira,
                    "atif",
                    s.src_anchor,
                    _aralik_degeri(s.src_span),
                    s.dst_anchor,
                    None,
                    s.score_binde / BINDE,
                    s.confidence_binde / BINDE,
                    Jsonb(s.evidence),
                    s.data_version,
                )
            )
    conn.execute(STAGING_ANALIZ)


def _say(conn: psycopg.Connection, sorgu: str, parametre: Sequence[object] = ()) -> int:
    satir = conn.execute(sorgu, parametre).fetchone()
    return int(satir[0]) if satir is not None else 0


def _eksikse_dur(conn: psycopg.Connection, sorgu: str, ileti: str, ipucu: str) -> None:
    capalar = _capa_listesi(conn, sorgu)
    if capalar:
        raise QaKaldi(f"{ileti} ({len(capalar)}): {_capalar(capalar)} ({ipucu})")


def yukle(conn: psycopg.Connection, ctx: RunContext, h: Hazirlik) -> dict[str, int]:
    """Hadis `xref` adaylarini ekler/gunceller; cagiran `conn.transaction()` icindedir.

    Onkosul eksiginde `QaKaldi` (cikis 1, islem geri alinir). Sayaclar modul belgesindedir.
    """
    if not isinstance(h, HadisXrefHazirlik):
        raise TypeError("hadis xref yuklemesi HadisXrefHazirlik ister")
    satirlar = h.hadis_xref
    if not satirlar:
        raise GirdiHatasi("hadis xref hazirligi yok")
    esleme = h.source_id == ESLEME
    _staging_yukle(conn, satirlar)
    _eksikse_dur(
        conn, EKSIK_SRC, "xref kaynak ucu unit'te yok", "once export pg --source tecrid-ar"
    )
    _eksikse_dur(
        conn,
        EKSIK_DST,
        "xref hedef hadisi unit'te yok",
        "once export pg --source hadis-ahmedbaset",
    )
    _eksikse_dur(conn, SPAN_TASAN, "xref src_span birim metnine sigmiyor", "enrich yeniden")
    yeniden = f"enrich {'hadith-map' if esleme else 'hadith-refs'} yeniden calismali"
    _eksikse_dur(conn, OZET_SRC, "xref kaynak birimi staged'den sonra degismis", yeniden)
    _eksikse_dur(conn, OZET_DST, "xref hedef birimi staged'den sonra degismis", yeniden)
    sonuc = conn.execute(SAYAC).fetchone()  # toplama sorgusu her zaman bir satir doner
    eklenecek, guncellenecek, ayni, onayli, red, editor = (
        [int(x) for x in sonuc] if sonuc is not None else [0] * 6
    )
    artik = _say(conn, ARTIK_ESLEME) if esleme else _say(conn, ARTIK_ATIF, (h.hedef,))
    yazilan = conn.execute(UPSERT).rowcount
    if yazilan != eklenecek + guncellenecek:
        raise QaKaldi(
            f"xref yazimi beklenenden farkli ({yazilan} satir, beklenen"
            f" {eklenecek + guncellenecek})"
        )
    if artik:
        ctx.uyar(f"{artik} onceki aday staged'de yok: silinmedi (bu yukleme silme yapmaz)")
    if onayli or red or editor:
        ctx.uyar(f"{onayli + red + editor} xref onayli/red/editor kararli: dokunulmadi")
    return {
        "xref_staging": len(satirlar),
        "xref_eklenen": eklenecek,
        "xref_guncellenen": guncellenecek,
        "xref_ayni_kalan": ayni,
        "xref_korunan_onayli": onayli,
        "xref_korunan_red": red,
        "xref_korunan_editor": editor,
        "onceki_aday_artik": artik,
        "xref_cozulmemis": sum(1 for s in satirlar if s.evidence.get("unresolved") is True),
    }


__all__ = ["HadisXref", "HadisXrefHazirlik", "hazirla", "satirlari_coz", "yukle"]
