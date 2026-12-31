"""Mushaf A testlerinin ortak SENTETIK duzeni: dort sayfa, uc sure, 12 kelime (test degildir)."""

import pytest

from mutalaa_pipeline.mushaf_a import duzen
from mutalaa_pipeline.mushaf_a.duzen import Satir
from mutalaa_pipeline.mushaf_a.metin import Kelime, Metin

# (sure, ayet, kelime sayisi)
AYETLER = ((1, 1, 2), (1, 2, 3), (2, 1, 2), (2, 2, 2), (3, 1, 3))


def metin_kur() -> Metin:
    kelimeler: dict[str, Kelime] = {}
    son: dict[str, str] = {}
    for sure, ayet, sayi in AYETLER:
        for k in range(1, sayi + 1):
            capa = f"q:{sure}:{ayet}:{k}"
            kelimeler[capa] = Kelime(capa, "x", "x")
        son[f"q:{sure}:{ayet}"] = f"q:{sure}:{ayet}:{sayi}"
    return Metin(kelimeler, son, {})


def duzen_kur() -> list[Satir]:
    return [
        Satir(1, 1, "sure_adi", sure=1),
        Satir(1, 2, "ayet", kelimeler=("q:1:1:1", "q:1:1:2", "q:1:2:1")),
        Satir(2, 1, "ayet", kelimeler=("q:1:2:2", "q:1:2:3")),
        Satir(2, 2, "sure_adi", sure=2),
        Satir(2, 3, "besmele", sure=2),
        Satir(3, 1, "ayet", kelimeler=("q:2:1:1", "q:2:1:2")),
        Satir(3, 2, "ayet", None, ("q:2:2:1", "q:2:2:2"), "q:2:1"),
        Satir(3, 3, "sure_adi", sure=3),
        Satir(4, 1, "besmele", sure=3),
        Satir(4, 2, "ayet", kelimeler=("q:3:1:1", "q:3:1:2")),
        Satir(4, 3, "ayet", kelimeler=("q:3:1:3",)),
    ]


def kucult(monkeypatch: pytest.MonkeyPatch) -> None:
    """Duzen modulunun sayilarini sentetik duzene indirir."""
    for ad, deger in {
        "SAYFA": 4,
        "KISA_SAYFALAR": frozenset({1}),
        "KISA_SATIR": 2,
        "SATIR": 3,
        "SURE": 3,
        "BESMELESIZ": frozenset({1}),
        "SATIR_BASI_ISARETI": 1,
    }.items():
        monkeypatch.setattr(duzen, ad, deger)
