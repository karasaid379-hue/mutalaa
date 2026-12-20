"""Hadis alimi (A19): `ingest hadis --source <kimlik>`.

Meal kalibiyla ayni (`meal_ortak`): gelen dosya kilitle (`hadis.lock.json`: boyut ve SHA-256)
karsilastirilir, `data/raw/<kaynak>/<tarih>/` altina `fetch.json` ile kopyalanir, cikarim ham
dosyadan yapilir ve `staged` yazilir. Tecrid'de Arapca ve iki ceviri AYNI ePUB'tandir (K-53 madde
5); her kaynak kendi ham kopyasini tutar. Arapca birim metni cikaricinin urettigi kod noktasi
dizisidir (`metin_degismez`; hicbir donusum yok); Turkce birim metnine ilk kayit adimlari
(`kanonik_metin`, K-35 madde 7) uygulanir. Tanik (`tecrid-shamela`) birim degil `tanik.jsonl`
uretir. Iletiler yalniz sayi, numara, capa ve ozet tasir; hadis metni yazilmaz.

Kutub-i Sitte (A19.7): `hadis-fawaz-ar`, `hadis-openiti` ve `hadis-fawaz-en` kendi ham
kopyalariyla `tanik.jsonl` uretir; `hadis-ahmedbaset` alti kitap dosyasini ve bu `tanik.jsonl`
dosyalarini girdi alir
(`KutubBagdastirici`): numara ve bab kararlari ingest'te verilir, capalar o zaman belli olur.

Kutub-i Sitte Turkcesi (`KutubTurkceBagdastirici`): kitabin ceviri dosyasi, yardimci kaynaklarin
`tanik.jsonl` satirlari ve Arapca tabanin (ve dolgu cevirisinin) ingest birimleri girdidir;
eslemesi ve `ht:` birimleri `hadith_tr*` modullerindedir.
"""

import hashlib
import sys
from collections.abc import Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.anchor import kanonik_metin
from mutalaa_pipeline.anchor.hadith import h_capa, ht_capa
from mutalaa_pipeline.config import TecridSinirlari, tecrid_sinirlari
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import (
    hadis_kutub,
    hadis_kutub_hizala,
    hadis_kutub_oku,
    hadith_tr,
    hadith_tr_buhari,
    hadith_tr_ebu_davud,
    hadith_tr_ibn_mace,
    hadith_tr_muslim,
    hadith_tr_nesai,
    hadith_tr_tirmizi,
    tecrid_epub,
    tecrid_shamela,
)
from mutalaa_pipeline.ingest.base import RawFile, StagedUnit, run_ingest
from mutalaa_pipeline.ingest.hadis_kutub_oku import FawazKayit, OpenitiYapi
from mutalaa_pipeline.ingest.meal_kilit import DosyaKilidi
from mutalaa_pipeline.ingest.meal_ortak import (
    gelen_dizini,
    gelen_tarihi_coz,
    ham_kopyala,
    kilit_denetle,
)
from mutalaa_pipeline.ingest.tanzil import GELEN_KLASORU, INGEST_ADIMI
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.lineage import TANIK_ADI, UNITS_ADI
from mutalaa_pipeline.runctx import RunContext
from mutalaa_pipeline.staged import Satir, dosya_yaz, satirlari_oku
from mutalaa_pipeline.zincir import INGEST_ADIMI as ZINCIR_INGEST
from mutalaa_pipeline.zincir import saglam_olmali, son_calisma

KILIT_DOSYASI: Final = Path(__file__).with_name("hadis.lock.json")
# Turkce yardimci kaynaklarin `tanik.jsonl` cikaricisi: (ad, surum).
_TURKCE_YARDIMCI: Final = {
    kayitlar.HADIS_FAWAZ_TR: ("hadis-fawaz-tr-oku", "1"),
    kayitlar.BUHARI_OCR: ("ocr-satirlari", "1"),
    kayitlar.HADIS_FAWAZ_TR_SUNEN: ("hadis-fawaz-tr-oku", "1"),
    kayitlar.IBN_MACE_OCR2: ("ocr-satirlari", "1"),
    kayitlar.EBU_DAVUD_YEDEK: ("ocr-satirlari", "1"),
    kayitlar.MUSLIM_DOCX: ("docx-paragraflari", "1"),
}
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


def _ham_coklu(
    ctx: RunContext,
    slug: str,
    adlar: Sequence[str],
    istenen_tarih: str | None,
    klasor: str | None = None,
) -> list[RawFile]:
    """Ayni gelen klasorundeki kilitli dosyalarin hepsi tek ham klasore kopyalanir."""
    klasor = klasor or slug
    gelen = gelen_dizini(ctx.veri_kok, klasor)
    tarih = gelen_tarihi_coz(gelen, istenen_tarih, klasor)
    kilitler = {ad: kilit_yukle(klasor, ad) for ad in adlar}
    icerik: dict[str, bytes] = {}
    for ad in adlar:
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
        kilit_denetle(slug, kilitler[ad].dosya, veri)
        icerik[ad] = veri
    kayit = {
        "kaynak": slug,
        "alinma_tarihi": tarih,
        "dosyalar": [{**kilitler[ad].dosya.sozluk(), "url": kilitler[ad].url} for ad in adlar],
        "gelen_yol": f"{GELEN_KLASORU}/{klasor}/{tarih}",
    }
    yollar, _ = ham_kopyala(ctx, slug, tarih, icerik, kayit)
    sonuc: list[RawFile] = []
    for ad in adlar:
        ham = yollar[ad] if yollar[ad].is_file() else gelen / tarih / ad  # dry-run: ham kopya yok
        sonuc.append(RawFile(ham, lineage.sha256_bayt(icerik[ad]), kilitler[ad].url))
    return sonuc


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


def _tanik_uret(
    ctx: RunContext,
    slug: str,
    dosyalar: list[RawFile],
    satirlar_uret: Callable[[list[RawFile]], list[dict[str, object]]],
    anahtar: tuple[str, ...],
    cikarici: tuple[str, str, str],
) -> tuple[bool, int]:
    """Tanik ya da girdi kaynagi: parmak izi, `tanik.jsonl`, manifest. `(atlandi, satir)`."""
    girdiler = [lineage.Girdi(lineage.goreli_yol(ctx.veri_kok, d.path), d.sha256) for d in dosyalar]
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
    cikti = dosya_yaz(ctx, slug, lineage.TANIK_ADI, satirlar_uret(dosyalar), anahtar=anahtar)
    ctx.sayi("tanik", cikti.satir or 0)
    if not ctx.dry_run:
        ctx.manifest_yaz(
            ctx.staged_dizin(slug),
            girdiler=girdiler,
            ciktilar=[cikti],
            parmak=parmak,
            ayrintilar={
                "cikarici": cikarici[0],
                "cikarici_surumu": cikarici[1],
                "kodlama": cikarici[2],
                "kayit": cikti.satir,
            },
        )
    ctx.gunluk.yaz("INFO", "ingest_bitti", source_id=slug, sayilar={"tanik": cikti.satir})
    return False, cikti.satir or 0


def tanik_ingest(ctx: RunContext, slug: str, gelen_tarih: str | None) -> tuple[bool, int]:
    """Tanik alimi: kayit, ham kopya, parmak izi, `tanik.jsonl`, manifest. (atlandi, satir)."""
    tanik = kayitlar.TANIKLAR[slug]
    ctx.require_sources(slug)
    ctx.gunluk.yaz("INFO", "ingest_basla", source_id=slug)
    dosya = _ham_al(ctx, slug, tanik.gelen, tanik.dosya, gelen_tarih)
    return _tanik_uret(
        ctx,
        slug,
        [dosya],
        lambda d: tanik_satirlari(d[0].path.read_bytes()),
        ("no",),
        (tecrid_shamela.CIKARICI_ADI, tecrid_shamela.CIKARICI_SURUMU, tecrid_shamela.KODLAMA),
    )


def yardimci_ingest(ctx: RunContext, slug: str, gelen_tarih: str | None) -> tuple[bool, int]:
    """Kutub-i Sitte girdi kaynagi (fawaz, OpenITI): ham kopya ve `tanik.jsonl`."""
    ctx.require_sources(slug)
    ctx.gunluk.yaz("INFO", "ingest_basla", source_id=slug)
    dosyalar = _ham_coklu(
        ctx,
        slug,
        kayitlar.YARDIMCI_KAYNAKLAR[slug],
        gelen_tarih,
        kayitlar.YARDIMCI_GELEN.get(slug),
    )

    def uret(d: list[RawFile]) -> list[dict[str, object]]:
        return hadis_kutub.yardimci_satirlari(slug, {x.path.name: x.path.read_bytes() for x in d})

    if slug in _TURKCE_YARDIMCI:
        cikarici = _TURKCE_YARDIMCI[slug]
    elif slug == kayitlar.HADIS_OPENITI:
        cikarici = (
            hadis_kutub_oku.OPENITI_CIKARICI_ADI,
            hadis_kutub_oku.OPENITI_CIKARICI_SURUMU,
        )
    else:
        cikarici = (
            hadis_kutub_oku.FAWAZ_CIKARICI_ADI,
            hadis_kutub_oku.FAWAZ_CIKARICI_SURUMU,
        )
    return _tanik_uret(
        ctx, slug, dosyalar, uret, hadis_kutub.TANIK_ANAHTARI, (*cikarici, hadis_kutub.KODLAMA)
    )


# --- Kutub-i Sitte taban kaynagi ------------------------------------------------------------


def _satirlar(yol: Path, etiket: str) -> list[Satir]:
    try:
        return satirlari_oku(yol.read_bytes(), etiket)
    except OSError:
        raise GirdiHatasi(f"{etiket}: okunamadi") from None


def yardimci_yapilari(
    satirlar: Mapping[str, Sequence[Satir]],
) -> tuple[
    Mapping[str, tuple[FawazKayit, ...]],
    Mapping[str, OpenitiYapi],
    Mapping[str, tuple[FawazKayit, ...]],
]:
    """Girdi kaynaklarinin `tanik.jsonl` satirlarindan `(fawaz, OpenITI, Ingilizce tanik)`."""
    return (
        hadis_kutub.fawaz_yapilari(satirlar[kayitlar.HADIS_FAWAZ]),
        hadis_kutub.openiti_yapilari(satirlar[kayitlar.HADIS_OPENITI]),
        hadis_kutub.fawaz_yapilari(satirlar[kayitlar.HADIS_FAWAZ_EN]),
    )


class KutubBagdastirici:
    """`hadis-ahmedbaset`: alti AhmedBaset dosyasi + girdi kaynaklarinin `tanik.jsonl` dosyalari."""

    def __init__(self, slug: str, gelen_tarih: str | None = None) -> None:
        self.source_id = slug
        self.kaynak = kayitlar.KAYNAKLAR[slug]
        self._gelen_tarih = gelen_tarih
        self._ayrinti: dict[str, object] = {}

    def fetch(self, ctx: RunContext) -> list[RawFile]:
        ctx.require_sources([self.source_id, *self.kaynak.yardimcilar])
        dosyalar = _ham_coklu(ctx, self.source_id, self.kaynak.ham_dosyalari, self._gelen_tarih)
        for yardimci in self.kaynak.yardimcilar:
            calisma = son_calisma(
                ctx,
                yardimci,
                ZINCIR_INGEST,
                ipucu=f"once: ingest hadis --source {yardimci}",
            )
            saglam_olmali(ctx, calisma)
            yol = calisma.klasor / TANIK_ADI
            if calisma.cikti_ozeti(TANIK_ADI) is None:
                raise GirdiHatasi(f"{yardimci}: ingest manifestinde {TANIK_ADI} ozeti yok")
            dosyalar.append(RawFile(yol, lineage.sha256_dosya(yol)))
        return dosyalar

    def parse(self, ctx: RunContext, files: list[RawFile]) -> Iterator[StagedUnit]:
        n = len(self.kaynak.ham_dosyalari)
        ab = {f.path.name: f.path.read_bytes() for f in files[:n]}
        girdiler = dict(zip(self.kaynak.yardimcilar, files[n:], strict=True))
        fawaz, openiti, ingilizce = yardimci_yapilari(
            {slug: _satirlar(f.path, f"tanik {slug}") for slug, f in girdiler.items()}
        )
        uretimler = hadis_kutub.uret(ab, fawaz, openiti, ingilizce)
        self._ayrinti = {
            "cikarici": hadis_kutub_oku.AB_CIKARICI_ADI,
            "cikarici_surumu": hadis_kutub_oku.AB_CIKARICI_SURUMU,
            "numara_yontemi": hadis_kutub_hizala.YONTEM_ADI,
            "numara_yontemi_surumu": hadis_kutub_hizala.YONTEM_SURUMU,
            "kitaplar": hadis_kutub.ozet(uretimler),
        }
        tanik_ozetleri = {slug: f.sha256 for slug, f in girdiler.items()}
        yield from hadis_kutub.birimler(uretimler, tanik_ozetleri)

    def manifest_ayrintilari(self) -> dict[str, object]:
        return self._ayrinti


def kutub_yeniden_uret(
    ab_hamlar: Mapping[str, bytes],
    fawaz: Mapping[str, tuple[FawazKayit, ...]],
    openiti: Mapping[str, OpenitiYapi],
    ingilizce: Mapping[str, tuple[FawazKayit, ...]],
) -> list[StagedUnit]:
    """G-BUT: ham baytlardan (ve tanik yapilarindan) ayni birimler."""
    return hadis_kutub.birimler(hadis_kutub.uret(ab_hamlar, fawaz, openiti, ingilizce), {})


# --- Kutub-i Sitte Turkcesi -----------------------------------------------------------------


def _fawaz_taniklari(satirlar: Sequence[Satir], koleksiyon: str) -> dict[str, str]:
    """fawazahmed0 Turkce taniklari: `numara` -> metin (koleksiyonun satirlari)."""
    sonuc: dict[str, str] = {}
    for s in satirlar:
        if s.metin("koleksiyon") == koleksiyon:
            sonuc.setdefault(s.metin("numara"), s.metin("metin"))
    return sonuc


def turkce_uret(
    kaynak: kayitlar.HadisKaynagi,
    ham: bytes,
    yardimci: Mapping[str, Sequence[Satir]],
    girdi: Mapping[str, Sequence[Satir]],
    ham_ozetleri: dict[str, str],
) -> tuple[hadith_tr.Sonuc, dict[str, object]]:
    """Ceviri dosyasindan ve girdilerden `ht:` birimleri (ingest ve G-BUT ayni yolu kullanir)."""
    arapca = hadith_tr.arapca_kayitlari(girdi[kayitlar.HADIS_AHMEDBASET], kaynak.koleksiyon)
    kararlar = hadith_tr.kararlar_oku(kaynak.slug)
    ayrinti: dict[str, object] = {}
    if kaynak.slug == kayitlar.TIRMIZI_PARLIYAN:
        paragraflar = hadith_tr.docx_paragraflari(ham)
        tanik: dict[str, str] = {}
        for s in yardimci[kayitlar.HADIS_FAWAZ_TR]:
            tanik.setdefault(s.metin("numara"), s.metin("metin"))
        cikarim = hadith_tr_tirmizi.cikar(paragraflar)
        baglantilar, cevirisiz = hadith_tr_tirmizi.esle(cikarim, arapca, tanik, kararlar)
        ayrinti["ceviri_birimi"] = len(cikarim.birimler)
    elif kaynak.slug == kayitlar.BUHARI_SOFUOGLU:
        paragraflar = hadith_tr.docx_paragraflari(ham)
        satirlar = {s.sayi("sira"): s.metin("metin") for s in yardimci[kayitlar.BUHARI_OCR]}
        tecrid = {
            int(s.metin("anchor").rsplit(":", 1)[1]): s.metin("text")
            for s in girdi[kayitlar.TECRID_NAIM]
        }
        baglantilar, cevirisiz, ayrinti = hadith_tr_buhari.esle(
            paragraflar, arapca, satirlar, tecrid, kararlar
        )
    elif kaynak.slug == kayitlar.IBN_MACE_HATIPOGLU:
        try:
            ocr_ana = ham.decode("utf-8")
        except UnicodeDecodeError:
            raise GirdiHatasi(f"{kaynak.dosya}: UTF-8 degil") from None
        baglantilar, cevirisiz, ayrinti = hadith_tr_ibn_mace.esle(
            ocr_ana,
            {s.sayi("sira"): s.metin("metin") for s in yardimci[kayitlar.IBN_MACE_OCR2]},
            arapca,
            _fawaz_taniklari(yardimci[kayitlar.HADIS_FAWAZ_TR_SUNEN], kaynak.koleksiyon),
            kararlar,
        )
    elif kaynak.slug == kayitlar.EBU_DAVUD_SAMIL:
        try:
            ocr_ana = ham.decode("utf-8")
        except UnicodeDecodeError:
            raise GirdiHatasi(f"{kaynak.dosya}: UTF-8 degil") from None
        baglantilar, cevirisiz, ayrinti = hadith_tr_ebu_davud.esle(
            ocr_ana,
            {s.sayi("sira"): s.metin("metin") for s in yardimci[kayitlar.EBU_DAVUD_YEDEK]},
            arapca,
            _fawaz_taniklari(yardimci[kayitlar.HADIS_FAWAZ_TR_SUNEN], kaynak.koleksiyon),
            kararlar,
        )
    elif kaynak.slug == kayitlar.MUSLIM_DAVUDOGLU:
        docx = [
            (s.sayi("cilt"), s.metin("metin"))
            for s in sorted(yardimci[kayitlar.MUSLIM_DOCX], key=lambda s: s.sayi("sira"))
        ]
        baglantilar, cevirisiz, ayrinti = hadith_tr_muslim.esle(ham, docx, arapca, kararlar)
    elif kaynak.slug == kayitlar.NESAI_DIZGI:
        baglantilar, cevirisiz, ayrinti = hadith_tr_nesai.esle(ham, arapca, kararlar)
    else:
        raise GirdiHatasi(f"{kaynak.slug}: Turkce cikarici yok")
    assert kaynak.ceviri is not None and kaynak.numara_sistemi is not None
    sonuc = hadith_tr.sonuclandir(
        slug=kaynak.slug,
        ceviri=kaynak.ceviri,
        koleksiyon=kaynak.koleksiyon,
        numara_sistemi=kaynak.numara_sistemi,
        baglantilar=baglantilar,
        cevirisiz=cevirisiz,
        ham_ozetleri=ham_ozetleri,
    )
    capalar = {k.id_in_book: k.capa for k in arapca}
    ayrinti = {**ayrinti, **sonuc.ozet, "cevirisiz_capalar": [capalar[k] for k in cevirisiz]}
    return sonuc, ayrinti


def birlesik_ozet(ozetler: Sequence[str]) -> str:
    """Cok dosyali taramanin birlesik ham ozeti: dosya ozetlerinin art arda birlestirilmesi."""
    return hashlib.sha256("".join(ozetler).encode("ascii")).hexdigest()


def yardimci_ham_ozetleri(slug: str) -> dict[str, str]:
    """`{kaynak/dosya: ozet}`: yardimci kaynagin kilitli ham dosyalari."""
    klasor = kayitlar.YARDIMCI_GELEN.get(slug, slug)
    sonuc = {
        f"{slug}/{ad}": kilit_yukle(klasor, ad).dosya.sha256
        for ad in kayitlar.YARDIMCI_KAYNAKLAR[slug]
    }
    if len(sonuc) > 1:  # cok dosyali tarama: birlesik metnin ozeti (dosya ozetlerinin ozeti)
        sonuc[f"{slug}/{kayitlar.BIRLESIK_AD}"] = birlesik_ozet(list(sonuc.values()))
    return sonuc


class KutubTurkceBagdastirici:
    """Kitabin Turkce cevirisi: ham dosya + yardimci satirlar + girdi birimleri."""

    def __init__(self, slug: str, gelen_tarih: str | None = None) -> None:
        self.source_id = slug
        self.kaynak = kayitlar.KAYNAKLAR[slug]
        self._gelen_tarih = gelen_tarih
        self._ayrinti: dict[str, object] = {}

    def fetch(self, ctx: RunContext) -> list[RawFile]:
        k = self.kaynak
        ctx.require_sources([self.source_id, *k.yardimcilar, *k.birim_girdileri])
        dosyalar = [_ham_al(ctx, self.source_id, k.gelen, k.dosya, self._gelen_tarih)]
        girdiler = [(y, TANIK_ADI) for y in k.yardimcilar]
        girdiler += [(b, UNITS_ADI) for b in k.birim_girdileri]
        for slug, ad in girdiler:
            calisma = son_calisma(
                ctx, slug, ZINCIR_INGEST, ipucu=f"once: ingest hadis --source {slug}"
            )
            saglam_olmali(ctx, calisma)
            if calisma.cikti_ozeti(ad) is None:
                raise GirdiHatasi(f"{slug}: ingest manifestinde {ad} ozeti yok")
            yol = calisma.klasor / ad
            dosyalar.append(RawFile(yol, lineage.sha256_dosya(yol)))
        return dosyalar

    def parse(self, ctx: RunContext, files: list[RawFile]) -> Iterator[StagedUnit]:
        k = self.kaynak
        adlar = (*k.yardimcilar, *k.birim_girdileri)
        girdiler = dict(zip(adlar, files[1:], strict=True))
        ham_ozetleri = {k.dosya: files[0].sha256}
        for y in k.yardimcilar:
            ham_ozetleri.update(yardimci_ham_ozetleri(y))
        for b in k.birim_girdileri:
            ham_ozetleri[f"{b}/{UNITS_ADI}"] = girdiler[b].sha256
        sonuc, self._ayrinti = turkce_uret(
            k,
            files[0].path.read_bytes(),
            {y: _satirlar(girdiler[y].path, f"tanik {y}") for y in k.yardimcilar},
            {b: _satirlar(girdiler[b].path, f"ingest {b}") for b in k.birim_girdileri},
            ham_ozetleri,
        )
        if sonuc.eslesmeyen:
            ctx.uyar(f"{len(sonuc.eslesmeyen)} hadisin Turkce karsiligi bulunamadi")
        yield from sonuc.birimler

    def manifest_ayrintilari(self) -> dict[str, object]:
        return self._ayrinti


def _bagdastirici(
    source: str, gelen_tarih: str | None
) -> "HadisBagdastirici | KutubBagdastirici | KutubTurkceBagdastirici":
    kaynak = kayitlar.KAYNAKLAR[source]
    if kaynak.kitaplar:
        return KutubBagdastirici(source, gelen_tarih)
    if kaynak.kutub_turkce:
        return KutubTurkceBagdastirici(source, gelen_tarih)
    return HadisBagdastirici(source, gelen_tarih)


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
        if kayitlar.tanik_mi(source) or kayitlar.yardimci_mi(source):
            ingest = tanik_ingest if kayitlar.tanik_mi(source) else yardimci_ingest
            atlandi, sayi = ingest(ctx, source, gelen_tarih)
            ozet = "atlandi (parmak izi ayni)" if atlandi else f"{sayi} tanik satiri"
        else:
            sonuc = run_ingest(_bagdastirici(source, gelen_tarih), ctx)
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
