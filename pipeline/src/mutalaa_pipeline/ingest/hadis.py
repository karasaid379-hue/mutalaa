"""Hadis alimi (A19): `ingest hadis --source <kimlik>`.

Meal kalibiyla ayni (`meal_ortak`): gelen dosya kilitle (`hadis.lock.json`: boyut ve SHA-256)
karsilastirilir, `data/raw/<kaynak>/<tarih>/` altina `fetch.json` ile kopyalanir, cikarim ham
dosyadan yapilir ve `staged` yazilir. Tecrid'de Arapca ve iki ceviri AYNI ePUB'tandir (K-53 madde
5); her kaynak kendi ham kopyasini tutar. Arapca birim metni cikaricinin urettigi kod noktasi
dizisidir (`metin_degismez`; hicbir donusum yok); Turkce birim metnine ilk kayit adimlari
(`kanonik_metin`, K-35 madde 7) uygulanir. Tanik (`tecrid-shamela`) birim degil `tanik.jsonl`
uretir. Iletiler yalniz sayi, numara, capa ve ozet tasir; hadis metni yazilmaz.
"""

import sys
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.anchor import kanonik_metin
from mutalaa_pipeline.anchor.hadith import h_capa, ht_capa
from mutalaa_pipeline.config import TecridSinirlari, tecrid_sinirlari
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import tecrid_epub, tecrid_shamela
from mutalaa_pipeline.ingest.base import RawFile, StagedUnit, run_ingest
from mutalaa_pipeline.ingest.meal_kilit import DosyaKilidi
from mutalaa_pipeline.ingest.meal_ortak import (
    gelen_dizini,
    gelen_tarihi_coz,
    ham_kopyala,
    kilit_denetle,
)
from mutalaa_pipeline.ingest.tanzil import GELEN_KLASORU, INGEST_ADIMI
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.runctx import RunContext
from mutalaa_pipeline.staged import dosya_yaz

KILIT_DOSYASI: Final = Path(__file__).with_name("hadis.lock.json")
EN_BUYUK_GELEN_BAYT: Final = 128 << 20
KODLAMA_EPUB: Final = "utf-8"


@dataclass(frozen=True)
class GelenKilidi:
    dosya: DosyaKilidi
    url: str


def kilit_yukle(klasor: str, ad: str, yol: Path | None = None) -> GelenKilidi:
    """`hadis.lock.json` icindeki `(klasor, ad)` kaydi; yoksa ya da bozuksa `GirdiHatasi`."""
    try:
        veri = kati_json((yol or KILIT_DOSYASI).read_bytes().decode("utf-8"))
        assert isinstance(veri, dict)
        for kayit in veri["dosyalar"]:
            if (kayit["klasor"], kayit["ad"]) == (klasor, ad):
                return GelenKilidi(
                    DosyaKilidi(ad, int(kayit["boyut"]), str(kayit["sha256"])), str(kayit["url"])
                )
    except (OSError, UnicodeDecodeError, AssertionError, KeyError, TypeError, ValueError):
        raise GirdiHatasi("hadis.lock.json okunamadi ya da bicimi gecersiz") from None
    raise GirdiHatasi(f"hadis.lock.json: {klasor}/{ad} icin kayit yok")


def _ham_al(ctx: RunContext, slug: str, klasor: str, ad: str, istenen_tarih: str | None) -> RawFile:
    """Gelen dosyayi kilitle dogrular ve ham kopyasini (dry-run'da gelen yolunu) dondurur."""
    kilit = kilit_yukle(klasor, ad)
    gelen = gelen_dizini(ctx.veri_kok, klasor)
    tarih = gelen_tarihi_coz(gelen, istenen_tarih, klasor)
    yol = gelen / tarih / ad
    goreli = f"{GELEN_KLASORU}/{klasor}/{tarih}/{ad}"
    try:
        if not yol.is_file():
            raise GirdiHatasi(f"{goreli} yok (--gelen-tarih ile baska bir klasor verilebilir)")
        if yol.stat().st_size > EN_BUYUK_GELEN_BAYT:
            raise GirdiHatasi(f"{goreli} cok buyuk")
        veri = yol.read_bytes()
    except OSError:
        raise GirdiHatasi(f"{goreli} okunamadi") from None
    kilit_denetle(slug, kilit.dosya, veri)
    kayit = {
        "kaynak": slug,
        "alinma_tarihi": tarih,
        "url": kilit.url,
        "dosyalar": [kilit.dosya.sozluk()],
        "gelen_yol": f"{GELEN_KLASORU}/{klasor}/{tarih}",
    }
    yollar, _ = ham_kopyala(ctx, slug, tarih, {ad: veri}, kayit)
    ham = yollar[ad] if yollar[ad].is_file() else yol  # dry-run: ham kopya acilmaz
    return RawFile(ham, lineage.sha256_bayt(veri), kilit.url)


# --- birim uretimi --------------------------------------------------------------------------


def _basligi_temizle(ad: str | None) -> str | None:
    return None if ad is None else kanonik_metin(ad)


def birimler(
    kaynak: kayitlar.HadisKaynagi,
    cikarim: tecrid_epub.EpubCikarimi,
    sinirlar: TecridSinirlari,
    ham_sha256: str,
    kod_ozeti: str,
) -> Iterator[StagedUnit]:
    """Kaynagin numara araligindaki birimler (Arapca: metin aynen; ceviri: ilk kayit adimlari)."""
    kapsam = sinirlar.numaralar(kaynak.ceviri)
    for k in cikarim.kayitlar:
        if k.no not in kapsam:
            continue
        if kaynak.ceviri is None:
            capa, metin = h_capa(kaynak.koleksiyon, k.no), k.arapca
        else:
            capa = ht_capa(kaynak.ceviri, kaynak.koleksiyon, k.no)
            metin = kanonik_metin(k.tercume)
        ortak = kaynak.ceviri is not None and k.no in sinirlar.ortak_mutercim
        yield StagedUnit(
            anchor=capa,
            text=metin,
            attrs={
                "no": k.no,
                "cilt": k.cilt,
                "kitap_no": k.kitap_no,
                "kitap_adi": _basligi_temizle(k.kitap_adi),
                "bab_adi": _basligi_temizle(k.bab_adi),
                "buhari": list(k.buhari),
                "isaretler": list(k.isaretler),
                "bitis": k.bitis,
                "uyarilar": list(k.uyarilar),
                "arapca_uzunluk": len(k.arapca),
                "yetim_dipnot": list(k.yetim_dipnot),
                "mutercim_ortak": ["naim", "miras"] if ortak else [],
            },
            provenance={
                "ham_sha256": ham_sha256,
                "ham_dosya": kaynak.dosya,
                "ic_dosya": k.dosya,
                "cikarici": tecrid_epub.CIKARICI_ADI,
                "cikarici_surumu": tecrid_epub.CIKARICI_SURUMU,
                "kodlama": KODLAMA_EPUB,
                "kod_tablosu_sha256": kod_ozeti,
                "karar_tablosu_sha256": karar_tablosu_ozeti(),
            },
        )


def karar_tablosu_ozeti() -> str:
    return lineage.sha256_dosya(tecrid_epub.KARARLAR_DOSYASI)


def kod_tablosu_ozeti() -> str:
    return lineage.sha256_dosya(tecrid_epub.KODLAR_DOSYASI)


def yeniden_uret(slug: str, ham: bytes, sinirlar: TecridSinirlari) -> dict[str, str]:
    """G-BUT: ham dosyadan ayni kodla `capa -> metin`."""
    cikarim = tecrid_epub.cikar(ham)
    return {
        b.anchor: b.text
        for b in birimler(
            kayitlar.KAYNAKLAR[slug],
            cikarim,
            sinirlar,
            lineage.sha256_bayt(ham),
            kod_tablosu_ozeti(),
        )
    }


class HadisBagdastirici:
    def __init__(self, slug: str, gelen_tarih: str | None = None) -> None:
        self.source_id = slug
        self.kaynak = kayitlar.KAYNAKLAR[slug]
        self._gelen_tarih = gelen_tarih
        self._ayrinti: dict[str, object] = {}

    def fetch(self, ctx: RunContext) -> list[RawFile]:
        return [
            _ham_al(ctx, self.source_id, self.kaynak.gelen, self.kaynak.dosya, self._gelen_tarih)
        ]

    def parse(self, ctx: RunContext, files: list[RawFile]) -> Iterator[StagedUnit]:
        sinirlar = tecrid_sinirlari(ctx.ayarlar.config_yolu)
        cikarim = tecrid_epub.cikar(files[0].path.read_bytes())
        numaralar = [k.no for k in cikarim.kayitlar]
        eksik = sorted(set(range(1, sinirlar.hadis_sayisi + 1)) - set(numaralar))
        fazla = sorted(n for n in numaralar if not 1 <= n <= sinirlar.hadis_sayisi)
        uyarilar: dict[str, list[int]] = {}
        for k in cikarim.kayitlar:
            for u in k.uyarilar:
                uyarilar.setdefault(u, []).append(k.no)
        self._ayrinti = {
            "cikarici": tecrid_epub.CIKARICI_ADI,
            "cikarici_surumu": tecrid_epub.CIKARICI_SURUMU,
            "hadis": len(numaralar),
            "eksik_numaralar": eksik,
            "fazla_numaralar": fazla,
            "yinelenen_numaralar": cikarim.yinelenen,
            "yinelenen_farkli": cikarim.yinelenen_farkli,
            "cilt": cikarim.ciltler,
            "kitap": cikarim.kitap,
            "bab_basligi": cikarim.bab_basligi,
            "kitapsiz": sum(1 for k in cikarim.kayitlar if k.kitap_adi is None),
            "cikarim_uyarilari": uyarilar,
        }
        if cikarim.yinelenen_farkli:
            ctx.uyar(
                f"yinelenen numaralarda icerik farki (ilki alindi): {cikarim.yinelenen_farkli}"
            )
        yield from birimler(self.kaynak, cikarim, sinirlar, files[0].sha256, kod_tablosu_ozeti())

    def manifest_ayrintilari(self) -> dict[str, object]:
        return self._ayrinti


# --- tanik ----------------------------------------------------------------------------------


def tanik_satirlari(ham: bytes) -> list[dict[str, object]]:
    """Shamela tanigi: `{no, ek_no, metin, buhari}` (metin tanik verisidir; yuklenmez)."""
    return [
        {"no": k.no, "ek_no": k.ek_no, "metin": k.metin, "buhari": list(k.buhari)}
        for k in tecrid_shamela.cikar(ham).kayitlar
    ]


def tanik_ingest(ctx: RunContext, slug: str, gelen_tarih: str | None) -> tuple[bool, int]:
    """Tanik alimi: kayit, ham kopya, parmak izi, `tanik.jsonl`, manifest. (atlandi, satir)."""
    tanik = kayitlar.TANIKLAR[slug]
    ctx.require_sources(slug)
    ctx.gunluk.yaz("INFO", "ingest_basla", source_id=slug)
    dosya = _ham_al(ctx, slug, tanik.gelen, tanik.dosya, gelen_tarih)
    girdiler = [lineage.Girdi(lineage.goreli_yol(ctx.veri_kok, dosya.path), dosya.sha256)]
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(slug), ctx.adim)
    if lineage.atlanabilir(
        onceki=onceki[2] if onceki else None,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.sayi("atlandi", 1)
        return True, 0
    satirlar = tanik_satirlari(dosya.path.read_bytes())
    cikti = dosya_yaz(ctx, slug, lineage.TANIK_ADI, satirlar, anahtar=("no",))
    ctx.sayi("tanik", cikti.satir or 0)
    if not ctx.dry_run:
        ctx.manifest_yaz(
            ctx.staged_dizin(slug),
            girdiler=girdiler,
            ciktilar=[cikti],
            parmak=parmak,
            ayrintilar={
                "cikarici": tecrid_shamela.CIKARICI_ADI,
                "cikarici_surumu": tecrid_shamela.CIKARICI_SURUMU,
                "kodlama": tecrid_shamela.KODLAMA,
                "kayit": cikti.satir,
            },
        )
    ctx.gunluk.yaz("INFO", "ingest_bitti", source_id=slug, sayilar={"tanik": cikti.satir})
    return False, cikti.satir or 0


# --- komut ----------------------------------------------------------------------------------


def komut_ingest_hadis(
    *,
    source: str,
    gelen_tarih: str | None,
    dry_run: bool,
    force: bool,
    config: Path | None,
    kok: Path | None,
) -> int:
    """`ingest hadis --source <kimlik>` komutu; cikis kodunu dondurur."""

    def govde(ctx: RunContext) -> int:
        if not kayitlar.kayitli_mi(source):
            bilinen = ", ".join((*kayitlar.KAYNAKLAR, *kayitlar.TANIKLAR))
            raise GirdiHatasi(f"ingest hadis: bilinmeyen kaynak ({bilinen})")
        if kayitlar.tanik_mi(source):
            atlandi, sayi = tanik_ingest(ctx, source, gelen_tarih)
            ozet = "atlandi (parmak izi ayni)" if atlandi else f"{sayi} tanik satiri"
        else:
            sonuc = run_ingest(HadisBagdastirici(source, gelen_tarih), ctx)
            if sonuc.atlandi:
                ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
            else:
                ozet = f"{sonuc.birim_sayisi} birim, run {sonuc.run_id}"
        if ctx.dry_run:
            ozet += " (dry-run, hicbir sey yazilmadi)"
        sys.stdout.write(f"ingest {source}: {ozet}\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=f"ingest hadis --source {source}",
        adim=INGEST_ADIMI,
        kaynaklar=[source],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"source": source},
    )
