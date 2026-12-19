"""Hadis atif aday adimi (A19.8; K-53): `mutalaa enrich hadith-refs --target <kaynak>`.

`--target`: taranacak metin kaynagi (staged `anchor` calismasi; ornegin `elmalili-meal`,
`risale-rnk-metin`). Birim metni salt okunur taranir, hicbir yere yazilmaz.

Girdiler (hepsi staged): hedef kaynagin `units.jsonl`'i; `hadis-ahmedbaset` anchor calismasinin
`units.jsonl` (yalniz `content_hash`), `konum.jsonl` (kitap ve bab) ve `numara.jsonl` (basili
numara); `tecrid-ar` anchor calismasi (cilt). Tablolar: `shared/data/hadis-koleksiyonlari.json`
(sayi yorumu, takma adlar) ve `shared/data/hadis-kitap-adlari.json` (kitap adlari).

Bab atfinin cozulup cozulmeyecegi Kapi 3 esigiyle belirlenir (`ingest/hadis_bab.py`, kitapta
kayitlarin >= %98'i baba bagli): esigi gecmeyen koleksiyonda (Nesai) bab atfi kitap duzeyinde,
`evidence.cozum = 'kitap'`, `unresolved = true` kalir.

Cikti: `staged/xref-hadis-atif/{run_id}/xref_hadith_refs.jsonl` (`xref` aday satirlari: tur `atif`,
`origin = 'hat'`, `status = 'aday'`; ayrinti `enrich/hadith_refs.py`) ve `data/reports/{run_id}-
hadis-atif.json` (yalniz sayi). `--ad-tablosu-uret`: kitap adlari tablosunu uretir
(`shared/data/hadis-kitap-adlari.json`): Arapca basliklar AhmedBaset konumundan, Turkce adlar
Tecrid kitap basliklarindan (`enrich hadith-map` birincil eslemeleriyle Buhari kitabina oylanir).
Yukleme bu turda yoktur. Idempotent: ayni girdiler ayni baytlari verir.
"""

import collections
import json
import sys
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.anchor.hadith import h_coz
from mutalaa_pipeline.enrich import hadith_map, hadith_refs
from mutalaa_pipeline.enrich.hadith_refs import AdSozlugu, Atif, Cozucu, Hedef
from mutalaa_pipeline.enrich.rapor import yan_rapor_yaz
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.hadis_koleksiyonlari import (
    KITAP_ADLARI_SURUMU,
    KITAP_ADLARI_YOLU,
    kitap_adlari_oku,
    tablo_oku,
)
from mutalaa_pipeline.ingest import hadis_bab
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.runctx import RunContext
from mutalaa_pipeline.staged import satirlari_akit
from mutalaa_pipeline.zincir import (
    ANCHOR_ADIMI,
    Calisma,
    dosya_oku,
    girdi_olarak,
    girdileri_ayni,
    saglam_olmali,
    son_calisma,
)

KAYNAK: Final = "xref-hadis-atif"
DOSYA: Final = "xref_hadith_refs.jsonl"
ADIM: Final = "enrich"
KAYNAK_TABAN: Final = kayitlar.HADIS_AHMEDBASET
KAYNAK_TECRID: Final = kayitlar.TECRID_AR
OY_EN_AZ: Final = 2  # Turkce kitap adi icin Tecrid-Buhari kitap oyu
GUVENLI_ESLEME: Final = 950  # binde: ad tablosuna yalniz bu guvendeki Tecrid eslemeleri girer


@dataclass(frozen=True)
class AtifCikisi:
    run_id: str
    atlandi: bool
    satir: int
    klasor: Path | None
    onceki_run_id: str | None = None


# --- taban verisi -------------------------------------------------------------------------


@dataclass
class Taban:
    konum: list[tuple[str, int | None, int | None, str | None]]  # (capa, kitap, bab, kitap adi)
    numara: dict[tuple[str, int], list[str]]
    ozetler: dict[str, str]  # capa -> content_hash[:16]
    ilk: dict[tuple[str, int], str]
    bab_hadisleri: dict[tuple[str, int, int], list[str]]
    cilt_ilk: dict[int, str]


def _hash_oku(calisma: Calisma, etiket: str) -> Iterator[tuple[str, str, dict[str, object]]]:
    for s in satirlari_akit(calisma.klasor / "units.jsonl", etiket):
        yield s.metin("anchor"), s.metin("content_hash"), s.nesne("attrs")


def taban_oku(ctx: RunContext) -> tuple[Taban, list[lineage.Girdi]]:
    taban = son_calisma(
        ctx, KAYNAK_TABAN, ANCHOR_ADIMI, ipucu="once: anchor --source hadis-ahmedbaset"
    )
    tecrid = son_calisma(ctx, KAYNAK_TECRID, ANCHOR_ADIMI, ipucu="once: anchor --source tecrid-ar")
    for c in (taban, tecrid):
        saglam_olmali(ctx, c)
    girdiler = [
        girdi_olarak(taban),
        girdi_olarak(taban, "konum.jsonl"),
        girdi_olarak(taban, "numara.jsonl"),
        girdi_olarak(tecrid),
    ]
    ozetler: dict[str, str] = {}
    cilt_ilk: dict[int, str] = {}
    for capa, ozet, _attrs in _hash_oku(taban, f"{KAYNAK_TABAN} units.jsonl"):
        ozetler[capa] = ozet[:16]
    for capa, ozet, attrs in _hash_oku(tecrid, f"{KAYNAK_TECRID} units.jsonl"):
        ozetler[capa] = ozet[:16]
        cilt = attrs.get("cilt")
        h = h_coz(capa)
        if (
            type(cilt) is int
            and h is not None
            and (cilt not in cilt_ilk or h[1] < int(cilt_ilk[cilt].split(":")[2]))
        ):
            cilt_ilk[cilt] = capa
    konum: list[tuple[str, int | None, int | None, str | None]] = []
    ilk: dict[tuple[str, int], str] = {}
    bab_hadisleri: dict[tuple[str, int, int], list[str]] = collections.defaultdict(list)
    for s in dosya_oku(taban, "konum.jsonl", f"{KAYNAK_TABAN} konum.jsonl"):
        capa = s.metin("anchor")
        h = h_coz(capa)
        kitap, bab, ad = s.veri.get("book_no"), s.veri.get("bab_no"), s.veri.get("book_name")
        if h is None:
            raise GirdiHatasi(f"konum satir {s.no}: capa gecersiz")
        kitap_no = kitap if type(kitap) is int else None
        bab_no = bab if type(bab) is int else None
        konum.append((capa, kitap_no, bab_no, ad if isinstance(ad, str) else None))
        if kitap_no is not None:
            ilk.setdefault((h[0], kitap_no), capa)
            if bab_no is not None:
                bab_hadisleri[(h[0], kitap_no, bab_no)].append(capa)
    numara: dict[tuple[str, int], list[str]] = collections.defaultdict(list)
    for s in dosya_oku(taban, "numara.jsonl", f"{KAYNAK_TABAN} numara.jsonl"):
        sayi = s.metin("number")
        if sayi.isascii() and sayi.isdigit():
            numara[(s.metin("collection"), int(sayi))].append(s.metin("anchor"))
    return Taban(konum, dict(numara), ozetler, ilk, dict(bab_hadisleri), cilt_ilk), girdiler


def bab_cozulur_koleksiyonlar(taban: Taban) -> tuple[frozenset[str], dict[str, str]]:
    """Kapi 3 esigi: `bab_atfi == cozulur` olan koleksiyonlar ve her koleksiyonun karari."""
    satirlar = hadis_bab.konum_satirlari(
        {"anchor": c, "book_no": k, "bab_no": b} for c, k, b, _ in taban.konum
    )
    raporlar = hadis_bab.raporlar(satirlar, tablo_oku())
    kararlar = {slug: str(r["bab_atfi"]) for slug, r in raporlar.items()}
    return frozenset(s for s, k in kararlar.items() if k == hadis_bab.COZULUR), kararlar


# --- tarama -------------------------------------------------------------------------------


def satirlari_uret(
    ctx: RunContext,
    hedef: str,
    sozluk: AdSozlugu,
    cozucu: Cozucu,
    taban: Taban,
    surum: str,
) -> tuple[list[dict[str, object]], dict[str, object]]:
    """Hedef kaynagin birimlerini tarar; `(xref satirlari, sayaclar)` (metin yok)."""
    calisma = son_calisma(ctx, hedef, ANCHOR_ADIMI, ipucu=f"once: anchor --source {hedef}")
    saglam_olmali(ctx, calisma)
    sayac: collections.Counter[str] = collections.Counter()
    satirlar: dict[tuple[str, int, int, str], dict[str, object]] = {}
    for s in satirlari_akit(calisma.klasor / "units.jsonl", f"{hedef} units.jsonl"):
        metin = s.veri.get("text")
        if not isinstance(metin, str) or not metin:
            continue
        sayac["birim"] += 1
        bulgu = hadith_refs.atiflari_bul(metin, sozluk)
        sayac.update(bulgu.sayac)
        if not bulgu.atiflar:
            continue
        sayac["birim_atifli"] += 1
        capa = s.metin("anchor")
        ozet = s.metin("content_hash")[:16]
        for a in bulgu.atiflar:
            hedefler = cozucu.coz(a)
            sayac["atif"] += 1
            if not hedefler:
                sayac["atif_cozulemedi"] += 1
                continue
            for h in hedefler:
                satir = _xref(capa, ozet, a, h, taban, surum)
                anahtar = (capa, a.bas, a.son, h.dst_anchor)
                eski = satirlar.get(anahtar)
                if eski is None or int(str(eski["confidence_binde"])) < h.guven:
                    satirlar[anahtar] = satir
                sayac[f"satir_{h.cozum}"] += 1
    sayac.update(cozucu.sayac)
    return list(satirlar.values()), dict(sorted(sayac.items()))


def _xref(
    src: str, src_ozet: str, a: Atif, h: Hedef, taban: Taban, surum: str
) -> dict[str, object]:
    evidence: dict[str, object] = {
        **h.ayrinti,
        "bicim": a.bicim,
        "cozum": h.cozum,
        "unresolved": h.unresolved,
        "yontem": hadith_refs.YONTEM,
        "source_id": KAYNAK_TECRID if a.bicim == hadith_refs.BICIM_TECRID else KAYNAK_TABAN,
        "src_hash": src_ozet,
        "dst_hash": taban.ozetler.get(h.dst_anchor, ""),
    }
    return {
        "src_anchor": src,
        "src_span": [a.bas, a.son],
        "dst_anchor": h.dst_anchor,
        "dst_span": None,
        "type": hadith_refs.TUR,
        "score_binde": h.guven,
        "confidence_binde": h.guven,
        "evidence": evidence,
        "origin": hadith_refs.ORIGIN,
        "status": hadith_refs.STATUS,
        "data_version": surum,
    }


def run_enrich_hadith_refs(ctx: RunContext, hedef: str) -> AtifCikisi:
    """Kaynak kayitlari, girdiler, tarama, dosya ve manifest (en son)."""
    ctx.require_sources((hedef, KAYNAK_TABAN, KAYNAK_TECRID))
    ctx.gunluk.yaz("INFO", "enrich_hadith_refs_basla", source_id=KAYNAK)
    hedef_calisma = son_calisma(ctx, hedef, ANCHOR_ADIMI, ipucu=f"once: anchor --source {hedef}")
    saglam_olmali(ctx, hedef_calisma)
    taban, taban_girdileri = taban_oku(ctx)
    girdiler = [girdi_olarak(hedef_calisma), *taban_girdileri]
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(KAYNAK), ctx.adim)
    if girdileri_ayni(onceki[2] if onceki else None, girdiler) and lineage.atlanabilir(
        onceki=onceki[2] if onceki else None,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.gunluk.yaz("INFO", "enrich_hadith_refs_atlandi", source_id=KAYNAK)
        ctx.sayi("atlandi", 1)
        return AtifCikisi(ctx.run_id, True, 0, None, onceki[0] if onceki else None)

    tablo = tablo_oku()
    sozluk = AdSozlugu(tablo, kitap_adlari_oku())
    bab_cozulur, kararlar = bab_cozulur_koleksiyonlar(taban)
    cozucu = Cozucu(
        sozluk=sozluk,
        numara=taban.numara,
        bab_hadisleri=taban.bab_hadisleri,
        kitap_ilk=taban.ilk,
        bab_cozulur=bab_cozulur,
        cilt_ilk=taban.cilt_ilk,
    )
    parca = "-".join(g.sha256[:8] for g in girdiler)
    surum = f"{KAYNAK}@{hadith_refs.YONTEM_SURUMU}/{parca}"
    satirlar, sayaclar = satirlari_uret(ctx, hedef, sozluk, cozucu, taban, surum)
    ctx.sayi("birim", int(str(sayaclar.get("birim", 0))))
    ctx.sayi("atif", int(str(sayaclar.get("atif", 0))))
    ctx.sayi("xref", len(satirlar))
    if ctx.dry_run:
        ctx.gunluk.yaz("INFO", "enrich_hadith_refs_dry_run", source_id=KAYNAK)
        return AtifCikisi(ctx.run_id, False, len(satirlar), None)
    if not satirlar:
        # bos dosya ve manifest yazilmaz (yukleyecek satir yok); sayilar yine de raporlanir
        yan_rapor_yaz(
            ctx,
            "hadis-atif",
            {
                "kaynak": KAYNAK,
                "hedef": hedef,
                "satir": 0,
                "bab_atfi": kararlar,
                "sayilar": sayaclar,
            },
        )
        ctx.gunluk.yaz("INFO", "enrich_hadith_refs_bos", source_id=KAYNAK)
        return AtifCikisi(ctx.run_id, False, 0, None)
    cikti = hadith_map.xrefleri_yaz(ctx, KAYNAK, DOSYA, satirlar)
    klasor = ctx.staged_dizin(KAYNAK)
    ctx.manifest_yaz(
        klasor,
        girdiler=girdiler,
        ciktilar=[cikti],
        parmak=parmak,
        ayrintilar={
            "kaynak": KAYNAK,
            "hedef": hedef,
            "yontem": hadith_refs.YONTEM,
            "yontem_surumu": hadith_refs.YONTEM_SURUMU,
            "data_version": surum,
            "bab_atfi": kararlar,
            "sayilar": sayaclar,
        },
    )
    yan_rapor_yaz(
        ctx,
        "hadis-atif",
        {
            "kaynak": KAYNAK,
            "hedef": hedef,
            "satir": len(satirlar),
            "bab_atfi": kararlar,
            "sayilar": sayaclar,
        },
    )
    ctx.gunluk.yaz("INFO", "enrich_hadith_refs_bitti", source_id=KAYNAK)
    return AtifCikisi(ctx.run_id, False, len(satirlar), klasor)


# --- kitap adlari tablosu -----------------------------------------------------------------


def _tr_ad(baslik: str) -> str:
    """Tecrid kitap basligindan atif adi: `Kitabu'l-Iman` -> `iman` (katlanmis, sade)."""
    kelimeler = hadith_refs.anahtar(baslik).split()
    if kelimeler and kelimeler[0].startswith("kitab"):
        kelimeler = kelimeler[1:]
        while kelimeler and len(kelimeler[0]) == 1:
            kelimeler = kelimeler[1:]
    return " ".join(kelimeler)


def ad_tablosu_uret(ctx: RunContext) -> dict[str, object]:
    """Arapca basliklar AhmedBaset konumundan; Turkce adlar Tecrid basliklarindan (Buhari)."""
    taban, _ = taban_oku(ctx)
    kitaplar: dict[str, dict[int, str]] = collections.defaultdict(dict)
    kitap_of: dict[str, int] = {}
    for capa, kitap, _bab, ad in taban.konum:
        h = h_coz(capa)
        if h is None or kitap is None or ad is None:
            continue
        kitaplar[h[0]].setdefault(kitap, ad)
        kitap_of[capa] = kitap
    esleme = son_calisma(
        ctx, hadith_map.KAYNAK, "enrich", ipucu="once: enrich hadith-map --from tecrid --to buhari"
    )
    saglam_olmali(ctx, esleme)
    tecrid = son_calisma(ctx, KAYNAK_TECRID, ANCHOR_ADIMI, ipucu="once: anchor --source tecrid-ar")
    baslik: dict[str, str] = {}
    for s in dosya_oku(tecrid, "units.jsonl", f"{KAYNAK_TECRID} units.jsonl"):
        yol = s.nesne("attrs").get("baslik_yolu")
        if isinstance(yol, list) and yol and isinstance(yol[0], str):
            baslik[s.metin("anchor")] = yol[0]
    oylar: dict[str, collections.Counter[int]] = collections.defaultdict(collections.Counter)
    for s in dosya_oku(esleme, hadith_map.DOSYA, f"{hadith_map.KAYNAK} {hadith_map.DOSYA}"):
        ev = s.nesne("evidence")
        if (
            s.sayi("confidence_binde") < GUVENLI_ESLEME
            or ev.get("belirsiz") is True
            or ev.get("cakisma") is True
        ):
            continue
        ad = baslik.get(s.metin("src_anchor"))
        kitap = kitap_of.get(s.metin("dst_anchor"))
        if ad is not None and kitap is not None:
            oylar[_tr_ad(ad)][kitap] += 1
    tr_adlari: dict[int, list[str]] = collections.defaultdict(list)
    for ad, sayac in sorted(oylar.items()):
        (kitap, oy), *_ = sayac.most_common(1)
        if ad and oy >= OY_EN_AZ and kitap not in {k for k, _ in sayac.most_common(2)[1:]}:
            tr_adlari[kitap].append(ad)
    koleksiyonlar: dict[str, list[dict[str, object]]] = {}
    for slug in sorted(kitaplar):
        koleksiyonlar[slug] = [
            {
                "kitap_no": no,
                "ar": kitaplar[slug][no],
                "tr": sorted(tr_adlari.get(no, [])) if slug == "buhari" else [],
            }
            for no in sorted(kitaplar[slug])
        ]
    return {
        "surum": KITAP_ADLARI_SURUMU,
        "aciklama": (
            "Hadis kitap adlari (A19.8). `ar`: AhmedBaset bolum basligi (kanonik, NFC); `tr`: "
            "Turkce atif adlari, katlanmis ve sade yazim (kesme ve tire bosluk). Buhari icin "
            "Tecrid "
            "kitap basliklarindan, Tecrid-Buhari kitap oylamasiyla uretilir; ote koleksiyonlarin "
            "Turkce adlari Turkce kaynak basligi bulunmadigindan bos kalir ve insan eliyle "
            "genisletilir."
        ),
        "koleksiyonlar": koleksiyonlar,
    }


def kitap_adlari_yaz(ctx: RunContext) -> tuple[int, int]:
    """Tabloyu `shared/data/hadis-kitap-adlari.json` dosyasina yazar; `(kitap, tr adi)`."""
    veri = ad_tablosu_uret(ctx)
    govde = (json.dumps(veri, ensure_ascii=False, indent=2, sort_keys=False) + "\n").encode("utf-8")
    if not ctx.dry_run:
        gecici = KITAP_ADLARI_YOLU.with_name(KITAP_ADLARI_YOLU.name + ".tmp")
        gecici.write_bytes(govde)
        lineage.atomik_degistir(gecici, KITAP_ADLARI_YOLU)
        kitap_adlari_oku()  # yazilan dosya dogrulanir
    kolek = veri["koleksiyonlar"]
    assert isinstance(kolek, dict)
    kitap = sum(len(v) for v in kolek.values())
    tr = sum(len(k["tr"]) for v in kolek.values() for k in v)
    return kitap, tr


def komut_enrich_hadith_refs(
    *,
    hedef: str | None,
    tablo_uret: bool,
    dry_run: bool,
    force: bool,
    config: Path | None,
    kok: Path | None,
) -> int:
    """`enrich hadith-refs` komutu; cikis kodunu dondurur (0 ya da 2)."""

    def govde(ctx: RunContext) -> int:
        if tablo_uret:
            kitap, tr = kitap_adlari_yaz(ctx)
            ek = " (dry-run, hicbir sey yazilmadi)" if ctx.dry_run else ""
            sys.stdout.write(
                f"enrich hadith-refs: kitap adlari tablosu {kitap} kitap, {tr} tr ad{ek}\n"
            )
            return cikis.BASARILI
        if hedef is None:
            raise GirdiHatasi("--target gerekli (ya da --ad-tablosu-uret)")
        sonuc = run_enrich_hadith_refs(ctx, hedef)
        if sonuc.atlandi:
            ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
        elif ctx.dry_run:
            ozet = f"{sonuc.satir} aday (dry-run, hicbir sey yazilmadi)"
        else:
            ozet = f"{sonuc.satir} aday, run {sonuc.run_id}"
        sys.stdout.write(f"enrich hadith-refs {hedef}: {ozet}\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut="enrich hadith-refs",
        adim=ADIM,
        kaynaklar=[*([hedef] if hedef else []), KAYNAK_TABAN, KAYNAK_TECRID],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"target": hedef, "ad_tablosu_uret": tablo_uret},
    )
