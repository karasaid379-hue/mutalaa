"""Shamela Tecrid tanigi (A19; K-53 madde 5): Risale 2009 numaralari ve Buhari gostergeleri.

Girdi, tek `.htm` tasiyan zip'tir (windows-1256). On yazidaki numarali listeler hadis sanilmasin
diye yalniz en uzun artan numara zinciri baslik sayilir. Tanik birim YUKLEMEZ: yalniz numara
eslemesi (`hadith_number_map`, sistem `risale-2009`) ve ozel kod kaniti icin okunur. Bir hadis
"N -" ya da birlesik "N - M -" satiriyla baslar; sayfa satirlari, kirmizi basliklar ve editorun
zevaid maddeleri ("•") metne alinmaz; "(Buhari: ...)" gostergeleri numara olarak ayrilir.
Iletiler yalniz sayi tasir.
"""

import html
import re
from dataclasses import dataclass
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.arsiv_guvenli import GuvenliZip, ZipSiniri

CIKARICI_ADI: Final = "tecrid-shamela-htm"
CIKARICI_SURUMU: Final = "1"
KODLAMA: Final = "cp1256"
BASLIK_BOSLUGU: Final = 30
SINIR: Final = ZipSiniri(en_cok_zip_bayt=16 << 20, en_cok_uye=10, en_cok_uye_bayt=16 << 20)

_BASLIK: Final = re.compile(r"(?P<no>[0-9]+) ?- ?(?:(?P<ikinci>[0-9]+) ?- ?)?")
_SAYFA: Final = re.compile(r"\([0-9]+/[0-9]+\)")
_KIRMIZI: Final = re.compile(r'<font color="#800000">(.*?)</font>', re.DOTALL | re.IGNORECASE)
_KIR: Final = re.compile(r"<br\s*/?>|<\s*/?p[^>]*>|<hr[^>]*>", re.IGNORECASE)
_ETIKET: Final = re.compile(r"<[^>]+>")
# "(بخاري: 12, 14)": goruntu harfleri kacisla yazilir (kaynakta Arapca gosterge).
_BUHARI: Final = re.compile("\\(\\s*بخاري\\s*:\\s*([^)]*)\\)")


@dataclass(frozen=True)
class ShamelaKaydi:
    no: int
    ek_no: int | None  # birlesik baslikta ikinci numara
    metin: str
    buhari: tuple[int, ...]


@dataclass
class ShamelaCikarimi:
    kayitlar: list[ShamelaKaydi]


def htm_oku(zip_bayt: bytes) -> str:
    z = GuvenliZip(zip_bayt, SINIR)
    htm = [a for a in z.adlar() if a.lower().endswith((".htm", ".html"))]
    if len(htm) != 1:
        raise GirdiHatasi("tecrid-shamela: zip tek htm tasimali")
    try:
        return z.oku(htm[0]).decode(KODLAMA)
    except UnicodeDecodeError:
        raise GirdiHatasi("tecrid-shamela: windows-1256 cozulemedi") from None


def _zincir(numaralar: list[int], bosluk: int = BASLIK_BOSLUGU) -> set[int]:
    """Kesin artan ve ardisik farki `bosluk`u asmayan en uzun zincirin aday siralari."""
    uzunluk: dict[int, tuple[int, int]] = {}  # numara -> (zincir uzunlugu, aday sirasi)
    onceki = [-1] * len(numaralar)
    en_iyi = (0, -1)
    for i, no in enumerate(numaralar):
        iyi, bag = 0, -1
        for k in range(1, bosluk + 1):
            e = uzunluk.get(no - k)
            if e is not None and e[0] > iyi:
                iyi, bag = e
        onceki[i] = bag
        if iyi + 1 >= uzunluk.get(no, (0, -1))[0]:  # esitlikte sonraki: on yazi degil govde
            uzunluk[no] = (iyi + 1, i)
        if iyi + 1 > en_iyi[0]:
            en_iyi = (iyi + 1, i)
    sira: set[int] = set()
    i = en_iyi[1]
    while i != -1:
        sira.add(i)
        i = onceki[i]
    return sira


def ayristir(belge: str) -> ShamelaCikarimi:
    govde_bas = belge.lower().find("<body")
    govde = belge[govde_bas:] if govde_bas >= 0 else belge
    basliklar = {html.unescape(_ETIKET.sub("", m)).strip() for m in _KIRMIZI.findall(govde)} - {""}
    duz = html.unescape(_ETIKET.sub("", _KIR.sub("\n", govde)))
    satirlar = [
        x for x in (parca.strip() for parca in duz.split("\n")) if x and not _SAYFA.fullmatch(x)
    ]
    adaylar = [(i, es) for i, x in enumerate(satirlar) if (es := _BASLIK.match(x))]
    zincir = _zincir([int(es.group("no")) for _, es in adaylar])
    baslik_satirlari = {adaylar[a][0]: adaylar[a][1] for a in zincir}
    parcalar: dict[int, list[str]] = {}
    ek: dict[int, int] = {}
    son: int | None = None
    for i, satir in enumerate(satirlar):
        es = baslik_satirlari.get(i)
        if es is not None:
            son = int(es.group("no"))
            if es.group("ikinci"):
                ek[son] = int(es.group("ikinci"))
            parcalar[son] = [satir[es.end() :]]
            continue
        if satir.startswith("•") or satir in basliklar or son is None:
            continue
        parcalar[son].append(satir)
    kayitlar: list[ShamelaKaydi] = []
    for no in sorted(parcalar):
        metin = " ".join(parcalar[no])
        buhari: list[int] = []
        for ic in _BUHARI.findall(metin):
            for sayi in re.findall(r"[0-9]+", ic):
                if int(sayi) not in buhari:
                    buhari.append(int(sayi))
        kayitlar.append(
            ShamelaKaydi(no, ek.get(no), _BUHARI.sub(" ", metin).strip(), tuple(buhari))
        )
    if not kayitlar:
        raise GirdiHatasi("tecrid-shamela: numarali hadis bulunamadi")
    return ShamelaCikarimi(kayitlar)


def cikar(zip_bayt: bytes) -> ShamelaCikarimi:
    return ayristir(htm_oku(zip_bayt))
