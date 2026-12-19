"""Tecrid -> Buhari esleme adimi (A19.8; K-53 madde 4): `mutalaa enrich hadith-map`.

Komut: `enrich hadith-map --from tecrid --to buhari [--dry-run] [--force]`.

Girdiler (hepsi staged, salt okunur; ozetleri manifeste yazilir):
* `tecrid-ar` anchor calismasi: `units.jsonl` (`ar_norm`, `attrs.buhari` = Diyanet 2019 Buhari
  numarasi) ve `numara.jsonl` (`tecrid|risale-2009` baglari: Shamela numarasi -> Tecrid capasi);
* `tecrid-shamela` ingest calismasi: `tanik.jsonl` (Shamela hadis numarasi ve Buhari gostergesi);
* `hadis-ahmedbaset` anchor calismasi: Buhari birimleri (`ar_norm`) ve `numara.jsonl`
  (basili Buhari numarasi -> `h:buhari:N`).

Cikti: `staged/xref-hadis-esleme/{run_id}/xref_hadith_map.jsonl` (`xref` aday satirlari: tur
`atif`, `origin = 'hat'`, `status = 'aday'`; ayrinti `enrich/hadith_map.py`) ve olcum raporu
`data/reports/a19-hadis-esleme-olcum.json` (metin yok). `xref-hadis-esleme` bir icerik kaynagi
degil, bu uretimin staged adidir (`xref-atif-iktibas` deseni). Yukleme bu turda yoktur.
Idempotent: ayni girdiler ayni baytlari verir; `--force` yoksa parmak izi ayniysa atlanir.
"""

import sys
import time
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.enrich import hadith_map
from mutalaa_pipeline.enrich.hadith_map import (
    BuhariHadis,
    BuhariKitabi,
    EslemeSonucu,
    TecridHadis,
)
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.logs import json_baytlari
from mutalaa_pipeline.runctx import RAPOR_KLASORU, RunContext
from mutalaa_pipeline.zincir import (
    ANCHOR_ADIMI,
    INGEST_ADIMI,
    dosya_oku,
    girdi_olarak,
    girdileri_ayni,
    saglam_olmali,
    son_calisma,
)

KAYNAK: Final = hadith_map.KAYNAK
ADIM: Final = "enrich"
OLCUM_RAPORU: Final = "a19-hadis-esleme-olcum.json"
KAYNAK_AR: Final = kayitlar.TECRID_AR
KAYNAK_SHAMELA: Final = "tecrid-shamela"
KAYNAK_TABAN: Final = kayitlar.HADIS_AHMEDBASET
SHAMELA_SISTEMI: Final = "risale-2009"
BUHARI_KOLEKSIYONU: Final = "buhari"
TECRID_KOLEKSIYONU: Final = "tecrid"
DESTEKLENEN: Final = ("tecrid", "buhari")


@dataclass(frozen=True)
class Girdiler:
    tecrid: list[TecridHadis]
    buhari: BuhariKitabi


def _sayi_listesi(deger: object, etiket: str) -> tuple[int, ...]:
    if deger is None:
        return ()
    if not isinstance(deger, list) or any(type(x) is not int or x < 0 for x in deger):
        raise GirdiHatasi(f"{etiket}: Buhari numarasi listesi gecersiz")
    return tuple(deger)


def girdileri_oku(
    ar_units: list[tuple[str, tuple[str, ...], tuple[int, ...], str]],
    ar_numara: Mapping[str, list[str]],
    tanik: list[tuple[int, int | None, tuple[int, ...]]],
    buhari_birimleri: list[tuple[str, tuple[str, ...], str]],
    buhari_numara: Mapping[int, list[str]],
) -> Girdiler:
    """Okunmus satirlardan `TecridHadis` ve `BuhariKitabi`; `ar_numara`: Shamela no -> capalar."""
    shamela: dict[int, list[int]] = {}
    for no, ek, gosterge in tanik:
        for anahtar in (no, ek):
            if anahtar is None:
                continue
            for capa in ar_numara.get(str(anahtar), ()):
                parca = capa.split(":")
                if len(parca) == 3 and parca[2].isascii() and parca[2].isdigit():
                    mevcut = shamela.setdefault(int(parca[2]), [])
                    mevcut.extend(b for b in gosterge if b not in mevcut)
    tecrid = []
    for capa, kelimeler, diyanet, ozet in ar_units:
        parca = capa.split(":")
        n = int(parca[2])
        tecrid.append(TecridHadis(n, kelimeler, diyanet, tuple(shamela.get(n, ())), ozet))
    kitap = BuhariKitabi(
        [BuhariHadis(capa, kelimeler, ozet) for capa, kelimeler, ozet in buhari_birimleri],
        buhari_numara,
    )
    return Girdiler(tecrid, kitap)


def veri_surumu(girdiler: list[lineage.Girdi]) -> str:
    """`data_version`: yontem surumu ve girdi ozetleri (yalniz girdi degisince degisir)."""
    parca = "-".join(g.sha256[:8] for g in girdiler)
    return f"{KAYNAK}@{hadith_map.YONTEM_SURUMU}/{parca}"


@dataclass(frozen=True)
class EslemeCikisi:
    run_id: str
    atlandi: bool
    satir: int
    eslesmeyen: int
    klasor: Path | None
    onceki_run_id: str | None = None


def run_enrich_hadith_map(ctx: RunContext, kaynak: str, hedef: str) -> EslemeCikisi:
    """Kaynak kayitlari, girdiler, esleme, dosya ve manifest (en son)."""
    if (kaynak, hedef) != DESTEKLENEN:
        raise GirdiHatasi("enrich hadith-map yalniz --from tecrid --to buhari icindir")
    ctx.require_sources((KAYNAK_AR, KAYNAK_SHAMELA, KAYNAK_TABAN))
    ctx.gunluk.yaz("INFO", "enrich_hadith_map_basla", source_id=KAYNAK)
    ar = son_calisma(ctx, KAYNAK_AR, ANCHOR_ADIMI, ipucu="once: anchor --source tecrid-ar")
    shamela = son_calisma(
        ctx, KAYNAK_SHAMELA, INGEST_ADIMI, ipucu="once: ingest hadis --source tecrid-shamela"
    )
    taban = son_calisma(
        ctx, KAYNAK_TABAN, ANCHOR_ADIMI, ipucu="once: anchor --source hadis-ahmedbaset"
    )
    for calisma in (ar, shamela, taban):
        saglam_olmali(ctx, calisma)
    girdiler = [
        girdi_olarak(ar),
        girdi_olarak(ar, "numara.jsonl"),
        girdi_olarak(shamela, "tanik.jsonl"),
        girdi_olarak(taban),
        girdi_olarak(taban, "numara.jsonl"),
    ]
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(KAYNAK), ctx.adim)
    if girdileri_ayni(onceki[2] if onceki else None, girdiler) and lineage.atlanabilir(
        onceki=onceki[2] if onceki else None,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.gunluk.yaz("INFO", "enrich_hadith_map_atlandi", source_id=KAYNAK)
        ctx.sayi("atlandi", 1)
        return EslemeCikisi(ctx.run_id, True, 0, 0, None, onceki[0] if onceki else None)

    t0 = time.perf_counter()
    etiket_ar = f"{KAYNAK_AR} units.jsonl"
    ar_units = []
    for s in dosya_oku(ar, "units.jsonl", etiket_ar):
        capa = s.metin("anchor")
        if not capa.startswith("h:tecrid:"):
            continue
        attrs = s.nesne("attrs")
        ar_units.append(
            (
                capa,
                tuple(s.metin("ar_norm").split()),
                _sayi_listesi(attrs.get("buhari"), f"{etiket_ar} satir {s.no}"),
                s.metin("content_hash"),
            )
        )
    ar_numara: dict[str, list[str]] = {}
    for s in dosya_oku(ar, "numara.jsonl", f"{KAYNAK_AR} numara.jsonl"):
        if s.metin("collection") == TECRID_KOLEKSIYONU and s.metin("system") == SHAMELA_SISTEMI:
            ar_numara.setdefault(s.metin("number"), []).append(s.metin("anchor"))
    tanik = []
    for s in dosya_oku(shamela, "tanik.jsonl", f"{KAYNAK_SHAMELA} tanik.jsonl"):
        ek = s.veri.get("ek_no")
        tanik.append(
            (
                s.sayi("no"),
                ek if type(ek) is int else None,
                _sayi_listesi(s.veri.get("buhari"), f"{KAYNAK_SHAMELA} satir {s.no}"),
            )
        )
    buhari_birimleri = []
    for s in dosya_oku(taban, "units.jsonl", f"{KAYNAK_TABAN} units.jsonl"):
        capa = s.metin("anchor")
        if capa.startswith("h:buhari:"):
            buhari_birimleri.append(
                (capa, tuple(s.metin("ar_norm").split()), s.metin("content_hash"))
            )
    buhari_numara: dict[int, list[str]] = {}
    for s in dosya_oku(taban, "numara.jsonl", f"{KAYNAK_TABAN} numara.jsonl"):
        numara = s.metin("number")
        if s.metin("collection") == BUHARI_KOLEKSIYONU and numara.isascii() and numara.isdigit():
            buhari_numara.setdefault(int(numara), []).append(s.metin("anchor"))
    if not ar_units or not buhari_birimleri:
        raise GirdiHatasi("Tecrid ya da Buhari birimi yok")
    veri = girdileri_oku(ar_units, ar_numara, tanik, buhari_birimleri, buhari_numara)
    sonuc: EslemeSonucu = hadith_map.esle(veri.tecrid, veri.buhari)
    surum = veri_surumu(girdiler)
    tecrid_harita = {t.n: t for t in veri.tecrid}
    satirlar = [hadith_map.xref_satiri(a, veri.buhari, tecrid_harita, surum) for a in sonuc.adaylar]
    rapor = hadith_map.olcum_raporu(veri.tecrid, veri.buhari, sonuc)
    sure = time.perf_counter() - t0
    ctx.sayi("tecrid_hadis", len(veri.tecrid))
    ctx.sayi("xref", len(satirlar))
    ctx.sayi("eslesmeyen", len(sonuc.eslesmeyen))
    if not satirlar:
        raise GirdiHatasi("hic aday uretilmedi (bos xref_hadith_map.jsonl yazilmaz)")
    if ctx.dry_run:
        ctx.gunluk.yaz("INFO", "enrich_hadith_map_dry_run", source_id=KAYNAK)
        return EslemeCikisi(ctx.run_id, False, len(satirlar), len(sonuc.eslesmeyen), None)

    cikti = hadith_map.xrefleri_yaz(ctx, KAYNAK, hadith_map.DOSYA, satirlar)
    klasor = ctx.staged_dizin(KAYNAK)
    ctx.manifest_yaz(
        klasor,
        girdiler=girdiler,
        ciktilar=[cikti],
        parmak=parmak,
        ayrintilar={
            "kaynak": KAYNAK,
            "yontem": hadith_map.YONTEM,
            "yontem_surumu": hadith_map.YONTEM_SURUMU,
            "data_version": surum,
            "tecrid_ar_run": ar.run_id,
            "tecrid_shamela_run": shamela.run_id,
            "taban_run": taban.run_id,
            "sayilar": {
                "tecrid_hadis": len(veri.tecrid),
                "satir": len(satirlar),
                "eslesmeyen": len(sonuc.eslesmeyen),
            },
        },
    )
    rapor["run_id"] = ctx.run_id
    rapor["sure_sn"] = round(sure, 1)
    klasor_rapor = ctx.veri_kok / RAPOR_KLASORU
    klasor_rapor.mkdir(parents=True, exist_ok=True)
    hedef_rapor = klasor_rapor / OLCUM_RAPORU
    gecici = klasor_rapor / (OLCUM_RAPORU + ".tmp")
    gecici.write_bytes(json_baytlari(rapor))
    lineage.atomik_degistir(gecici, hedef_rapor)
    ctx.gunluk.yaz("INFO", "enrich_hadith_map_bitti", source_id=KAYNAK)
    return EslemeCikisi(ctx.run_id, False, len(satirlar), len(sonuc.eslesmeyen), klasor)


def komut_enrich_hadith_map(
    *,
    kaynak: str,
    hedef: str,
    dry_run: bool,
    force: bool,
    config: Path | None,
    kok: Path | None,
) -> int:
    """`enrich hadith-map` komutu; cikis kodunu dondurur (0 ya da 2)."""

    def govde(ctx: RunContext) -> int:
        sonuc = run_enrich_hadith_map(ctx, kaynak, hedef)
        if sonuc.atlandi:
            ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
        elif ctx.dry_run:
            ozet = f"{sonuc.satir} aday (dry-run, hicbir sey yazilmadi)"
        else:
            ozet = f"{sonuc.satir} aday, run {sonuc.run_id}"
        sys.stdout.write(
            f"enrich hadith-map {kaynak}->{hedef}: {ozet}; eslesmeyen {sonuc.eslesmeyen}\n"
        )
        return cikis.BASARILI

    return komutu_yurut(
        komut="enrich hadith-map",
        adim=ADIM,
        kaynaklar=[KAYNAK_AR, KAYNAK_SHAMELA, KAYNAK_TABAN],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"from": kaynak, "to": hedef},
    )
