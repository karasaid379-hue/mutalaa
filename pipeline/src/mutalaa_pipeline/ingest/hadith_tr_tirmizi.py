# ruff: noqa: RUF001
"""Sunen-i Tirmizi, Abdullah Parliyan cevirisi (DOCX): cikarim ve Arapca ile esleme (A19.7; K-53).

Birim, numarali paragraftan sonraki baslik ya da numaraya kadar olan butun paragraflardir
(hadis tercumesi, ardindan Tirmizi'nin kendi degerlendirmesi; Arapca birim de onu tasir).
Numaralar Ahmed Muhammed Sakir nushasini izler (mutercimin onsozu), bu yuzden taban basili
numarayla buyuk olcude aynidir.

Sinyaller (en az ikisi `kesin`):

* `numara`: Turkce numara, Arapca kaydin basili numarasi;
* `yapi`: bab dizilerinin kuresel hizalanmasinda kayit, birimin babina karsilik gelen babdadir;
* `icerik`: birimdeki ozel adlarin unsuz iskeleti Arapca metinde (komsulardan az olmadan);
* `tanik`: ayni numarali fawazahmed0 Turkce metni birimde kapsaniyor;
* `okuma`: karar tablosundaki elle dogrulanmis yonlendirme.
"""

import math
import re
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Paragraf,
    Parca,
    karar_sozlugu,
    metin_listesi,
)
from mutalaa_pipeline.normalize import normalize_ar

SLUG: Final = "tirmizi-parliyan"
FAWAZ_SLUG: Final = "hadis-fawaz-tr"
FAWAZ_DOSYA: Final = "tur-tirmidhi.json"
MUTERCIM: Final = "Abdullah Parlıyan"
_NUMARA: Final = re.compile(r"^([0-9]{1,4})\s*[-–]\s*")
_BAB_NO: Final = re.compile(r"^BÖLÜM\s*(?::|[0-9]+\s*$)")
_TIRMIZI: Final = re.compile(r"^Tirm[iî]z[iî]\s*:")
_SITE: Final = re.compile(r"\s*(?:[A-ZÇĞİÖŞÜÂÎ'’]+\s+)+TIKLAYIN[.!]?")
_NOT_ISARETI: Final = "\x9e"
_EN_COK_ATLAMA: Final = 20
_PENCERE: Final = 8
_TANIK_ESIGI: Final = 0.6
_AD_ESIGI: Final = 0.5
_BOSLUK_CEZASI: Final = -1.5


@dataclass
class TrBirim:
    no: int
    kitap: str
    bab: int | None  # Turkce bab sirasi
    bab_adi: str
    paragraflar: list[str]
    yer: tuple[int, int]


@dataclass
class Cikarim:
    birimler: dict[int, TrBirim]
    bablar: list[tuple[int, list[int]]] = field(default_factory=list)  # (kitap, birim numaralari)
    yazim_duzeltme: list[tuple[int, int]] = field(default_factory=list)


def temizle(metin: str) -> str:
    """Not isareti ve ozel kullanim alani karakterleri (yazi tipine bagli madde imleri) atilir."""
    return "".join(
        " " if c == _NOT_ISARETI else ("" if 0xE000 <= ord(c) <= 0xF8FF else c) for c in metin
    ).strip()


def _boyut(p: Paragraf) -> str | None:
    say: Counter[str | None] = Counter()
    for yazi, _, _, boyut in p.parcalar:
        say[boyut] += len(yazi.strip())
    return say.most_common(1)[0][0] if say else None


def _tur(p: Paragraf) -> str:
    t = p.metin
    if p.hizalama == "center" and _boyut(p) == "32" and not _BAB_NO.match(t):
        return "kitap"
    if _BAB_NO.match(t):
        return "bab_no"
    if 0xE000 <= ord(t[0]) <= 0xF8FF:
        return "bab_adi"
    if _NUMARA.match(t):
        return "numara"
    if t[0] == _NOT_ISARETI or _TIRMIZI.match(t):
        return "degerlendirme"
    return "metin"


def _zincir(paragraflar: Sequence[Paragraf], turler: Sequence[str]) -> dict[int, int]:
    """Numarali paragraflardan en uzun artan zincir: paragraf sirasi -> hadis numarasi."""
    adaylar = [
        (i, int(m.group(1)))
        for i, p in enumerate(paragraflar)
        if turler[i] == "numara" and (m := _NUMARA.match(p.metin))
    ]
    en_iyi: dict[int, tuple[float, int]] = {}
    onceki: list[int | None] = [None] * len(adaylar)
    puan = [0.0] * len(adaylar)
    for a, (i, n) in enumerate(adaylar):
        kalin = sum(len(y) for y, _, k, _ in paragraflar[i].parcalar if k)
        agirlik = (
            1.0
            + (0.01 if i and turler[i - 1] == "bab_adi" else 0.0)
            + (0.005 if kalin > 0.3 * len(paragraflar[i].metin) else 0.0)
        )
        toplam, once = agirlik, None
        for m_ in range(n - 1, max(0, n - _EN_COK_ATLAMA - 1), -1):
            if m_ in en_iyi and en_iyi[m_][0] + agirlik > toplam:
                toplam, once = en_iyi[m_][0] + agirlik, en_iyi[m_][1]
        puan[a], onceki[a] = toplam, once
        if n not in en_iyi or toplam > en_iyi[n][0]:
            en_iyi[n] = (toplam, a)
    if not adaylar:
        raise GirdiHatasi("tirmizi docx: numarali paragraf yok")
    simdi: int | None = max(range(len(adaylar)), key=lambda x: puan[x])
    sonuc: dict[int, int] = {}
    while simdi is not None:
        sonuc[adaylar[simdi][0]] = adaylar[simdi][1]
        simdi = onceki[simdi]
    return dict(sorted(sonuc.items()))


def _yazim_duzelt(
    paragraflar: Sequence[Paragraf], turler: Sequence[str], zincir: dict[int, int]
) -> list[tuple[int, int]]:
    """n-1 ile n+1 arasinda, n'den tek rakam farkli numarali paragraf varsa n sayilir."""
    yeri = {n: i for i, n in zincir.items()}
    duzeltme: list[tuple[int, int]] = []
    for n in range(1, max(yeri)):
        if n in yeri or n - 1 not in yeri or n + 1 not in yeri:
            continue
        isabet = []
        for i in range(yeri[n - 1] + 1, yeri[n + 1]):
            m = _NUMARA.match(paragraflar[i].metin) if turler[i] == "numara" else None
            if m is None or len(m.group(1)) != len(str(n)):
                continue
            if sum(a != b for a, b in zip(m.group(1), str(n), strict=True)) == 1:
                isabet.append((i, int(m.group(1))))
        if len(isabet) == 1:
            zincir[isabet[0][0]] = n
            duzeltme.append((n, isabet[0][1]))
    return duzeltme


def cikar(paragraflar: Sequence[Paragraf]) -> Cikarim:
    turler = [_tur(p) for p in paragraflar]
    zincir = _zincir(paragraflar, turler)
    duzeltme = _yazim_duzelt(paragraflar, turler, zincir)
    ilk_kitap = next((i for i, t in enumerate(turler) if t == "kitap"), 0)
    sonuc = Cikarim({}, yazim_duzeltme=duzeltme)
    kitap_adi, bab_adi = "", ""
    kitap_no = 0
    bab: int | None = None
    simdiki: TrBirim | None = None
    for i in range(ilk_kitap, len(paragraflar)):
        p, tur = paragraflar[i], turler[i]
        if tur == "kitap":
            kitap_no += 1
            kitap_adi, bab_adi, bab, simdiki = temizle(p.metin), "", None, None
        elif tur == "bab_no":
            bab, bab_adi, simdiki = len(sonuc.bablar), "", None
            sonuc.bablar.append((kitap_no, []))
        elif tur == "bab_adi":
            bab_adi, simdiki = temizle(p.metin), None
        elif i in zincir:
            n = zincir[i]
            govde = _NUMARA.sub("", p.metin, count=1)
            simdiki = TrBirim(n, kitap_adi, bab, bab_adi, [temizle(govde)], (p.no, p.no))
            sonuc.birimler[n] = simdiki
            if bab is not None:
                sonuc.bablar[bab][1].append(n)
        elif simdiki is not None and (yazi := temizle(p.metin)):
            simdiki.paragraflar.append(yazi)
            simdiki.yer = (simdiki.yer[0], p.no)
    return sonuc


# --- yapi sinyali -----------------------------------------------------------------------------


def yapi_hizala(cikarim: Cikarim, arapca: Sequence[ArapcaKayit]) -> dict[int, set[int]]:
    """Turkce bab sirasi -> karsilik gelen Arapca babin kayit kimlikleri (`idInBook`)."""
    ar: list[tuple[int | None, list[int]]] = []
    onceki: tuple[int | None, int | None] | None = None
    for k in arapca:
        anahtar = (k.kitap_no, k.bab_no)
        if k.bab_no is None:
            onceki = None
            continue
        if anahtar != onceki:
            ar.append((k.kitap_no, []))
            onceki = anahtar
        ar[-1][1].append(k.id_in_book)

    def bas(liste: Sequence[tuple[object, list[int]]]) -> list[tuple[int, bool]]:
        return [(len(x[1]), i == 0 or liste[i - 1][0] != x[0]) for i, x in enumerate(liste)]

    a, b = bas(cikarim.bablar), bas(ar)

    def puanla(x: tuple[int, bool], y: tuple[int, bool]) -> float:
        kitap = 1.0 if x[1] and y[1] else (-1.0 if x[1] != y[1] else 0.0)
        return 2.0 - min(abs(x[0] - y[0]), 4) + kitap

    n, m = len(a), len(b)
    tablo = [[0.0] * (m + 1) for _ in range(n + 1)]
    iz = [bytearray(m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        tablo[i][0], iz[i][0] = i * _BOSLUK_CEZASI, 1
    for j in range(1, m + 1):
        tablo[0][j], iz[0][j] = j * _BOSLUK_CEZASI, 2
    for i in range(1, n + 1):
        ai, satir, ust = a[i - 1], tablo[i], tablo[i - 1]
        for j in range(1, m + 1):
            capraz = ust[j - 1] + puanla(ai, b[j - 1])
            yukari, sol = ust[j] + _BOSLUK_CEZASI, satir[j - 1] + _BOSLUK_CEZASI
            if capraz >= yukari and capraz >= sol:
                satir[j] = capraz
            elif yukari >= sol:
                satir[j], iz[i][j] = yukari, 1
            else:
                satir[j], iz[i][j] = sol, 2
    sonuc: dict[int, set[int]] = {}
    i, j = n, m
    while i > 0 or j > 0:
        if iz[i][j] == 0:
            sonuc[i - 1] = set(ar[j - 1][1])
            i, j = i - 1, j - 1
        elif iz[i][j] == 1:
            i -= 1
        else:
            j -= 1
    return sonuc


# --- icerik sinyali (ozel ad iskeletleri) -----------------------------------------------------

_TR_UNSUZ: Final = str.maketrans(
    {
        "b": "B", "p": "B", "c": "C", "ç": "C", "j": "C", "d": "D", "f": "F", "g": "G",
        "ğ": "G", "h": "H", "k": "K", "q": "K", "l": "L", "m": "M", "n": "N", "r": "R",
        "s": "S", "ş": "X", "t": "T", "z": "Z",
        **{v: None for v in "aeıioöuüâîûvwy'’‘`.-"},
    }
)  # fmt: skip
_AR_UNSUZ: Final = {
    **dict.fromkeys("هحخ", "H"),
    **dict.fromkeys("كق", "K"),
    **dict.fromkeys("سصث", "S"),
    **dict.fromkeys("زظذ", "Z"),
    **dict.fromkeys("دض", "D"),
    **dict.fromkeys("تط", "T"),
    "ج": "C", "ش": "X", "غ": "G", "ف": "F", "ل": "L", "م": "M", "ن": "N", "ر": "R", "ب": "B",
}  # fmt: skip
_BUYUK_AD: Final = re.compile(r"(?<![^\W_])[A-ZÇĞİÖŞÜÂÎ][a-zçğıöşüâîû]{2,}")


def tr_iskelet(kelime: str) -> str:
    kucuk = kelime.replace("I", "ı").replace("İ", "i").lower().translate(_TR_UNSUZ)
    return "".join(c for c in kucuk if "A" <= c <= "Z")


def ar_iskelet(kelime: str) -> str:
    if kelime.startswith(("وال", "بال")):
        kelime = kelime[3:]
    elif kelime.startswith("ال") and len(kelime) > 4:
        kelime = kelime[2:]
    if kelime.endswith("ه") and len(kelime) > 3:
        kelime = kelime[:-1]
    return "".join(_AR_UNSUZ.get(c, "") for c in kelime)


_DURAK_ADLAR: Final = frozenset(
    tr_iskelet(w)
    for w in (
        "Allah", "Allah'ın", "Rasûlullah", "Resûlullah", "Resulullah", "Peygamber",
        "Peygamberimiz", "Rabbim", "Kur'an", "Müslüman", "Mü'min", "Bize", "Ben", "Biz",
        "Sizden", "Kim", "Bir", "Sonra", "Bunun",
    )
)  # fmt: skip


class AdSinyali:
    """Ozel ad iskeletlerinin Arapca metinde (idf agirlikli) bulunma orani."""

    def __init__(self, arapca: Sequence[ArapcaKayit]) -> None:
        self.kumeler = [
            {ar_iskelet(w) for w in normalize_ar(k.metin).split()} - {""} for k in arapca
        ]
        self.sira = {k.id_in_book: i for i, k in enumerate(arapca)}
        self.df = Counter(x for s in self.kumeler for x in s)

    def adlar(self, metin: str) -> set[str]:
        bulunan = {tr_iskelet(m.group(0)) for m in _BUYUK_AD.finditer(metin)}
        return {x for x in bulunan if len(x) >= 3 and x not in _DURAK_ADLAR and self.df[x] > 0}

    def puan(self, adlar: set[str], i: int) -> float:
        def agirlik(x: str) -> float:
            return math.log((len(self.kumeler) + 1) / (self.df[x] + 1))

        toplam = sum(agirlik(x) for x in adlar)
        return sum(agirlik(x) for x in adlar if x in self.kumeler[i]) / toplam if toplam else 0.0

    def uyuyor(self, adlar: set[str], id_in_book: int) -> bool:
        if not adlar:
            return False
        i = self.sira[id_in_book]
        s = self.puan(adlar, i)
        alt, ust = max(0, i - _PENCERE), min(len(self.kumeler), i + _PENCERE + 1)
        return s >= _AD_ESIGI and s >= max(self.puan(adlar, j) for j in range(alt, ust)) - 1e-9


# --- tanik sinyali ----------------------------------------------------------------------------

_DURAK: Final = frozenset(
    w[:6]
    for w in [
        "rivayet",
        "edilmiştir",
        "göre",
        "şöyle",
        "buyurdu",
        "demiştir",
        "sallallahu",
        "aleyhi",
        "sellem",
        "rasulullah",
        "resulullah",
        "peygamber",
        "tirmizi",
        "hadis",
        "hasen",
        "sahih",
        "garib",
        "için",
    ]
)
_KELIME: Final = re.compile(r"[a-zçğıöşü]{4,}")


def _kelimeler(metin: str) -> list[str]:
    s = metin.replace("I", "ı").replace("İ", "i").lower()
    s = s.replace("â", "a").replace("î", "i").replace("û", "u")
    s = re.sub(r"\([^)]*\)", " ", s)
    return [w[:6] for w in _KELIME.findall(s) if w[:6] not in _DURAK]


def tanik_uyuyor(tanik: str, birim: set[str]) -> bool:
    ilk = set(_kelimeler(tanik)[:60])
    return len(ilk) >= 4 and len(ilk & birim) / len(ilk) >= _TANIK_ESIGI


# --- esleme -----------------------------------------------------------------------------------


def esle(
    cikarim: Cikarim,
    arapca: Sequence[ArapcaKayit],
    tanik: Mapping[str, str],
    kararlar: dict[str, object],
) -> tuple[list[Baglanti], list[int]]:
    """Her Arapca kayda baglanti ve gerekceli cevirisiz listesi (`idInBook`)."""
    cevirisiz = karar_sozlugu(kararlar, "cevirisiz")
    yonlendirme = karar_sozlugu(kararlar, "yonlendirme")
    dolgu = karar_sozlugu(kararlar, "dolgu")
    uyari = karar_sozlugu(kararlar, "uyari")
    disi_ham = kararlar.get("kullanilmaz", [])
    disi = set(disi_ham) if isinstance(disi_ham, list) else set()
    birimler = {n: u for n, u in cikarim.birimler.items() if n not in disi}
    yapi = yapi_hizala(cikarim, arapca)
    ad = AdSinyali(arapca)
    birim_adlari: dict[int, set[str]] = {}
    birim_kelimeleri: dict[int, set[str]] = {}

    def docx_parcasi(n: int) -> Parca:
        u = birimler[n]
        return Parca(
            kimlik=f"docx:{n}",
            kaynak=SLUG,
            mutercim=MUTERCIM,
            metin="\n".join(u.paragraflar),
            ham_dosya="suneni-tirmizi.docx",
            no=str(n),
            yer=f"p{u.yer[0]}-{u.yer[1]}",
        )

    def sinyaller(k: ArapcaKayit, n: int) -> list[str]:
        u = birimler[n]
        if n not in birim_adlari:
            birim_adlari[n] = ad.adlar(u.paragraflar[0])
            birim_kelimeleri[n] = set(_kelimeler(" ".join(u.paragraflar)))
        sonuc: list[str] = []
        if n in k.basili_tam:
            sonuc.append("numara")
            metin = tanik.get(str(n), "")
            if metin and tanik_uyuyor(metin, birim_kelimeleri[n]):
                sonuc.append("tanik")
        if u.bab is not None and k.id_in_book in yapi.get(u.bab, set()):
            sonuc.append("yapi")
        if ad.uyuyor(birim_adlari[n], k.id_in_book):
            sonuc.append("icerik")
        return sonuc

    baglantilar: list[Baglanti] = []
    for k in arapca:
        kimlik = k.id_in_book
        if kimlik in cevirisiz:
            baglantilar.append(Baglanti(k))
            continue
        if kimlik in dolgu:
            no = str(dolgu[kimlik])
            metin = _SITE.sub("", tanik.get(no, "")).strip()
            if not metin:
                raise GirdiHatasi(f"dolgu: {FAWAZ_SLUG} {no} metni yok")
            parca = Parca(
                kimlik=f"dolgu:{kimlik}",
                kaynak=FAWAZ_SLUG,
                mutercim=None,
                metin=metin,
                ham_dosya=f"{FAWAZ_SLUG}/{FAWAZ_DOSYA}",
                yer=f"hadithnumber {no}",
            )
            baglantilar.append(
                Baglanti(k, (parca,), ("numara",), ("dolgu_mutercimi_belgesiz",), ())
            )
            continue
        okuma = yonlendirme.get(kimlik)
        if okuma is not None:
            if type(okuma) is not int or okuma not in birimler:
                raise GirdiHatasi(f"yonlendirme: idInBook {kimlik} hedefi docx'te yok")
            n: int | None = okuma
        else:
            n = next((x for x in k.basili_tam if x in birimler), None)
        if n is None:
            baglantilar.append(Baglanti(k))
            continue
        s = sinyaller(k, n)
        if okuma is not None:
            s.append("okuma")
        if not s:
            baglantilar.append(Baglanti(k))
            continue
        u = birimler[n]
        baglantilar.append(
            Baglanti(
                k,
                (docx_parcasi(n),),
                tuple(s),
                ("tek_sinyal",) if len(s) < 2 else (),
                metin_listesi(uyari.get(kimlik)),
                tuple(x for x in (u.kitap, u.bab_adi) if x),
            )
        )
    return baglantilar, sorted(cevirisiz)
