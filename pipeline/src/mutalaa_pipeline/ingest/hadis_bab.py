"""Kapi 3 (A19.7 sonu): bab baglanma olcumu ve `qa hadis-bab` raporu.

Girdi: `hadis-ahmedbaset` anchor calismasinin `konum.jsonl` dosyasi (`hadith_location` satirlari:
`anchor`, `book_no`, `bab_no`, `ord`) ve ingest manifestinin `bab_katman` sayilari. Bab baglama
kendisi `hadis_kutub_hizala._bab_bagla` icindedir (OpenITI kitap > bab yapisi, AhmedBaset
kayitlarina numara ve metin hizalamasiyla); bu modul yalniz olcer ve esigi uygular.

Esik (plan Kapi 3): bir koleksiyonda kayitlarin >= %98'i bir baba bagliysa o koleksiyonda bab atfi
cozulur; altindaysa bab atiflari `evidence.cozum = 'kitap'`, `unresolved = true` ile kitap
duzeyinde aday kalir. Sayi yorumu `kitap_hadis_no` olan koleksiyonda (Muslim) bab atfi yoktur:
oran yine olculur ama karar `gerekmez` olur.

Rapor METIN ICERMEZ: yalniz capa numaralari, sayilar ve oranlar (kitap ve bab adi da yazilmaz).
"""

import collections
import sys
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage, zincir
from mutalaa_pipeline.anchor.hadith import h_coz
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.hadis_koleksiyonlari import KITAP_BAB, Tablo, tablo_oku
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.logs import json_baytlari
from mutalaa_pipeline.runctx import RunContext
from mutalaa_pipeline.staged import satirlari_akit
from mutalaa_pipeline.zincir import Calisma

ESIK: Final = Fraction(98, 100)
RAPOR_ADI: Final = "a19-bab-{koleksiyon}.json"
RAPOR_SURUMU: Final = 1

COZULUR: Final = "cozulur"
KITAP_DUZEYI: Final = "kitap_duzeyi_aday"
GEREKMEZ: Final = "gerekmez"


@dataclass(frozen=True)
class KonumSatiri:
    koleksiyon: str
    n: int
    kitap: int | None
    bab: int | None


def konum_satirlari(satirlar: Iterable[Mapping[str, object]]) -> list[KonumSatiri]:
    """`konum.jsonl` nesnelerinden; capa kanonik `h:` degilse `GirdiHatasi`."""
    sonuc: list[KonumSatiri] = []
    for s in satirlar:
        capa = s.get("anchor")
        cozulen = h_coz(capa) if isinstance(capa, str) else None
        if cozulen is None:
            raise GirdiHatasi("konum satiri: anchor kanonik h: capasi degil")
        kitap, bab = s.get("book_no"), s.get("bab_no")
        for ad, deger in (("book_no", kitap), ("bab_no", bab)):
            if deger is not None and (type(deger) is not int or deger < 0):
                raise GirdiHatasi(f"konum satiri: {ad} negatif olmayan tam sayi ya da null olmali")
        assert kitap is None or type(kitap) is int
        assert bab is None or type(bab) is int
        sonuc.append(KonumSatiri(cozulen[0], cozulen[1], kitap, bab))
    return sonuc


def _araliklar(sayilar: Sequence[int]) -> list[str]:
    """Sirali sayilar: ardisik olanlar `a-b` biciminde ozetlenir."""
    sonuc: list[str] = []
    baslangic = onceki = None
    for n in sorted(sayilar):
        if baslangic is None:
            baslangic = onceki = n
        elif onceki is not None and n == onceki + 1:
            onceki = n
        else:
            sonuc.append(str(baslangic) if baslangic == onceki else f"{baslangic}-{onceki}")
            baslangic = onceki = n
    if baslangic is not None:
        sonuc.append(str(baslangic) if baslangic == onceki else f"{baslangic}-{onceki}")
    return sonuc


def karar(oran: Fraction, yorum: str) -> str:
    """Esik kurali: `cozulur`, `kitap_duzeyi_aday` ya da (bab atfi olmayan yorumda) `gerekmez`."""
    if yorum != KITAP_BAB:
        return GEREKMEZ
    return COZULUR if oran >= ESIK else KITAP_DUZEYI


def koleksiyon_raporu(
    koleksiyon: str,
    satirlar: Sequence[KonumSatiri],
    tablo: Tablo,
    katman: Mapping[str, int] | None = None,
) -> dict[str, object]:
    """Tek koleksiyonun bab olcumu (metin yok)."""
    yorum = tablo.yorum(koleksiyon)
    if yorum is None:
        raise GirdiHatasi(f"{koleksiyon}: yorum tablosunda yok")
    toplam = len(satirlar)
    if toplam == 0:
        raise GirdiHatasi(f"{koleksiyon}: konum satiri yok")
    bagli = [s for s in satirlar if s.bab is not None]
    oran = Fraction(len(bagli), toplam)
    bolumler: dict[int | None, list[KonumSatiri]] = collections.defaultdict(list)
    for s in satirlar:
        bolumler[s.kitap].append(s)
    dusuk = []
    for kitap, ss in sorted(bolumler.items(), key=lambda kv: (kv[0] is None, kv[0] or 0)):
        b = sum(1 for s in ss if s.bab is not None)
        if Fraction(b, len(ss)) < ESIK:
            dusuk.append(
                {
                    "kitap_no": kitap,
                    "kayit": len(ss),
                    "bab_bagli": b,
                    "bab_orani": round(b / len(ss), 4),
                }
            )
    geri_adim = 0
    for ss in bolumler.values():
        onceki: int | None = None
        for s in sorted(ss, key=lambda x: x.n):
            if s.bab is None:
                continue
            if onceki is not None and s.bab < onceki:
                geri_adim += 1
            onceki = s.bab
    farkli_bab = {(s.kitap, s.bab) for s in bagli}
    bagsiz = [s.n for s in satirlar if s.bab is None]
    return {
        "surum": RAPOR_SURUMU,
        "koleksiyon": koleksiyon,
        "yorum": yorum,
        "kayit": toplam,
        "kitap_bolumu": len([k for k in bolumler if k is not None]),
        "kitapsiz_kayit": len(bolumler.get(None, [])),
        "bab_bagli": len(bagli),
        "bab_orani": round(float(oran), 5),
        "esik": float(ESIK),
        "esik_gecti": oran >= ESIK,
        "bab_atfi": karar(oran, yorum),
        "farkli_bab": len(farkli_bab),
        "bab_no_geri_adim": geri_adim,
        "bab_katman": dict(sorted((katman or {}).items())),
        "dusuk_bolumler": dusuk,
        "bab_yok": len(bagsiz),
        "bab_yok_capalar": [f"h:{koleksiyon}:{a}" for a in _araliklar(bagsiz)],
    }


def raporlar(
    satirlar: Iterable[KonumSatiri],
    tablo: Tablo,
    katmanlar: Mapping[str, Mapping[str, int]] | None = None,
) -> dict[str, dict[str, object]]:
    """Koleksiyon basina rapor (yorum tablosundaki sirayla; satiri olmayan koleksiyon atlanir)."""
    gruplar: dict[str, list[KonumSatiri]] = collections.defaultdict(list)
    for s in satirlar:
        gruplar[s.koleksiyon].append(s)
    return {
        k.slug: koleksiyon_raporu(k.slug, gruplar[k.slug], tablo, (katmanlar or {}).get(k.slug))
        for k in tablo.koleksiyonlar
        if k.slug in gruplar
    }


# --- komut ------------------------------------------------------------------------------------

KOMUT: Final = "qa hadis-bab"
KAYNAK: Final = "hadis-ahmedbaset"
KONUM_DOSYASI: Final = "konum.jsonl"


def _katmanlar(ingest: Calisma) -> dict[str, dict[str, int]]:
    """Ingest manifestinin `ayrintilar.kitaplar.<koleksiyon>.bab_katman` sayilari."""
    kitaplar = ingest.ayrinti("kitaplar")
    sonuc: dict[str, dict[str, int]] = {}
    if isinstance(kitaplar, dict):
        for ad, ozet in kitaplar.items():
            katman = ozet.get("bab_katman") if isinstance(ozet, dict) else None
            if isinstance(katman, dict):
                sonuc[str(ad)] = {str(k): v for k, v in katman.items() if type(v) is int and v >= 0}
    return sonuc


def rapor_uret(ctx: RunContext) -> dict[str, dict[str, object]]:
    """Son anchor calismasinin konumlarindan koleksiyon basina rapor (dosya yazmaz)."""
    anchor = zincir.son_calisma(
        ctx, KAYNAK, zincir.ANCHOR_ADIMI, ipucu="once ingest, normalize ve anchor"
    )
    zincir.saglam_olmali(ctx, anchor)
    ingest = zincir.son_calisma(ctx, KAYNAK, zincir.INGEST_ADIMI, ipucu="once ingest hadis")
    satirlar = konum_satirlari(
        s.veri for s in satirlari_akit(anchor.klasor / KONUM_DOSYASI, f"{KAYNAK} {KONUM_DOSYASI}")
    )
    sonuc = raporlar(satirlar, tablo_oku(), _katmanlar(ingest))
    if not sonuc:
        raise GirdiHatasi(f"{KAYNAK}: konum satiri yok")
    for r in sonuc.values():
        r["anchor_run"] = anchor.run_id
        r["ingest_run"] = ingest.run_id
    return sonuc


def _yaz(ctx: RunContext, ad: str, veri: bytes) -> str:
    klasor = ctx.veri_kok / "reports"
    klasor.mkdir(parents=True, exist_ok=True)
    hedef = klasor / ad
    gecici = klasor / (ad + ".tmp")
    gecici.write_bytes(veri)
    lineage.atomik_degistir(gecici, hedef)
    return lineage.goreli_yol(ctx.veri_kok, hedef)


def komut_hadis_bab(*, dry_run: bool, config: Path | None, kok: Path | None) -> int:
    """`qa hadis-bab`: `data/reports/a19-bab-<koleksiyon>.json`; cikis kodu 0 ya da 2."""

    def govde(ctx: RunContext) -> int:
        for koleksiyon, r in rapor_uret(ctx).items():
            if not dry_run:
                ctx.rapor_ek[f"bab_{koleksiyon}"] = _yaz(
                    ctx, RAPOR_ADI.format(koleksiyon=koleksiyon), json_baytlari(r)
                )
            sys.stdout.write(
                f"qa hadis-bab {koleksiyon}: {r['bab_bagli']}/{r['kayit']}"
                f" oran={r['bab_orani']} karar={r['bab_atfi']}\n"
            )
        if dry_run:
            sys.stdout.write("[dry-run: dosya yazilmadi]\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=KOMUT,
        adim="qa",
        kaynaklar=[KAYNAK],
        config=config,
        kok=kok,
        govde=govde,
        dry_run=dry_run,
    )
