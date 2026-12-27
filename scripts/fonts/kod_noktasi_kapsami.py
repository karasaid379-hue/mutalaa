"""A24.0 kod noktasi kapsami: Tanzil Uthmani'nin ayirt edici kod noktalari yazi tipinde var mi?

Calistirma (proje kokunden; her yazi tipi ayri arguman):

    uv run --no-project --with fonttools==4.69.1 \\
        python -I scripts/fonts/kod_noktasi_kapsami.py <yazi-tipi.ttf> [<yazi-tipi.ttf> ...]

Yalniz sayi ve onaltili kod noktasi yazar; Kur'an metni ciktiya girmez. Kapsam, metnin dogru ve
guzel cizildigini kanitlamaz (kanit cihazdaki ekran goruntusudur). U+06E9 (secde) ile U+06E4
(kucuk med) karistirilmasin diye ayri sayilir: 2026-11-02 Tanzil metninde ilki 15, ikincisi 0 kez
gecer.

Cikis kodlari: 0 butun kod noktalari var, 1 eksik var, 2 girdi hatasi.
"""

import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path, PurePosixPath

AYRI_SAYILAN = (0x06E9, 0x06E4)
SUSLEME = (0xFD3E, 0xFD3F, 0x06DD, 0x06DE)


def goreli(yol: str) -> Path:
    """Proje kokune gore yol; mutlak yol, `..` ve surucu harfi reddedilir."""
    p = PurePosixPath(yol.replace("\\", "/"))
    if p.is_absolute() or ".." in p.parts or ":" in yol:
        raise ValueError(f"yol proje icinde ve goreli olmali: {yol}")
    return Path(*p.parts)


def ayet_metinleri(yol: Path) -> list[str]:
    """`sure|ayet|metin` satirlarinin metinleri; donusum yok."""
    metinler = []
    for satir in yol.read_bytes().decode("utf-8").split("\n"):
        parca = satir.split("|", 2)
        if not satir.startswith("#") and len(parca) == 3:
            metinler.append(parca[2])
    return metinler


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("yazi_tipleri", nargs="+")
    ap.add_argument("--tanzil", default="data/gelen/tanzil/2026-11-02/quran-uthmani.txt")
    a = ap.parse_args(argv)

    from fontTools.ttLib import TTFont

    try:
        metinler = ayet_metinleri(goreli(a.tanzil))
        if len(metinler) != 6236:
            raise ValueError(f"6.236 ayet bekleniyordu, {len(metinler)} okundu")
        sayim = Counter(ord(c) for m in metinler for c in m if not c.isspace())
        eksik_var = False
        rapor: dict[str, object] = {
            "ayet": len(metinler),
            "ayirt_edici_kod_noktasi": len(sayim),
            "metinde_gecis": {f"U+{k:04X}": sayim[k] for k in AYRI_SAYILAN},
        }
        fontlar = []
        for ad in a.yazi_tipleri:
            yol = goreli(ad)
            font = TTFont(yol, lazy=True)
            cmap = font.getBestCmap()
            eksik = [f"U+{k:04X}" for k in sorted(sayim) if k not in cmap]
            eksik_var = eksik_var or bool(eksik)
            fontlar.append(
                {
                    "dosya": yol.as_posix(),
                    "sha256": hashlib.sha256(yol.read_bytes()).hexdigest(),
                    "var": len(sayim) - len(eksik),
                    "eksik": eksik,
                    "ayri": {f"U+{k:04X}": k in cmap for k in AYRI_SAYILAN},
                    "susleme": {f"U+{k:04X}": k in cmap for k in SUSLEME},
                    "gsub": "GSUB" in font,
                    "gpos": "GPOS" in font,
                }
            )
        rapor["yazi_tipleri"] = fontlar
    except (OSError, ValueError) as hata:
        print(f"HATA: {type(hata).__name__}: {hata}", file=sys.stderr)
        return 2
    print(json.dumps(rapor, ensure_ascii=True, indent=2))
    return 1 if eksik_var else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
