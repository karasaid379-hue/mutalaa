"""Hadis koleksiyon tablosu (A19 Kapi 3): sayi yorumu ve takma adlar.

Veri dosyasi: `shared/data/hadis-koleksiyonlari.json`.

Yorum: sayinin atifta ne anlama geldigi (Concordance usulu, ISNAD 2 kaynakli).

* `kitap_bab`: kitap adi + bab numarasi (Buhari ve dort Sunen);
* `kitap_hadis_no`: kitap adi + hadis numarasi (Muslim);
* `sure_no`: Tefsir bolumunde sure numarasi (`ozel_bolumler`).

Tablo veri dosyasidir; veritabani gocu gerektirmez. Dosya hatalari `GirdiHatasi` verir (cikis 2).
Hata iletileri yalniz alan yolu tasir.
"""

import re
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline.anchor.hadith import KOLEKSIYONLAR
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json

DEPO_KOKU: Final = Path(__file__).resolve().parents[3]
TABLO_YOLU: Final = DEPO_KOKU / "shared" / "data" / "hadis-koleksiyonlari.json"
TABLO_SURUMU: Final = 1

KITAP_BAB: Final = "kitap_bab"
KITAP_HADIS_NO: Final = "kitap_hadis_no"
SURE_NO: Final = "sure_no"
KOLEKSIYON_YORUMLARI: Final = (KITAP_BAB, KITAP_HADIS_NO)
OZEL_YORUMLAR: Final = (SURE_NO,)

_KAYNAK_ANAHTARI: Final = re.compile(r"[a-z0-9][a-z0-9.-]*")
_URL: Final = re.compile(r"https://[!-~]+")


@dataclass(frozen=True, slots=True)
class Kaynak:
    anahtar: str
    ad: str
    url: str | None
    dogrulandi: bool
    dogrulama: str


@dataclass(frozen=True, slots=True)
class Koleksiyon:
    slug: str
    adlar: tuple[str, ...]
    yorum: str
    kaynak: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class OzelBolum:
    kitap: str
    yorum: str
    kaynak: tuple[str, ...]
    aciklama: str


@dataclass(frozen=True, slots=True)
class Tablo:
    kaynaklar: Mapping[str, Kaynak]
    koleksiyonlar: tuple[Koleksiyon, ...]
    ozel_bolumler: tuple[OzelBolum, ...]

    def koleksiyon(self, slug: str) -> Koleksiyon | None:
        return next((k for k in self.koleksiyonlar if k.slug == slug), None)

    def yorum(self, slug: str, kitap_adi: str | None = None) -> str | None:
        """Atifta sayinin yorumu; `kitap_adi` ozel bolumle ayniysa o bolumun yorumu."""
        k = self.koleksiyon(slug)
        if k is None:
            return None
        if kitap_adi is not None:
            for o in self.ozel_bolumler:
                if o.kitap == kitap_adi:
                    return o.yorum
        return k.yorum


def _hata(yol: str, neden: str) -> GirdiHatasi:
    return GirdiHatasi(f"hadis-koleksiyonlari.json: {yol}: {neden}")


def _nesne(deger: object, yol: str, anahtarlar: frozenset[str]) -> dict[str, object]:
    if not isinstance(deger, dict):
        raise _hata(yol, "nesne bekleniyor")
    if set(deger) != anahtarlar:
        raise _hata(yol, "alan kumesi beklenen degil")
    return deger


def _metin(deger: object, yol: str) -> str:
    if not isinstance(deger, str) or not deger.strip():
        raise _hata(yol, "bos olmayan metin bekleniyor")
    return deger


def _metin_listesi(deger: object, yol: str) -> tuple[str, ...]:
    if not isinstance(deger, list) or not deger:
        raise _hata(yol, "bos olmayan liste bekleniyor")
    sonuc = tuple(_metin(x, f"{yol}[{i}]") for i, x in enumerate(deger))
    if len(set(sonuc)) != len(sonuc):
        raise _hata(yol, "yinelenen deger")
    return sonuc


def _kaynaklar(deger: object) -> dict[str, Kaynak]:
    if not isinstance(deger, dict) or not deger:
        raise _hata("kaynaklar", "bos olmayan nesne bekleniyor")
    sonuc: dict[str, Kaynak] = {}
    for anahtar, ham in deger.items():
        yol = f"kaynaklar.{anahtar}"
        if _KAYNAK_ANAHTARI.fullmatch(anahtar) is None:
            raise _hata(yol, "anahtar gecersiz")
        o = _nesne(ham, yol, frozenset({"ad", "url", "dogrulandi", "dogrulama"}))
        url = o["url"]
        if url is not None and (not isinstance(url, str) or _URL.fullmatch(url) is None):
            raise _hata(f"{yol}.url", "https adresi ya da null bekleniyor")
        if type(o["dogrulandi"]) is not bool:
            raise _hata(f"{yol}.dogrulandi", "bool bekleniyor")
        if o["dogrulandi"] and url is None:
            raise _hata(f"{yol}.dogrulandi", "dogrulanmis kaynagin adresi olmali")
        sonuc[anahtar] = Kaynak(
            anahtar,
            _metin(o["ad"], f"{yol}.ad"),
            url,
            o["dogrulandi"],
            _metin(o["dogrulama"], f"{yol}.dogrulama"),
        )
    return sonuc


def _kaynak_basvurulari(
    deger: object, yol: str, kaynaklar: Mapping[str, Kaynak]
) -> tuple[str, ...]:
    liste = _metin_listesi(deger, yol)
    for k in liste:
        if k not in kaynaklar:
            raise _hata(yol, "kaynaklar icinde olmayan anahtar")
    return liste


def tablo_oku(yol: Path | None = None) -> Tablo:
    """Tabloyu okur ve dogrular; `yol` depo kokunun icinde olmali (aksi `ValueError`)."""
    kaynak_yolu = TABLO_YOLU if yol is None else yol.resolve()
    if yol is not None and not kaynak_yolu.is_relative_to(DEPO_KOKU):
        raise ValueError("hadis koleksiyon tablosu depo kokunun disinda olamaz")
    try:
        ham = kati_json(kaynak_yolu.read_bytes().decode("utf-8"))
    except (OSError, UnicodeDecodeError):
        raise GirdiHatasi("hadis-koleksiyonlari.json okunamadi") from None
    govde = _nesne(
        ham,
        "tablo",
        frozenset({"surum", "aciklama", "kaynaklar", "koleksiyonlar", "ozel_bolumler"}),
    )
    if govde["surum"] != TABLO_SURUMU or type(govde["surum"]) is not int:
        raise _hata("surum", f"{TABLO_SURUMU} olmali")
    _metin(govde["aciklama"], "aciklama")
    kaynaklar = _kaynaklar(govde["kaynaklar"])

    ham_koleksiyonlar = govde["koleksiyonlar"]
    if not isinstance(ham_koleksiyonlar, list) or not ham_koleksiyonlar:
        raise _hata("koleksiyonlar", "bos olmayan liste bekleniyor")
    koleksiyonlar: list[Koleksiyon] = []
    for i, ham_k in enumerate(ham_koleksiyonlar):
        yol_k = f"koleksiyonlar[{i}]"
        o = _nesne(ham_k, yol_k, frozenset({"slug", "adlar", "yorum", "kaynak"}))
        slug = _metin(o["slug"], f"{yol_k}.slug")
        if slug not in KOLEKSIYONLAR:
            raise _hata(f"{yol_k}.slug", "kapali koleksiyon listesinde yok")
        if o["yorum"] not in KOLEKSIYON_YORUMLARI:
            raise _hata(f"{yol_k}.yorum", "bilinmeyen yorum")
        koleksiyonlar.append(
            Koleksiyon(
                slug,
                _metin_listesi(o["adlar"], f"{yol_k}.adlar"),
                str(o["yorum"]),
                _kaynak_basvurulari(o["kaynak"], f"{yol_k}.kaynak", kaynaklar),
            )
        )
    slug_listesi = [k.slug for k in koleksiyonlar]
    if len(set(slug_listesi)) != len(slug_listesi):
        raise _hata("koleksiyonlar", "yinelenen slug")
    tum_adlar = [a for k in koleksiyonlar for a in k.adlar]
    if len(set(tum_adlar)) != len(tum_adlar):
        raise _hata("koleksiyonlar", "takma ad birden cok koleksiyonda")

    ham_ozel = govde["ozel_bolumler"]
    if not isinstance(ham_ozel, list):
        raise _hata("ozel_bolumler", "liste bekleniyor")
    ozel: list[OzelBolum] = []
    for i, ham_o in enumerate(ham_ozel):
        yol_o = f"ozel_bolumler[{i}]"
        o = _nesne(ham_o, yol_o, frozenset({"kitap", "yorum", "kaynak", "not"}))
        if o["yorum"] not in OZEL_YORUMLAR:
            raise _hata(f"{yol_o}.yorum", "bilinmeyen yorum")
        ozel.append(
            OzelBolum(
                _metin(o["kitap"], f"{yol_o}.kitap"),
                str(o["yorum"]),
                _kaynak_basvurulari(o["kaynak"], f"{yol_o}.kaynak", kaynaklar),
                _metin(o["not"], f"{yol_o}.not"),
            )
        )
    return Tablo(kaynaklar, tuple(koleksiyonlar), tuple(ozel))


# --- kitap adlari (uretilmis veri dosyasi) ------------------------------------------------

KITAP_ADLARI_YOLU: Final = DEPO_KOKU / "shared" / "data" / "hadis-kitap-adlari.json"
KITAP_ADLARI_SURUMU: Final = 1


@dataclass(frozen=True, slots=True)
class KitapAdi:
    """Bir koleksiyonun kitabi: `ar` AhmedBaset bolum basligi, `tr` Turkce atif adlari."""

    kitap_no: int
    ar: str
    tr: tuple[str, ...]


def kitap_adlari_oku(yol: Path | None = None) -> dict[str, tuple[KitapAdi, ...]]:
    """`shared/data/hadis-kitap-adlari.json`: koleksiyon -> kitaplar (kitap numarasi artan).

    Dosya `enrich hadith-refs --ad-tablosu-uret` ile uretilir; `tr` listesini insan genisletebilir.
    """
    kaynak_yolu = KITAP_ADLARI_YOLU if yol is None else yol.resolve()
    if yol is not None and not kaynak_yolu.is_relative_to(DEPO_KOKU):
        raise ValueError("hadis kitap adlari tablosu depo kokunun disinda olamaz")
    try:
        ham = kati_json(kaynak_yolu.read_bytes().decode("utf-8"))
    except (OSError, UnicodeDecodeError):
        raise GirdiHatasi("hadis-kitap-adlari.json okunamadi (once --ad-tablosu-uret)") from None
    govde = _nesne(ham, "tablo", frozenset({"surum", "aciklama", "koleksiyonlar"}))
    if govde["surum"] != KITAP_ADLARI_SURUMU or type(govde["surum"]) is not int:
        raise _hata("surum", f"{KITAP_ADLARI_SURUMU} olmali")
    _metin(govde["aciklama"], "aciklama")
    koleksiyonlar = govde["koleksiyonlar"]
    if not isinstance(koleksiyonlar, dict) or not koleksiyonlar:
        raise _hata("koleksiyonlar", "bos olmayan nesne bekleniyor")
    sonuc: dict[str, tuple[KitapAdi, ...]] = {}
    for slug, liste in koleksiyonlar.items():
        if slug not in KOLEKSIYONLAR or not isinstance(liste, list):
            raise _hata(f"koleksiyonlar.{slug}", "koleksiyon ya da liste gecersiz")
        kitaplar: list[KitapAdi] = []
        for i, ham_k in enumerate(liste):
            yol_k = f"koleksiyonlar.{slug}[{i}]"
            o = _nesne(ham_k, yol_k, frozenset({"kitap_no", "ar", "tr"}))
            no = o["kitap_no"]
            if type(no) is not int or no < 0:
                raise _hata(f"{yol_k}.kitap_no", "negatif olmayan tam sayi bekleniyor")
            tr = o["tr"]
            if not isinstance(tr, list) or any(not isinstance(x, str) or not x.strip() for x in tr):
                raise _hata(f"{yol_k}.tr", "metin listesi bekleniyor")
            kitaplar.append(KitapAdi(no, _metin(o["ar"], f"{yol_k}.ar"), tuple(tr)))
        numaralar = [k.kitap_no for k in kitaplar]
        if numaralar != sorted(set(numaralar)):
            raise _hata(f"koleksiyonlar.{slug}", "kitap numaralari artan ve tekil olmali")
        sonuc[slug] = tuple(kitaplar)
    return sonuc
