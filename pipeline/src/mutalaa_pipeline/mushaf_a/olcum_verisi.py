"""Gelistirici olcum ekraninin verisi (A26.1 madde 5): HarfBuzz genislikleri, metin yok.

    uv --directory pipeline run python -m mutalaa_pipeline.mushaf_a.olcum_verisi

Her satir: [sayfa, satir, satir basi isaretinin ayeti ("" yoksa), ilk kelime, son kelime,
ortali 0/1, dogal genislik, [oge genislikleri]]. Uzunluklar em'in binde biridir. Ekran metni
`core`dan alir, `drawnWord` ile cizer ve kendi olcumunu bu degerlerle karsilastirir.
"""

import json
import sys
from pathlib import Path
from typing import Final

from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.mushaf_a.duzen import duzeni_denetle, duzeni_oku, satir_ogeleri
from mutalaa_pipeline.mushaf_a.metin import metni_oku
from mutalaa_pipeline.mushaf_a.olcu import oge_metni, olc
from mutalaa_pipeline.mushaf_a.sekil import FONT_SHA256, PROFIL, Sekillendirici, fontu_oku
from mutalaa_pipeline.mushaf_a.yollar import CORE, DUZEN, FONT, ORTALI, ortalananlar

HEDEF: Final = "apps/mobile/src/features/dev-tools/mushaf-a-olcum.json"


def uret(kok: Path, ortali_yolu: Path = ORTALI) -> str:
    metin = metni_oku(kok / CORE)
    sek = Sekillendirici(fontu_oku(kok / FONT))
    satirlar = duzeni_oku(kok / DUZEN)
    duzeni_denetle(satirlar, metin)
    ortali = ortalananlar(ortali_yolu)
    govde = []
    for satir, ogeler in satir_ogeleri(satirlar, metin):
        genislikler = [round(sek.genislik(oge_metni(o, metin)) * 1000 / sek.upem) for o in ogeler]
        govde.append(
            [
                satir.page,
                satir.line,
                satir.start_mark_ayah or "",
                satir.kelimeler[0],
                satir.kelimeler[-1],
                int((satir.page, satir.line) in ortali),
                olc(satir, ogeler, metin, sek).width_milli,
                genislikler,
            ]
        )
    ic = ",\n".join(json.dumps(g, separators=(",", ":")) for g in govde)
    kimlik = f'"font":"{FONT_SHA256}","harfbuzz":"{PROFIL["harfbuzz"]}"'
    return f'{{{kimlik},"satirlar":[\n{ic}\n]}}\n'


def main() -> int:
    kok = depo_koku()
    (kok / HEDEF).write_text(uret(kok), encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
