"""`mutalaa qa run --source xref-hadis-esleme|xref-hadis-atif`: son `enrich` calismasini denetler.

Akis: kaynak kayitlari (`tecrid-ar`, `hadis-ahmedbaset`), son `enrich` calismasi ya da `--run`
(ciktilari saglam ve staged dosya ozeti manifestle ayni), staged satirlari; sonra G-KAY, G-BUT,
G-CAP (`qa/checks/xref_hadis.py`). G-NOR bu kaynaklarda yoktur (satirlar metin tasimaz).

Rapor `data/reports/{run_id}.json`: `kaynak`, `anchor_run_id` (= enrich run), `units_sha256`
(= staged dosya ozeti), `kapilar`, `kapi_bulgulari`, `kapi_sayilari`, `zincir`; `export pg` bu
alanlarla ve uc kapinin `gecti` olmasiyla arar (`qa/rapor.py`). Rapor icerik metni tasimaz.
Cikis kodlari: 0 uc kapi gecti, 1 bir kapi kaldi, 2 girdi ya da zincir hatasi.
"""

import sys
from collections.abc import Sequence
from pathlib import Path

from mutalaa_pipeline import cikis
from mutalaa_pipeline.adimlar import enrich_hadith_refs
from mutalaa_pipeline.enrich import hadith_map
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.qa import GECTI, KALDI, QA_KOMUTU, YAPI_KAPILARI
from mutalaa_pipeline.qa.checks.tanzil import KapiSonucu
from mutalaa_pipeline.qa.checks.xref_hadis import (
    ATIF,
    ESLEME,
    GEREKLI_KAYITLAR,
    KAPI_ISLEVLERI,
    HadisXrefGirdisi,
)
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.sources.kayit import Kaynak
from mutalaa_pipeline.zincir import Calisma, calisma_bul, dosya_oku, saglam_olmali, son_calisma

QA_ADIMI = "qa"
ENRICH_ADIMI = "enrich"
EN_COK_BULGU = 20
DOSYALAR = {ESLEME: hadith_map.DOSYA, ATIF: enrich_hadith_refs.DOSYA}
ENRICH_KOMUTLARI = {ESLEME: "enrich hadith-map", ATIF: "enrich hadith-refs"}


def kapilari_sec(gate: Sequence[str] | None) -> tuple[str, ...]:
    """`--gate` degerleri; verilmezse uc kapi. G-NOR bu kaynaklarda yoktur (hata)."""
    if not gate:
        return YAPI_KAPILARI
    bilinmeyen = [g for g in gate if g not in YAPI_KAPILARI]
    if bilinmeyen:
        raise GirdiHatasi(f"--gate {', '.join(YAPI_KAPILARI)} degerlerinden biri olmali")
    return tuple(k for k in YAPI_KAPILARI if k in gate)


def _manifest_alanlari(enrich: Calisma, kaynak: str) -> tuple[int | None, str]:
    """Manifestten satir sayisi (varsa) ve data_version."""
    surum = enrich.ayrinti("data_version")
    sayilar = enrich.ayrinti("sayilar")
    satir = sayilar.get("satir") if isinstance(sayilar, dict) else None
    if not isinstance(surum, str):
        raise GirdiHatasi("enrich manifestinde data_version yok")
    if satir is not None and (isinstance(satir, bool) or not isinstance(satir, int)):
        raise GirdiHatasi("enrich manifestinde satir sayisi gecersiz")
    return satir, surum


def yukle(
    ctx: RunContext, kaynak: str, kayitlar: dict[str, Kaynak], *, run: str | None
) -> tuple[HadisXrefGirdisi, Calisma]:
    """Zinciri ve dosyayi yukler; bozuk zincir `GirdiHatasi` (cikis 2)."""
    ipucu = f"once: {ENRICH_KOMUTLARI[kaynak]}"
    enrich = (
        calisma_bul(ctx, kaynak, run, ENRICH_ADIMI)
        if run is not None
        else son_calisma(ctx, kaynak, ENRICH_ADIMI, ipucu=ipucu)
    )
    dosya = DOSYALAR[kaynak]
    ctx.rapor_ek["anchor_run_id"] = enrich.run_id
    ozet = enrich.cikti_ozeti(dosya)
    if ozet is not None:
        ctx.rapor_ek["units_sha256"] = ozet
    saglam_olmali(ctx, enrich)
    manifest_satir, surum = _manifest_alanlari(enrich, kaynak)
    satirlar = dosya_oku(enrich, dosya, f"enrich {dosya}")
    girdi = HadisXrefGirdisi(
        kaynak=kaynak,
        kayitlar={slug: kayitlar[slug] for slug in GEREKLI_KAYITLAR},
        satirlar=satirlar,
        manifest_satir=manifest_satir,
        data_version=surum,
    )
    return girdi, enrich


def run_qa(
    ctx: RunContext,
    kaynak: str,
    *,
    run: str | None = None,
    kapilar: Sequence[str] = YAPI_KAPILARI,
) -> dict[str, KapiSonucu]:
    """Kapilari kosar, `ctx.rapor_ek` alanlarini doldurur; sonuclari dondurur."""
    ctx.rapor_ek["kaynak"] = kaynak
    kayitlar = ctx.require_sources(GEREKLI_KAYITLAR)
    ctx.gunluk.yaz("INFO", "qa_basla", source_id=kaynak)
    girdi, enrich = yukle(ctx, kaynak, kayitlar, run=run)
    ctx.rapor_ek["zincir"] = {"enrich": enrich.run_id}
    sonuclar = {kapi: KAPI_ISLEVLERI[kapi](girdi) for kapi in kapilar}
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
            source_id=kaynak,
            sayilar={"bulgu": len(sonuc.bulgular)},
            kapi=kapi,
        )
    ctx.sayi("satir", len(girdi.satirlar))
    return sonuclar


def komut_qa_run_xref_hadis(
    *,
    source: str,
    run: str | None,
    gate: Sequence[str] | None,
    config: Path | None,
    kok: Path | None,
) -> int:
    """`qa run --source xref-hadis-...` komutu; cikis kodunu dondurur."""

    def govde(ctx: RunContext) -> int:
        sonuclar = run_qa(ctx, source, run=run, kapilar=kapilari_sec(gate))
        durumlar = ", ".join(f"{k} {GECTI if s.gecti else KALDI}" for k, s in sonuclar.items())
        sys.stdout.write(
            f"qa run {source}: {durumlar} (enrich run {ctx.rapor_ek['anchor_run_id']})\n"
        )
        for kapi, s in sonuclar.items():
            for bulgu in s.bulgular[:EN_COK_BULGU]:
                sys.stdout.write(f"  {kapi} kaldi: {bulgu}\n")
        kalanlar = [k for k, s in sonuclar.items() if not s.gecti]
        if kalanlar:
            raise QaKaldi("QA kapisi kaldi: " + ", ".join(kalanlar))
        return cikis.BASARILI

    if source not in DOSYALAR:
        raise GirdiHatasi(f"qa run bu kaynak icin tanimli degil: {source}")
    parametreler: dict[str, object] = {"source": source}
    if run is not None:
        parametreler["run"] = run
    if gate:
        parametreler["gate"] = list(gate)
    return komutu_yurut(
        komut=QA_KOMUTU,
        adim=QA_ADIMI,
        kaynaklar=list(GEREKLI_KAYITLAR),
        config=config,
        kok=kok,
        govde=govde,
        parametreler=parametreler,
    )
