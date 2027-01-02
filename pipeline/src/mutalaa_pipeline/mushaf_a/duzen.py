"""Medine 1405 satir duzeni (`medine-604-duzen`, QPC1): 604 sayfanin satirlari.

JSON'dan yalniz `line`, `type`, `location` ve ayri ayet sonu girdisinin yeri okunur; `word`, `text`
ve `qpcV1` iceri alinmaz (K-59). Bir girdinin ayri ayet sonu isareti oldugu, `word` alaninda harf
bulunmamasindan anlasilir; deger saklanmaz.
"""

import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Final, Literal

from mutalaa_pipeline.mushaf_a.metin import Metin, ayet_capasi

__all__ = [
    "DuzenHatasi",
    "Oge",
    "Satir",
    "baskiya_uydur",
    "duzeni_denetle",
    "duzeni_oku",
    "satir_ogeleri",
]

SAYFA: Final = 604
KISA_SAYFALAR: Final = frozenset({1, 2})
KISA_SATIR: Final = 8
SATIR: Final = 15
SURE: Final = 114
BESMELESIZ: Final = frozenset({1, 9})
SATIR_BASI_ISARETI: Final = 566

Tur = Literal["ayet", "sure_adi", "besmele"]
_TURLER: Final[dict[str, Tur]] = {"text": "ayet", "surah-header": "sure_adi", "basmala": "besmele"}
_HARF: Final = re.compile("[\u0621-\u064a\u0671]")
_KONUM: Final = re.compile("([0-9]+):([0-9]+):([0-9]+)")


# Baski taramasina gore (medine-1405-tarama, 2026-12-30) satirin son kelimesi sonraki satirin
# basindadir; veri dosyasi degismez. DigitalKhatt duzeni de taramayla aynidir.
SATIR_DUZELTMESI: Final[dict[tuple[int, int], str]] = {
    (177, 11): "q:8:6:10",
    (443, 12): "q:36:52:11",
}


class DuzenHatasi(ValueError):
    """Satir duzeni kurallarindan biri tutmuyor."""


@dataclass(frozen=True)
class Satir:
    page: int
    line: int
    kind: Tur
    sure: int | None = None  # yalniz baslik ve besmele
    kelimeler: tuple[str, ...] = ()  # yalniz ayet satiri; ilk ve son dahil
    start_mark_ayah: str | None = None

    @property
    def yer(self) -> str:
        return f"sayfa {self.page} satir {self.line}"


@dataclass(frozen=True)
class Oge:
    """Satirda okuma sirasiyla cizilen oge: kelime (kelime capasi) ya da isaret (ayet capasi)."""

    tur: Literal["kelime", "isaret"]
    capa: str


def _sure_no(veri: dict[str, object], sonraki: int, yer: str) -> int:
    no = veri.get("surah")
    if no is None:
        return sonraki
    if not isinstance(no, (int, str)) or int(no) != sonraki:
        raise DuzenHatasi(f"{yer}: baslik sirasi {sonraki} degil")
    return sonraki


def baskiya_uydur(satirlar: list[Satir]) -> list[Satir]:
    """`SATIR_DUZELTMESI`ndeki son kelimeyi ayni sayfanin sonraki satirina tasir."""
    sonuc = list(satirlar)
    for i, s in enumerate(satirlar):
        kelime = SATIR_DUZELTMESI.get((s.page, s.line))
        if kelime is None:
            continue
        sonraki = satirlar[i + 1]
        tasinabilir = s.kelimeler[-1:] == (kelime,) and sonraki.start_mark_ayah is None
        if not tasinabilir or (sonraki.page, sonraki.kind) != (s.page, "ayet"):
            raise DuzenHatasi(f"{s.yer}: satir duzeltmesi veriyle uyusmuyor ({kelime})")
        sonuc[i] = replace(s, kelimeler=s.kelimeler[:-1])
        sonuc[i + 1] = replace(sonraki, kelimeler=(kelime, *sonraki.kelimeler))
    return sonuc


def duzeni_oku(klasor: Path) -> list[Satir]:
    """`page-001.json` ... `page-604.json`; basliklar okuma sirasiyla 1..114 numara alir.

    Baskidan ayrilan iki satir siniri `baskiya_uydur` ile duzeltilir.
    """
    satirlar: list[Satir] = []
    sure = 0
    for sayfa in range(1, SAYFA + 1):
        yol = klasor / f"page-{sayfa:03d}.json"
        if not yol.is_file():
            raise DuzenHatasi(f"sayfa {sayfa}: dosya yok")
        veri = json.loads(yol.read_text(encoding="utf-8"))
        if veri["page"] != sayfa:
            raise DuzenHatasi(f"sayfa {sayfa}: dosyadaki sayfa numarasi baska")
        for ham in veri["lines"]:
            no = ham["line"]
            yer = f"sayfa {sayfa} satir {no}"
            if ham["type"] not in _TURLER:
                raise DuzenHatasi(f"{yer}: bilinmeyen satir turu")
            tur = _TURLER[ham["type"]]
            if tur != "ayet":
                if tur == "sure_adi":
                    sure = _sure_no(ham, sure + 1, yer)
                satirlar.append(Satir(sayfa, no, tur, sure=sure))
                continue
            kelimeler: list[str] = []
            isaret: str | None = None
            for i, kelime in enumerate(ham["words"]):
                if _KONUM.fullmatch(kelime["location"]) is None:
                    raise DuzenHatasi(f"{yer}: konum bicimi bozuk")
                capa = f"q:{kelime['location']}"
                if _HARF.search(kelime["word"]) is not None:
                    kelimeler.append(capa)
                elif i == 0:
                    isaret = ayet_capasi(capa)
                else:
                    raise DuzenHatasi(f"{yer}: ayri ayet sonu isareti satir basinda degil")
            satirlar.append(Satir(sayfa, no, tur, None, tuple(kelimeler), isaret))
    return baskiya_uydur(satirlar)


def _numaralar(satirlar: list[Satir]) -> None:
    sayfalar: dict[int, list[int]] = {}
    for s in satirlar:
        sayfalar.setdefault(s.page, []).append(s.line)
    if list(sayfalar) != list(range(1, SAYFA + 1)):
        raise DuzenHatasi(f"sayfa numaralari 1..{SAYFA} degil")
    for sayfa, numaralar in sayfalar.items():
        beklenen = KISA_SATIR if sayfa in KISA_SAYFALAR else SATIR
        if numaralar != list(range(1, beklenen + 1)):
            raise DuzenHatasi(f"sayfa {sayfa}: satir numaralari 1..{beklenen} degil")


def _basliklar(satirlar: list[Satir]) -> None:
    gorulen: list[int] = []
    for i, s in enumerate(satirlar):
        sonraki = satirlar[i + 1] if i + 1 < len(satirlar) else None
        if s.kind == "sure_adi":
            assert s.sure is not None
            gorulen.append(s.sure)
            if s.sure not in BESMELESIZ and (sonraki is None or sonraki.kind != "besmele"):
                raise DuzenHatasi(f"{s.yer}: basliktan sonra besmele yok")
            ayet = next((x for x in satirlar[i + 1 :] if x.kind == "ayet"), None)
            if ayet is None or ayet.kelimeler[0] != f"q:{s.sure}:1:1":
                raise DuzenHatasi(f"{s.yer}: baslik suresinin ilk satirindan once degil")
        elif s.kind == "besmele":
            onceki = satirlar[i - 1] if i else None
            if onceki is None or onceki.kind != "sure_adi" or onceki.sure != s.sure:
                raise DuzenHatasi(f"{s.yer}: besmele basligindan hemen sonra degil")
            if s.sure in BESMELESIZ:
                raise DuzenHatasi(f"{s.yer}: bu surede ayri besmele satiri olmaz")
    if gorulen != list(range(1, SURE + 1)):
        raise DuzenHatasi(f"sure basliklari 1..{SURE} degil")


def duzeni_denetle(satirlar: list[Satir], metin: Metin) -> None:
    """A26.2 durma kosullari; ilk bozuk kural `DuzenHatasi` ile adiyla bildirilir."""
    _numaralar(satirlar)
    for s in satirlar:
        if s.kind == "ayet" and not s.kelimeler:
            raise DuzenHatasi(f"{s.yer}: ayet satiri bos")
    _basliklar(satirlar)
    sira = iter(metin.kelimeler)
    onceki: str | None = None
    basta = 0
    for s in satirlar:
        if s.kind != "ayet":
            if s.kelimeler or s.start_mark_ayah is not None or s.sure is None:
                raise DuzenHatasi(f"{s.yer}: baslik ya da besmele satiri kelime tasiyor")
            continue
        if s.start_mark_ayah is not None:
            basta += 1
            if onceki is None or metin.son_kelime.get(s.start_mark_ayah) != onceki:
                raise DuzenHatasi(f"{s.yer}: satir basi isareti onceki ayetin degil")
        for capa in s.kelimeler:
            beklenen = next(sira, None)
            if capa != beklenen:
                durum = "yok" if capa not in metin.kelimeler else "sirasi bozuk ya da yineleniyor"
                raise DuzenHatasi(f"{s.yer}: {capa} {durum}; beklenen {beklenen}")
            onceki = capa
    if (eksik := next(sira, None)) is not None:
        raise DuzenHatasi(f"satirlarda eksik kelime: {eksik}")
    if basta != SATIR_BASI_ISARETI:
        raise DuzenHatasi(f"satir basi isareti {basta}, beklenen {SATIR_BASI_ISARETI}")


def satir_ogeleri(satirlar: Iterable[Satir], metin: Metin) -> list[tuple[Satir, tuple[Oge, ...]]]:
    """Ayet satirlarinin ogeleri (K-59 isaret kurali): isaret ya son kelimenin ardinda ya da
    sonraki ayet satirinin basindadir."""
    ayetler = [s for s in satirlar if s.kind == "ayet"]
    son = {kelime: ayet for ayet, kelime in metin.son_kelime.items()}
    sonuc: list[tuple[Satir, tuple[Oge, ...]]] = []
    for i, s in enumerate(ayetler):
        tasinan = ayetler[i + 1].start_mark_ayah if i + 1 < len(ayetler) else None
        ogeler: list[Oge] = []
        if s.start_mark_ayah is not None:
            ogeler.append(Oge("isaret", s.start_mark_ayah))
        for capa in s.kelimeler:
            ogeler.append(Oge("kelime", capa))
            ayet = son.get(capa)
            if ayet is not None and ayet != tasinan:
                ogeler.append(Oge("isaret", ayet))
        sonuc.append((s, tuple(ogeler)))
    return sonuc
