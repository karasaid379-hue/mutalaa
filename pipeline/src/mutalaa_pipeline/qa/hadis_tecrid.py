# ruff: noqa: RUF001
"""A19.5: Tecrid ePUB icin cilt basina ornek listesi ve Shamela karsilastirma raporlari (K-53).

Iki komut, ikisi de yalniz `data/staged` ve `data/reports` okur ve yazar (veritabanina dokunmaz):

* `qa hadis-ornek`: `tecrid-ar`, `tecrid-naim`, `tecrid-miras` son `anchor` calismalarindan
  (1) cilt basina 30 hadislik tabakali ornek (bas 8, orta 7, son 7, en uzun blok 8) ve K-53 madde 4
  Kapi 2 olcutleri (`a19-tecrid-ornek.json`), (2) K-53 madde 3'un "kitap basina 30 ciftlik
  Arapca ↔ Turkce ornek" listesi (`a19-hadis-ornek-tecrid.json`): tabakalar zayif eslesme,
  uyarili kayit ve cilt basina orantili kesin kayittir; secim sabit tohumlu ozet siralamasidir.
* `qa hadis-shamela`: ePUB Arapca bloklari (`tecrid-ar`) ile Shamela taniginin
  (`tecrid-shamela`) temel harf ve hareke karsilastirmasi (`a19-tecrid-shamela-karsilastirma.json`).
  Numara kopruleri `tecrid-ar` `numara.jsonl` `risale-2009` satirlaridir; ikisi arasinda bire bir
  (`tam`), bir hadis iki numaraya bolunmus (`parca`) ya da iki hadis tek numarada (`birlesik`)
  olabilir; baglantili bilesen olarak birlikte karsilastirilir.

Temel harf: `U+0621..U+06D3` araligindaki `Lo` harfleri; hareke: harfin arkasindaki `Mn`
karakterleri (kod noktasi sirasi ayri sayilir). Saygi ifadeleri iki yanda farkli yazildigi icin
(ePUB tek kod noktali bitisik, Shamela acik harf) karsilastirmadan once iki yandan cikarilir; ham
esitlik ayri verilir. Elif ve ya bicimleri ayri bir basamakta esitlenir. K-53 madde 4 Shamela icin
esik koymaz: rapor sonuclari ve farkli kayitlari listeler, hicbir esige gore gecti/kaldi demez.

Raporlar METIN ICERMEZ: yalniz capa, numara, sayi ve oran.
"""

import hashlib
import re
import statistics
import sys
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path
from typing import Final

from rapidfuzz.distance import Indel

from mutalaa_pipeline import cikis, lineage, zincir
from mutalaa_pipeline.adimlar.hadis import ORAN_ALT, ORAN_UST
from mutalaa_pipeline.config import tecrid_sinirlari
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.logs import json_baytlari
from mutalaa_pipeline.qa.checks.hadis import bozuk_karakter_var
from mutalaa_pipeline.qa.ornekleme import orantili_dagit
from mutalaa_pipeline.runctx import RAPOR_KLASORU, RunContext
from mutalaa_pipeline.staged import satirlari_akit

RAPOR_SURUMU: Final = 1
KAYNAK_AR: Final = "tecrid-ar"
KAYNAK_NAIM: Final = "tecrid-naim"
KAYNAK_MIRAS: Final = "tecrid-miras"
KAYNAK_SHAMELA: Final = "tecrid-shamela"
CILT_RAPORU: Final = "a19-tecrid-ornek.json"
KITAP_RAPORU: Final = "a19-hadis-ornek-tecrid.json"
SHAMELA_RAPORU: Final = "a19-tecrid-shamela-karsilastirma.json"
ORNEK_KOMUTU: Final = "qa hadis-ornek"
SHAMELA_KOMUTU: Final = "qa hadis-shamela"

# Cilt tabakasi (toplam 30) ve kitap ornegi
CILT_ORNEK: Final = 30
BAS: Final = 8
ORTA: Final = 7
SON: Final = 7
EN_UZUN: Final = 8
KITAP_ORNEK: Final = 30
KITAP_ZAYIF: Final = 4
KITAP_UYARILI: Final = 6
VARSAYILAN_TOHUM: Final = 20261219

# K-53 madde 4 (Kapi 2): ilk uc olcut ve bozuk karakter orani; ornekte sinir hatasi 0.
ESIK_NUMARA: Final = 0.99
ESIK_BOZUK: Final = 0.001

_BUHARI_ISARETI: Final = re.compile(r"\{ ?(?:B ?[0-9]|Buhârî)")
_CUMLE_SONU: Final = frozenset(".!?…:;)]»\"'”’›")

# Saygi ifadeleri (hadis metni degil): elif ve ya bicimleri esitlenmis temel harf dizileri.
_ELIF_YA: Final = str.maketrans("أإآٱى", "ااااي")
_SAYGI_IFADELERI: Final = (
    "عليه الصلاة والسلام",
    "صلى الله عليه وسلم",
    "رضي الله عنهما",
    "رضي الله عنهم",
    "رضي الله عنها",
    "رضي الله عنه",
    "عليه السلام",
)

Birim = tuple[str, tuple[str, ...]]  # (temel harf, hareke karakterleri)


# --- temel harf ve hareke ---------------------------------------------------------------------


def temel_harf_mi(c: str) -> bool:
    return "ء" <= c <= "ۓ" and unicodedata.category(c) == "Lo"


def harf_birimleri(metin: str) -> list[Birim]:
    """Her temel harf ve arkasindaki `Mn` karakterleri; baska karakterler (bosluk, noktalama,
    bitisik ligaturler, rakamlar) atilir. Harften once gelen hareke yoksayilir."""
    sonuc: list[tuple[str, list[str]]] = []
    for c in metin:
        if temel_harf_mi(c):
            sonuc.append((c, []))
        elif sonuc and unicodedata.category(c) == "Mn":
            sonuc[-1][1].append(c)
    return [(h, tuple(m)) for h, m in sonuc]


def _katla(harf: str) -> str:
    return harf.translate(_ELIF_YA)


def _saygi_dizileri() -> list[str]:
    return sorted(
        {"".join(_katla(c) for c in s if temel_harf_mi(c)) for s in _SAYGI_IFADELERI},
        key=lambda s: (-len(s), s),
    )


def saygisiz(birimler: Sequence[Birim]) -> list[Birim]:
    """Saygi ifadelerinin harf dizilerini (bosluksuz, elif/ya katlanmis) cikarir."""
    akis = "".join(_katla(h) for h, _ in birimler)
    atilacak = [False] * len(akis)
    for ifade in _saygi_dizileri():
        bas = 0
        while True:
            i = akis.find(ifade, bas)
            if i < 0:
                break
            if not any(atilacak[i : i + len(ifade)]):
                for j in range(i, i + len(ifade)):
                    atilacak[j] = True
                bas = i + len(ifade)
            else:
                bas = i + 1
    return [b for b, at in zip(birimler, atilacak, strict=True) if not at]


@dataclass(frozen=True)
class Karsilastirma:
    """Bir Arapca blok ile tanik metninin karsilastirmasi (saf sayilar)."""

    epub_harf: int
    shamela_harf: int
    ham_esit: bool  # saygi ifadeleri cikarilmadan temel harf dizileri ayni (katlamasiz)
    saygisiz_esit: bool  # saygi ifadeleri cikarilmis, katlamasiz
    katlanmis_esit: bool  # saygisiz ve elif/ya katlanmis
    benzerlik: float  # Indel benzerligi, saygisiz ve katlanmis dizilerde (0..1)
    hizali_harf: int
    harf_bicim_farki: int  # hizali harfte katlamasiz fark (elif/hemze/ya bicimi)
    hareke_ayni: int
    hareke_sira_farki: int  # ayni hareke kumesi, farkli kod noktasi sirasi
    hareke_epub_fazla: int  # yalniz ePUB'ta hareke var
    hareke_shamela_fazla: int  # yalniz Shamela'da hareke var
    hareke_farkli: int  # iki yanda da hareke var, kume farkli
    epub_en_uzun_fazla: int  # hizalamada yalniz ePUB'ta kalan en uzun harf dizisi
    shamela_en_uzun_fazla: int

    @property
    def hareke_fark_toplami(self) -> int:
        return self.hareke_epub_fazla + self.hareke_shamela_fazla + self.hareke_farkli


def karsilastir(epub: str, shamela: str) -> Karsilastirma:
    """`epub` ve `shamela` metinlerinin temel harf ve hareke karsilastirmasi."""
    a_ham = harf_birimleri(epub)
    b_ham = harf_birimleri(shamela)
    ham_esit = [h for h, _ in a_ham] == [h for h, _ in b_ham]
    a = saygisiz(a_ham)
    b = saygisiz(b_ham)
    a_akis = "".join(h for h, _ in a)
    b_akis = "".join(h for h, _ in b)
    a_kat = _katla(a_akis)
    b_kat = _katla(b_akis)
    benzerlik = 1.0
    if a_kat or b_kat:
        benzerlik = float(Indel.normalized_similarity(a_kat, b_kat))
    hizali = bicim = ayni = sira = a_fazla = b_fazla = farkli = 0
    a_uzun = b_uzun = 0
    for islem in Indel.opcodes(a_kat, b_kat):
        if islem.tag == "equal":
            for k in range(islem.src_end - islem.src_start):
                (ha, ma), (hb, mb) = a[islem.src_start + k], b[islem.dest_start + k]
                hizali += 1
                if ha != hb:
                    bicim += 1
                if ma == mb:
                    ayni += 1
                elif sorted(ma) == sorted(mb):
                    sira += 1
                elif ma and not mb:
                    a_fazla += 1
                elif mb and not ma:
                    b_fazla += 1
                else:
                    farkli += 1
        else:
            a_uzun = max(a_uzun, islem.src_end - islem.src_start)
            b_uzun = max(b_uzun, islem.dest_end - islem.dest_start)
    return Karsilastirma(
        epub_harf=len(a),
        shamela_harf=len(b),
        ham_esit=ham_esit,
        saygisiz_esit=a_akis == b_akis,
        katlanmis_esit=a_kat == b_kat,
        benzerlik=benzerlik,
        hizali_harf=hizali,
        harf_bicim_farki=bicim,
        hareke_ayni=ayni,
        hareke_sira_farki=sira,
        hareke_epub_fazla=a_fazla,
        hareke_shamela_fazla=b_fazla,
        hareke_farkli=farkli,
        epub_en_uzun_fazla=a_uzun,
        shamela_en_uzun_fazla=b_uzun,
    )


# --- numara kopruleri -------------------------------------------------------------------------


@dataclass(frozen=True)
class Bilesen:
    """Baglantili bilesen: Diyanet numaralari ve Shamela kayit numaralari."""

    diyanet: tuple[int, ...]
    shamela: tuple[int, ...]

    @property
    def iliski(self) -> str:
        if len(self.diyanet) == 1 and len(self.shamela) == 1:
            return "tam"
        if len(self.diyanet) == 1:
            return "parca"
        return "birlesik"


def bilesenler(baglar: Iterable[tuple[int, int]]) -> list[Bilesen]:
    """`(diyanet_no, shamela_no)` baglarindan bilesenler (kucuk Diyanet numarasina gore sirali)."""
    ust: dict[tuple[str, int], tuple[str, int]] = {}

    def bul(x: tuple[str, int]) -> tuple[str, int]:
        ust.setdefault(x, x)
        while ust[x] != x:
            ust[x] = ust[ust[x]]
            x = ust[x]
        return x

    for d, s in baglar:
        ust[bul(("d", d))] = bul(("s", s))
    gruplar: dict[tuple[str, int], tuple[set[int], set[int]]] = defaultdict(lambda: (set(), set()))
    for dugum in list(ust):
        kok = bul(dugum)
        gruplar[kok][0 if dugum[0] == "d" else 1].add(dugum[1])
    sonuc = [Bilesen(tuple(sorted(d)), tuple(sorted(s))) for d, s in gruplar.values()]
    return sorted(sonuc, key=lambda b: b.diyanet[0] if b.diyanet else 10**9)


# --- rapor: Shamela karsilastirmasi -----------------------------------------------------------

KOLONLAR: Final = (
    "n",
    "cilt",
    "iliski",
    "ham_esit",
    "saygisiz_esit",
    "katlanmis_esit",
    "benzerlik_binde",
    "epub_harf",
    "shamela_harf",
    "hizali_harf",
    "harf_bicim_farki",
    "hareke_farkli",
    "hareke_epub_fazla",
    "hareke_shamela_fazla",
    "hareke_sira_farki",
    "epub_en_uzun_fazla",
    "shamela_en_uzun_fazla",
)
BANTLAR: Final = (
    ("1000", 1000, 1000),
    ("990-999", 990, 999),
    ("950-989", 950, 989),
    ("800-949", 800, 949),
    ("0-799", 0, 799),
)


def _binde(oran: float) -> int:
    """Benzerligi binde tamsayiya (1000 yalniz tam esitlikte) indirir."""
    return 1000 if oran >= 1.0 else int(oran * 1000)


def _oran(pay: int, payda: int) -> float | None:
    return round(pay / payda, 6) if payda else None


def _ozet(satirlar: Sequence[tuple[int, str, Karsilastirma]]) -> dict[str, object]:
    """`(n, iliski, karsilastirma)` satirlarinin toplulastirilmasi."""
    hadis = len(satirlar)
    hizali = sum(k.hizali_harf for _, _, k in satirlar)
    hareke_fark = sum(k.hareke_fark_toplami for _, _, k in satirlar)
    return {
        "hadis": hadis,
        "ham_esit": sum(1 for _, _, k in satirlar if k.ham_esit),
        "saygisiz_esit": sum(1 for _, _, k in satirlar if k.saygisiz_esit),
        "katlanmis_esit": sum(1 for _, _, k in satirlar if k.katlanmis_esit),
        "katlanmis_esit_orani": _oran(sum(1 for _, _, k in satirlar if k.katlanmis_esit), hadis),
        "benzerlik_ortanca_binde": (
            _binde(statistics.median(k.benzerlik for _, _, k in satirlar)) if satirlar else None
        ),
        "benzerlik_en_dusuk_binde": (
            min(_binde(k.benzerlik) for _, _, k in satirlar) if satirlar else None
        ),
        "epub_harf": sum(k.epub_harf for _, _, k in satirlar),
        "shamela_harf": sum(k.shamela_harf for _, _, k in satirlar),
        "hizali_harf": hizali,
        "harf_bicim_farki": sum(k.harf_bicim_farki for _, _, k in satirlar),
        "hareke_ayni": sum(k.hareke_ayni for _, _, k in satirlar),
        "hareke_sira_farki": sum(k.hareke_sira_farki for _, _, k in satirlar),
        "hareke_farkli": sum(k.hareke_farkli for _, _, k in satirlar),
        "hareke_epub_fazla": sum(k.hareke_epub_fazla for _, _, k in satirlar),
        "hareke_shamela_fazla": sum(k.hareke_shamela_fazla for _, _, k in satirlar),
        "hareke_fark_orani": _oran(hareke_fark, hizali),
        "hareke_farksiz_hadis": sum(1 for _, _, k in satirlar if k.hareke_fark_toplami == 0),
    }


def karsilastirma_raporu(
    *,
    epub: Mapping[int, str],
    cilt: Mapping[int, int],
    shamela: Mapping[int, str],
    baglar: Iterable[tuple[int, int]],
) -> dict[str, object]:
    """Rapor govdesi (metin icermez). `epub`: Diyanet no → Arapca; `shamela`: tanik no → metin."""
    satirlar: list[tuple[int, str, Karsilastirma]] = []
    detay: list[list[object]] = []
    shamelasiz = set(epub)
    sh_kullanilan: set[int] = set()
    for b in bilesenler(baglar):
        if any(d not in epub for d in b.diyanet) or any(s not in shamela for s in b.shamela):
            raise GirdiHatasi("numara koprusu bilinmeyen bir hadis ya da tanik numarasina gider")
        k = karsilastir(
            " ".join(epub[d] for d in b.diyanet), " ".join(shamela[s] for s in b.shamela)
        )
        sh_kullanilan.update(b.shamela)
        for d in b.diyanet:
            shamelasiz.discard(d)
            satirlar.append((d, b.iliski, k))
            detay.append(
                [
                    d,
                    cilt[d],
                    b.iliski,
                    int(k.ham_esit),
                    int(k.saygisiz_esit),
                    int(k.katlanmis_esit),
                    _binde(k.benzerlik),
                    k.epub_harf,
                    k.shamela_harf,
                    k.hizali_harf,
                    k.harf_bicim_farki,
                    k.hareke_farkli,
                    k.hareke_epub_fazla,
                    k.hareke_shamela_fazla,
                    k.hareke_sira_farki,
                    k.epub_en_uzun_fazla,
                    k.shamela_en_uzun_fazla,
                ]
            )
    detay.sort(key=lambda x: int(str(x[0])))
    satirlar.sort(key=lambda x: x[0])
    ciltler: dict[str, object] = {}
    for c in sorted({cilt[n] for n, _, _ in satirlar}):
        ciltler[str(c)] = _ozet([s for s in satirlar if cilt[s[0]] == c])
    iliskiler = {
        ad: _ozet([s for s in satirlar if s[1] == ad]) for ad in ("tam", "parca", "birlesik")
    }
    bantlar: dict[str, list[int]] = {ad: [] for ad, _, _ in BANTLAR}
    for satir in detay:
        binde = int(str(satir[6]))
        for bant, alt, ust in BANTLAR:
            if alt <= binde <= ust:
                bantlar[bant].append(int(str(satir[0])))
                break
    farkli_baski = {
        "ham_esit_degil": [int(str(d[0])) for d in detay if not d[3]],
        "saygisiz_esit_degil": [int(str(d[0])) for d in detay if not d[4]],
        "katlanmis_esit_degil": [int(str(d[0])) for d in detay if not d[5]],
        "hareke_farkli_hadis": [int(str(d[0])) for d in detay if d[11] or d[12] or d[13]],
    }
    bantlar_say = {ad: len(v) for ad, v in bantlar.items()}
    bantlar_liste = {ad: v for ad, v in bantlar.items() if ad != "1000"}
    return {
        "surum": RAPOR_SURUMU,
        "esik": None,
        "esik_notu": "K-53 madde 4 bu karsilastirma icin esik koymaz; sonuc bilgi amaclidir.",
        "genel": _ozet(satirlar),
        "ciltler": ciltler,
        "iliski": iliskiler,
        "benzerlik_bantlari_binde": bantlar_say,
        "benzerlik_bantlari_capalar": {
            ad: [f"h:tecrid:{n}" for n in v] for ad, v in bantlar_liste.items()
        },
        "farklar": {ad: [f"h:tecrid:{n}" for n in v] for ad, v in farkli_baski.items()},
        "shamelasiz_diyanet": [f"h:tecrid:{n}" for n in sorted(shamelasiz)],
        "diyanetsiz_shamela_numaralari": sorted(set(shamela) - sh_kullanilan),
        "kolonlar": list(KOLONLAR),
        "hadisler": detay,
    }


# --- rapor: ornekler ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Cift:
    """Bir Tecrid hadisinin Arapca ve Turkce birimleri (metin tutulmaz: yalniz olculer)."""

    n: int
    cilt: int
    kaynak: str  # tecrid-naim | tecrid-miras
    ar_kod_noktasi: int
    tr_kod_noktasi: int
    buhari: tuple[int, ...]
    zayif: bool
    nedenler: tuple[str, ...]
    uyarilar: tuple[str, ...]  # cikarici uyarilari (Arapca birimin provenance'i)
    sinyaller: tuple[str, ...]  # otomatik sinir sinyalleri
    tr_arapca_harf: int

    @property
    def oran(self) -> float:
        return self.tr_kod_noktasi / self.ar_kod_noktasi if self.ar_kod_noktasi else 0.0

    @property
    def uzunluk(self) -> int:
        return self.ar_kod_noktasi + self.tr_kod_noktasi


def _son_harf(metin: str) -> str:
    for c in reversed(metin):
        if not c.isspace():
            return c
    return ""


def sinir_sinyalleri(ar: str, tr: str) -> tuple[str, ...]:
    """Metni yazmayan otomatik sinir sinyalleri; sinir hatasi karari insan okumasidir."""
    sinyal: list[str] = []
    if not ar.strip():
        sinyal.append("arapca_bos")
    if not tr.strip():
        sinyal.append("turkce_bos")
    if tr.strip():
        ilk = next((c for c in tr if c.isalpha()), "")
        if ilk and unicodedata.category(ilk) == "Ll":
            sinyal.append("turkce_kucuk_harfle_basliyor")
        if _son_harf(tr) not in _CUMLE_SONU:
            sinyal.append("turkce_cumle_sonu_yok")
        if _BUHARI_ISARETI.search(tr):
            sinyal.append("turkce_buhari_isareti_kaldi")
    if ar.strip() and tr.strip() and not ORAN_ALT <= len(tr) / len(ar) <= ORAN_UST:
        sinyal.append("uzunluk_orani_disi")
    if any(unicodedata.name(c, "").startswith("LATIN") for c in ar if c.isalpha()):
        sinyal.append("arapcada_latin_harf")
    return tuple(sinyal)


def _nesne(deger: object) -> Mapping[str, object]:
    return deger if isinstance(deger, dict) else {}


def _metin_listesi(deger: object) -> tuple[str, ...]:
    return tuple(str(x) for x in deger) if isinstance(deger, list) else ()


def ciftler(
    ar: Iterable[Mapping[str, object]],
    tr: Iterable[tuple[str, Mapping[str, object]]],
) -> list[Cift]:
    """`tecrid-ar` satirlari ile `(kaynak, satir)` Turkce satirlarindan numaraya gore ciftler.

    Arapcasi ya da Turkcesi olmayan, ya da iki Turkcesi olan numara `GirdiHatasi` verir.
    """
    arapca: dict[int, Mapping[str, object]] = {}
    for s in ar:
        capa = str(s["anchor"])
        n = int(capa.rsplit(":", 1)[1])
        if n in arapca:
            raise GirdiHatasi(f"yinelenen Arapca capa: h:tecrid:{n}")
        arapca[n] = s
    turkce: dict[int, tuple[str, Mapping[str, object]]] = {}
    for kaynak, s in tr:
        n = int(str(s["anchor"]).rsplit(":", 1)[1])
        if n in turkce:
            raise GirdiHatasi(f"yinelenen Turkce capa: ht:*:tecrid:{n}")
        turkce[n] = (kaynak, s)
    if set(arapca) != set(turkce):
        raise GirdiHatasi("Arapca ve Turkce numara kumeleri ayni degil")
    sonuc: list[Cift] = []
    for n in sorted(arapca):
        a = arapca[n]
        kaynak, t = turkce[n]
        a_metin, t_metin = str(a["text"]), str(t["text"])
        attrs = _nesne(t.get("attrs"))
        a_attrs = _nesne(a.get("attrs"))
        cikarim = _nesne(_nesne(a.get("provenance")).get("cikarim"))
        buhari = a_attrs.get("buhari")
        cilt = a_attrs.get("cilt")
        if type(cilt) is not int:
            raise GirdiHatasi(f"h:tecrid:{n}: attrs.cilt tam sayi degil")
        sonuc.append(
            Cift(
                n=n,
                cilt=cilt,
                kaynak=kaynak,
                ar_kod_noktasi=len(a_metin),
                tr_kod_noktasi=len(t_metin),
                buhari=tuple(x for x in buhari if type(x) is int)
                if isinstance(buhari, list)
                else (),
                zayif=attrs.get("eslesme") == "zayif",
                nedenler=_metin_listesi(attrs.get("eslesme_nedenleri")),
                uyarilar=_metin_listesi(cikarim.get("uyarilar")),
                sinyaller=sinir_sinyalleri(a_metin, t_metin),
                tr_arapca_harf=sum(1 for c in t_metin if temel_harf_mi(c)),
            )
        )
    return sonuc


def cilt_ornegi(cilt_ciftleri: Sequence[Cift], adet: int = CILT_ORNEK) -> list[tuple[int, str]]:
    """Bir cildin tabakali ornegi: `(n, tabaka)`; bas, orta, son ve en uzun blok (n sirasinda)."""
    sirali = sorted(cilt_ciftleri, key=lambda c: c.n)
    if len(sirali) <= adet:
        return [(c.n, "tum") for c in sirali]
    secilen: dict[int, str] = {}

    def ekle(adaylar: Iterable[Cift], tabaka: str, kac: int) -> None:
        for c in adaylar:
            if kac == 0:
                return
            if c.n not in secilen:
                secilen[c.n] = tabaka
                kac -= 1

    ekle(sirali, "bas", BAS)
    ekle(reversed(sirali), "son", SON)
    orta = len(sirali) // 2
    merkezden = sorted(range(len(sirali)), key=lambda i: (abs(i - orta), i))
    ekle((sirali[i] for i in merkezden), "orta", ORTA)
    ekle(sorted(sirali, key=lambda c: (-c.uzunluk, c.n)), "en_uzun", adet - len(secilen))
    return sorted(secilen.items())


def _anahtar(tohum: int, capa: str) -> str:
    return hashlib.sha256(f"{tohum}|{capa}".encode()).hexdigest()


def kitap_ornegi(
    hepsi: Sequence[Cift], tohum: int, adet: int = KITAP_ORNEK
) -> list[tuple[int, str]]:
    """Tecrid icin `adet` ciftlik katmanli ornek: zayif, uyarili, sonra cilt basina orantili kesin.

    Her tabakada siralama `sha256("{tohum}|{capa}")` ozetinedir; ayni tohum ayni listeyi verir.
    """
    sira = sorted(hepsi, key=lambda c: _anahtar(tohum, f"h:tecrid:{c.n}"))
    secilen: dict[int, str] = {}
    for c in [c for c in sira if c.zayif][:KITAP_ZAYIF]:
        secilen[c.n] = "zayif"
    uyarili = [c for c in sira if c.n not in secilen and (c.uyarilar or c.sinyaller)]
    for c in uyarili[:KITAP_UYARILI]:
        secilen[c.n] = "uyarili"
    havuz = [
        c for c in sira if c.n not in secilen and not c.zayif and not (c.uyarilar or c.sinyaller)
    ]
    kalan = min(adet - len(secilen), len(havuz))
    if kalan > 0:
        ciltler = sorted({c.cilt for c in havuz})
        dagitim = orantili_dagit([sum(1 for c in havuz if c.cilt == k) for k in ciltler], kalan)
        for k, kac in zip(ciltler, dagitim, strict=True):
            for c in [c for c in havuz if c.cilt == k][:kac]:
                secilen[c.n] = "kesin"
    for c in sira:  # havuz yetmezse (kucuk evren) kalan ciftler hash sirasiyla tamamlanir
        if len(secilen) >= adet:
            break
        if c.n not in secilen:
            secilen[c.n] = "tamamlama"
    return sorted(secilen.items())


def _giris(c: Cift, tabaka: str) -> dict[str, object]:
    return {
        "n": c.n,
        "tabaka": tabaka,
        "cilt": c.cilt,
        "arapca_capa": f"h:tecrid:{c.n}",
        "turkce_capa": f"ht:{c.kaynak.removeprefix('tecrid-')}:tecrid:{c.n}",
        "kaynak": c.kaynak,
        "buhari": list(c.buhari),
        "arapca_kod_noktasi": c.ar_kod_noktasi,
        "turkce_kod_noktasi": c.tr_kod_noktasi,
        "uzunluk_orani": round(c.oran, 3),
        "zayif": c.zayif,
        "zayif_nedenleri": list(c.nedenler),
        "cikarici_uyarilari": list(c.uyarilar),
        "otomatik_sinir_sinyalleri": list(c.sinyaller),
        "okuma": {"sinir": None, "karar": None, "not": None},
    }


def _bozuk(metin: str, *, serbest_bicim: bool) -> int:
    return sum(1 for c in metin if bozuk_karakter_var(c, serbest_bicim=serbest_bicim))


def kapi2_ciltleri(
    ciftler_listesi: Sequence[Cift],
    metinler: Mapping[int, tuple[str, str]],
    beklenen_sayi: int,
) -> dict[str, object]:
    """K-53 madde 4 olcutleri, cilt basina ve toplu (otomatik olanlar; sinir hatasi ornekte).

    `metinler`: n → (Arapca, Turkce); yalniz sayilir, rapora yazilmaz.
    """
    sonuc: dict[str, object] = {}
    sayac = Counter(c.n for c in ciftler_listesi)
    ciltler = sorted({c.cilt for c in ciftler_listesi})
    aralik: dict[int, tuple[int, int]] = {}
    for k in ciltler:
        sirali = sorted(c.n for c in ciftler_listesi if c.cilt == k)
        aralik[k] = (sirali[0], sirali[-1])
    for k in ciltler:
        uyeler = [c for c in ciftler_listesi if c.cilt == k]
        alt, ust = aralik[k]
        bulunan = len({c.n for c in uyeler})
        beklenen = ust - alt + 1
        tr_nokta = sum(len(metinler[c.n][1]) for c in uyeler)
        ar_nokta = sum(len(metinler[c.n][0]) for c in uyeler)
        tr_bozuk = sum(_bozuk(metinler[c.n][1], serbest_bicim=False) for c in uyeler)
        ar_bozuk = sum(_bozuk(metinler[c.n][0], serbest_bicim=True) for c in uyeler)
        tr_bozuk_birim = sum(1 for c in uyeler if _bozuk(metinler[c.n][1], serbest_bicim=False))
        ar_bozuk_birim = sum(1 for c in uyeler if _bozuk(metinler[c.n][0], serbest_bicim=True))
        yineleme = sum(1 for c in uyeler if sayac[c.n] > 1)
        numara_orani = bulunan / beklenen
        bozuk_orani = (tr_bozuk + ar_bozuk) / max(tr_nokta + ar_nokta, 1)
        bozuk_birim_orani = (tr_bozuk_birim + ar_bozuk_birim) / max(2 * len(uyeler), 1)
        sonuc[str(k)] = {
            "hadis": len(uyeler),
            "numara_araligi": [alt, ust],
            "numara_yakalama": {
                "deger": round(numara_orani, 6),
                "esik": ESIK_NUMARA,
                "gecti": numara_orani >= ESIK_NUMARA,
            },
            "yinelenen_numara": {"deger": yineleme, "esik": 0, "gecti": yineleme == 0},
            "bozuk_karakter": {
                "kod_noktasi_orani": round(bozuk_orani, 6),
                "birim_orani": round(bozuk_birim_orani, 6),
                "arapca_kod_noktasi": ar_bozuk,
                "turkce_kod_noktasi": tr_bozuk,
                "esik": ESIK_BOZUK,
                "gecti": bozuk_orani <= ESIK_BOZUK and bozuk_birim_orani <= ESIK_BOZUK,
            },
            "sozcuk_gecerliligi": {
                "durum": "uygulanmaz",
                "neden": "dijital dogmus metin (ePUB); K-53 madde 4",
            },
        }
    ust_toplam = len({c.n for c in ciftler_listesi if 1 <= c.n <= beklenen_sayi})
    cakisma = sum(1 for a, b in pairwise(ciltler) if aralik[a][1] >= aralik[b][0])
    sonuc["toplu"] = {
        "beklenen": beklenen_sayi,
        "bulunan": ust_toplam,
        "numara_yakalama": {
            "deger": round(ust_toplam / beklenen_sayi, 6),
            "esik": ESIK_NUMARA,
            "gecti": ust_toplam / beklenen_sayi >= ESIK_NUMARA,
        },
        "cilt_araligi_cakismasi": cakisma,
    }
    return sonuc


def cilt_raporu(
    ciftler_listesi: Sequence[Cift],
    metinler: Mapping[int, tuple[str, str]],
    beklenen_sayi: int,
) -> dict[str, object]:
    """`a19-tecrid-ornek.json` govdesi."""
    kapi2 = kapi2_ciltleri(ciftler_listesi, metinler, beklenen_sayi)
    harita = {c.n: c for c in ciftler_listesi}
    ciltler: dict[str, object] = {}
    for k in sorted({c.cilt for c in ciftler_listesi}):
        uyeler = [c for c in ciftler_listesi if c.cilt == k]
        ornek = [_giris(harita[n], t) for n, t in cilt_ornegi(uyeler)]
        sinyal = Counter(s for e in ornek for s in e["otomatik_sinir_sinyalleri"])  # type: ignore[attr-defined]
        ciltler[str(k)] = {
            "kapi2": kapi2[str(k)],
            "ornek_adedi": len(ornek),
            "tabaka_dagilimi": dict(sorted(Counter(str(e["tabaka"]) for e in ornek).items())),
            "otomatik_sinyal_sayilari": dict(sorted(sinyal.items())),
            "sinir_hatasi_okuma": {
                "okunan": None,
                "hata": None,
                "durum": "bekliyor",
                "not": "Eşik: 0 hata (K-53 madde 4); insan okuması (İ-11 hadis turu).",
            },
            "ornek": ornek,
        }
    return {
        "surum": RAPOR_SURUMU,
        "yontem": (
            f"cilt basina {CILT_ORNEK}: bas {BAS}, orta {ORTA}, son {SON}, en uzun blok {EN_UZUN}"
            " (Arapca + Turkce kod noktasi)"
        ),
        "kapi2_toplu": kapi2["toplu"],
        "ciltler": ciltler,
    }


def kitap_raporu(ciftler_listesi: Sequence[Cift], tohum: int) -> dict[str, object]:
    """`a19-hadis-ornek-tecrid.json` govdesi: kitap basina 30 ciftlik Arapca ↔ Turkce ornek."""
    harita = {c.n: c for c in ciftler_listesi}
    secim = kitap_ornegi(ciftler_listesi, tohum)
    ornek = [_giris(harita[n], t) for n, t in secim]
    return {
        "surum": RAPOR_SURUMU,
        "kitap": "tecrid",
        "yontem": (
            f"katmanli (zayif en cok {KITAP_ZAYIF}, uyarili en cok {KITAP_UYARILI}, kalani cilt "
            f"basina orantili kesin), sha256 siralamali, sabit tohum {tohum}"
        ),
        "tohum": tohum,
        "evren": len(ciftler_listesi),
        "ornek_adedi": len(ornek),
        "tabaka_dagilimi": dict(sorted(Counter(str(e["tabaka"]) for e in ornek).items())),
        "cilt_dagilimi": dict(sorted(Counter(str(e["cilt"]) for e in ornek).items())),
        "kaynak_dagilimi": dict(sorted(Counter(str(e["kaynak"]) for e in ornek).items())),
        "okuma": {"okunan": None, "dogru": None, "durum": "bekliyor (İ-11 hadis turu)"},
        "ornek": ornek,
    }


# --- komutlar ----------------------------------------------------------------------------------


def _yaz(ctx: RunContext, ad: str, veri: bytes) -> str:
    klasor = ctx.veri_kok / RAPOR_KLASORU
    klasor.mkdir(parents=True, exist_ok=True)
    hedef = klasor / ad
    gecici = klasor / (ad + ".tmp")
    gecici.write_bytes(veri)
    lineage.atomik_degistir(gecici, hedef)
    return lineage.goreli_yol(ctx.veri_kok, hedef)


def _anchor(ctx: RunContext, kaynak: str) -> zincir.Calisma:
    c = zincir.son_calisma(
        ctx, kaynak, zincir.ANCHOR_ADIMI, ipucu="once ingest hadis, normalize ve anchor"
    )
    zincir.saglam_olmali(ctx, c)
    return c


def _satirlar(c: zincir.Calisma, ad: str) -> list[dict[str, object]]:
    return [s.veri for s in satirlari_akit(c.klasor / ad, f"{c.source_id} {ad}")]


def ornek_raporlari(ctx: RunContext, tohum: int) -> dict[str, dict[str, object]]:
    ar = _anchor(ctx, KAYNAK_AR)
    naim = _anchor(ctx, KAYNAK_NAIM)
    miras = _anchor(ctx, KAYNAK_MIRAS)
    ar_satir = _satirlar(ar, "units.jsonl")
    tr_satir = [(KAYNAK_NAIM, s) for s in _satirlar(naim, "units.jsonl")] + [
        (KAYNAK_MIRAS, s) for s in _satirlar(miras, "units.jsonl")
    ]
    liste = ciftler(ar_satir, tr_satir)
    ar_metin = {int(str(s["anchor"]).rsplit(":", 1)[1]): str(s["text"]) for s in ar_satir}
    tr_metin = {int(str(s["anchor"]).rsplit(":", 1)[1]): str(s["text"]) for _, s in tr_satir}
    metinler = {n: (ar_metin[n], tr_metin[n]) for n in ar_metin}
    beklenen = tecrid_sinirlari(ctx.ayarlar.config_yolu).hadis_sayisi
    girdi = {
        "anchor_run": {KAYNAK_AR: ar.run_id, KAYNAK_NAIM: naim.run_id, KAYNAK_MIRAS: miras.run_id}
    }
    cilt = cilt_raporu(liste, metinler, beklenen) | girdi
    kitap = kitap_raporu(liste, tohum) | girdi
    return {CILT_RAPORU: cilt, KITAP_RAPORU: kitap}


def shamela_raporu_uret(ctx: RunContext) -> dict[str, object]:
    ar = _anchor(ctx, KAYNAK_AR)
    sh = zincir.son_calisma(
        ctx, KAYNAK_SHAMELA, zincir.INGEST_ADIMI, ipucu="once ingest hadis --source tecrid-shamela"
    )
    zincir.saglam_olmali(ctx, sh)
    epub: dict[int, str] = {}
    cilt: dict[int, int] = {}
    for s in _satirlar(ar, "units.jsonl"):
        n = int(str(s["anchor"]).rsplit(":", 1)[1])
        epub[n] = str(s["text"])
        c = _nesne(s.get("attrs")).get("cilt")
        if type(c) is not int:
            raise GirdiHatasi(f"h:tecrid:{n}: attrs.cilt tam sayi degil")
        cilt[n] = c
    tanik: dict[int, str] = {}
    for s in _satirlar(sh, "tanik.jsonl"):
        tanik[int(str(s["no"]))] = str(s["metin"])
        if s.get("ek_no") is not None:
            tanik[int(str(s["ek_no"]))] = str(s["metin"])
    baglar: list[tuple[int, int]] = []
    for s in _satirlar(ar, "numara.jsonl"):
        if s.get("system") == "risale-2009":
            baglar.append((int(str(s["anchor"]).rsplit(":", 1)[1]), int(str(s["number"]))))
    govde = karsilastirma_raporu(epub=epub, cilt=cilt, shamela=tanik, baglar=baglar)
    govde["anchor_run"] = ar.run_id
    govde["shamela_run"] = sh.run_id
    return govde


def komut_hadis_ornek(*, tohum: int, dry_run: bool, config: Path | None, kok: Path | None) -> int:
    """`qa hadis-ornek`: iki ornek raporu (`a19-tecrid-ornek.json`, ...); cikis kodu 0 ya da 2."""

    def govde(ctx: RunContext) -> int:
        for ad, rapor in ornek_raporlari(ctx, tohum).items():
            if not dry_run:
                ctx.rapor_ek[ad] = _yaz(ctx, ad, json_baytlari(rapor))
            sys.stdout.write(f"{ORNEK_KOMUTU}: {ad}\n")
        if dry_run:
            sys.stdout.write("[dry-run: dosya yazilmadi]\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=ORNEK_KOMUTU,
        adim="qa",
        kaynaklar=[KAYNAK_AR, KAYNAK_NAIM, KAYNAK_MIRAS],
        config=config,
        kok=kok,
        govde=govde,
        dry_run=dry_run,
        parametreler={"tohum": tohum},
    )


def komut_hadis_shamela(*, dry_run: bool, config: Path | None, kok: Path | None) -> int:
    """`qa hadis-shamela`: `a19-tecrid-shamela-karsilastirma.json`; cikis 0 ya da 2."""

    def govde(ctx: RunContext) -> int:
        rapor = shamela_raporu_uret(ctx)
        genel = rapor["genel"]
        assert isinstance(genel, dict)
        if not dry_run:
            ctx.rapor_ek[SHAMELA_RAPORU] = _yaz(ctx, SHAMELA_RAPORU, json_baytlari(rapor))
        sys.stdout.write(
            f"{SHAMELA_KOMUTU}: hadis={genel['hadis']} katlanmis_esit={genel['katlanmis_esit']}"
            f" hareke_fark_orani={genel['hareke_fark_orani']}\n"
        )
        if dry_run:
            sys.stdout.write("[dry-run: dosya yazilmadi]\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=SHAMELA_KOMUTU,
        adim="qa",
        kaynaklar=[KAYNAK_AR, KAYNAK_SHAMELA],
        config=config,
        kok=kok,
        govde=govde,
        dry_run=dry_run,
    )
