# ruff: noqa: RUF001
"""Taranmis (OCR kokenli) Turkce hadis kitaplarinin ortak yardimcilari (A19.7; K-53 madde 3, 4, 6).

Ibn Mace ve Ebu Davud cevirileri yalniz taranmis metin olarak bulunur. Metin duzeltilmez; bu modul
yalniz satirlari okur, kusurlu birimleri isaretler ve bab dizilerini Arapcayla hizalar.
"""

import math
import random
import re
from collections import Counter
from collections.abc import Mapping, Sequence
from difflib import SequenceMatcher
from typing import Final

from mutalaa_pipeline.ingest.hadith_tr import ArapcaKayit

_ARAPCA: Final = re.compile("[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]")
_HARF: Final = re.compile(r"[A-Za-zÇĞİÖŞÜÂÎÛçğıöşüâîû]")
_TURKCE_HARF: Final = re.compile(r"[ÇĞİÖŞÜçğıöşüÂÎÛâîû]")
_SAGLAM_KARAKTER: Final = re.compile(
    r"[A-Za-zÇĞİÖŞÜÂÎÛçğıöşüâîû0-9\s.,;:!?'’‘\"“”«»()\[\]{}\-–—…/*%&+=_‘`]"
)
# Cok bozuk karakter: tarama gurultusu (esik asilirsa birim incelemeye gider).
BOZUK_KARAKTER_ESIGI: Final = 0.04


def satirlar(metin: str) -> list[str]:
    """Metnin satirlari (bos satirlar dahil); satir numarasi 0 tabanli dizin + 1'dir."""
    return metin.replace("\r\n", "\n").replace("\r", "\n").split("\n")


def satirlardan(satir_sozlugu: Mapping[int, str]) -> list[str]:
    """`{1 tabanli satir no: metin}` (bos satirlar yok) -> bos satirlariyla tam satir listesi."""
    if not satir_sozlugu:
        return []
    sonuc = [""] * max(satir_sozlugu)
    for no, s in satir_sozlugu.items():
        sonuc[no - 1] = s
    return sonuc


def arapca_harf_orani(satir: str) -> float:
    """Satirdaki Arapca harflerin bosluksuz karakterlere orani."""
    bosluksuz = len(satir.replace(" ", ""))
    return len(_ARAPCA.findall(satir)) / bosluksuz if bosluksuz else 0.0


def ocr_uyarilari(metin: str) -> tuple[str, ...]:
    """Taranmis metne ozgu kalite isaretleri (hepsi inceleme satirina gider)."""
    uyari = ["ocr_metni"]
    harf = len(_HARF.findall(metin))
    if harf and len(_ARAPCA.findall(metin)) > 0.02 * (harf + len(_ARAPCA.findall(metin))):
        uyari.append("arapca_karisik")
    bosluksuz = len(metin.replace(" ", ""))
    if bosluksuz:
        bozuk = bosluksuz - len(_SAGLAM_KARAKTER.findall(metin.replace(" ", "")))
        if bozuk / bosluksuz > BOZUK_KARAKTER_ESIGI:
            uyari.append("bozuk_karakter")
    if len(metin) > 100 and not _TURKCE_HARF.search(metin):
        uyari.append("aksan_yok")
    return tuple(uyari)


def aksan_orani(metin: str) -> float:
    """Turkce ve uzun-unlu aksanli harflerin harfler icindeki orani (taramada duser)."""
    harf = len(_HARF.findall(metin))
    return len(_TURKCE_HARF.findall(metin)) / harf if harf else 0.0


def bab_hizala(turkce: Sequence[Sequence[int]], arapca: Sequence[ArapcaKayit]) -> dict[int, int]:
    """Turkce bab gruplarini (birim numaralari) Arapca bab gruplariyla boyut dizisiyle hizalar.

    Donus: Turkce birim numarasi -> ayni sirada duran Arapca kaydin `idInBook` degeri. Yalniz
    uzunluklari birebir ayni bloklar (`SequenceMatcher` eslesen bloklari) eslenir; numara
    degeri kullanilmaz, bu yuzden numara sinyalinden bagimsizdir.
    """
    gruplar: list[list[int]] = []
    onceki: tuple[int | None, int | None] | None = None
    for k in arapca:
        if k.bab_no is None:
            onceki = None
            continue
        anahtar = (k.kitap_no, k.bab_no)
        if anahtar != onceki:
            gruplar.append([])
            onceki = anahtar
        gruplar[-1].append(k.id_in_book)
    sm = SequenceMatcher(None, [len(g) for g in turkce], [len(g) for g in gruplar], autojunk=False)
    sonuc: dict[int, int] = {}
    for a, b, boy in sm.get_matching_blocks():
        for j in range(boy):
            for n, kimlik in zip(sorted(turkce[a + j]), sorted(gruplar[b + j]), strict=True):
                sonuc[n] = kimlik
    return sonuc


def say(degerler: Sequence[str]) -> dict[str, int]:
    return dict(sorted(Counter(degerler).items()))


# --- tanik benzerligi (taranmis metne dayanikli) ------------------------------------------------

_KAT: Final = str.maketrans({"İ": "i", "I": "ı"})
_UNLU: Final = str.maketrans("âîûôê", "aiuoe")
_PARANTEZ: Final = re.compile(r"\([^)]{0,3}[Rr]ad[^)]*\)|\([Ss]allall[^)]*\)")
_SOZCUK: Final = re.compile(r"[a-zçğıöşü]+")
_DURAK_METNI: Final = (
    "radiyallahu radiyallahü radtyallahü radtyallâhü anh anha anhu anhum anhüma anhüm sallallahu "
    "sallallahü aleyhi aleyh ve sellem resulullah resûlullah peygamber nebi rivayet edildiğine "
    "edilmiştir göre şöyle dedi demiştir buyurdu buyurdular ki bir bu o da de den dan bin ibn "
    "ibni ebu ebû"
)
_DURAK: Final = frozenset(_DURAK_METNI.split())
_KOK_UZUNLUK: Final = 5
_REF_ORANI: Final = 0.995


def _belirtecler(metin: str) -> list[str]:
    s = _PARANTEZ.sub(" ", metin).translate(_KAT).lower().translate(_UNLU)
    return [w[:_KOK_UZUNLUK] for w in _SOZCUK.findall(s) if w not in _DURAK and len(w) > 1]


class TanikBenzerligi:
    """Birim metni ile ayni numarali tanik metni arasinda sublineer tf-idf kosinusu.

    Esik, rastgele (farkli numarali) cift benzerliklerinin 0,995 kantilidir; benzerlik ayni
    zamanda +-`pencere` numara icindeki en iyi benzerlikten en fazla `pay` geride olmalidir.
    """

    def __init__(
        self, birimler: Mapping[int, str], taniklar: Mapping[int, str], pencere: int = 10
    ) -> None:
        self.pencere, self.pay = pencere, 0.03
        belgeler = [_belirtecler(t) for t in (*birimler.values(), *taniklar.values())]
        df: Counter[str] = Counter(w for d in belgeler for w in set(d))
        n = len(belgeler)
        self.idf = {w: math.log((1 + n) / (1 + c)) + 1.0 for w, c in df.items()}
        self.tanik = {k: self._vektor(t) for k, t in taniklar.items() if t.strip()}
        sirali = sorted(self.tanik)
        rng = random.Random(1)
        ornek = (
            [
                self._nokta(self._vektor(t), self.tanik[rng.choice(sirali)])
                for t in birimler.values()
            ]
            if sirali
            else []
        )
        ornek.sort()
        self.esik = ornek[min(len(ornek) - 1, int(_REF_ORANI * len(ornek)))] if ornek else 1.0

    def _vektor(self, metin: str) -> dict[str, float]:
        sayac = Counter(_belirtecler(metin))
        v = {w: (1.0 + math.log(c)) * self.idf.get(w, 1.0) for w, c in sayac.items()}
        norm = math.sqrt(sum(x * x for x in v.values()))
        return {w: x / norm for w, x in v.items()} if norm else {}

    @staticmethod
    def _nokta(a: Mapping[str, float], b: Mapping[str, float]) -> float:
        if len(a) > len(b):
            a, b = b, a
        return sum(x * b.get(w, 0.0) for w, x in a.items())

    def puan(self, metin: str, n: int) -> float:
        """`metin` ile `n` numarali tanik arasindaki kosinus (tanik yoksa 0)."""
        if n not in self.tanik:
            return 0.0
        return self._nokta(self._vektor(metin), self.tanik[n])

    def uyuyor(self, metin: str, n: int) -> bool:
        """`metin`, `n` numarali tanikla en iyi (komsulardan geri kalmayan) benzerlikte mi."""
        if n not in self.tanik:
            return False
        v = self._vektor(metin)
        s = self._nokta(v, self.tanik[n])
        en = max(
            self._nokta(v, self.tanik[m])
            for m in range(n - self.pencere, n + self.pencere + 1)
            if m in self.tanik
        )
        return s >= self.esik and s >= en - self.pay
