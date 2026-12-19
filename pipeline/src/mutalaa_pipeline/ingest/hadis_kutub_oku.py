"""Kutub-i Sitte Arapca girdilerinin okunmasi (A19.7; K-53): AhmedBaset, fawaz, OpenITI.

Yalniz bicim cozer; numara ve bab karari `hadis_kutub_hizala.py` icindedir.

* AhmedBaset (`hadis-ahmedbaset`, `metin_degismez`): JSON kod cozumunden sonraki `arabic` degeri
  hicbir donusum olmadan birim metnidir (NFC, kirpma, silme yok). `idInBook` baski numarasi
  degildir; yalniz siralama ve iz icindir.
* fawaz (`hadis-fawaz-ar`): `hadithnumber` yazildigi gibi metin olarak okunur; yalniz NUMARA ve
  eslesme icin `ar_norm` tutulur (metin kaynagi degildir).
* OpenITI (`hadis-openiti`): mARkdown baslik duzeylerinden kitap, bab ve numarali hadis bloklari;
  yalniz bab yapisi ve tanik icindir.

Hata iletileri yalniz dosya, alan adi ve sayi tasir; metin yazmaz.
"""

import json
import re
import string
from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.normalize import normalize_ar

AB_CIKARICI_ADI: Final = "hadis-ahmedbaset-json"
AB_CIKARICI_SURUMU: Final = "1"
FAWAZ_CIKARICI_ADI: Final = "hadis-fawaz-json"
FAWAZ_CIKARICI_SURUMU: Final = "1"
OPENITI_CIKARICI_ADI: Final = "hadis-openiti-markdown"
OPENITI_CIKARICI_SURUMU: Final = "1"


# --- AhmedBaset -------------------------------------------------------------------------------


@dataclass(frozen=True)
class AbKayit:
    id: int
    id_in_book: int
    bolum: int | None  # `chapterId`: kitap numarasi (0: Muslim ve Ibn Mace mukaddimesi)
    metin: str
    # `english` alani yalniz numara taniginda (`hadis-fawaz-en` ile) karsilastirilir; yuklenmez.
    en_tam: str = ""  # `normalize_en(narrator + text)`
    en_govde: str = ""  # `normalize_en(text)`


_EN_KUCULT: Final = str.maketrans(string.ascii_uppercase, string.ascii_lowercase)
_EN_AYRAC: Final = re.compile(r"[^a-z0-9]+")


def normalize_en(metin: str) -> str:
    """Ingilizce tanik karsilastirma bicimi: ASCII kucuk harf (yerel ayarsiz), harf ve rakam."""
    return " ".join(_EN_AYRAC.sub(" ", metin.translate(_EN_KUCULT)).split())


def _ingilizce(deger: object) -> tuple[str, str]:
    if not isinstance(deger, dict):
        return "", ""
    ravi = deger.get("narrator")
    govde = deger.get("text")
    g = govde if isinstance(govde, str) else ""
    r = ravi if isinstance(ravi, str) else ""
    return normalize_en(f"{r} {g}"), normalize_en(g)


@dataclass(frozen=True)
class AbKitabi:
    kayitlar: tuple[AbKayit, ...]  # numara sirasi: mukaddime bolumu (0) basta
    bolumler: dict[int | None, str]  # bolum numarasi -> kitap adi


def _ab_hata(dosya: str, neden: str) -> GirdiHatasi:
    return GirdiHatasi(f"{dosya}: AhmedBaset bicimi gecersiz: {neden}")


def _tam_sayi(deger: object) -> int | None:
    return deger if type(deger) is int else None


def ab_oku(ham: bytes, dosya: str) -> AbKitabi:
    """AhmedBaset kitap dosyasi; `arabic` degeri kod noktasi dizisi olarak aynen alinir."""
    try:
        veri = json.loads(ham.decode("utf-8"))
        hadisler = veri["hadiths"]
        bolumler_ham = veri["chapters"]
    except (UnicodeDecodeError, ValueError, KeyError, TypeError):
        raise _ab_hata(dosya, "JSON okunamadi ya da hadiths/chapters yok") from None
    if not isinstance(hadisler, list) or not isinstance(bolumler_ham, list):
        raise _ab_hata(dosya, "hadiths ve chapters liste olmali")
    bolumler: dict[int | None, str] = {}
    for b in bolumler_ham:
        ad = b.get("arabic") if isinstance(b, dict) else None
        no = b.get("id") if isinstance(b, dict) else None
        if not isinstance(ad, str) or (no is not None and _tam_sayi(no) is None):
            raise _ab_hata(dosya, "chapters kaydi")
        if no in bolumler:
            raise _ab_hata(dosya, "chapters numarasi yinelenmis")
        bolumler[no] = ad
    kayitlar: list[AbKayit] = []
    for sira, h in enumerate(hadisler, start=1):
        if not isinstance(h, dict):
            raise _ab_hata(dosya, f"kayit {sira}")
        kimlik, ic, bolum, metin = (
            h.get("id"),
            h.get("idInBook"),
            h.get("chapterId"),
            h.get("arabic"),
        )
        if (
            _tam_sayi(kimlik) is None
            or _tam_sayi(ic) is None
            or (bolum is not None and _tam_sayi(bolum) is None)
            or not isinstance(metin, str)
        ):
            raise _ab_hata(dosya, f"kayit {sira}: alan turu")
        assert type(kimlik) is int and type(ic) is int
        kayitlar.append(AbKayit(kimlik, ic, bolum, metin, *_ingilizce(h.get("english"))))
    if len({k.id_in_book for k in kayitlar}) != len(kayitlar):
        raise _ab_hata(dosya, "idInBook yinelenmis")
    # Mukaddime (chapterId 0) dosyanin sonundadir; baski sirasinda basta durur.
    sirali = [k for k in kayitlar if k.bolum == 0] + [k for k in kayitlar if k.bolum != 0]
    return AbKitabi(tuple(sirali), bolumler)


# --- fawaz ------------------------------------------------------------------------------------


# ASCII rakam ve en cok bir ondalik kesir; ustel gosterim, alt cizgi, bosluk, isaret ve ASCII
# disi rakam (Decimal bunlari kabul eder) reddedilir.
_FAWAZ_NUMARA: Final = re.compile(r"[0-9]+(\.[0-9]+)?")


@dataclass(frozen=True)
class FawazKayit:
    numara: str  # yazildigi gibi ("402", "402.2"); tam sayilar kanonik
    tam: bool  # kesirsiz mi
    norm: str  # `ar_norm`; bos metin: ""


def fawaz_oku(
    ham: bytes, dosya: str, normalle: Callable[[str], str] = normalize_ar
) -> tuple[FawazKayit, ...]:
    try:
        veri = json.loads(ham.decode("utf-8"), parse_float=str, parse_int=str)
        hadisler = veri["hadiths"]
    except (UnicodeDecodeError, ValueError, KeyError, TypeError):
        raise GirdiHatasi(f"{dosya}: fawaz JSON okunamadi ya da hadiths yok") from None
    if not isinstance(hadisler, list):
        raise GirdiHatasi(f"{dosya}: fawaz hadiths liste olmali")
    sonuc: list[FawazKayit] = []
    for sira, h in enumerate(hadisler, start=1):
        numara = h.get("hadithnumber") if isinstance(h, dict) else None
        metin = h.get("text") if isinstance(h, dict) else None
        if not isinstance(numara, str) or not isinstance(metin, str):
            raise GirdiHatasi(f"{dosya}: fawaz kayit {sira}: alan turu")
        if _FAWAZ_NUMARA.fullmatch(numara) is None:
            raise GirdiHatasi(f"{dosya}: fawaz kayit {sira}: hadithnumber sayi degil")
        try:
            d = Decimal(numara)
        except InvalidOperation:
            raise GirdiHatasi(f"{dosya}: fawaz kayit {sira}: hadithnumber sayi degil") from None
        if not d.is_finite() or d < 0:
            raise GirdiHatasi(f"{dosya}: fawaz kayit {sira}: hadithnumber gecersiz")
        tam = d == d.to_integral_value()
        sonuc.append(FawazKayit(str(int(d)) if tam else numara, tam, normalle(metin)))
    return tuple(sonuc)


# --- OpenITI ----------------------------------------------------------------------------------


@dataclass(frozen=True)
class OpenitiBlok:
    no: int  # OpenITI baski numarasi (numarali baslik)
    kitap: int  # dosya icinde kitap sirasi (1'den)
    bab: int | None  # kitap icinde bab sirasi (1'den); bab basligindan once None
    norm: str  # `ar_norm`


@dataclass(frozen=True)
class OpenitiYapi:
    bloklar: tuple[OpenitiBlok, ...]
    kitaplar: dict[int, str]  # kitap sirasi -> baslik
    babler: dict[tuple[int, int], str]  # (kitap, bab) -> baslik


_TEMIZ: Final = re.compile(r"PageV[0-9]+P[0-9]+|ms[0-9]+|@[A-Z]+@|\[ص:\s*[0-9]+\s*\]|~~|[#|$]")
_BASLIK: Final = re.compile(r"^### (\$|\|+)? ?(.*)$")
_NUMARA: Final = re.compile(r"^\s*([0-9\u0660-\u0669]+)\s*-")
_RAKAM: Final = re.compile(r"[0-9\u0660-\u0669]+")
_KITAP_SOZ: Final = ("كتاب", "ابواب")
# Kitaba ozgu isaret duzeyleri: (kitap oneki, bab oneki, hadis oneki, bab ilk sozcukleri).
# `None`: kitap oneki yok (kitap basligi bab duzeyinde); bab sozcukleri `None`: her baslik bab.
DUZEYLER: Final[dict[str, tuple[str | None, str, str, tuple[str, ...] | None]]] = {
    "bukhari": ("$", "|", "|", ("باب",)),
    "muslim": ("|", "||", "$", ("باب",)),
    "abudawud": ("$", "|", "|", ("باب", "ابواب")),
    "tirmidhi": ("|", "||", "|||", ("باب",)),
    "nasai": ("|", "||", "|||", None),
    "ibnmajah": (None, "|", "|", ("باب", "فضل")),
}


def _rakam_say(metin: str) -> int:
    ceviri = str.maketrans(
        "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669", "0123456789"
    )
    return int(metin.translate(ceviri))


def _baslik_metni(govde: str) -> str:
    return " ".join(_TEMIZ.sub(" ", govde).split())


def openiti_oku(metin: str, kisa: str, dosya: str) -> OpenitiYapi:
    """Kitap, bab ve numarali hadis bloklari (`kisa`: bukhari, muslim, ...)."""
    if kisa not in DUZEYLER:
        raise GirdiHatasi(f"{dosya}: OpenITI duzeyi tanimli degil")
    kitap_i, bab_i, hadis_i, bab_soz = DUZEYLER[kisa]
    kitap_sozleri = [normalize_ar(x) for x in _KITAP_SOZ]
    bab_sozleri = [normalize_ar(x) for x in (bab_soz or ())]
    parcalar: list[tuple[int, int, int | None, list[str]]] = []
    kitaplar: dict[int, str] = {}
    babler: dict[tuple[int, int], str] = {}
    kitap_no, bab_no = 0, None
    acik: tuple[int, int, int | None, list[str]] | None = None
    for satir in metin.split("\n"):
        m = _BASLIK.match(satir)
        if m:
            isaret, govde = m.group(1) or "", m.group(2)
            temiz = _TEMIZ.sub(" ", govde)
            sayi = _NUMARA.match(temiz)
            if sayi and isaret == hadis_i:
                acik = (_rakam_say(sayi.group(1)), kitap_no, bab_no, [temiz[sayi.end() :]])
                parcalar.append(acik)
                continue
            soz = normalize_ar(_RAKAM.sub(" ", temiz)).split()
            ilk = soz[0] if soz else ""
            ilk_kitap = ilk in kitap_sozleri
            kitap_mi = (
                kitap_i is not None
                and isaret == kitap_i
                and (ilk_kitap or (sayi and kisa != "bukhari"))
            ) or (kitap_i is None and isaret == bab_i and ilk_kitap)
            if kitap_mi:
                kitap_no, bab_no, acik = kitap_no + 1, None, None
                kitaplar[kitap_no] = _baslik_metni(govde)
                continue
            if isaret == bab_i and ((bab_soz is None and soz) or ilk in bab_sozleri):
                bab_no = (bab_no or 0) + 1
                babler[(kitap_no, bab_no)] = _baslik_metni(govde)
                acik = None
                continue
        if acik is not None:
            acik[3].append(_TEMIZ.sub(" ", satir))
    bloklar = tuple(
        OpenitiBlok(no, kitap, bab, normalize_ar(" ".join(p))) for no, kitap, bab, p in parcalar
    )
    if not bloklar:
        raise GirdiHatasi(f"{dosya}: OpenITI numarali blok bulunamadi")
    return OpenitiYapi(bloklar, kitaplar, babler)
