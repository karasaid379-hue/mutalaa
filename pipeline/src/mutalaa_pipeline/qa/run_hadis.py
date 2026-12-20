"""`mutalaa qa run --source <hadis>`: zinciri yukler, bes kapiyi kosar, raporu yazar (A19).

Zincir `anchor -> normalize -> ingest` (Arapca kaynakta anchor ayrica tanigin ingest'ine baglidir),
ham dosya (`data/raw`, manifestteki ozetle) ve YENIDEN URETIM (G-BUT). hadis-karsilik kapisi
koleksiyonun oteki kaynaklarinin en son anchor calismalarini da okur (birlesik ceviri
biriminin `attrs.kapsar` capalari dahil; "cevirisi yok" listesi cevirinin ingest
manifestinden); ozetleri rapora
`karsilik_sha256` olarak yazilir ve `export pg` ayni degeri arar (partner yeniden capalanirsa
QA yeniden kosulur).

Rapor `data/reports/{run_id}.json`: ortak alanlarin yaninda `zayif_listesi` (ceviri biriminde
elle incelenecek capa ve nedenleri) ve Arapca kaynakta `numara_eslesmesi` (yalniz sayi ve
numara). Metin icermez.
"""

import hashlib
import sys
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.adimlar.hadis import (
    KONUM_ADI,
    NUMARA_ADI,
    kilit_girdisi,
    kilit_oku,
    konum_satirlari_ham,
    kutub_numara_satirlari,
    turkce_numara_satirlari,
)
from mutalaa_pipeline.anchor.hadith import h_coz, ht_coz
from mutalaa_pipeline.config import tecrid_sinirlari
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import hadis_kutub, hadis_kutub_oku, hadith_tr, tecrid_epub
from mutalaa_pipeline.ingest.hadis import (
    birlesik_ozet,
    kilit_yukle,
    kutub_yeniden_uret,
    turkce_uret,
    yardimci_yapilari,
    yeniden_uret,
)
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.lineage import TANIK_ADI, UNITS_ADI
from mutalaa_pipeline.qa import GECTI, KALDI, QA_KOMUTU
from mutalaa_pipeline.qa.checks.hadis import KAPI_ISLEVLERI, HadisGirdisi
from mutalaa_pipeline.qa.checks.tanzil import KapiSonucu, Onceki
from mutalaa_pipeline.qa.rapor import QaRaporlari
from mutalaa_pipeline.qa.run import EN_COK_BULGU, QA_ADIMI, QaSonucu
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.staged import Satir, satirlari_oku, yapi_baytlari
from mutalaa_pipeline.zincir import (
    ANCHOR_ADIMI,
    INGEST_ADIMI,
    NORMALIZE_ADIMI,
    Calisma,
    calisma_bul,
    calismalar,
    dosya_oku,
    ham_dosya,
    ham_dosyalari,
    onceki_calisma,
    saglam_olmali,
    son_calisma,
    units_oku,
    ust_calismalar,
)

BAB_ESIGI: Final = 0.98  # K-53 madde 4


def kapilari_sec(gate: Sequence[str] | None, kaynak: kayitlar.HadisKaynagi) -> tuple[str, ...]:
    kapilar = kayitlar.kapilar(kaynak)
    if not gate:
        return kapilar
    if any(g not in kapilar for g in gate):
        raise GirdiHatasi(f"--gate {', '.join(kapilar)} degerlerinden biri olmali")
    return tuple(k for k in kapilar if k in gate)


def _ust(ctx: RunContext, calisma: Calisma, adim: str, kaynak: str, ek: str | None) -> Calisma:
    ustler = ust_calismalar(ctx, calisma)
    ana = [u for u in ustler if u.adim == adim and u.source_id == kaynak]
    diger = [u for u in ustler if ek is not None and u.source_id == ek]
    if len(ana) != 1 or len(ustler) != 1 + len(diger) or (ek is not None and len(diger) != 1):
        raise GirdiHatasi(f"zincir bozuk: {calisma.adim} calistirmasi {kaynak} {adim} bekliyor")
    for u in ustler:
        saglam_olmali(ctx, u)
    return ana[0]


def son_anchor(ctx: RunContext, slug: str) -> tuple[list[Satir], str] | None:
    """Kaynagin en son anchor calismasinin satirlari ve ozeti; yoksa None."""
    liste = calismalar(ctx, slug, ANCHOR_ADIMI)
    if not liste:
        return None
    calisma = liste[-1]
    saglam_olmali(ctx, calisma)
    ozet = calisma.cikti_ozeti()
    if ozet is None:
        return None
    return units_oku(calisma, f"anchor {slug} units.jsonl"), ozet


def karsilik_ozeti(ozetler: dict[str, str]) -> str:
    metin = "".join(f"{slug}:{ozetler[slug]}\n" for slug in sorted(ozetler))
    return hashlib.sha256(metin.encode("utf-8")).hexdigest()


def koleksiyon_capalari(
    ctx: RunContext, kaynak: kayitlar.HadisKaynagi, kendi: tuple[list[Satir], str]
) -> tuple[list[str] | None, dict[str, list[str] | None], str]:
    """(Arapca capalar, ceviri basina capalar, ozet): kendi calismasi + otekilerin en sonu."""
    ozetler: dict[str, str] = {}

    def al(slug: str) -> list[str] | None:
        veri = kendi if slug == kaynak.slug else son_anchor(ctx, slug)
        if veri is None:
            return None
        ozetler[slug] = veri[1]
        capalar = [s.metin("anchor") for s in veri[0]]
        if kayitlar.KAYNAKLAR[slug].kutub_turkce:  # birlesik birimin oteki hadisleri
            for s in veri[0]:
                kapsar = s.nesne("attrs").get("kapsar")
                if isinstance(kapsar, list):
                    capalar += [c for c in kapsar if isinstance(c, str)]
        return capalar

    arapca = al(
        kaynak.slug if kaynak.ceviri is None else kayitlar.arapca_kaynak(kaynak.koleksiyon).slug
    )
    # hadis-karsilik kosmayan Arapca kaynak (Turkcesi henuz tam degil) cevirilere baglanmaz.
    bagli = kayitlar.KARSILIK_KAPISI in kayitlar.kapilar(kaynak)
    koleksiyonlar = kaynak.koleksiyonlar if bagli else ()
    ceviriler = {k.slug: al(k.slug) for c in koleksiyonlar for k in kayitlar.ceviri_kaynaklari(c)}
    return arapca, ceviriler, karsilik_ozeti(ozetler)


def _cevirisiz_listesi(deger: object) -> frozenset[str]:
    return (
        frozenset(c for c in deger if isinstance(c, str))
        if isinstance(deger, list)
        else frozenset()
    )


def cevirisiz_capalari(ctx: RunContext, kaynak: kayitlar.HadisKaynagi) -> frozenset[str]:
    """Turkce kaynaklarin en son anchor zincirindeki \"cevirisi yok\" listeleri."""
    sonuc: set[str] = set()
    for c in kaynak.koleksiyonlar:
        for k in kayitlar.ceviri_kaynaklari(c):
            liste = calismalar(ctx, k.slug, ANCHOR_ADIMI) if k.kutub_turkce else []
            if not liste:
                continue
            saglam_olmali(ctx, liste[-1])
            normalize = _ust(ctx, liste[-1], NORMALIZE_ADIMI, k.slug, None)
            ustler = ust_calismalar(ctx, normalize)
            for u in ustler:
                if (u.adim, u.source_id) == (INGEST_ADIMI, k.slug):
                    saglam_olmali(ctx, u)
                    sonuc |= _cevirisiz_listesi(u.ayrinti("cevirisiz_capalar"))
    return frozenset(sonuc)


def _onceki(ctx: RunContext, slug: str, once: str) -> Onceki | None:
    raporlar = QaRaporlari(ctx.veri_kok)

    def onayli(calisma: Calisma) -> bool:
        ozet = calisma.cikti_ozeti()
        return ozet is not None and raporlar.onayli_mi(slug, calisma.run_id, ozet)

    onceki = onceki_calisma(ctx, slug, ANCHOR_ADIMI, once=once, kabul=onayli)
    if onceki is None:
        return None
    satirlar = units_oku(onceki, "onceki anchor units.jsonl")
    return Onceki(onceki.run_id, {s.metin("anchor"): s.metin("content_hash") for s in satirlar})


@dataclass
class Yeniden:
    """Ham dosyalardan yeniden uretilen degerler (G-BUT, G-CAP)."""

    metinler: dict[str, str]
    ham_ozetleri: dict[str, str]
    kilit_ozetleri: dict[str, str]
    cikarici: tuple[str, str]
    numaralar: dict[str, frozenset[int]]
    konum: frozenset[tuple[object, ...]] | None = None
    numara: frozenset[tuple[object, ...]] | None = None
    tanik_farki: list[str] = field(default_factory=list)


def _yeniden(ctx: RunContext, kaynak: kayitlar.HadisKaynagi, ingest: Calisma) -> Yeniden:
    if kaynak.kutub_turkce:
        return _turkce_yeniden(ctx, kaynak, ingest)
    if not kaynak.kitaplar:
        _, ham_sha, ham = ham_dosya(ctx, ingest)
        sinirlar = tecrid_sinirlari(ctx.ayarlar.config_yolu)
        return Yeniden(
            yeniden_uret(kaynak.slug, ham, sinirlar),
            {kaynak.dosya: ham_sha},
            {kaynak.dosya: kilit_yukle(kaynak.gelen, kaynak.dosya).dosya.sha256},
            (tecrid_epub.CIKARICI_ADI, tecrid_epub.CIKARICI_SURUMU),
            {kaynak.koleksiyon: sinirlar.numaralar(kaynak.ceviri)},
        )
    return _kutub_yeniden(ctx, kaynak, ingest)


def _kutub_yeniden(ctx: RunContext, kaynak: kayitlar.HadisKaynagi, ingest: Calisma) -> Yeniden:
    """Kutub-i Sitte: AhmedBaset ham dosyalari ve girdi kaynaklarinin ham dosyalarindan."""
    hamlar = ham_dosyalari(ctx, ingest)
    ab = {ad: veri for ad, (_, _, veri) in hamlar.items()}
    ham_ozetleri = {ad: sha for ad, (_, sha, _) in hamlar.items()}
    kilit_ozetleri = {ad: kilit_yukle(kaynak.gelen, ad).dosya.sha256 for ad in hamlar}
    farki: list[str] = []
    yapilar: dict[str, list[Satir]] = {}
    ust = {u.source_id: u for u in ust_calismalar(ctx, ingest)}
    for yardimci in kaynak.yardimcilar:
        if yardimci not in ust:
            raise GirdiHatasi(f"zincir bozuk: ingest {kaynak.slug} {yardimci} ingest'ini bekliyor")
        saglam_olmali(ctx, ust[yardimci])
        ham_y = ham_dosyalari(ctx, ust[yardimci])
        for ad, (_, sha, _) in ham_y.items():
            ham_ozetleri[f"{yardimci}/{ad}"] = sha
            kilit_ozetleri[f"{yardimci}/{ad}"] = kilit_yukle(yardimci, ad).dosya.sha256
        baytlar = {ad: veri for ad, (_, _, veri) in ham_y.items()}
        satirlar = hadis_kutub.yardimci_satirlari(yardimci, baytlar)
        veri, _ = yapi_baytlari(satirlar, hadis_kutub.TANIK_ANAHTARI)
        if lineage.sha256_bayt(veri) != ust[yardimci].cikti_ozeti(TANIK_ADI):
            farki.append(yardimci)
        yapilar[yardimci] = satirlari_oku(veri, f"tanik {yardimci}")
    birimler = kutub_yeniden_uret(ab, *yardimci_yapilari(yapilar))
    metinler = {b.anchor: b.text for b in birimler}
    numaralar: dict[str, set[int]] = {}
    for b in birimler:
        h = h_coz(b.anchor)
        assert h is not None
        numaralar.setdefault(h[0], set()).add(h[1])
    ciftler = [(b.anchor, b.attrs) for b in birimler]
    konum = frozenset(
        (r["anchor"], r["book_no"], r["book_name"], r["bab_no"], r["bab_name"], r["ord"])
        for r in konum_satirlari_ham(ciftler)
    )
    numara = frozenset(
        (r["collection"], r["system"], r["number"], r["anchor"], r["iliski"], r["ord"])
        for r in kutub_numara_satirlari(kaynak, ciftler)
    )
    return Yeniden(
        metinler,
        ham_ozetleri,
        kilit_ozetleri,
        (hadis_kutub_oku.AB_CIKARICI_ADI, hadis_kutub_oku.AB_CIKARICI_SURUMU),
        {c: frozenset(k) for c, k in numaralar.items()},
        konum,
        numara,
        farki,
    )


def _turkce_yeniden(ctx: RunContext, kaynak: kayitlar.HadisKaynagi, ingest: Calisma) -> Yeniden:
    """Kutub-i Sitte Turkcesi: ceviri dosyasi, yardimci ham dosyalar ve girdi birimlerinden."""
    _, ham_sha, ham = ham_dosya(ctx, ingest)
    ham_ozetleri = {kaynak.dosya: ham_sha}
    kilit_ozetleri = {kaynak.dosya: kilit_yukle(kaynak.gelen, kaynak.dosya).dosya.sha256}
    ust = {u.source_id: u for u in ust_calismalar(ctx, ingest)}
    for girdi_adi in (*kaynak.yardimcilar, *kaynak.birim_girdileri):
        if girdi_adi not in ust:
            raise GirdiHatasi(f"zincir bozuk: ingest {kaynak.slug} {girdi_adi} ingest'ini bekliyor")
        saglam_olmali(ctx, ust[girdi_adi])
    farki: list[str] = []
    yardimci: dict[str, list[Satir]] = {}
    for slug in kaynak.yardimcilar:
        ham_y = ham_dosyalari(ctx, ust[slug])
        klasor = kayitlar.YARDIMCI_GELEN.get(slug, slug)
        for ad, (_, sha, _) in ham_y.items():
            ham_ozetleri[f"{slug}/{ad}"] = sha
            kilit_ozetleri[f"{slug}/{ad}"] = kilit_yukle(klasor, ad).dosya.sha256
        if len(ham_y) > 1:  # cok dosyali tarama: birlesik ham ozet
            adlar = kayitlar.YARDIMCI_KAYNAKLAR[slug]
            anahtar = f"{slug}/{kayitlar.BIRLESIK_AD}"
            ham_ozetleri[anahtar] = birlesik_ozet([ham_y[ad][1] for ad in adlar])
            kilit_ozetleri[anahtar] = birlesik_ozet(
                [kilit_yukle(klasor, ad).dosya.sha256 for ad in adlar]
            )
        baytlar = {ad: veri for ad, (_, _, veri) in ham_y.items()}
        satirlar = hadis_kutub.yardimci_satirlari(slug, baytlar)
        veri, _ = yapi_baytlari(satirlar, hadis_kutub.TANIK_ANAHTARI)
        if lineage.sha256_bayt(veri) != ust[slug].cikti_ozeti(TANIK_ADI):
            farki.append(slug)
        yardimci[slug] = satirlari_oku(veri, f"tanik {slug}")
    birim_girdisi: dict[str, list[Satir]] = {}
    for slug in kaynak.birim_girdileri:
        ozet = ust[slug].cikti_ozeti()
        if ozet is None:
            raise GirdiHatasi(f"{slug}: ingest manifestinde {UNITS_ADI} ozeti yok")
        birim_girdisi[slug] = units_oku(ust[slug], f"ingest {slug} units.jsonl")
        ham_ozetleri[f"{slug}/{UNITS_ADI}"] = kilit_ozetleri[f"{slug}/{UNITS_ADI}"] = ozet
    sonuc, ayrinti = turkce_uret(kaynak, ham, yardimci, birim_girdisi, dict(ham_ozetleri))
    cevirisiz = _cevirisiz_listesi(ayrinti.get("cevirisiz_capalar"))
    if cevirisiz != _cevirisiz_listesi(ingest.ayrinti("cevirisiz_capalar")):
        farki.append("cevirisiz listesi")
    numaralar: set[int] = set()
    for b in sonuc.birimler:
        ht = ht_coz(b.anchor)
        assert ht is not None
        numaralar.add(ht[2])
    numara = frozenset(
        (r["collection"], r["system"], r["number"], r["anchor"], r["iliski"], r["ord"])
        for r in turkce_numara_satirlari(kaynak, [(b.anchor, b.attrs) for b in sonuc.birimler])
    )
    return Yeniden(
        {b.anchor: b.text for b in sonuc.birimler},
        ham_ozetleri,
        kilit_ozetleri,
        (hadith_tr.CIKARICI_ADI, hadith_tr.CIKARICI_SURUMU),
        {kaynak.koleksiyon: frozenset(numaralar)},
        None,
        numara,
        farki,
    )


def bab_orani(konum: Sequence[Satir]) -> dict[str, object]:
    """Koleksiyon basina bab baglanma orani; K-53 madde 4 esigi %98 (gevsetilmez)."""
    sayim: dict[str, list[int]] = {}
    for s in konum:
        h = h_coz(s.metin("anchor"))
        if h is None:
            continue
        say = sayim.setdefault(h[0], [0, 0])
        say[0] += 1
        say[1] += 1 if s.veri.get("bab_no") is not None else 0
    return {
        c: {
            "kayit": t,
            "bab": b,
            "oran": round(b / t, 4) if t else None,
            "bab_atfi_cozulur": bool(t) and b / t >= BAB_ESIGI,
        }
        for c, (t, b) in sorted(sayim.items())
    }


def run_qa(ctx: RunContext, slug: str, *, run: str | None, kapilar: Sequence[str]) -> QaSonucu:
    kaynak = kayitlar.KAYNAKLAR[slug]
    ctx.rapor_ek["kaynak"] = slug
    gerekli = [slug] if kaynak.tanik is None else [slug, kaynak.tanik]
    gerekli += [*kaynak.yardimcilar, *kaynak.birim_girdileri]
    kayitlar_ = ctx.require_sources(gerekli)
    kayit = kayitlar_[slug]
    anchor = (
        calisma_bul(ctx, slug, run, ANCHOR_ADIMI)
        if run is not None
        else son_calisma(ctx, slug, ANCHOR_ADIMI, ipucu=f"once: anchor --source {slug}")
    )
    ctx.rapor_ek["anchor_run_id"] = anchor.run_id
    units_sha = anchor.cikti_ozeti()
    if units_sha is None:
        raise GirdiHatasi(f"anchor manifestinde units.jsonl ozeti yok: {anchor.run_id}")
    ctx.rapor_ek["units_sha256"] = units_sha
    saglam_olmali(ctx, anchor)
    normalize = _ust(ctx, anchor, NORMALIZE_ADIMI, slug, kaynak.tanik)
    ingest = _ust(ctx, normalize, INGEST_ADIMI, slug, None)
    satirlar = units_oku(anchor, f"anchor {slug} units.jsonl")
    arapca, ceviriler, karsilik = koleksiyon_capalari(ctx, kaynak, (satirlar, units_sha))
    konum: list[Satir] = []
    numara: list[Satir] = []
    if kaynak.konumlu:
        konum = dosya_oku(anchor, KONUM_ADI, f"anchor {slug} {KONUM_ADI}")
    if kaynak.numarali:
        numara = dosya_oku(anchor, NUMARA_ADI, f"anchor {slug} {NUMARA_ADI}")
    if kaynak.tanik is not None:
        tanik = [u for u in ust_calismalar(ctx, anchor) if u.source_id == kaynak.tanik]
        dosya_oku(tanik[0], TANIK_ADI, f"tanik {kaynak.tanik}")  # ozet denetimi
    ek = _yeniden(ctx, kaynak, ingest)
    girdi = HadisGirdisi(
        slug=slug,
        kaynak=kaynak,
        kayit=kayit,
        anchor_satirlari=satirlar,
        yeniden=ek.metinler,
        ham_ozetleri=ek.ham_ozetleri,
        kilit_ozetleri=ek.kilit_ozetleri,
        cikarici=ek.cikarici,
        numaralar=ek.numaralar,
        depo_kok=ctx.depo_kok,
        capa_kilidi=kilit_oku().get(slug, {}),
        kilit_girdisi=kilit_girdisi(kaynak, [s.veri for s in satirlar]),
        arapca_capalari=arapca,
        ceviri_capalari=ceviriler,
        konum=konum,
        numara=numara,
        onceki=_onceki(ctx, slug, anchor.run_id),
        yardimcilar={s: kayitlar_[s] for s in (*kaynak.yardimcilar, *kaynak.birim_girdileri)},
        yeniden_konum=ek.konum,
        yeniden_numara=ek.numara,
        tanik_farki=ek.tanik_farki,
        kararlar=hadis_kutub.kararlar_oku() if kaynak.kitaplar else frozenset(),
        cevirisiz=cevirisiz_capalari(ctx, kaynak),
    )
    if kaynak.kitaplar:
        ctx.rapor_ek["bab_orani"] = bab_orani(konum)
    ctx.rapor_ek.update(
        onceki_anchor_run_id=girdi.onceki.run_id if girdi.onceki is not None else None,
        karsilik_sha256=karsilik,
        zincir={"anchor": anchor.run_id, "normalize": normalize.run_id, "ingest": ingest.run_id},
        zayif_listesi=[
            {"capa": s.metin("anchor"), "nedenler": s.nesne("attrs").get("eslesme_nedenleri")}
            for s in satirlar
            if s.nesne("attrs").get("eslesme") == "zayif"
        ],
    )
    if kaynak.tanik is not None:
        ctx.rapor_ek["numara_eslesmesi"] = anchor.ayrinti("numara")
    sonuclar: dict[str, KapiSonucu] = {k: KAPI_ISLEVLERI[k](girdi) for k in kapilar}
    ctx.rapor_ek["kapilar"] = {k: GECTI if s.gecti else KALDI for k, s in sonuclar.items()}
    ctx.rapor_ek["kapi_bulgulari"] = {
        k: list(s.bulgular[:EN_COK_BULGU]) for k, s in sonuclar.items()
    }
    ctx.rapor_ek["kapi_sayilari"] = {k: s.sayilar for k, s in sonuclar.items()}
    for kapi, sonuc in sonuclar.items():
        ctx.sayi(f"bulgu_{kapi}", len(sonuc.bulgular))
        ctx.gunluk.yaz(
            "INFO" if sonuc.gecti else "ERROR",
            "qa_kapi",
            source_id=slug,
            sayilar={"bulgu": len(sonuc.bulgular)},
            kapi=kapi,
        )
    ctx.sayi("birim", len(satirlar))
    return QaSonucu(anchor.run_id, units_sha, sonuclar)


def komut_qa_run_hadis(
    *,
    source: str,
    run: str | None,
    gate: Sequence[str] | None,
    config: Path | None,
    kok: Path | None,
) -> int:
    def govde(ctx: RunContext) -> int:
        if not kayitlar.hadis_mi(source):
            raise GirdiHatasi("qa run hadis: tanik kaynaklari QA kapisi tasimaz")
        sonuc = run_qa(ctx, source, run=run, kapilar=kapilari_sec(gate, kayitlar.KAYNAKLAR[source]))
        durumlar = ", ".join(f"{k} {GECTI if s.gecti else KALDI}" for k, s in sonuc.kapilar.items())
        sys.stdout.write(f"qa run {source}: {durumlar} (anchor run {sonuc.anchor_run_id})\n")
        for kapi, s in sonuc.kapilar.items():
            for bulgu in s.bulgular[:EN_COK_BULGU]:
                sys.stdout.write(f"  {kapi} kaldi: {bulgu}\n")
        if sonuc.kalanlar:
            raise QaKaldi("QA kapisi kaldi: " + ", ".join(sonuc.kalanlar))
        return cikis.BASARILI

    parametreler: dict[str, object] = {"source": source}
    if run is not None:
        parametreler["run"] = run
    if gate:
        parametreler["gate"] = list(gate)
    return komutu_yurut(
        komut=QA_KOMUTU,
        adim=QA_ADIMI,
        kaynaklar=[source],
        config=config,
        kok=kok,
        govde=govde,
        parametreler=parametreler,
    )
