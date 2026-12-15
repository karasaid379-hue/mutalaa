"""Kutub-i Sitte Arapca tabaninin uretimi (A19.7; K-53): ham baytlardan birimler.

Girdiler bayt ve `tanik.jsonl` satirlaridir (dosya sistemine dokunulmaz):

* `hadis-fawaz-ar`, `hadis-openiti` ve `hadis-fawaz-en` (Muslim numara tanigi) kendi ingest
  calismalarinda ham dosyadan `tanik.jsonl` uretir (`yardimci_satirlari`); AhmedBaset ingest'i
  bu satirlari okur (`fawaz_yapilari`, `openiti_yapilari`).
* `uret` her kitap icin numara ve bab kararini (`hadis_kutub_hizala`) birimlere cevirir. Birim
  metni AhmedBaset `arabic` degeridir: kod noktasi dizisi, hicbir donusum yok (`metin_degismez`).

`uret` G-BUT yeniden uretiminin de tek yoludur: ayni baytlar ayni birimleri verir.
Basliklar (kitap ve bab adlari) kendi urettigimiz ustveridir: ilk kayitta NFC uygulanir.
"""

import json
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import lineage
from mutalaa_pipeline.anchor import kanonik_metin
from mutalaa_pipeline.anchor.hadith import h_capa
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest.arsiv_guvenli import GuvenliZip, docx_paragraflari
from mutalaa_pipeline.ingest.base import StagedUnit
from mutalaa_pipeline.ingest.hadis_kutub_hizala import (
    YONTEM_ADI,
    YONTEM_SURUMU,
    Birim,
    KitapSonucu,
    kitabi_isle,
    numara_baglari,
)
from mutalaa_pipeline.ingest.hadis_kutub_oku import (
    AB_CIKARICI_ADI,
    AB_CIKARICI_SURUMU,
    FAWAZ_CIKARICI_ADI,
    FAWAZ_CIKARICI_SURUMU,
    OPENITI_CIKARICI_ADI,
    OPENITI_CIKARICI_SURUMU,
    AbKitabi,
    FawazKayit,
    OpenitiBlok,
    OpenitiYapi,
    ab_oku,
    fawaz_oku,
    normalize_en,
    openiti_oku,
)
from mutalaa_pipeline.staged import Satir

KODLAMA = "utf-8"
TANIK_ANAHTARI = ("koleksiyon", "tur", "sira")
# Kaynak metinde bulunan, metin_degismez oldugu icin DUZELTILMEYEN ama gozden gecirilmis
# anormal karakterler (Latin harf, sekme gibi denetim karakteri): `(capa, konum, kod noktasi)`.
KARARLAR_DOSYASI: Final = Path(__file__).with_name("hadis_kutub_kararlar.json")


def _kitap(koleksiyon: str) -> kayitlar.KutubKitabi:
    return next(k for k in kayitlar.KUTUB_KITAPLARI if k.koleksiyon == koleksiyon)


# --- girdi kaynaklarinin tanik.jsonl satirlari ---------------------------------------------------


def fawaz_satirlari(hamlar: Mapping[str, bytes]) -> list[dict[str, object]]:
    """`tanik.jsonl`: her fawaz kaydi `{koleksiyon, tur, sira, numara, tam, norm}`."""
    sonuc: list[dict[str, object]] = []
    for k in kayitlar.KUTUB_KITAPLARI:
        for sira, r in enumerate(fawaz_oku(hamlar[k.fawaz_dosya], k.fawaz_dosya), start=1):
            sonuc.append(
                {
                    "koleksiyon": k.koleksiyon,
                    "tur": "kayit",
                    "sira": sira,
                    "numara": r.numara,
                    "tam": r.tam,
                    "norm": r.norm,
                }
            )
    return sonuc


def ingilizce_satirlari(hamlar: Mapping[str, bytes]) -> list[dict[str, object]]:
    """`hadis-fawaz-en` `tanik.jsonl`: fawaz satirlariyla ayni bicim, `norm` = `normalize_en`."""
    sonuc: list[dict[str, object]] = []
    for k in kayitlar.KUTUB_KITAPLARI:
        if k.ingilizce_dosya is None:
            continue
        okunan = fawaz_oku(hamlar[k.ingilizce_dosya], k.ingilizce_dosya, normalize_en)
        for sira, r in enumerate(okunan, start=1):
            sonuc.append(
                {
                    "koleksiyon": k.koleksiyon,
                    "tur": "kayit",
                    "sira": sira,
                    "numara": r.numara,
                    "tam": r.tam,
                    "norm": r.norm,
                }
            )
    return sonuc


_FAWAZ_TR_KOLEKSIYONU: Final = {
    "tur-tirmidhi.json": "tirmizi",
    "tur-ibnmajah.json": "ibn-mace",
    "tur-abudawud.json": "ebu-davud",
}


def fawaz_turkce_satirlari(hamlar: Mapping[str, bytes]) -> list[dict[str, object]]:
    """fawazahmed0 Turkce taniginin `tanik.jsonl` satirlari (`numara` -> metin)."""
    sonuc: list[dict[str, object]] = []
    for ad, ham in hamlar.items():
        koleksiyon = _FAWAZ_TR_KOLEKSIYONU.get(ad)
        if koleksiyon is None:
            raise GirdiHatasi(f"{ad}: bilinmeyen fawaz Turkce dosyasi")
        try:
            # Numara kesirli olabilir (3604.02): yazildigi gibi metin olarak okunur.
            veri = json.loads(ham.decode(KODLAMA), parse_float=str, parse_int=str)
            assert isinstance(veri, dict)
            for sira, h in enumerate(veri["hadiths"], start=1):
                numara, metin = h["hadithnumber"], h["text"]
                assert isinstance(metin, str) and isinstance(numara, str)
                tam, _, kesir = numara.partition(".")
                yazi = numara if kesir.strip("0") else tam
                sonuc.append(
                    {
                        "koleksiyon": koleksiyon,
                        "tur": "kayit",
                        "sira": sira,
                        "numara": yazi,
                        "metin": metin,
                    }
                )
        except (UnicodeDecodeError, AssertionError, KeyError, TypeError, ValueError):
            raise GirdiHatasi(f"{ad}: beklenen bicimde degil") from None
    return sonuc


def ocr_satirlari(
    hamlar: Mapping[str, bytes], koleksiyon: str = "buhari"
) -> list[dict[str, object]]:
    """OCR metninin bos olmayan satirlari; `sira` 1 tabanli satir numarasidir.

    Birden cok dosya adlarina gore siralanip `cat` gibi (araya ayirac koymadan) birlestirilir;
    `sira` birlesik metindeki satir numarasidir.
    """
    parcalar: list[str] = []
    for ad in sorted(hamlar):
        try:
            parcalar.append(hamlar[ad].decode(KODLAMA))
        except UnicodeDecodeError:
            raise GirdiHatasi(f"{ad}: UTF-8 degil") from None
    satirlar = "".join(parcalar).replace("\r\n", "\n").replace("\r", "\n").split("\n")
    return [
        {"koleksiyon": koleksiyon, "tur": "satir", "sira": no, "metin": s}
        for no, s in enumerate(satirlar, start=1)
        if s.strip()
    ]


def docx_satirlari(hamlar: Mapping[str, bytes]) -> list[dict[str, object]]:
    """Davudoglu DOCX ciltlerinin bos olmayan paragraflari (`cilt` 1 tabanli, `sira` genel sira)."""
    sonuc: list[dict[str, object]] = []
    for ad in sorted(hamlar, key=lambda a: int("".join(c for c in a if "0" <= c <= "9") or "0")):
        cilt = int("".join(c for c in ad if "0" <= c <= "9") or "0")
        for p in docx_paragraflari(GuvenliZip(hamlar[ad])):
            if p.strip():
                sonuc.append(
                    {
                        "koleksiyon": "muslim",
                        "tur": "paragraf",
                        "cilt": cilt,
                        "sira": len(sonuc) + 1,
                        "metin": p,
                    }
                )
    return sonuc


def yardimci_satirlari(slug: str, hamlar: Mapping[str, bytes]) -> list[dict[str, object]]:
    """Girdi kaynaginin `tanik.jsonl` satirlari."""
    uretici = {
        kayitlar.HADIS_FAWAZ_TR: fawaz_turkce_satirlari,
        kayitlar.BUHARI_OCR: ocr_satirlari,
        kayitlar.HADIS_FAWAZ_TR_SUNEN: fawaz_turkce_satirlari,
        kayitlar.IBN_MACE_OCR2: lambda h: ocr_satirlari(h, "ibn-mace"),
        kayitlar.EBU_DAVUD_YEDEK: lambda h: ocr_satirlari(h, "ebu-davud"),
        kayitlar.MUSLIM_DOCX: docx_satirlari,
        kayitlar.HADIS_FAWAZ: fawaz_satirlari,
        kayitlar.HADIS_OPENITI: openiti_satirlari,
        kayitlar.HADIS_FAWAZ_EN: ingilizce_satirlari,
    }[slug]
    return uretici(hamlar)


def openiti_satirlari(hamlar: Mapping[str, bytes]) -> list[dict[str, object]]:
    """`tanik.jsonl`: `blok`, `kitap` ve `bab` satirlari (basliklar NFC'lenmeden, oldugu gibi)."""
    sonuc: list[dict[str, object]] = []
    for k in kayitlar.KUTUB_KITAPLARI:
        try:
            metin = hamlar[k.openiti_dosya].decode(KODLAMA)
        except UnicodeDecodeError:
            raise GirdiHatasi(f"{k.openiti_dosya}: UTF-8 degil") from None
        yapi = openiti_oku(metin, k.kisa, k.openiti_dosya)
        for sira, b in enumerate(yapi.bloklar, start=1):
            sonuc.append(
                {
                    "koleksiyon": k.koleksiyon,
                    "tur": "blok",
                    "sira": sira,
                    "no": b.no,
                    "kitap": b.kitap,
                    "bab": b.bab,
                    "norm": b.norm,
                }
            )
        for kitap, baslik in sorted(yapi.kitaplar.items()):
            sonuc.append(
                {
                    "koleksiyon": k.koleksiyon,
                    "tur": "kitap",
                    "sira": kitap,
                    "kitap": kitap,
                    "baslik": baslik,
                }
            )
        for sira, ((kitap, bab), baslik) in enumerate(sorted(yapi.babler.items()), start=1):
            sonuc.append(
                {
                    "koleksiyon": k.koleksiyon,
                    "tur": "bab",
                    "sira": sira,
                    "kitap": kitap,
                    "bab": bab,
                    "baslik": baslik,
                }
            )
    return sonuc


def _sayi_ya_da_none(s: Satir, alan: str) -> int | None:
    deger = s.veri.get(alan)
    if deger is None:
        return None
    return s.sayi(alan)


def fawaz_yapilari(satirlar: Sequence[Satir]) -> dict[str, tuple[FawazKayit, ...]]:
    """`tanik.jsonl` satirlarindan koleksiyon basina fawaz kayitlari (dosya sirasiyla)."""
    kovalar: dict[str, list[tuple[int, FawazKayit]]] = {}
    for s in satirlar:
        if s.metin("tur") != "kayit" or not isinstance(s.veri.get("tam"), bool):
            raise GirdiHatasi(f"{s.etiket}: satir {s.no}: fawaz satiri gecersiz")
        kayit = FawazKayit(s.metin("numara"), s.veri["tam"] is True, s.metin("norm"))
        kovalar.setdefault(s.metin("koleksiyon"), []).append((s.sayi("sira"), kayit))
    return {
        c: tuple(k for _, k in sorted(liste, key=lambda p: p[0])) for c, liste in kovalar.items()
    }


def openiti_yapilari(satirlar: Sequence[Satir]) -> dict[str, OpenitiYapi]:
    """`tanik.jsonl` satirlarindan koleksiyon basina OpenITI yapisi."""
    bloklar: dict[str, list[tuple[int, OpenitiBlok]]] = {}
    kitaplar: dict[str, dict[int, str]] = {}
    babler: dict[str, dict[tuple[int, int], str]] = {}
    for s in satirlar:
        c, tur = s.metin("koleksiyon"), s.metin("tur")
        if tur == "blok":
            blok = OpenitiBlok(
                s.sayi("no"), s.sayi("kitap"), _sayi_ya_da_none(s, "bab"), s.metin("norm")
            )
            bloklar.setdefault(c, []).append((s.sayi("sira"), blok))
        elif tur == "kitap":
            kitaplar.setdefault(c, {})[s.sayi("kitap")] = s.metin("baslik")
        elif tur == "bab":
            babler.setdefault(c, {})[(s.sayi("kitap"), s.sayi("bab"))] = s.metin("baslik")
        else:
            raise GirdiHatasi(f"{s.etiket}: satir {s.no}: OpenITI satir turu gecersiz")
    return {
        c: OpenitiYapi(
            tuple(b for _, b in sorted(liste, key=lambda p: p[0])),
            kitaplar.get(c, {}),
            babler.get(c, {}),
        )
        for c, liste in bloklar.items()
    }


# --- birim uretimi ------------------------------------------------------------------------------


@dataclass
class KitapUretimi:
    kitap: kayitlar.KutubKitabi
    ab: AbKitabi
    sonuc: KitapSonucu
    ham_sha256: str


def _bolum_adi(ab: AbKitabi, bolum: int | None) -> str | None:
    ad = ab.bolumler.get(bolum)
    return kanonik_metin(ad) if ad else None


def uret(
    ab_hamlar: Mapping[str, bytes],
    fawaz: Mapping[str, tuple[FawazKayit, ...]],
    openiti: Mapping[str, OpenitiYapi],
    ingilizce: Mapping[str, tuple[FawazKayit, ...]],
) -> list[KitapUretimi]:
    """Alti kitabin AhmedBaset kayitlari: numara, basili numara ve bab kararlari."""
    sonuc: list[KitapUretimi] = []
    for k in kayitlar.KUTUB_KITAPLARI:
        if k.koleksiyon not in fawaz or k.koleksiyon not in openiti:
            raise GirdiHatasi(f"{k.koleksiyon}: fawaz ya da OpenITI girdisi yok")
        if k.ingilizce_dosya is not None and k.koleksiyon not in ingilizce:
            raise GirdiHatasi(f"{k.koleksiyon}: Ingilizce numara tanigi yok")
        ab = ab_oku(ab_hamlar[k.ab_dosya], k.ab_dosya)
        islenen = kitabi_isle(
            ab,
            fawaz[k.koleksiyon],
            openiti[k.koleksiyon],
            openiti_numara_guvenilir=k.sistem != kayitlar.DARUSSALAM_SISTEMI,
            ingilizce=ingilizce.get(k.koleksiyon, ()),
        )
        sonuc.append(KitapUretimi(k, ab, islenen, lineage.sha256_bayt(ab_hamlar[k.ab_dosya])))
    return sonuc


def birimler(
    uretimler: Sequence[KitapUretimi], tanik_ozetleri: Mapping[str, str]
) -> list[StagedUnit]:
    """`StagedUnit` listesi: metin AhmedBaset `arabic` degeri, nitelikler numara ve bab sonucu."""
    sonuc: list[StagedUnit] = []
    for u in uretimler:
        k = u.kitap
        baglar = numara_baglari(u.sonuc.birimler)
        satirlar: dict[int, list[list[object]]] = {}
        for numara, n, iliski, sira in baglar:
            satirlar.setdefault(n, []).append([numara, iliski, sira])
        for b in u.sonuc.birimler:
            kayit = u.ab.kayitlar[b.sira]
            ek = b.ek_neden
            sonuc.append(
                StagedUnit(
                    anchor=h_capa(k.koleksiyon, b.n),
                    text=kayit.metin,
                    attrs=_nitelikler(u, b, satirlar.get(b.n, [])),
                    provenance={
                        "ham_sha256": u.ham_sha256,
                        "ham_dosya": k.ab_dosya,
                        "kodlama": KODLAMA,
                        "cikarici": AB_CIKARICI_ADI,
                        "cikarici_surumu": AB_CIKARICI_SURUMU,
                        "kaynak_kaydi": {
                            "id": kayit.id,
                            "idInBook": kayit.id_in_book,
                            "chapterId": kayit.bolum,
                        },
                        "numara": {
                            "yontem": YONTEM_ADI,
                            "yontem_surumu": YONTEM_SURUMU,
                            "tur": "ek" if ek else "baski",
                            "neden": ek,
                            "hizalama": b.hizalama,
                            "metin_sinyali": b.metin_sinyali,
                            "kaynak": b.numara_kaynagi,
                            "openiti_tanigi": b.tanik,
                            "ingilizce_tanigi": b.ingilizce_tanigi,
                            "fawaz_cikarici": [FAWAZ_CIKARICI_ADI, FAWAZ_CIKARICI_SURUMU],
                            "openiti_cikarici": [OPENITI_CIKARICI_ADI, OPENITI_CIKARICI_SURUMU],
                            "tanik_sha256": dict(tanik_ozetleri),
                        },
                        "bab": {"yontem": b.bab_yontemi},
                    },
                )
            )
    return sonuc


def _nitelikler(u: KitapUretimi, b: Birim, numaralar: list[list[object]]) -> dict[str, object]:
    return {
        "no": b.n,
        "kitap_no": b.bolum,
        "kitap_adi": _bolum_adi(u.ab, b.bolum),
        "bab_no": b.bab_no,
        "bab_adi": kanonik_metin(b.bab_adi) if b.bab_adi else None,
        "numaralar": numaralar,  # [numara, iliski, ord]; sistem koleksiyonun taban sistemidir
        "ek_neden": b.ek_neden,
    }


def ozet(uretimler: Sequence[KitapUretimi]) -> dict[str, object]:
    """Manifest ayrintisi: koleksiyon basina sayilar (metin yok)."""
    return {u.kitap.koleksiyon: u.sonuc.ozet for u in uretimler}


_KOD_DESENI: Final = re.compile(r"U\+[0-9A-F]{4,6}")


def kararlar_oku(yol: Path | None = None) -> frozenset[tuple[str, int, int]]:
    """Gozden gecirilmis kaynak anomalileri: `{(capa, kod noktasi konumu, kod noktasi)}`."""
    try:
        veri = kati_json((yol or KARARLAR_DOSYASI).read_bytes().decode("utf-8"))
        assert isinstance(veri, dict)
        sonuc: set[tuple[str, int, int]] = set()
        for k in veri["istisnalar"]:
            kod = k["kod_noktasi"]
            if (
                not isinstance(k["anchor"], str)
                or type(k["konum"]) is not int
                or not isinstance(kod, str)
                or _KOD_DESENI.fullmatch(kod) is None
                or not isinstance(k["neden"], str)
            ):
                raise ValueError
            sonuc.add((k["anchor"], k["konum"], int(kod[2:], 16)))
        return frozenset(sonuc)
    except (OSError, UnicodeDecodeError, AssertionError, KeyError, TypeError, ValueError):
        raise GirdiHatasi("hadis_kutub_kararlar.json okunamadi ya da bicimi gecersiz") from None
