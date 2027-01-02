"""Tanzil ile duzen verisinin yazimi (A26.1 madde 3): kelimeler ayni kelime mi?

Duzen verisinin `word` alani iceri alinmaz; burada yalniz karsilastirma icin okunur. Harf iskeleti
kiyaslanir: iki metin bellekte ayristirilir (NFD), yalniz harfler ve hemze kalir. Saklanan metne
normalizasyon uygulanmaz (K-26). Fark `veri/istisna.json` kaydinda durmali ve onunla birebir ayni
olmalidir; kayit metin duzeltmesi degildir, cizim ve kopyalama Tanzil metniyledir.
"""

import json
import unicodedata
from collections.abc import Mapping
from pathlib import Path
from typing import Final

from mutalaa_pipeline.mushaf_a.metin import Metin

__all__ = ["ISTISNA", "duzen_kelimeleri", "iskelet", "yazim_farklari"]

ISTISNA: Final = Path(__file__).parent / "veri" / "istisna.json"
_YOK_SAYILAN: Final = frozenset("\u0640\u06e5\u06e6")  # tatvil, kucuk vav ve kucuk ye
_HEMZE: Final = frozenset("\u0654\u0655")  # harfin ustunde ve altinda; Unicode bunu harf saymaz


def iskelet(metin: str) -> str:
    ayrik = unicodedata.normalize("NFD", metin)
    return "".join(c for c in ayrik if (c.isalpha() or c in _HEMZE) and c not in _YOK_SAYILAN)


def kod_noktalari(metin: str) -> str:
    return " ".join(f"{ord(c):04X}" for c in metin)


def duzen_kelimeleri(klasor: Path) -> dict[str, str]:
    """Kelime capasi -> duzen verisindeki yazim; ayri ayet sonu girdileri haric."""
    bulunan: dict[str, str] = {}
    for yol in sorted(klasor.glob("page-*.json")):
        for satir in json.loads(yol.read_text(encoding="utf-8"))["lines"]:
            for kelime in satir.get("words") or ():
                if iskelet(kelime["word"]):
                    bulunan[f"q:{kelime['location']}"] = kelime["word"]
    return bulunan


def yazim_farklari(metin: Metin, duzen: Mapping[str, str]) -> list[dict[str, str]]:
    """Iskeleti farkli kelimeler, `istisna.json` bicimiyle."""
    return [
        {"capa": k.capa, "tanzil": kod_noktalari(k.metin), "duzen": kod_noktalari(duzen[k.capa])}
        for k in metin.kelimeler.values()
        if iskelet(k.metin) != iskelet(duzen[k.capa])
    ]
