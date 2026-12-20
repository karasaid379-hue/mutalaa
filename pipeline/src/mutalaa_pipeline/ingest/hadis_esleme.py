"""Numara eslemesi: taban hadisleri <-> tanik numaralari (`hadith_number_map`; K-53 madde 2 ve 5).

Saf islevler; dosya ya da veritabani okumaz. Karsilastirma anahtari `ar_norm`dur; saygi ifadeleri
(taban dizgide tek kod noktali bitisik, tanikta acik yazi) ve rakamlar iki taraftan da cikarilir.
Aday aralik numara cevresinde bir penceredir. Once `fuzz.ratio`, yetmezse kisa metnin uzun metin
icinde gectigi durum icin `fuzz.partial_ratio` kullanilir; esit sayilabilecek adaylarda komsu
kesin eslesmelerin numara farkina en yakin olan secilir.

Bosluk kurali: eslesmeyen hadisin iki komsusu esliyse, aradaki TEK numara bossa ve sozcuk kumesi
benzerligi (`fuzz.token_set_ratio`; tanik girdisi cok daha uzun olabilir) `BOSLUK_ESIK` ustundeyse
baglanir. Esik Tecrid'in eslesmeyen adaylarinda ayarlanmistir. Iliski, bag cizgesinden okunur:

* `birlesik`: tanik numarasi birden cok hadisi kapsar (`ord`: numaranin icindeki hadis sirasi);
* `parca`: hadis birden cok numaraya bolunmustur (`ord`: hadisin icindeki numara sirasi);
* `tam`: bire bir.

Kendiliginden dogrulanmis sayilmaz: tanik yalniz numara koprusudur, metin yuklenmez.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from statistics import median
from typing import Final

from rapidfuzz import fuzz, process

from mutalaa_pipeline.normalize import normalize_ar

YONTEM: Final = "rapidfuzz ratio/partial_ratio; ar_norm; saygi ifadeleri ve rakamlar cikarilmis"
YONTEM_SURUMU: Final = "2"
PENCERE: Final = 140
ESIK: Final = 75
KISMI_ESIK: Final = 85
KISMI_EN_KISA: Final = 30  # bundan kisa anahtarda kismi benzerlik sinyal sayilmaz
YAKIN_PUAN: Final = 3
KESIN_PUAN: Final = 90
KOMSU: Final = 20
BOSLUK_ESIK: Final = 76

_SAYGI: Final = tuple(
    normalize_ar(x)
    for x in (
        "صلى الله عليه وسلم",
        "رضي الله عنهما",
        "رضي الله عنها",
        "رضي الله عنهم",
        "رضي الله عنه",
        "عليه الصلاة والسلام",
        "عليه السلام",
    )
)
_BITISIKLER: Final = frozenset({"ﷺ", *(chr(k) for k in range(0xFD40, 0xFD50))})


def anahtar(metin: str) -> str:
    """Eslestirme anahtari (yalniz karsilastirma icin; saklanmaz)."""
    ham = "".join(" " if c in _BITISIKLER else c for c in metin)
    a = f" {normalize_ar(ham)} "
    for ifade in _SAYGI:
        a = a.replace(f" {ifade} ", " ")
    return " ".join(x for x in a.split() if not x.isdigit())


@dataclass(frozen=True)
class TanikGirdisi:
    no: int
    ek_no: int | None
    metin: str


@dataclass(frozen=True)
class Bag:
    """Bir numara satiri: `number` (baska sistemdeki numara) <-> taban hadisi `n`."""

    number: int
    n: int
    iliski: str
    ord: int


@dataclass
class EslemeSonucu:
    baglar: list[Bag] = field(default_factory=list)
    eslesmeyen_numara: list[int] = field(default_factory=list)  # tanikta olup tabanda yok
    eslesmeyen_hadis: list[int] = field(default_factory=list)  # tabanda olup tanikta yok


def iliskilendir(kenarlar: Sequence[tuple[int, int]]) -> list[Bag]:
    """`(numara, n)` kenarlarindan iliski ve sira (yukaridaki kurallar)."""
    hadisleri: dict[int, list[int]] = {}
    numaralari: dict[int, list[int]] = {}
    for numara, n in sorted(set(kenarlar)):
        hadisleri.setdefault(numara, []).append(n)
        numaralari.setdefault(n, []).append(numara)
    sonuc: list[Bag] = []
    for numara, liste in sorted(hadisleri.items()):
        for n in liste:
            if len(liste) > 1:
                sonuc.append(Bag(numara, n, "birlesik", liste.index(n)))
            elif len(numaralari[n]) > 1:
                sonuc.append(Bag(numara, n, "parca", numaralari[n].index(numara)))
            else:
                sonuc.append(Bag(numara, n, "tam", 0))
    return sonuc


def _adaylar(sorgu: str, secenekler: dict[int, str]) -> list[tuple[int, float]]:
    """`(anahtar, puan)`: once `ratio`, yoksa (yeterince uzun metinde) `partial_ratio`."""
    if not sorgu or not secenekler:
        return []
    bulunan = process.extract(
        sorgu, secenekler, scorer=fuzz.ratio, processor=None, score_cutoff=ESIK, limit=None
    )
    if not bulunan:
        bulunan = [
            (metin, puan, k)
            for metin, puan, k in process.extract(
                sorgu,
                secenekler,
                scorer=fuzz.partial_ratio,
                processor=None,
                score_cutoff=KISMI_ESIK,
                limit=None,
            )
            if min(len(sorgu), len(metin)) >= KISMI_EN_KISA
        ]
    return sorted(((k, puan) for _, puan, k in bulunan), key=lambda c: (-c[1], c[0]))


def _sec(adaylar: list[tuple[int, float]], beklenen: float) -> int:
    en_iyi = adaylar[0][1]
    yakin = [k for k, puan in adaylar if puan >= en_iyi - YAKIN_PUAN]
    return min(yakin, key=lambda k: (abs(k - beklenen), k))


def _bosluk_kenarlari(
    taban: dict[int, str],
    tanik_k: dict[int, str],
    numaralar: dict[int, tuple[int, ...]],
    kenarlar: list[tuple[int, int]],
) -> list[tuple[int, int]]:
    """Komsulari eslesmis hadis ile aradaki tek bos tanik numarasi (`(numara, n)`)."""
    bagli: dict[int, list[int]] = {}
    for numara, n in kenarlar:
        bagli.setdefault(n, []).append(numara)
    dolu = {numara for numara, _ in kenarlar}
    kayit_no = {numara: no for no, liste in numaralar.items() for numara in liste}
    if not taban or not kayit_no:
        return []
    ilk, son, tavan = min(taban), max(taban), max(kayit_no) + 1
    sonuc: list[tuple[int, int]] = []
    for n in sorted(set(taban) - set(bagli)):
        alt = max(bagli[n - 1]) if n - 1 in bagli else (0 if n == ilk else None)
        ust = min(bagli[n + 1]) if n + 1 in bagli else (tavan if n == son else None)
        if alt is None or ust is None or ust - alt != 2:
            continue
        numara = alt + 1
        if numara in dolu or numara not in kayit_no:
            continue
        if fuzz.token_set_ratio(taban[n], tanik_k[kayit_no[numara]]) >= BOSLUK_ESIK:
            sonuc.append((numara, n))
    return sonuc


def esle(diyanet: Sequence[tuple[int, str]], tanik: Sequence[TanikGirdisi]) -> EslemeSonucu:
    """Taban `(n, Arapca metin)` ile tanik kayitlari arasindaki numara bag listesi."""
    taban = {n: anahtar(m) for n, m in diyanet}
    tanik_k = {t.no: anahtar(t.metin) for t in tanik}
    aday: dict[int, list[tuple[int, float]]] = {}
    for t in tanik:
        pencere = {n: taban[n] for n in range(t.no - PENCERE, t.no + PENCERE + 1) if n in taban}
        aday[t.no] = _adaylar(tanik_k[t.no], pencere)

    kesin = {
        no: no - liste[0][0]
        for no, liste in aday.items()
        if liste
        and liste[0][1] >= KESIN_PUAN
        and (len(liste) == 1 or liste[1][1] < liste[0][1] - YAKIN_PUAN)
    }

    def fark(no: int) -> float:
        komsular = [kesin[k] for k in range(no - KOMSU, no + KOMSU + 1) if k in kesin]
        return median(komsular) if komsular else 0.0

    secim: dict[int, int] = {no: _sec(liste, no - fark(no)) for no, liste in aday.items() if liste}
    bagli = set(secim.values())
    ek_kenar: list[tuple[int, int]] = []  # (tanik kaydi, n)
    for n in sorted(taban):
        if n in bagli:
            continue
        pencere_t = {no: tanik_k[no] for no in range(n - PENCERE, n + PENCERE + 1) if no in tanik_k}
        liste = _adaylar(taban[n], pencere_t)
        if liste:
            ek_kenar.append((_sec(liste, n), n))

    numaralar: dict[int, tuple[int, ...]] = {
        t.no: (t.no,) if t.ek_no is None else (t.no, t.ek_no) for t in tanik
    }
    kenarlar = [(numara, n) for no, n in [*secim.items(), *ek_kenar] for numara in numaralar[no]]
    kenarlar += _bosluk_kenarlari(taban, tanik_k, numaralar, kenarlar)
    sonuc = EslemeSonucu(baglar=iliskilendir(kenarlar))
    bagli_numara = {b.number for b in sonuc.baglar}
    bagli_hadis = {b.n for b in sonuc.baglar}
    sonuc.eslesmeyen_numara = sorted(
        x for liste_n in numaralar.values() for x in liste_n if x not in bagli_numara
    )
    sonuc.eslesmeyen_hadis = sorted(set(taban) - bagli_hadis)
    return sonuc
