"""Mushaf A betiklerinin girdileri (depo kokune gore) ve ortalanan satirlarin listesi."""

import json
from pathlib import Path
from typing import Final

__all__ = ["CORE", "DUZEN", "FONT", "ORTALI", "UST_VERI", "ortalananlar"]

CORE: Final = "apps/mobile/assets/db/core.db"
UST_VERI: Final = "data/gelen/tanzil-ust-veri/2026-11-08/quran-data.xml"
DUZEN: Final = "data/gelen/medine-604-duzen/2026-11-08/mushaf/QPC1"
FONT: Final = "data/gelen/digitalkhatt-old-madina-font/2026-12-30"
ORTALI: Final = Path(__file__).parent / "veri" / "ortali.json"


def ortalananlar(yol: Path = ORTALI) -> set[tuple[int, int]]:
    """Taramaya gore ortalanan ayet satirlari: (sayfa, satir)."""
    kayitlar = json.loads(yol.read_text(encoding="utf-8"))
    return {(k["sayfa"], k["satir"]) for k in kayitlar if k["ortali"]}
