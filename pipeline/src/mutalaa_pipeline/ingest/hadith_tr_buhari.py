# ruff: noqa: RUF001
"""Sahih-i Buhari, Mehmed Sofuoglu cevirisi (DOCX): cikarim ve Arapca ile esleme (A19.7; K-53).

Dosyada her hadisin Arapcasi (Shamela numarasiyla) once, Turkcesi sonra gelir. Arapca paragraf bir
"blok" acar; blogun tercumesi sonraki Turkce paragraflardir: ilk tireli paragraftan kalin bab
basligina kadar; tireli paragraf yoksa son kalin basliktan sonrasi. Kirmizi Arapca bab basligi
tercumeyi keser. Arapca bloklar saklanmaz, yalniz esleme sinyalidir.

Sinyaller (en az ikisi `kesin`): `numara` (blok numarasi = basili numara), `blok` (blogun
Arapcasi kayitla ortusur), `sira` (kesin komsular arasinda), `okuma` (karar tablosunda elle
dogrulanmis). Ayni blogu paylasan N kayit ve blokta N ayri rivayet tercumesi varsa tercumeler
sirayla dagitilir; yoksa kayitlar tek birimde birlesir.

Elle karar verilen durumlar (karar tablosu): `docx_kesim` (DOCX paragraf araligi ve karakter
kesimi; kesilen bolum komsu blogun tercumesinden dusulur), `birlesik` (baski iki hadisi tek
tercumede vermis), `ocr` (ayni cevirinin yedek OCR satirlari), `tekrar` (ayni mutercimin tekrar
hadisteki tercumesi), `tecrid` (Ahmed Naim tercumesi). Son ikisi `zayif`tir.
"""

import re
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from typing import Final

from rapidfuzz import fuzz

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Paragraf,
    Parca,
    karar_sozlugu,
    metin_listesi,
    satirlari_birlestir,
)
from mutalaa_pipeline.normalize import normalize_ar

SLUG: Final = "buhari-sofuoglu"
OCR_SLUG: Final = "buhari-sofuoglu-ocr"
OCR_DOSYA: Final = "yedek-mam-buhari-hadisler_djvu.txt"
DOCX_DOSYA: Final = "sahihi-buhari-aciklamali.docx"
TECRID_SLUG: Final = "tecrid-naim"
MUTERCIM: Final = "Mehmed Sofuoğlu"
TECRID_MUTERCIM: Final = "Babanzâde Ahmed Naim"

_ARAPCA: Final = re.compile("[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]")
_NUMARA: Final = re.compile(
    r"(?<![0-9:.])(?:([0-9]{1,4})\s*و\s*)?([0-9]{1,4})\s*[-–—]+\s*(?=[\"'«(\[{ .…*]*[ء-ي])"
)
_ISNAD: Final = re.compile(
    r"^\W*(?:[0-9 /\-–]*)(?:و|ف)?(?:حدثنا|حدثني|اخبرنا|اخبرني|انبانا|وعن|عن)\b"
)
_SAYFA: Final = re.compile(r"\s*\(\s*[0-9]+\s*/\s*[0-9]+\s*\)\s*")
_TIRE: Final = re.compile(r"^\s*[-–—]|^\s*(?:\.\.|…)")
_DIYALOG: Final = re.compile(r"^\s*(?:[—–]|-\s(?!\s*[.…]))")
_RIVAYET_BASI: Final = re.compile(
    r"^\W*(?:(?:Ve )?(?:Bize|Bana|bana|bize|Ebû Abdillah el-Buhârî) "
    r"|(?:\S+ ){1,4}şöyle (?:dedi|demiştir): (?:Ve )?(?:Bize|Bana) )"
)
_BASLIK_SATIRI: Final = re.compile(
    r"B[aâ]b[ıi](?![a-zçğıöşüâîû])|^\W*Yüce Allah|Çünkü Yüce Allah|^\s*[\"“]"
)
_GOMULU_BASLIK: Final = re.compile(r"[-–—]\s*(?:\.{2,}|…)|(?<=Bab )(?=\.{3,})")
_ANLATICI: Final = re.compile(r"\b(?:Bize|Bana|bana|bize|dedi)\b")
_BOLUM_BASI: Final = re.compile(r"^\s*[-–—]*\s*(?:\.{2,}|…)")
_OCR_SIRA: Final = re.compile(r"^\s*[0-9]{1,4}\s*(?=[-–—])")
# Taranmis dipnot imi: ayni sayi iki kez, koseli ayrac ya da unlem ile ("37 ! 37 !").
_OCR_DIPNOT: Final = re.compile(r"\s([0-9]{1,3})\s?[\[\]!1]\s?\1\s?[\[\]!1](?=[\s.,;:]|$)")
_BAS_TIRE: Final = re.compile(r"^\s*[-–—]+\s*")
_HARF_DEGIL: Final = re.compile(r"[^A-Za-zÇĞİÖŞÜçğıöşüâîû]")
_KIRMIZI: Final = frozenset({"FF0000", "C00000"})
_BAB_SONU: Final = re.compile(r"Bab[ıi][\s:.\"')]*[0-9]{0,4}\s*$")
_EN_AZ_HARF: Final = 15
_EN_AZ_ALT_RIVAYET: Final = 30
_DURUM_SIRASI: Final = {
    "numara_metin": 0,
    "numara_icerme": 1,
    "metin_sira": 1,
    "icerme_sira": 2,
    "zayif_numara_sira": 2,
    "zayif_metin_sira": 3,
    "zayif_yalniz_numara": 4,
    "zayif_yalniz_metin": 5,
}
_SINYAL: Final = {
    "numara_metin": ("numara", "blok"),
    "numara_icerme": ("numara", "blok"),
    "icerme_sira": ("blok", "sira"),
    "metin_sira": ("blok", "sira"),
    "zayif_numara_sira": ("numara",),
    "zayif_metin_sira": ("sira",),
    "zayif_yalniz_numara": ("numara",),
    "zayif_yalniz_metin": ("blok",),
}


@dataclass
class Blok:
    numaralar: tuple[int, ...]  # bos: numarasiz (isnadla acilan) blok
    ar: str  # `ar_norm` (yalniz esleme; saklanmaz)
    par: int
    baslik: str = ""
    tr: list[Paragraf] = field(default_factory=list)
    kesim: int | None = None  # kirmizi bab basligi: tercume burada kesilir
    tercume: list[Paragraf] = field(default_factory=list)
    metin_indeksi: int | None = None
    metin_puani: float = 0.0
    numara_indeksi: int | None = None
    numara_puani: float = 0.0
    indeks: int | None = None
    durum: str = ""


# --- bloklar ----------------------------------------------------------------------------------


def _arapca_orani(metin: str) -> float:
    harfler = [c for c in metin if c.isalpha()]
    return sum(1 for c in harfler if _ARAPCA.match(c)) / len(harfler) if harfler else 0.0


def _kirmizi(p: Paragraf) -> bool:
    return any(renk in _KIRMIZI for _, renk, _, _ in p.parcalar[:2])


def _bab_basligi(p: Paragraf) -> bool:
    """Arapca bab basligi paragrafi (kirmizi ya da `باب` ile baslayan)."""
    return _kirmizi(p) or normalize_ar(p.metin[:40]).startswith("باب")


def _kalin(p: Paragraf) -> bool:
    return all(kalin for yazi, _, kalin, _ in p.parcalar if yazi.strip())


class Taban:
    """Arapca kayitlarin uc kelimelik parca dizini ve bulanik secim."""

    def __init__(self, metinler: Sequence[str]) -> None:
        self.metinler = metinler
        self.dizin: dict[str, list[int]] = {}
        for i, t in enumerate(metinler):
            for g in self._parcalar(t):
                self.dizin.setdefault(g, []).append(i)

    @staticmethod
    def _parcalar(metin: str) -> set[str]:
        k = metin.split()
        return {" ".join(k[i : i + 3]) for i in range(max(0, len(k) - 2))}

    def adaylar(self, q: str, ek: Iterable[int] = (), ust: int = 12) -> list[int]:
        say: dict[int, float] = {}
        for g in sorted(self._parcalar(q)):
            liste = self.dizin.get(g)
            if liste and len(liste) < 120:
                for i in liste:
                    say[i] = say.get(i, 0.0) + 1.0 / len(liste)
        sonuc = sorted(say, key=lambda i: (-say[i], i))[:ust]
        sonuc.extend(
            i for i in ek if 0 <= i < len(self.metinler) and self.metinler[i] and i not in sonuc
        )
        return sonuc

    def sec(self, q: str, adaylar: Sequence[int], beklenen: int) -> tuple[int | None, float]:
        """(indeks, puan): tam oran; yetmezse ilk 2500 karakterde parca orani."""
        if not adaylar or not q:
            return None, 0.0
        puanlar = [(fuzz.ratio(q, self.metinler[i]), i) for i in adaylar]
        en_iyi = max(s for s, _ in puanlar)
        if en_iyi < 92:
            yeni = []
            for oran, i in sorted(puanlar, reverse=True)[:6]:
                a, b = q[:2500], self.metinler[i][:2500]
                denge = min(len(a), len(b)) / max(len(a), len(b), 1)
                yeni.append((max(oran, fuzz.partial_ratio(a, b) * (0.7 + 0.3 * denge)), i))
            puanlar = yeni
            en_iyi = max(s for s, _ in puanlar)
        yakin = [s for s in puanlar if s[0] >= en_iyi - 1.5]
        puan, i = max(yakin, key=lambda s: (-abs(s[1] - beklenen), s[0]))
        return i, puan


def _karisik_ayir(p: Paragraf) -> list[Paragraf]:
    """Arapca hadis ile tercumesi tek paragrafa yapismissa ikiye ayirir."""
    satirlar = p.metin.split("\n")
    for i in range(1, len(satirlar)):
        s = satirlar[i]
        if len(s) > 30 and _TIRE.match(s) and _arapca_orani(s) < 0.3:
            bas = "\n".join(satirlar[:i])
            if _arapca_orani(bas) > 0.6:
                kuyruk = "\n".join(satirlar[i:])
                yazi = ((kuyruk, None, False, None),)
                return [replace(p, metin=bas), replace(p, metin=kuyruk, parcalar=yazi)]
    return [p]


def bloklar(
    paragraflar: Sequence[Paragraf], taban: Taban, numaradan: Mapping[int, int]
) -> list[Blok]:
    bas = next(
        (i for i, p in enumerate(paragraflar) if p.stil == "NormalWeb" and _NUMARA.search(p.metin)),
        None,
    )
    if bas is None:
        raise GirdiHatasi("buhari docx: numarali Arapca paragraf yok")
    while bas > 0 and paragraflar[bas - 1].stil == "NormalWeb":
        bas -= 1
    sonuc: list[Blok] = []
    simdiki: Blok | None = None
    son = 0
    baslik = ""
    for p in paragraflar[bas:]:
        s = p.metin
        if p.parcalar[0][1] == "0000FF" and _SAYFA.fullmatch(s):
            continue
        if _arapca_orani(s) <= 0.6:
            if simdiki is None or _SAYFA.fullmatch(s) or not _HARF_DEGIL.sub("", s):
                continue
            if p.hizalama == "center" and _ARAPCA.search(s):
                continue
            if _kalin(p):
                baslik = s if len(s) <= 300 else ""
            simdiki.tr.append(p)
            continue
        if simdiki is not None and simdiki.kesim is None and _bab_basligi(p):
            simdiki.kesim = len(simdiki.tr)
        eslesme = list(_NUMARA.finditer(s))
        dilimler: list[tuple[tuple[int, ...], str]] = []
        for k, m in enumerate(eslesme):
            bitis = eslesme[k + 1].start() if k + 1 < len(eslesme) else len(s)
            numaralar = tuple(int(x) for x in (m.group(1), m.group(2)) if x)
            dilimler.append((numaralar, s[m.end() : bitis]))
        for numaralar, govde in dilimler or [((), s)]:
            q = normalize_ar(govde)
            if numaralar and len(q) >= 3:
                simdiki = Blok(numaralar, q, p.no, baslik)
                sonuc.append(simdiki)
                son = numaradan.get(numaralar[0], son)
                continue
            if _ISNAD.match(q) and len(q) >= 40:
                simdiki = Blok((), q, p.no, baslik)
                sonuc.append(simdiki)
                continue
            if simdiki is None:
                continue
            if simdiki.tr and len(q) >= 60:
                i, puan = taban.sec(q, taban.adaylar(q, range(son - 2, son + 8)), son + 1)
                boy = len(taban.metinler[i]) if i is not None else 0
                yakin = i is not None and puan >= 88 and abs(i - son) <= 15
                if i is not None and yakin and boy <= 1.6 * len(q) and len(q) <= 1.6 * boy:
                    simdiki = Blok((), q, p.no, baslik)
                    sonuc.append(simdiki)
                    son = i
                    continue
            if not simdiki.tr and not _bab_basligi(p):
                simdiki.ar = f"{simdiki.ar} {q}"
    for b in sonuc:
        b.tercume = tercume(b)
    return sonuc


def _tercume_basi(liste: Sequence[Paragraf], tireli: int) -> int:
    """Ilk tireli paragraftan onceki rivayet basi: tiresiz baslayan tercume kesilmez.

    Basliktan sonraki paragraflar, bunlardan biri rivayet zinciriyle aciliyorsa o paragraftan;
    ilk tireli satir, ":" ile biten bir satirin devami olan konusma satiriysa bastan tercumeye
    dahildir. Ta'lik ve aciklama satirlari disarida kalir.
    """
    bas = tireli
    while bas > 0:
        p = liste[bas - 1]
        if _kalin(p) or p.hizalama == "center" or _BAB_SONU.search(p.metin):
            break
        bas -= 1
    if bas == tireli:
        return tireli
    for i in range(bas, tireli):
        if _RIVAYET_BASI.match(liste[i].metin):
            return i
    konusma = _DIYALOG.match(liste[tireli].metin)
    onceki_acik = liste[tireli - 1].metin.rstrip().endswith(":")
    baslikli = any(_BASLIK_SATIRI.search(p.metin) for p in liste[bas:tireli])
    if konusma and onceki_acik and not baslikli:
        return bas
    return tireli


def tercume(b: Blok) -> list[Paragraf]:
    liste = b.tr[: b.kesim] if b.kesim else b.tr
    ilk = next(
        (
            i
            for i, p in enumerate(liste)
            if not _kalin(p) and _TIRE.match(p.metin) and not _BAB_SONU.search(p.metin)
        ),
        None,
    )
    if ilk is not None:
        ilk = _tercume_basi(liste, ilk)
        secili: list[Paragraf] = []
        for p in liste[ilk:]:
            if _kalin(p) or p.hizalama == "center" or _BAB_SONU.search(p.metin):
                break
            secili.append(p)
    else:
        son_kalin = max((i for i, p in enumerate(liste) if _kalin(p)), default=-1)
        secili = [
            p
            for p in liste[son_kalin + 1 :]
            if not _kalin(p) and p.hizalama != "center" and not _BAB_SONU.search(p.metin)
        ]
        if b.kesim == 0 and son_kalin >= 0:
            secili = []
    govde = "".join(p.metin for p in secili)
    return secili if len(_HARF_DEGIL.sub("", govde)) >= _EN_AZ_HARF else []


def paragraf_metni(paragraflar: Sequence[Paragraf]) -> str:
    satirlar = [p.metin for p in paragraflar]
    if satirlar:
        # Baslik satiri tercumeyle ayni paragraftaysa tercume ilk tireli ucnoktadan baslar.
        m = _GOMULU_BASLIK.search(satirlar[0])
        if m and m.start() and not _ANLATICI.search(satirlar[0][: m.start()]):
            satirlar[0] = satirlar[0][m.start() :]
        satirlar[0] = _BAS_TIRE.sub("", satirlar[0])
    return satirlari_birlestir(satirlar)


# --- blok -> kayit ----------------------------------------------------------------------------


def _icerir(kayit: str, blok: str, esik: float) -> bool:
    """Blogun Arapcasi (bir alt rivayet) kaydin Arapcasinda geciyor mu."""
    return len(blok) <= len(kayit) and fuzz.partial_ratio(blok, kayit) >= esik


def _alt_rivayetler(liste: Sequence[Blok], taban: Taban) -> None:
    """Numarasiz blok komsu kaydin Arapcasinda geciyorsa o kayda baglanir."""
    onceki: int | None = None
    for b in liste:
        if b.indeks is not None:
            onceki = b.indeks
            continue
        if onceki is None or b.numaralar or len(b.ar) < _EN_AZ_ALT_RIVAYET:
            continue
        for q in (onceki, onceki + 1):
            if q < len(taban.metinler) and _icerir(taban.metinler[q], b.ar, 95):
                b.indeks, b.durum = q, "icerme_sira"
                break


def eslestir(liste: list[Blok], taban: Taban, numaradan: Mapping[int, int]) -> None:
    """Her bloga Arapca kayit indeksi ve durum (`numara_metin`, `numara_icerme`, `zayif_*`)."""
    onceki = -1
    for b in liste:
        ni = numaradan.get(b.numaralar[0]) if b.numaralar else None
        ek = list(range(onceki - 1, onceki + 5))
        if ni is not None:
            ek += [ni - 1, ni, ni + 1]
        b.metin_indeksi, b.metin_puani = taban.sec(
            b.ar, taban.adaylar(b.ar, ek), ni if ni is not None else onceki + 1
        )
        b.numara_indeksi = ni
        b.numara_puani = taban.sec(b.ar, [ni], ni)[1] if ni is not None else 0.0
        if b.metin_puani >= 85 and b.metin_indeksi is not None:
            onceki = b.metin_indeksi
    for b in liste:
        ni = b.numara_indeksi
        if ni is not None and b.numara_puani >= 80 and b.numara_puani >= b.metin_puani - 3:
            b.indeks, b.durum = ni, "numara_metin"
        elif ni is not None and _icerir(taban.metinler[ni], b.ar, 90):
            b.indeks, b.durum = ni, "numara_icerme"
    ust_sinirlar: list[int] = [len(taban.metinler)] * len(liste)
    simdi = len(taban.metinler)
    for k in range(len(liste) - 1, -1, -1):
        ust_sinirlar[k] = simdi
        kesin_indeks = liste[k].indeks
        if liste[k].durum == "numara_metin" and kesin_indeks is not None:
            simdi = kesin_indeks
    lo = -1
    for k, b in enumerate(liste):
        if b.durum in ("numara_metin", "numara_icerme") and b.indeks is not None:
            lo = b.indeks
            continue
        hi = ust_sinirlar[k]
        ni, ti = b.numara_indeksi, b.metin_indeksi
        if b.metin_puani >= 80 and ti is not None and lo - 1 <= ti <= hi + 1:
            b.indeks, b.durum = ti, "metin_sira"
        elif ni is not None and lo < ni < hi:
            b.indeks = ni
            b.durum = "zayif_numara_sira" if b.numara_puani >= 60 else "zayif_yalniz_numara"
        elif b.metin_puani >= 80 and ti is not None:
            b.indeks, b.durum = ti, "zayif_yalniz_metin"
        elif ti is not None and lo < ti < hi and b.metin_puani >= 60:
            b.indeks, b.durum = ti, "zayif_metin_sira"
    _alt_rivayetler(liste, taban)


@dataclass
class Atama:
    bloklar: list[Blok]
    sinyaller: tuple[str, ...]
    nedenler: tuple[str, ...]


def atamalar(liste: Sequence[Blok], taban: Taban) -> tuple[dict[int, Atama], list[Blok]]:
    """Kayit indeksi -> tercumeli bloklar; ikinci donus atanmamis tercumeli bloklardir."""
    kayittan: dict[int, list[Blok]] = {}
    for b in liste:
        if b.indeks is not None and b.tercume:
            kayittan.setdefault(b.indeks, []).append(b)
    sonuc: dict[int, Atama] = {}
    kullanilan: set[int] = set()
    for j, aday in kayittan.items():
        ana = min(aday, key=lambda b: (_DURUM_SIRASI[b.durum], b.par))
        a = taban.metinler[j]
        secili = [
            b
            for b in aday
            if b is ana or (fuzz.partial_ratio(b.ar, a) >= 80 and len(b.ar) <= 1.3 * len(a))
        ]
        secili.sort(key=lambda b: b.par)
        kullanilan.update(b.par for b in secili)
        nedenler = (ana.durum,) if ana.durum.startswith("zayif") else ()
        sonuc[j] = Atama(secili, _SINYAL[ana.durum], nedenler)
    # Blogu olmayan kayit komsu blogun Arapcasinda iceriliyorsa baski ikisini birlestirmistir.
    sirali = sorted(sonuc)
    for j, a in enumerate(taban.metinler):
        if j in sonuc or not a:
            continue
        p = sum(1 for x in sirali if x < j)
        for q in sirali[max(0, p - 2) : p + 2]:
            ana = sonuc[q].bloklar[0]
            uzun = len(ana.ar) >= len(taban.metinler[q]) + 0.6 * len(a)
            if uzun and fuzz.partial_ratio(a, ana.ar) >= 88:
                sonuc[j] = Atama(sonuc[q].bloklar, ("blok", "sira"), sonuc[q].nedenler)
                break
    atanmamis = [b for b in liste if b.tercume and b.par not in kullanilan]
    return sonuc, atanmamis


# --- karar tablosu dolgulari ------------------------------------------------------------------


def _araliklar(deger: object, ad: str) -> list[tuple[int, int]]:
    if not (
        isinstance(deger, list)
        and deger
        and all(
            isinstance(x, list) and len(x) == 2 and all(type(v) is int for v in x) and x[0] <= x[1]
            for x in deger
        )
    ):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} [[ilk, son], ...] olmali")
    return [(x[0], x[1]) for x in deger]


@dataclass(frozen=True)
class Kesim:
    """DOCX paragraf araligi; `bas` ilk paragrafta, `son` son paragrafta karakter siniri."""

    ilk_par: int
    son_par: int
    bas: int = 0
    son: int = 0  # 0: paragrafin sonuna kadar


def _kesimler(deger: object, ad: str) -> list[Kesim]:
    """`[[ilk, son], [ilk, son, bas], [ilk, son, bas, bitis], ...]`."""
    if not (
        isinstance(deger, list)
        and deger
        and all(
            isinstance(x, list)
            and 2 <= len(x) <= 4
            and all(type(v) is int and v >= 0 for v in x)
            and x[0] <= x[1]
            for x in deger
        )
    ):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} [[ilk, son, bas?, bitis?], ...] olmali")
    return [Kesim(*x) for x in deger]


def _kesilen(k: Kesim, paragraftan: Mapping[int, Paragraf]) -> list[Paragraf]:
    sonuc: list[Paragraf] = []
    for no in range(k.ilk_par, k.son_par + 1):
        p = paragraftan.get(no)
        if p is None:
            continue
        bas = k.bas if no == k.ilk_par else 0
        son = k.son if no == k.son_par and k.son else len(p.metin)
        metin = p.metin[bas:son].strip()
        if metin:
            sonuc.append(replace(p, metin=metin))
    return sonuc


def _sahiplenileni_cikar(
    paragraflar: Sequence[Paragraf], kesimler: Sequence[Kesim]
) -> list[Paragraf]:
    """Baska kayda elle verilmis paragraf bolumleri blok tercumesinden dusulur."""
    sonuc: list[Paragraf] = []
    for p in paragraflar:
        metin = p.metin
        araliklar = sorted(
            (
                k.bas if p.no == k.ilk_par else 0,
                k.son if p.no == k.son_par and k.son else len(metin),
            )
            for k in kesimler
            if k.ilk_par <= p.no <= k.son_par
        )
        if not araliklar:
            sonuc.append(p)
            continue
        kalan, yer = [], 0
        for bas, son in araliklar:
            kalan.append(metin[yer:bas])
            yer = max(yer, son)
        kalan.append(metin[yer:])
        yeni = " ".join(x.strip() for x in kalan if x.strip())
        if yeni:
            sonuc.append(replace(p, metin=yeni))
    return sonuc


def _bolumler(paragraflar: Sequence[Paragraf]) -> list[list[Paragraf]]:
    """Blok tercumesini rivayet tercumelerine boler (her biri uc noktayla acilir)."""
    sonuc: list[list[Paragraf]] = []
    for p in paragraflar:
        if not sonuc or _BOLUM_BASI.match(p.metin):
            sonuc.append([])
        sonuc[-1].append(p)
    return sonuc


def _sozluk(deger: object, ad: str) -> Mapping[str, object]:
    if not isinstance(deger, dict):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} nesne olmali")
    return deger


def ocr_metni(satirlar: Mapping[int, str], araliklar: Sequence[tuple[int, int]]) -> str:
    """OCR satirlari: satir sonu tirelemesi birlestirilir; metin duzeltilmez.

    Yalniz basindaki hadis sira numarasi ve dipnot imleri cikarilir (tercumeye ait degildir).
    """
    sonuc = ""
    for ilk, son in araliklar:
        for no in range(ilk, son + 1):
            s = satirlar.get(no, "").strip()
            if not s:
                continue
            if not sonuc:
                sonuc = s
            elif sonuc.endswith("-") and s[:1].islower():
                sonuc = sonuc[:-1] + s
            else:
                sonuc = f"{sonuc} {s}"
    return _BAS_TIRE.sub("", _OCR_SIRA.sub("", _OCR_DIPNOT.sub("", sonuc)))


def esle(
    paragraflar: Sequence[Paragraf],
    arapca: Sequence[ArapcaKayit],
    ocr_satirlari: Mapping[int, str],
    tecrid: Mapping[int, str],
    kararlar: dict[str, object],
) -> tuple[list[Baglanti], list[int], dict[str, object]]:
    """Her Arapca kayda baglanti, cevirisiz listesi ve blok ozeti."""
    paragraflar = [x for p in paragraflar for x in _karisik_ayir(p)]
    taban = Taban([normalize_ar(k.metin) for k in arapca])
    numaradan: dict[int, int] = {}
    for i, k in enumerate(arapca):
        for n in k.basili_tam:
            numaradan.setdefault(n, i)
    liste = bloklar(paragraflar, taban, numaradan)
    eslestir(liste, taban, numaradan)
    atama, atanmamis = atamalar(liste, taban)
    cevirisiz = karar_sozlugu(kararlar, "cevirisiz")
    birlesik = karar_sozlugu(kararlar, "birlesik")
    kesim = {
        k: _kesimler(v, f"docx_kesim {k}") for k, v in karar_sozlugu(kararlar, "docx_kesim").items()
    }
    ocr = karar_sozlugu(kararlar, "ocr")
    tekrar = karar_sozlugu(kararlar, "tekrar")
    tecrid_karari = karar_sozlugu(kararlar, "tecrid")
    uyari = karar_sozlugu(kararlar, "uyari")
    bilinen = {k.id_in_book for k in arapca}
    for ad, sozluk in (
        ("cevirisiz", cevirisiz),
        ("birlesik", birlesik),
        ("docx_kesim", kesim),
        ("ocr", ocr),
        ("tekrar", tekrar),
        ("tecrid", tecrid_karari),
        ("uyari", uyari),
    ):
        if fazla := sorted(set(sozluk) - bilinen):
            raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} bilinmeyen kayit {fazla[:5]}")
    paragraftan = {p.no: p for p in paragraflar}
    sahipli = [k for v in kesim.values() for k in v]
    blok_no = {j: tuple(n for b in a.bloklar for n in b.numaralar) for j, a in atama.items()}
    kararli = set(cevirisiz) | set(birlesik) | set(kesim) | set(ocr) | set(tekrar)
    kararli |= set(tecrid_karari)

    def parca_yap(
        kimlik: str,
        secili: Sequence[Paragraf],
        numaralar: Sequence[int],
        yer: str,
    ) -> Parca:
        return Parca(
            kimlik=kimlik,
            kaynak=SLUG,
            mutercim=MUTERCIM,
            metin=paragraf_metni(secili),
            ham_dosya=DOCX_DOSYA,
            no=str(numaralar[0]) if numaralar else None,
            yer=yer,
        )

    # Once blok tercumeleri; ayni blogu paylasan kayitlar sonra bolunur ya da birlesir.
    blok_tr: dict[int, list[tuple[Blok, list[Paragraf]]]] = {}
    for j, k in enumerate(arapca):
        if j not in atama or k.id_in_book in kararli:
            continue
        kalan = [(b, _sahiplenileni_cikar(b.tercume, sahipli)) for b in atama[j].bloklar]
        kalan = [
            (b, ps)
            for b, ps in kalan
            if len(_HARF_DEGIL.sub("", "".join(p.metin for p in ps))) >= _EN_AZ_HARF
        ]
        if kalan:
            blok_tr[j] = kalan
    paylasan: dict[int, list[int]] = {}
    for j, kalan in blok_tr.items():
        if len(kalan) == 1:
            paylasan.setdefault(kalan[0][0].par, []).append(j)
    bolum: dict[int, tuple[int, list[Paragraf]]] = {}
    for grup in paylasan.values():
        bolumler = _bolumler(blok_tr[grup[0]][0][1])
        ilk_acik = _BOLUM_BASI.match(bolumler[0][0].metin)
        if len(grup) > 1 and len(bolumler) == len(grup) and ilk_acik:
            for sira, (j, ps) in enumerate(zip(sorted(grup), bolumler, strict=True)):
                bolum[j] = (sira, ps)

    def blok_parcalari(j: int) -> tuple[Parca, ...]:
        sonuc = []
        for b, ps in blok_tr[j]:
            kimlik = f"blok:{b.par}"
            if j in bolum:
                sira, ps = bolum[j]
                kimlik = f"{kimlik}:{sira}"
            yer = f"p{ps[0].no}-{ps[-1].no}"
            sonuc.append(parca_yap(kimlik, ps, b.numaralar, yer))
        return tuple(sonuc)

    baglantilar: dict[int, Baglanti] = {}
    for j, k in enumerate(arapca):
        kimlik = k.id_in_book
        ek_uyari = metin_listesi(uyari.get(kimlik))
        if kimlik in cevirisiz:
            baglantilar[kimlik] = Baglanti(k)
        elif kimlik in kesim:
            secili = [p for x in kesim[kimlik] for p in _kesilen(x, paragraftan)]
            if not secili:
                raise GirdiHatasi(f"docx_kesim {kimlik}: paragraf yok")
            ad = ",".join(f"{x.ilk_par}-{x.son_par}:{x.bas}-{x.son}" for x in kesim[kimlik])
            yer = ",".join(f"p{x.ilk_par}-{x.son_par}" for x in kesim[kimlik])
            parca = parca_yap(f"kesim:{ad}", secili, blok_no.get(j, ()), yer)
            baglantilar[kimlik] = Baglanti(k, (parca,), ("okuma", "sira"), (), ek_uyari)
        elif kimlik in ocr:
            araliklar = _araliklar(_sozluk(ocr[kimlik], "ocr").get("satir"), f"ocr {kimlik}")
            metin = ocr_metni(ocr_satirlari, araliklar)
            if not metin:
                raise GirdiHatasi(f"ocr {kimlik}: satirlar bos")
            parca = Parca(
                kimlik=f"ocr:{kimlik}",
                kaynak=OCR_SLUG,
                mutercim=MUTERCIM,
                metin=metin,
                ham_dosya=f"{OCR_SLUG}/{OCR_DOSYA}",
                yer=",".join(f"satir {a}-{b}" for a, b in araliklar),
            )
            uyarilar = ("ocr_metni", *ek_uyari)
            baglantilar[kimlik] = Baglanti(k, (parca,), ("okuma", "sira"), (), uyarilar)
        elif kimlik in tecrid_karari:
            no = tecrid_karari[kimlik]
            if type(no) is not int or not tecrid.get(no):
                raise GirdiHatasi(f"tecrid {kimlik}: {TECRID_SLUG} birimi yok")
            parca = Parca(
                kimlik=f"tecrid:{kimlik}",
                kaynak=TECRID_SLUG,
                mutercim=TECRID_MUTERCIM,
                metin=tecrid[no],
                ham_dosya=f"{TECRID_SLUG}/units.jsonl",
                yer=f"ht:naim:tecrid:{no}",
            )
            baglantilar[kimlik] = Baglanti(
                k, (parca,), ("okuma",), ("tecrid_naim_dolgusu",), ek_uyari
            )
        elif j in blok_tr:
            a = atama[j]
            baglantilar[kimlik] = Baglanti(
                k,
                blok_parcalari(j),
                a.sinyaller,
                a.nedenler,
                ek_uyari,
                tuple(x for x in (a.bloklar[0].baslik,) if x),
            )
        else:
            baglantilar[kimlik] = Baglanti(k)
    # Baskinin tek tercumede verdigi hadis: ana kaydin parcalarini paylasir (birim birlesir).
    for kimlik, hedef in birlesik.items():
        ana = baglantilar.get(hedef) if type(hedef) is int else None
        if ana is None or not ana.parcalar or hedef in birlesik or hedef in tekrar:
            raise GirdiHatasi(f"birlesik {kimlik}: ana kayitta tercume yok")
        baglantilar[kimlik] = replace(
            ana,
            kayit=baglantilar[kimlik].kayit,
            sinyaller=("okuma", "sira"),
            nedenler=(),
            uyarilar=metin_listesi(uyari.get(kimlik)),
        )
    # Tekrar hadis dolgusu: hedef kaydin (dolgu olmayan) parcalari kopyalanir.
    for kimlik, hedef in tekrar.items():
        kaynak = baglantilar.get(hedef) if type(hedef) is int else None
        if kaynak is None or not kaynak.parcalar or hedef in tekrar:
            raise GirdiHatasi(f"tekrar {kimlik}: hedef tercume yok")
        ilk = kaynak.parcalar[0]
        parca = Parca(
            kimlik=f"tekrar:{kimlik}",
            kaynak=ilk.kaynak,
            mutercim=ilk.mutercim,
            metin="\n".join(p.metin for p in kaynak.parcalar),
            ham_dosya=ilk.ham_dosya,
            yer=f"tekrar idInBook {hedef}: {ilk.yer}",
        )
        baglantilar[kimlik] = Baglanti(
            baglantilar[kimlik].kayit,
            (parca,),
            ("okuma",),
            ("tekrar_hadis_tercumesi",),
            metin_listesi(uyari.get(kimlik)),
        )
    kullanilan = {
        int(p.kimlik.split(":")[1])
        for b in baglantilar.values()
        for p in b.parcalar
        if p.kimlik.startswith("blok:")
    }
    ozet: dict[str, object] = {
        "blok": len(liste),
        "numarali_blok": sum(1 for b in liste if b.numaralar),
        "tercumeli_blok": sum(1 for b in liste if b.tercume),
        "tercumeli_kullanilmayan_blok": [
            {
                "paragraf": b.par,
                "numara": list(b.numaralar),
                "aday_capa": arapca[b.indeks].capa if b.indeks is not None else None,
                "durum": b.durum or "atanamadi",
                "metin_puani": round(b.metin_puani),
                "uzunluk": len(paragraf_metni(b.tercume)),
            }
            for b in liste
            if b.tercume and b.par not in kullanilan
        ],
        "atama_disi_blok": len(atanmamis),
        "blok_durumu": dict(sorted(Counter(b.durum or "atanamadi" for b in liste).items())),
    }
    return [baglantilar[k.id_in_book] for k in arapca], sorted(cevirisiz), ozet
