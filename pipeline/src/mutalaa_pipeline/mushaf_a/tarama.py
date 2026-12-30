"""A26.1 madde 6: baski taramasinin sayfa eslemesi ve ortalanmis satirlar.

    uv --directory pipeline run --group olcum python -X utf8 -m mutalaa_pipeline.mushaf_a.tarama

Tarama (`medine-1405-tarama`, 627 jp2) diske acilmadan okunur. Her sayfada ic cercevenin
cizgileri bulunur, egim duzeltilir, cercevenin ici kirpilir; satirlar, sure basligi bantlari ve
ayet isaretleri goruntuden sayilip `medine-604-duzen` ile kiyaslanir. Sayfa 3-604'un basili
numaralari da gozle okundu (2026-12-30): goruntu p + 4, sayfa p'dir. Sonra her ayet ve besmele
satirinin iki yan boslugu olculur ve satirin ortalanmis olup olmadigina karar verilir.

Izlenen ciktilar (`--yaz` ile yenilenir): `veri/tarama.json` (goruntu eslemesi) ve
`veri/ortali.json` (kuralin ve gozle bakmanin kararlari; `elle` satirlar korunur). Bayraksiz
calisma dosyalari taramayla karsilastirir. Rapor (`data/reports/a26-tarama.json`) metin icermez.
Cikis: 0 gecti, 1 kapi kaldi, 2 girdi hatasi.
"""

import argparse
import hashlib
import importlib
import io
import json
import sys
import zipfile
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import asdict, dataclass
from multiprocessing import Pool
from pathlib import Path
from typing import Any, Final, Literal

import numpy as np
import numpy.typing as npt

from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.mushaf_a.duzen import SAYFA, Satir, duzeni_denetle, duzeni_oku, satir_ogeleri
from mutalaa_pipeline.mushaf_a.metin import metni_oku
from mutalaa_pipeline.mushaf_a.yollar import CORE, DUZEN, ORTALI

__all__ = [
    "GORUNTU",
    "KAYMA",
    "ORTALI",
    "TARAMA",
    "ZIP_SHA256",
    "Olcum",
    "SatirYeri",
    "TaramaHatasi",
    "dogru_uydur",
    "dolu_renk",
    "isaretleri_bul",
    "karar_ver",
    "satirlari_bul",
    "yan_bosluk",
    "yan_cizgi",
]

ZIP: Final = "data/gelen/medine-1405-tarama/2026-12-30/medine-1405-1984_jp2.zip"
ZIP_SHA256: Final = "f950d1ba3e4ab11ca77f2ec5bb997c044fa4a0dd60fcaf8ffc8794fe7c18f72d"
RAPOR: Final = "data/reports/a26-tarama.json"
VERI: Final = Path(__file__).parent / "veri"
TARAMA: Final = VERI / "tarama.json"

GORUNTU: Final = 627
KAYMA: Final = 4  # sayfa p, goruntu p + 4
SUREC: Final = 8  # goruntu basina yaklasik 60 MB; daha cok surec bellegi bitiriyor

# Kalan 23 goruntu; hepsine gozle bakildi (2026-12-30).
DIGER: Final[dict[int, str]] = {
    0: "on kapak",
    1: "ic kapak",
    2: "suslu acilis sayfasi",
    3: "suslu bos sayfa",
    4: "mushaf adi sayfasi",
    **dict.fromkeys(range(609, 619), "ek: mushafin tanitimi, zabt ve durak isaretleri"),
    **dict.fromkeys(range(619, 623), "ek: inceleme kurulunun karari ve imzalari"),
    623: "ek: sure fihristi",
    624: "ek: sure fihristi",
    625: "kunye (baski yili 1406)",
    626: "arka ic kapak",
}

KOYU: Final = 110  # cerceve cizgisinin gri esigi
MUREKKEP: Final = 130  # yazinin en acik renk kanali
SERIT: Final = 120  # cizginin arandigi seridin boyu
CIZGI_ORANI: Final = 0.8  # seritte cizgi sayilan sutunun koyu orani
CIZGI_PAYI: Final = 4.0  # dogruya uyan seridin en buyuk uzakligi
YUKSEKLIK: Final = (1985, 2001)  # ic cercevenin ici; ic ve dis cizgi ciftleri 10 px arayla
KENAR: Final = 3  # cizginin yumusak kenari

# Sayfa 1 ve 2'de dik ic cerceve yok: metin suslu bir madalyonun icinde. Kirpma, madalyonun acik
# renkli ic alanidir; elle olculdu.
ELLE_KIRPMA: Final[dict[int, tuple[float, tuple[int, int, int, int]]]] = {
    1: (-0.05, (330, 970, 1194, 1854)),
    2: (-0.08, (700, 970, 1562, 1854)),
}

# Baskida `q:38:24` secde isareti satir basinda, ayet sonu isaretinden once: isaret satirin ucunda
# degil (gozle bakildi).
SECDEYLE_BASLAYAN: Final = (454, 12)

KAYMA_SINIRI: Final = 0.015
ORTALI_BOSLUK: Final = 0.03
TAM_BOSLUK: Final = 0.01

Maske = npt.NDArray[np.bool_]
Dizi = npt.NDArray[np.float64]
Karar = Literal["tam", "ortali", "elle"]


class TaramaHatasi(ValueError):
    """Tarama dosyasi beklenen dosya degil ya da sayfada cerceve bulunamadi."""


@dataclass(frozen=True)
class SatirYeri:
    merkez: int  # kirpilmis goruntude y
    baslik: bool


@dataclass(frozen=True)
class Olcum:
    """Kirpilmis sayfada bir satir; oranlar ic genislige goredir."""

    merkez: int
    baslik: bool
    sol: float
    sag: float
    besmele: tuple[float, float]  # besmele satiri icin: agirligi altta, alt siniri daha dar
    isaretler: tuple[float, ...]  # orta noktalari, sagdan sola (okuma sirasi)


def yan_cizgi(koyu: Maske, yon: Literal[-1, 1], bas: int, ustler: Sequence[int]) -> Dizi:
    """Her yatay seritte ortadan disariya ilk dik cizgi: (serit ortasi y, x) satirlari."""
    noktalar: list[tuple[float, float]] = []
    for ust in ustler:
        oran = koyu[ust : ust + SERIT].mean(axis=0)
        dilim = oran[bas::-1] if yon < 0 else oran[bas:]
        bulunan = np.flatnonzero(dilim > CIZGI_ORANI)
        if bulunan.size:
            noktalar.append((ust + SERIT / 2, bas + yon * float(bulunan[0])))
    return np.array(noktalar, dtype=np.float64).reshape(-1, 2)


def dogru_uydur(noktalar: Dizi) -> tuple[float, float]:
    """x = m*y + b; en cok noktanin uydugu dogru (baslik kutusunun cizgisi gibileri elenir)."""
    en_iyi: Maske | None = None
    for i in range(len(noktalar)):
        for j in range(i + 1, len(noktalar)):
            boy = noktalar[j, 0] - noktalar[i, 0]
            if boy < 300:
                continue
            m = (noktalar[j, 1] - noktalar[i, 1]) / boy
            uzaklik = noktalar[:, 1] - noktalar[i, 1] - m * (noktalar[:, 0] - noktalar[i, 0])
            uyan = np.abs(uzaklik) < CIZGI_PAYI
            if abs(m) < 0.03 and (en_iyi is None or uyan.sum() > en_iyi.sum()):
                en_iyi = uyan
    if en_iyi is None or en_iyi.sum() * 2 < len(noktalar):
        raise TaramaHatasi("cerceve cizgisine dogru uymuyor")
    m, b = np.polyfit(noktalar[en_iyi, 0], noktalar[en_iyi, 1], 1)
    return float(m), float(b)


def _ust_alt(koyu: Maske) -> tuple[int, int]:
    """Ic cercevenin ust ve alt cizgileri: disinda ikinci cizgisi olan ve yuksekligi tutan en icteki
    cift (sure basligi kutusunun cizgisinde ikisi birden olmaz)."""
    kalin = koyu.copy()  # hafif egik kalan cizgi iki uc satira yayilir
    kalin[1:] |= koyu[:-1]
    kalin[:-1] |= koyu[1:]
    satirlar = np.flatnonzero(kalin.mean(axis=1) > 0.7)
    komsular = {int(i) + k for i in satirlar for k in range(7, 14)}
    ustler = [int(i) for i in satirlar if int(i) in komsular]
    altlar = [int(i) for i in satirlar if any(int(i) + k in satirlar for k in range(7, 14))]
    ciftler = [
        (b - a, a, b) for a in ustler for b in altlar if YUKSEKLIK[0] <= b - a - 1 <= YUKSEKLIK[1]
    ]
    if not ciftler:
        raise TaramaHatasi("ic cercevenin ust ve alt cizgisi bulunamadi")
    _, ust, alt = min(ciftler)
    return ust + 1, alt


def dolu_renk(rgb: npt.NDArray[np.int16]) -> Maske:
    """Ici orta tonla dolu alanlar (isaretin altin uclari, baslik susu). Harf kenarindaki orta ton
    ince bir cizgidir; 5x5 pencere dolmadigi icin elenir."""
    acik, koyu = rgb.max(axis=2), rgb.min(axis=2)
    orta = (acik > 115) & (acik < 225) & (koyu < 185)
    t = np.pad(orta.cumsum(axis=0, dtype=np.int32).cumsum(axis=1), ((1, 0), (1, 0)))
    pencere = t[5:, 5:] - t[:-5, 5:] - t[5:, :-5] + t[:-5, :-5]
    return np.pad(pencere >= 21, 2)


def _yumusat(dizi: Dizi, sigma: int) -> Dizi:
    x = np.arange(-3 * sigma, 3 * sigma + 1) / sigma
    cekirdek = np.exp(-0.5 * x**2)
    return np.convolve(dizi, cekirdek / cekirdek.sum(), "same")


def _araliklar(dolu: Maske, bosluk: int) -> list[tuple[int, int]]:
    """Dolu diziler [bas, son); aralarinda en cok `bosluk` olanlar birlesir."""
    sonuc: list[tuple[int, int]] = []
    for i in map(int, np.flatnonzero(dolu)):
        if sonuc and i - sonuc[-1][1] <= bosluk:
            sonuc[-1] = (sonuc[-1][0], i + 1)
        else:
            sonuc.append((i, i + 1))
    return sonuc


def satirlari_bul(murekkep: Maske, renk: Maske) -> list[SatirYeri]:
    """Satirlarin y merkezleri, duzen verisine bakmadan.

    Sure basligi, iki yaninda renkli sus bulunan banttir. Kalan satirlar, satir basina murekkebin
    yumusatilmis tepeleridir.
    """
    yan = (renk[:, 60:330].mean(axis=1) + renk[:, -330:-60].mean(axis=1)) / 2
    bantlar = [
        (a, b) for a, b in _araliklar(_yumusat(yan.astype(np.float64), 8) > 0.12, 60) if b - a > 80
    ]
    toplam = murekkep.sum(axis=1).astype(np.float64)
    for a, b in bantlar:
        toplam[max(0, a - 35) : b + 35] = 0
    egri = _yumusat(toplam, 16)
    tepeler = [
        i for i in range(1, len(egri) - 1) if egri[i - 1] <= egri[i] > egri[i + 1] and egri[i] > 15
    ]
    secilen: list[int] = []
    for i in sorted(tepeler, key=lambda i: -egri[i]):
        if all(abs(i - t) > 75 for t in secilen):
            secilen.append(i)
    satirlar = [SatirYeri((a + b) // 2, True) for a, b in bantlar]
    satirlar += [SatirYeri(i, False) for i in secilen]
    return sorted(satirlar, key=lambda s: s.merkez)


def isaretleri_bul(renk: Maske, merkez: int) -> tuple[float, ...]:
    """Satirdaki ayet sonu isaretlerinin x ortalari, sagdan sola. Isaretin altin rengi iki ucu ayni
    sutunlarda, biri satir ortasinin ustunde biri altindadir; tek uc komsu satirindir."""
    ust = renk[max(0, merkez - 65) : max(0, merkez - 5)].sum(axis=0)
    alt = renk[merkez + 5 : merkez + 65].sum(axis=0)
    return tuple(
        (a + b) / 2
        for a, b in reversed(_araliklar(ust + alt > 0, 16))
        if 35 <= b - a <= 100 and min(ust[a:b].sum(), alt[a:b].sum()) > 20
    )


def yan_bosluk(murekkep: Maske, merkez: int, alt: int = 45) -> tuple[float, float]:
    """Satirin iki yan boslugu / genislik. Dar bant komsu satirin harflerini disarida birakir."""
    dolu = np.flatnonzero(murekkep[max(0, merkez - 45) : merkez + alt].sum(axis=0) >= 2)
    if not dolu.size:
        raise TaramaHatasi("satirda murekkep yok")
    genislik = murekkep.shape[1]
    return float(dolu[0]) / genislik, float(genislik - 1 - dolu[-1]) / genislik


def karar_ver(sol: float, sag: float) -> Karar:
    """A26.1 madde 6 kurali; oranlar tam satirlarin ortanca payindan arindirilmistir."""
    if abs(sol - sag) / 2 < KAYMA_SINIRI and min(sol, sag) > ORTALI_BOSLUK:
        return "ortali"
    return "tam" if max(sol, sag) < TAM_BOSLUK else "elle"


def _sayfa_isle(is_: tuple[str, str, int]) -> tuple[int, dict[str, Any]]:
    """Havuzda calisir: bir sayfanin esleme kaydi ve satir olcumleri."""
    yol, ad, sayfa = is_
    Image: Any = importlib.import_module("PIL.Image")
    with zipfile.ZipFile(yol) as arsiv:
        ham = arsiv.read(ad)
    kayit: dict[str, Any] = {"sha256": hashlib.sha256(ham).hexdigest()}
    if not sayfa:
        return sayfa, kayit
    im = Image.open(io.BytesIO(ham)).convert("RGB")
    kayit["dondurme"] = 0
    if sayfa in ELLE_KIRPMA:
        kayit["egim"], kutu = ELLE_KIRPMA[sayfa]
        return sayfa, kayit | {"kirpma": list(kutu)}

    def cizgiler(koyu: Maske) -> tuple[Dizi, Dizi]:
        boy, en = koyu.shape
        ustler = range(int(boy * 0.18), int(boy * 0.83), 60)
        return yan_cizgi(koyu, -1, en // 2, ustler), yan_cizgi(koyu, 1, en // 2, ustler)

    try:
        sol, sag = (dogru_uydur(n)[0] for n in cizgiler(np.asarray(im.convert("L")) < KOYU))
        egim = round(-float(np.degrees(np.arctan((sol + sag) / 2))), 3)
        im = im.rotate(egim, resample=Image.Resampling.BICUBIC, fillcolor=(255, 255, 240))
        koyu = np.asarray(im.convert("L")) < KOYU
        x0, x1 = (int(np.median(n[:, 1])) for n in cizgiler(koyu))
        y0, y1 = _ust_alt(koyu[:, x0 + 5 : x1 - 4])
    except TaramaHatasi as hata:
        raise TaramaHatasi(f"sayfa {sayfa}: {hata}") from hata
    kutu = (x0 + 1, y0, x1, y1)
    kayit |= {"egim": egim, "kirpma": list(kutu)}

    a = np.asarray(im.crop(kutu)).astype(np.int16)
    a[:KENAR] = a[-KENAR:] = a[:, :KENAR] = a[:, -KENAR:] = 255
    murekkep = a.max(axis=2) < MUREKKEP
    renk = dolu_renk(a)
    olcumler: list[dict[str, Any]] = []
    satirlar = satirlari_bul(murekkep, renk)
    for s in satirlar:
        if s.baslik:
            renk[max(0, s.merkez - 85) : s.merkez + 85] = False
    for s in satirlar:
        isaretler = () if s.baslik else isaretleri_bul(renk, s.merkez)
        orta = tuple(round(x / a.shape[1], 4) for x in isaretler)
        sol, sag = yan_bosluk(murekkep, s.merkez)
        besmele = yan_bosluk(murekkep, s.merkez, alt=20)
        olcumler.append(asdict(Olcum(s.merkez, s.baslik, sol, sag, besmele, orta)))
    return sayfa, kayit | {"satirlar": olcumler}


def _tarama_oku(zip_yolu: Path) -> dict[int, dict[str, Any]]:
    """Goruntu sirasi -> kayit."""
    if not zip_yolu.is_file():
        raise TaramaHatasi(f"tarama yok: {zip_yolu.name}")
    with zip_yolu.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != ZIP_SHA256:
            raise TaramaHatasi("tarama zip dosyasinin SHA-256 ozeti beklenen deger degil")
    with zipfile.ZipFile(zip_yolu) as arsiv:
        adlar = sorted(ad for ad in arsiv.namelist() if ad.endswith(".jp2"))
    if [ad[-8:] for ad in adlar] != [f"{i:04d}.jp2" for i in range(GORUNTU)]:
        raise TaramaHatasi(f"goruntuler 0000..{GORUNTU - 1:04d} degil")
    isler = [(str(zip_yolu), ad, 0 if i in DIGER else i - KAYMA) for i, ad in enumerate(adlar)]
    with Pool(SUREC) as havuz:
        kayitlar = havuz.map(_sayfa_isle, isler, chunksize=4)
    return {i: kayit for i, (_, kayit) in enumerate(kayitlar)}


def _yan_yana(isaretler: Sequence[float], olcum: dict[str, Any]) -> tuple[bool, bool]:
    """Ilk isaret satirin basinda (sag uc), son isaret satirin sonunda (sol uc) mu?"""
    if not isaretler:
        return False, False
    pay = 0.045  # isaretin yari genisligi yaklasik 0,034
    return 1 - olcum["sag"] - isaretler[0] < pay, isaretler[-1] - olcum["sol"] < pay


def _duzen_izi(
    satirlar: list[Satir], ogeler: dict[tuple[int, int], tuple[Any, ...]]
) -> dict[int, list[tuple[bool, int, bool, bool]]]:
    """Sayfa -> satirlarin (baslik mi, isaret sayisi, isaretle mi baslar, isaretle mi biter) izi."""
    izler: dict[int, list[tuple[bool, int, bool, bool]]] = {}
    for s in satirlar:
        o = [x.tur == "isaret" for x in ogeler.get((s.page, s.line), ())]
        basta = bool(o) and o[0] and (s.page, s.line) != SECDEYLE_BASLAYAN
        iz = (s.kind == "sure_adi", sum(o), basta, bool(o) and o[-1])
        izler.setdefault(s.page, []).append(iz)
    return izler


def _tarama_izi(olcumler: Iterable[dict[str, Any]]) -> list[tuple[bool, int, bool, bool]]:
    return [(o["baslik"], len(o["isaretler"]), *_yan_yana(o["isaretler"], o)) for o in olcumler]


def _tarama_json(kayitlar: dict[int, dict[str, Any]]) -> str:
    """Her goruntu bir satirda; `kirpma`, `egim` kadar dondurulmus goruntunun koordinatidir."""
    alanlar = ("sha256", "dondurme", "egim", "kirpma")
    sayfalar = [
        {"sayfa": i - KAYMA, "goruntu": i} | {a: k[a] for a in alanlar}
        for i, k in kayitlar.items()
        if i not in DIGER
    ]
    diger = [
        {"goruntu": i, "sha256": kayitlar[i]["sha256"], "tur": tur} for i, tur in DIGER.items()
    ]

    def liste(ogeler: list[dict[str, Any]]) -> str:
        return ",\n".join("    " + json.dumps(o, ensure_ascii=False) for o in ogeler)

    return (
        f'{{\n  "kaynak": "medine-1405-tarama",\n  "zip_sha256": "{ZIP_SHA256}",\n'
        f'  "sayfalar": [\n{liste(sayfalar)}\n  ],\n  "diger": [\n{liste(diger)}\n  ]\n}}\n'
    )


def _ortali_json(kararlar: list[dict[str, Any]]) -> str:
    sirali = sorted(kararlar, key=lambda k: (k["sayfa"], k["satir"]))
    return "[\n" + ",\n".join("  " + json.dumps(k, ensure_ascii=False) for k in sirali) + "\n]\n"


def _yuzde(oran: float) -> str:
    return f"%{100 * oran:.1f}".replace(".", ",")


def denetle(kok: Path, yaz: bool) -> dict[str, Any]:
    metin = metni_oku(kok / CORE)
    satirlar = duzeni_oku(kok / DUZEN)
    duzeni_denetle(satirlar, metin)
    ogeler = {(s.page, s.line): o for s, o in satir_ogeleri(satirlar, metin)}
    kayitlar = _tarama_oku(kok / ZIP)

    # Esleme kaniti: satir sayisi, baslik yerleri, isaret sayisi, isaretle baslama ve bitme
    beklenen = _duzen_izi(satirlar, ogeler)
    izler = {i - KAYMA: _tarama_izi(k["satirlar"]) for i, k in kayitlar.items() if "satirlar" in k}
    uyusmayan = [p for p, iz in izler.items() if iz != beklenen[p]]
    # Ayirt edicilik: ayni iz baska kac sayfaya da uyar (bos liste en guclu kanit)
    ayni_iz = Counter(tuple(iz) for iz in beklenen.values())
    belirsiz = [p for p, iz in izler.items() if ayni_iz[tuple(iz)] > 1]

    olcumler = {
        (s.page, s.line): (s, kayitlar[s.page + KAYMA]["satirlar"][s.line - 1])
        for s in satirlar
        if s.page in izler and s.page not in uyusmayan and s.kind != "sure_adi"
    }
    ayetler = {yer: o for yer, (s, o) in olcumler.items() if s.kind == "ayet"}
    pay = (
        float(np.median([o["sol"] for o in ayetler.values()])),
        float(np.median([o["sag"] for o in ayetler.values()])),
    )
    duzeltilmis = {yer: (o["sol"] - pay[0], o["sag"] - pay[1]) for yer, o in ayetler.items()}
    sonuclar = {yer: karar_ver(*duzeltilmis[yer]) for yer in ayetler}

    eski = json.loads(ORTALI.read_text(encoding="utf-8")) if ORTALI.is_file() else []
    elle = {(k["sayfa"], k["satir"]): k for k in eski if k["kaynak"] == "elle"}
    kararlar = list(elle.values())
    for (sayfa, satir), sonuc in sonuclar.items():
        if sonuc == "ortali":
            sol, sag = duzeltilmis[sayfa, satir]
            gerekce = (
                f"yan bosluklar sol {_yuzde(sol)}, sag {_yuzde(sag)}; "
                f"orta kaymasi {_yuzde(abs(sol - sag) / 2)}"
            )
            kayit = {"sayfa": sayfa, "satir": satir, "ortali": True, "gerekce": gerekce}
            kararlar.append(kayit | {"kaynak": "kural"})
    bekleyen = {yer for yer, sonuc in sonuclar.items() if sonuc == "elle"}
    bekleyen |= {(s.page, s.line) for s in satirlar if s.kind == "ayet" and s.page in ELLE_KIRPMA}

    dosyalar = {TARAMA: _tarama_json(kayitlar), ORTALI: _ortali_json(kararlar)}
    if yaz:
        VERI.mkdir(exist_ok=True)
        for yol, govde in dosyalar.items():
            yol.write_text(govde, encoding="utf-8", newline="\n")
    # Besmele hep ayni hattir ve turu geregi ortalanir; olcumu yalniz bilgi icindir.
    besmeleler = {
        yer: (o["besmele"][0] - pay[0], o["besmele"][1] - pay[1])
        for yer, (s, o) in olcumler.items()
        if s.kind == "besmele"
    }
    kosullar = {
        "esleme": not uyusmayan and len(izler) == SAYFA - len(ELLE_KIRPMA),
        "elle_kararlar_tam": bekleyen == set(elle),
        "dosyalar_guncel": all(
            yol.is_file() and yol.read_text(encoding="utf-8") == g for yol, g in dosyalar.items()
        ),
    }
    return {
        "gecti": all(kosullar.values()),
        "kosullar": kosullar,
        "uyusmayan_sayfalar": uyusmayan,
        "izi_tekil_olmayan_sayfalar": belirsiz,
        "isaret": sum(n for iz in izler.values() for _, n, _, _ in iz),
        "isaretle_baslayan_satir": sum(b for iz in izler.values() for _, _, b, _ in iz),
        "ortanca_pay": {"sol": round(pay[0], 4), "sag": round(pay[1], 4)},
        "karar": dict(Counter(sonuclar.values())),
        "ortali": [f"{k['sayfa']}/{k['satir']}" for k in kararlar if k["ortali"]],
        "elle_bekleyen": {
            f"{p}/{s}": [round(x, 4) for x in duzeltilmis.get((p, s), ())]
            for p, s in sorted(bekleyen ^ set(elle))
        },
        "besmele": {
            "satir": len(besmeleler),
            "en_buyuk_kayma": round(max(abs(a - b) / 2 for a, b in besmeleler.values()), 4),
            "en_dar_bosluk": round(min(min(b) for b in besmeleler.values()), 4),
            "kurala_uymayan": [
                f"{p}/{s}" for (p, s), b in besmeleler.items() if karar_ver(*b) != "ortali"
            ],
        },
    }


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--yaz", action="store_true", help="veri/tarama.json ve veri/ortali.json yaz")
    a = ap.parse_args(argv)
    kok = depo_koku()
    try:
        sonuc = denetle(kok, a.yaz)
    except (ValueError, OSError) as hata:
        print(f"HATA: {hata}", file=sys.stderr)
        return 2
    rapor = kok / RAPOR
    rapor.parent.mkdir(parents=True, exist_ok=True)
    govde = json.dumps(sonuc, ensure_ascii=False, indent=2) + "\n"
    rapor.write_text(govde, encoding="utf-8", newline="\n")
    print(govde)
    return 0 if sonuc["gecti"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
