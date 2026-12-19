"""Hadis atif grameri ve cozumu (A19.8; K-53): saf islevler, dosya ve veritabani yok.

Sablon: `enrich/citations/gramer.py` (kod noktasi araliklari, ad sozlugu, sayac). Metin, uzunlugu
koruyan bir katlamadan gecirilir (`katla`: kucuk harf, Turkce ve Arapca harf isaretleri
atilmis ASCII; her kod noktasi tek kod noktasina gider) ve desenler katlanmis metinde calisir;
bulunan araliklar bu yuzden kaynak metnin kod noktasi ofsetleridir `[bas, son)`.

Bicimler (koleksiyon adi sozlukten, `shared/data/hadis-koleksiyonlari.json`):

* `Buhari, Iman 12`, `Buhari, Iman, bab 12`, `Buhari, "Iman", 12` (kitap adi tirnakli olabilir);
* `Buhari, Iman 12 (No. 3437)`, `Buhari (No. 3437)`: parantezli basili hadis numarasi;
* `Muslim, Salat: 65`: kitap + kitap ici hadis numarasi;
* `Tecrid Tercemesi, c. 3, s. 45` (`cilt`/`sayfa`, `3/45`).

Numara en cok 4 hanedir; rakam `[0-9]`; yalniz stdlib `re`. Kitap adlari `shared/data/
hadis-kitap-adlari.json` tablosundadir (Arapca baslik AhmedBaset bolumunden, Turkce adlar Turkce
kaynak basliklarindan uretilir); bilinmeyen kitap adi satir uretmez ve sayilir.

Cozum (`Cozucu`): sayinin yorumu koleksiyon tablosundan gelir. `kitap_bab` koleksiyonunda bab
verisi esigi gecmisse (Kapi 3) bab, o bab altindaki hadislere cozulur (`cozum = 'bab'`); gecmemisse
ya da bab bulunamazsa kitabin ilk hadisine kitap duzeyinde (`cozum = 'kitap'`, `unresolved`).
`kitap_hadis_no` (Muslim) ve Tefsir (`sure_no`) icin kitap-ici sayi AhmedBaset'te bulunmadigindan
kitap duzeyinde kalir; sayi `evidence`'ta tasinir. Basili numara (`No.`) her durumda dogrudan
cozulur (`cozum = 'numara'`). Tecrid Tercemesi cilt ve sayfasi `page_map` yokken (S-15) cildin ilk
hadisine, `cozum = 'cilt'`, `unresolved` olarak gider.

Metin hicbir yere yazilmaz; sayaclar yalniz sayidir.
"""

import re
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Final

from mutalaa_pipeline.hadis_koleksiyonlari import (
    KITAP_BAB,
    KITAP_HADIS_NO,
    SURE_NO,
    KitapAdi,
    Tablo,
)

YONTEM: Final = "hadis-atif-gramer"
YONTEM_SURUMU: Final = "1"
ORIGIN: Final = "hat"
STATUS: Final = "aday"
TUR: Final = "atif"

BICIM_KITAP_SAYI: Final = "kitap_sayi"
BICIM_KITAP_NUMARA: Final = "kitap_numara"
BICIM_NUMARA: Final = "numara"
BICIM_TECRID: Final = "tecrid_cilt_sayfa"

COZUM_NUMARA: Final = "numara"
COZUM_BAB: Final = "bab"
COZUM_KITAP: Final = "kitap"
COZUM_CILT: Final = "cilt"

GUVEN_NUMARA: Final = 900  # binde (baslangic degeri; kalibre degildir)
GUVEN_BAB: Final = 850
GUVEN_KITAP: Final = 500
GUVEN_CILT: Final = 400
BAB_EN_COK_HADIS: Final = 25
EN_COK_HANE: Final = 4

# Katlama tablosu: (kod noktasi, karsiligi); kaynak dosya ASCII kalsin diye sayiyla yazilir.
_KATLA_KODLARI: Final = (
    (0x130, "i"),  # I with dot above
    (0x131, "i"),  # dotless i
    (0xC2, "a"),
    (0xE2, "a"),
    (0xCE, "i"),
    (0xEE, "i"),
    (0xDB, "u"),
    (0xFB, "u"),
    (0xDC, "u"),
    (0xFC, "u"),
    (0xD6, "o"),
    (0xF6, "o"),
    (0xC7, "c"),
    (0xE7, "c"),
    (0x15E, "s"),
    (0x15F, "s"),
    (0x11E, "g"),
    (0x11F, "g"),
    (0x2019, "'"),
    (0x2018, "'"),
    (0x2BC, "'"),
    (0x2010, "-"),
    (0x2013, "-"),
    (0x2014, "-"),
    (0xA0, " "),
    (0x101, "a"),  # a with macron
    (0x12B, "i"),
    (0x16B, "u"),
    (0x2BE, "'"),  # modifier letter right/left half ring (hamza, ayn)
    (0x2BF, "'"),
)
_KATLA: Final = str.maketrans({chr(kod): hedef for kod, hedef in _KATLA_KODLARI})
_BUYUK: Final = str.maketrans("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz")
_TIRNAKLAR: Final = "".join(chr(k) for k in (0x22, 0x201C, 0x201D, 0xAB, 0xBB))
_SAYI: Final = rf"(?<![0-9])[0-9]{{1,{EN_COK_HANE}}}(?![0-9])"
_KITAP: Final = r"[a-z][a-z' \t-]{0,40}?"
_NO: Final = r"[ \t]*\([ \t]*(?:hadis[ \t]+)?no\.?[ \t]*:?[ \t]*(?P<hno>" + _SAYI + r")[ \t]*\)"

_TECRID: Final = re.compile(
    r"(?<![a-z0-9])tecrid[ \t]+terc[eu]me\w*[ \t]*,?[ \t]*"
    r"(?:(?:c\.|cilt)[ \t]*(?P<cilt>" + _SAYI + r")[ \t]*,?[ \t]*(?:s\.|ss\.|sf\.|sayfa)"
    r"[ \t]*(?P<sayfa>"
    + _SAYI
    + r")|(?P<cilt2>"
    + _SAYI
    + r")[ \t]*/[ \t]*(?P<sayfa2>"
    + _SAYI
    + r"))"
)


def katla(metin: str) -> str:
    """Uzunlugu koruyan katlama (kod noktasi basina tek kod noktasi): ofsetler kaynakla ayni."""
    return metin.translate(_KATLA).translate(_BUYUK).lower() if metin else metin


def sadelestir(katlanmis: str) -> str:
    """Katlanmis ad: kesme ve tire bosluk olur, bosluklar tek bosluga iner."""
    return " ".join(katlanmis.replace("'", " ").replace("-", " ").split())


def anahtar(ad: str) -> str:
    """Tablo adi icin katlanmis anahtar (`sadelestir(katla(ad))`)."""
    return sadelestir(katla(ad))


@dataclass(frozen=True)
class Atif:
    bas: int
    son: int
    bicim: str
    koleksiyon: str | None
    kitap: str | None = None  # anahtar() bicimi
    sayi: int | None = None
    hadis_no: int | None = None
    cilt: int | None = None
    sayfa: int | None = None


@dataclass
class Bulgu:
    atiflar: list[Atif] = field(default_factory=list)
    sayac: Counter[str] = field(default_factory=Counter)


class AdSozlugu:
    """Koleksiyon takma adlari ve kitap adlari (hepsi `anahtar()` bicimindedir)."""

    def __init__(
        self, tablo: Tablo, kitaplar: Mapping[str, Sequence[KitapAdi]] | None = None
    ) -> None:
        self.tablo = tablo
        takma: dict[str, str] = {}
        for k in tablo.koleksiyonlar:
            for ad in k.adlar:
                takma[anahtar(ad)] = k.slug
        self.takma = takma
        self.kitaplar: dict[str, dict[str, int]] = {}
        for slug, liste in (kitaplar or {}).items():
            tablo_slug: dict[str, int] = {}
            for kitap in liste:
                for ad in kitap.tr:
                    tablo_slug.setdefault(anahtar(ad), kitap.kitap_no)
            self.kitaplar[slug] = tablo_slug
        self.ozel = {anahtar(o.kitap): o.yorum for o in tablo.ozel_bolumler}
        sirali = sorted(takma, key=lambda a: (-len(a), a))
        parcalar = [re.escape(a).replace(r"\ ", r"[ \t'-]+") for a in sirali]
        self._ad = re.compile(r"(?<![a-z0-9])(?P<ad>" + "|".join(parcalar) + r")(?![a-z0-9])")
        # `ad` sonrasi: virgul/iki nokta, (tirnakli) kitap adi, sayi ya da yalniz (No.)
        self._sonra = re.compile(
            r"(?:[ \t]*[,:;]?[ \t]*(?P<tirnak>[" + re.escape(_TIRNAKLAR) + r"])?"
            r"(?P<kitap>" + _KITAP + r")(?(tirnak)[" + re.escape(_TIRNAKLAR) + r"])"
            r"[ \t]*[,:]?[ \t]*(?:(?:bab|babi|b\.)[ \t]*)?(?P<sayi>" + _SAYI + r"))?"
            r"(?P<no>" + _NO + r")?"
        )

    def kitap_no(self, slug: str, kitap: str) -> int | None:
        return self.kitaplar.get(slug, {}).get(kitap)


def atiflari_bul(metin: str, sozluk: AdSozlugu) -> Bulgu:
    """Bir metindeki hadis atiflari (kod noktasi araliklariyla); sayaclar yalniz sayidir."""
    bulgu = Bulgu()
    kat = katla(metin)
    if len(kat) != len(metin):  # katlama uzunlugu bozarsa (olmamali) hicbir sey uretilmez
        bulgu.sayac["katlama_uzunlugu_bozuk"] += 1
        return bulgu
    for m in _TECRID.finditer(kat):
        cilt = m.group("cilt") or m.group("cilt2")
        sayfa = m.group("sayfa") or m.group("sayfa2")
        bulgu.atiflar.append(
            Atif(m.start(), m.end(), BICIM_TECRID, "tecrid", cilt=int(cilt), sayfa=int(sayfa))
        )
        bulgu.sayac[BICIM_TECRID] += 1
    for m in sozluk._ad.finditer(kat):
        slug = sozluk.takma[sadelestir(m.group("ad"))]
        s = sozluk._sonra.match(kat, m.end())
        assert s is not None
        kitap = sadelestir(s.group("kitap")) if s.group("kitap") else None
        sayi = int(s.group("sayi")) if s.group("sayi") else None
        hno = int(s.group("hno")) if s.group("hno") else None
        if sayi is None and hno is None:
            bulgu.sayac["numarasiz_ad"] += 1
            continue
        if hno is not None and sayi is None:
            bicim = BICIM_NUMARA
        elif hno is not None:
            bicim = BICIM_KITAP_NUMARA
        else:
            bicim = BICIM_KITAP_SAYI
        bulgu.atiflar.append(
            Atif(m.start(), s.end(), bicim, slug, kitap if sayi is not None else None, sayi, hno)
        )
        bulgu.sayac[bicim] += 1
    bulgu.atiflar.sort(key=lambda a: (a.bas, a.son))
    return bulgu


# --- cozum --------------------------------------------------------------------------------


@dataclass(frozen=True)
class Hedef:
    dst_anchor: str
    cozum: str
    unresolved: bool
    guven: int
    ayrinti: Mapping[str, object]


@dataclass
class Cozucu:
    """Atiflari hadis capalarina cozer; verilerin hepsi staged'den yuklenir."""

    sozluk: AdSozlugu
    numara: Mapping[tuple[str, int], Sequence[str]]  # (koleksiyon, basili no) -> capalar
    bab_hadisleri: Mapping[tuple[str, int, int], Sequence[str]]  # (koleksiyon, kitap, bab)
    kitap_ilk: Mapping[tuple[str, int], str]  # (koleksiyon, kitap) -> ilk hadis capasi
    bab_cozulur: frozenset[str]
    cilt_ilk: Mapping[int, str] = field(default_factory=dict)
    sayac: Counter[str] = field(default_factory=Counter)

    def coz(self, a: Atif) -> list[Hedef]:
        if a.bicim == BICIM_TECRID:
            assert a.cilt is not None and a.sayfa is not None
            ilk = self.cilt_ilk.get(a.cilt)
            if ilk is None:
                self.sayac["cilt_bulunamadi"] += 1
                return []
            self.sayac["cozum_cilt"] += 1
            return [
                Hedef(
                    ilk,
                    COZUM_CILT,
                    True,
                    GUVEN_CILT,
                    {"cilt": a.cilt, "sayfa": a.sayfa, "koleksiyon": "tecrid"},
                )
            ]
        assert a.koleksiyon is not None
        if a.hadis_no is not None:
            capalar = self.numara.get((a.koleksiyon, a.hadis_no), ())
            if capalar:
                self.sayac["cozum_numara"] += 1
                return [
                    Hedef(
                        c,
                        COZUM_NUMARA,
                        False,
                        GUVEN_NUMARA,
                        {
                            "koleksiyon": a.koleksiyon,
                            "hadis_no": a.hadis_no,
                            "hedef_sayisi": len(capalar),
                        },
                    )
                    for c in capalar
                ]
            self.sayac["numara_bulunamadi"] += 1
            if a.sayi is None:
                return []
        return self._kitap_sayi(a)

    def _kitap_sayi(self, a: Atif) -> list[Hedef]:
        assert a.koleksiyon is not None and a.kitap is not None and a.sayi is not None
        kitap_no = self.sozluk.kitap_no(a.koleksiyon, a.kitap)
        if kitap_no is None:
            self.sayac["kitap_adi_bilinmeyen"] += 1
            return []
        ilk = self.kitap_ilk.get((a.koleksiyon, kitap_no))
        if ilk is None:
            self.sayac["kitap_ilk_hadis_yok"] += 1
            return []
        yorum = self.sozluk.ozel.get(a.kitap) or self.sozluk.tablo.yorum(a.koleksiyon)
        temel: dict[str, object] = {"koleksiyon": a.koleksiyon, "kitap_no": kitap_no}
        if yorum == SURE_NO:
            self.sayac["cozum_kitap_sure"] += 1
            return [Hedef(ilk, COZUM_KITAP, True, GUVEN_KITAP, {**temel, "sure_no": a.sayi})]
        if yorum == KITAP_HADIS_NO:
            self.sayac["cozum_kitap_hadis_no"] += 1
            return [Hedef(ilk, COZUM_KITAP, True, GUVEN_KITAP, {**temel, "kitap_ici_no": a.sayi})]
        assert yorum == KITAP_BAB
        hadisler = self.bab_hadisleri.get((a.koleksiyon, kitap_no, a.sayi), ())
        if a.koleksiyon in self.bab_cozulur and hadisler:
            self.sayac["cozum_bab"] += 1
            secilen = list(hadisler)[:BAB_EN_COK_HADIS]
            ayrinti = {**temel, "bab_no": a.sayi, "hedef_sayisi": len(secilen)}
            if len(hadisler) > BAB_EN_COK_HADIS:
                ayrinti["kesildi"] = True
            return [Hedef(c, COZUM_BAB, False, GUVEN_BAB, ayrinti) for c in secilen]
        neden = "bab_verisi_esik_alti" if a.koleksiyon not in self.bab_cozulur else "bab_bulunamadi"
        self.sayac[f"cozum_kitap_{neden}"] += 1
        return [
            Hedef(ilk, COZUM_KITAP, True, GUVEN_KITAP, {**temel, "bab_no": a.sayi, "neden": neden})
        ]
