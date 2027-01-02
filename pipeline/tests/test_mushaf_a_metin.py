"""Mushaf A metin okuma (K-59): `core`daki dilimler, sentetik bir veritabaniyla."""

import sqlite3
from pathlib import Path

import pytest

from mutalaa_pipeline.mushaf_a.metin import MetinHatasi, metni_oku

BESMELE = "Deneme bir"
METIN = "Deneme bir ab cd \u06da ef \u06e9"
KELIMELER = [("q:2:1:1", 11, 13), ("q:2:1:2", 14, 16), ("q:2:1:3", 19, 21)]


def _core(klasor: Path, metin: str) -> Path:
    yol = klasor / "core.db"
    db = sqlite3.connect(yol)
    db.execute("CREATE TABLE unit (anchor TEXT, text TEXT)")
    db.execute(
        "CREATE TABLE quran_word"
        " (ayah_index INTEGER, word INTEGER, anchor TEXT, char_start INTEGER, char_end INTEGER)"
    )
    db.execute("INSERT INTO unit VALUES ('q:2:1', ?)", (metin,))
    satirlar = [(8, i, *k) for i, k in enumerate(KELIMELER, start=1)]
    db.executemany("INSERT INTO quran_word VALUES (?, ?, ?, ?, ?)", satirlar)
    db.commit()
    db.close()
    return yol


def test_kelime_isaretleriyle_besmele_ayri(tmp_path: Path) -> None:
    metin = metni_oku(_core(tmp_path, METIN))
    assert [k.metin for k in metin.kelimeler.values()] == ["ab", "cd \u06da", "ef \u06e9"]
    assert metin.kelimeler["q:2:1:2"].cizim == "cd\u06da"
    assert metin.besmeleler == {"q:2:1": BESMELE}
    assert metin.son_kelime == {"q:2:1": "q:2:1:3"}


@pytest.mark.parametrize(
    ("metin", "neden"),
    [
        (METIN.replace("bir ab", "bir-ab"), "besmeleden sonra"),
        (METIN.replace("ab cd", "ab-cd"), "kelimeler arasi"),
        (METIN.replace("\u06da", "x"), "isaret disinda"),
        (METIN.replace("\u06e9", "x"), "isaret disinda"),
    ],
)
def test_beklenmeyen_karakter_durdurur(tmp_path: Path, metin: str, neden: str) -> None:
    with pytest.raises(MetinHatasi, match=neden):
        metni_oku(_core(tmp_path, metin))


def test_core_yoksa_adiyla_bildirilir(tmp_path: Path) -> None:
    with pytest.raises(MetinHatasi, match="core yok"):
        metni_oku(tmp_path / "core.db")
