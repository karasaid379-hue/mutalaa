"""Telefonun karsilastirdigi genislikler guncel mi (A26.1 madde 5)?"""

import json

import pytest

from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.mushaf_a.olcum_verisi import HEDEF, uret
from mutalaa_pipeline.mushaf_a.sekil import FONT_SHA256, PROFIL
from mutalaa_pipeline.mushaf_a.yollar import CORE, DUZEN


def test_dosya_bu_yazi_tipi_ve_harfbuzz_ile_uretildi() -> None:
    """HarfBuzz yukseltilirse dosya yeniden uretilir ve kapi yeniden calistirilir."""
    veri = json.loads((depo_koku() / HEDEF).read_text(encoding="utf-8"))
    assert (veri["font"], veri["harfbuzz"]) == (FONT_SHA256, PROFIL["harfbuzz"])


def test_dosya_yeniden_uretilenle_ayni() -> None:
    kok = depo_koku()
    if not (kok / DUZEN).is_dir() or not (kok / CORE).is_file():
        pytest.skip("duzen ya da core yok (git disi)")
    assert (kok / HEDEF).read_text(encoding="utf-8") == uret(kok)
