"""Kapi 3 (A19): hadis koleksiyon tablosu, bab baglanma esigi ve `qa hadis-bab` raporu.

Metinler SENTETIK yer tutucudur; raporlar metin icermez.
"""

import json
import shutil
from fractions import Fraction
from pathlib import Path

import pytest
from hadis_kutub_yardimci import (
    ab_json,
    bab_basligi,
    cumle,
    fawaz_json,
    kitap_basligi,
    kutub_koku_kur,
    openiti_md,
)
from typer.testing import CliRunner

from mutalaa_pipeline import cli, hadis_koleksiyonlari
from mutalaa_pipeline.anchor.hadith import KOLEKSIYONLAR
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku
from mutalaa_pipeline.hadis_koleksiyonlari import (
    KITAP_BAB,
    KITAP_HADIS_NO,
    SURE_NO,
    tablo_oku,
)
from mutalaa_pipeline.ingest import hadis_bab
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest.hadis_bab import (
    COZULUR,
    ESIK,
    GEREKMEZ,
    KITAP_DUZEYI,
    KonumSatiri,
    karar,
    koleksiyon_raporu,
    konum_satirlari,
    raporlar,
)

runner = CliRunner()
SLUG = kayitlar.HADIS_AHMEDBASET


# --- yorum tablosu ----------------------------------------------------------------------------


def test_gercek_tablo_alti_koleksiyonu_kaynakli_yorumlar() -> None:
    t = tablo_oku()
    assert {k.slug for k in t.koleksiyonlar} == set(KOLEKSIYONLAR) - {"tecrid"}
    for slug in ("buhari", "ebu-davud", "tirmizi", "nesai", "ibn-mace"):
        assert t.yorum(slug) == KITAP_BAB
    assert t.yorum("muslim") == KITAP_HADIS_NO
    assert t.yorum("muslim", "Tefsîr") == SURE_NO  # ozel bolum koleksiyon yorumunu gecer
    assert t.yorum("tecrid") is None
    for k in t.koleksiyonlar:
        assert k.kaynak and all(a in t.kaynaklar for a in k.kaynak)
    # dogrulanmamis kaynak acikca isaretlidir; dogrulanmis olanin adresi vardir
    assert t.kaynaklar["concordance"].dogrulandi is False
    assert all(s.url for s in t.kaynaklar.values() if s.dogrulandi)


def _kopya(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, degistir: object = None) -> Path:
    monkeypatch.setattr(hadis_koleksiyonlari, "DEPO_KOKU", tmp_path)
    veri = json.loads(hadis_koleksiyonlari.TABLO_YOLU.read_bytes())
    if callable(degistir):
        degistir(veri)
    yol = tmp_path / "t.json"
    yol.write_text(json.dumps(veri, ensure_ascii=False), encoding="utf-8")
    return yol


def test_tablo_bozuklari_reddedilir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def yorum_bozuk(v: dict[str, list[dict[str, object]]]) -> None:
        v["koleksiyonlar"][0]["yorum"] = "bab_no"

    def bilinmeyen_slug(v: dict[str, list[dict[str, object]]]) -> None:
        v["koleksiyonlar"][0]["slug"] = "musned"

    def kaynak_yok(v: dict[str, list[dict[str, object]]]) -> None:
        v["koleksiyonlar"][0]["kaynak"] = ["yok"]

    def ortak_ad(v: dict[str, list[dict[str, object]]]) -> None:
        v["koleksiyonlar"][1]["adlar"] = v["koleksiyonlar"][0]["adlar"]

    def dogrulanmis_adressiz(v: dict[str, dict[str, dict[str, object]]]) -> None:
        v["kaynaklar"]["concordance"]["dogrulandi"] = True

    def fazla_alan(v: dict[str, object]) -> None:
        v["ekstra"] = 1

    for degistir in (yorum_bozuk, bilinmeyen_slug, kaynak_yok, ortak_ad, dogrulanmis_adressiz):
        with pytest.raises(GirdiHatasi):
            tablo_oku(_kopya(tmp_path, monkeypatch, degistir))
    with pytest.raises(GirdiHatasi):
        tablo_oku(_kopya(tmp_path, monkeypatch, fazla_alan))
    assert tablo_oku(_kopya(tmp_path, monkeypatch)).koleksiyonlar  # degismemis kopya gecerli
    with pytest.raises(ValueError):  # depo kokunun disi
        tablo_oku(tmp_path.parent / "baska.json")


# --- esik ve olcum ----------------------------------------------------------------------------


def _satirlar(koleksiyon: str, bagli: int, bagsiz: int) -> list[KonumSatiri]:
    sonuc = [KonumSatiri(koleksiyon, n, 1, 1 + n // 5) for n in range(1, bagli + 1)]
    sonuc += [KonumSatiri(koleksiyon, n, 1, None) for n in range(bagli + 1, bagli + bagsiz + 1)]
    return sonuc


def test_esik_yuzde_98_ve_sinirda_cozulur() -> None:
    assert Fraction(98, 100) == ESIK
    assert karar(Fraction(98, 100), KITAP_BAB) == COZULUR
    assert karar(Fraction(9799, 10000), KITAP_BAB) == KITAP_DUZEYI
    assert karar(Fraction(1), KITAP_HADIS_NO) == GEREKMEZ  # Muslim: bab atfi yok


def test_rapor_sayilari_dusuk_bolum_ve_bagsiz_araliklar() -> None:
    t = tablo_oku()
    ss = _satirlar("nesai", 98, 2)  # tam %98
    r = koleksiyon_raporu("nesai", ss, t, {"metin": 98})
    assert r["bab_atfi"] == COZULUR and r["esik_gecti"] is True
    assert r["bab_yok"] == 2 and r["bab_yok_capalar"] == ["h:nesai:99-100"]
    assert r["bab_katman"] == {"metin": 98} and r["kitapsiz_kayit"] == 0
    assert r["dusuk_bolumler"] == []  # %98 tam esikte bolum dusuk sayilmaz
    alti = koleksiyon_raporu("nesai", _satirlar("nesai", 97, 3), t)
    assert alti["bab_atfi"] == KITAP_DUZEYI and alti["esik_gecti"] is False
    assert len(alti["dusuk_bolumler"]) == 1  # type: ignore[arg-type]
    muslim = koleksiyon_raporu("muslim", _satirlar("muslim", 50, 50), t)
    assert muslim["bab_atfi"] == GEREKMEZ and muslim["bab_orani"] == 0.5


def test_bab_no_geri_adimi_ve_kitapsiz_kayit_sayilir() -> None:
    t = tablo_oku()
    ss = [
        KonumSatiri("buhari", 1, 1, 1),
        KonumSatiri("buhari", 2, 1, 3),
        KonumSatiri("buhari", 3, 1, 2),  # geri adim
        KonumSatiri("buhari", 4, 2, 1),  # baska kitap: sayilmaz
        KonumSatiri("buhari", 5, None, None),
    ]
    r = koleksiyon_raporu("buhari", ss, t)
    assert r["bab_no_geri_adim"] == 1 and r["kitapsiz_kayit"] == 1
    assert r["kitap_bolumu"] == 2 and r["farkli_bab"] == 4


def test_raporlar_koleksiyon_basina_ve_bos_girdi_reddedilir() -> None:
    t = tablo_oku()
    sonuc = raporlar(_satirlar("buhari", 3, 0) + _satirlar("muslim", 2, 1), t)
    assert list(sonuc) == ["buhari", "muslim"]  # tablo sirasi
    with pytest.raises(GirdiHatasi):
        koleksiyon_raporu("buhari", [], t)
    with pytest.raises(GirdiHatasi):
        koleksiyon_raporu("tecrid", _satirlar("tecrid", 1, 0), t)


def test_konum_satiri_hatalari() -> None:
    iyi = {"anchor": "h:buhari:3", "book_no": 1, "bab_no": None, "ord": 3}
    assert konum_satirlari([iyi]) == [KonumSatiri("buhari", 3, 1, None)]
    for kotu in (
        {**iyi, "anchor": "q:2:255"},
        {**iyi, "anchor": "h:bilinmeyen:3"},
        {**iyi, "bab_no": "1"},
        {**iyi, "book_no": -1},
        {**iyi, "bab_no": True},
    ):
        with pytest.raises(GirdiHatasi):
            konum_satirlari([kotu])


# --- komut ------------------------------------------------------------------------------------


def _calistir(k: object, *arguman: str) -> object:
    return runner.invoke(
        cli.app,
        [*arguman, "--config", str(k.config), "--kok", str(depo_koku())],  # type: ignore[attr-defined]
    )


def test_komut_rapor_yazar_metin_icermez_ve_dry_run_yazmaz(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Buhari: 5 hadisin 4'u baba bagli (son hadis fawaz ve OpenITI'de yok: ek numara, bab bos)
    metinler = [cumle(n) for n in (1, 2, 3, 4, 5)]
    fw = fawaz_json([(str(n), m) for n, m in enumerate(metinler[:4], start=1)])
    oi = openiti_md(
        "bukhari",
        [
            (
                kitap_basligi(0),
                [(bab_basligi(0), [(n, m) for n, m in enumerate(metinler[:4], start=1)])],
            )
        ],
    )
    ab = ab_json(metinler, basliklar={1: kitap_basligi(0)})
    k = kutub_koku_kur(tmp_path, monkeypatch, kitaplar={0: (ab, fw, oi)})
    for slug in (*kayitlar.KAYNAKLAR[SLUG].yardimcilar, SLUG):
        assert _calistir(k, "ingest", "hadis", "--source", slug).exit_code == 0  # type: ignore[attr-defined]
    for adim in (("normalize",), ("anchor", "--kilit-olustur")):
        assert _calistir(k, *adim, "--source", SLUG).exit_code == 0  # type: ignore[attr-defined]
    rapor_klasoru = k.veri_kok / "reports"
    kuru = _calistir(k, "qa", "hadis-bab", "--dry-run")
    assert kuru.exit_code == 0 and "dry-run" in kuru.output  # type: ignore[attr-defined]
    assert not list(rapor_klasoru.glob("a19-bab-*.json"))
    sonuc = _calistir(k, "qa", "hadis-bab")
    assert sonuc.exit_code == 0, sonuc.output  # type: ignore[attr-defined]
    dosyalar = sorted(p.name for p in rapor_klasoru.glob("a19-bab-*.json"))
    assert dosyalar == sorted(
        f"a19-bab-{ad}.json"
        for ad in ("buhari", "muslim", "ebu-davud", "tirmizi", "nesai", "ibn-mace")
    )
    r = json.loads((rapor_klasoru / "a19-bab-buhari.json").read_bytes())
    assert r["kayit"] == 5 and r["bab_bagli"] == 4 and r["bab_yok_capalar"] == ["h:buhari:5"]
    assert r["bab_atfi"] == KITAP_DUZEYI  # %80 < %98
    # tam bagli kitap: esik gecer
    assert json.loads((rapor_klasoru / "a19-bab-nesai.json").read_bytes())["bab_atfi"] == COZULUR
    # rapor metin icermez: sentetik hadis ve kitap/bab basliklari yazilmamistir
    ham = b"".join(p.read_bytes() for p in rapor_klasoru.glob("a19-bab-*.json")).decode("utf-8")
    assert all(m not in ham for m in metinler)
    assert kitap_basligi(0) not in ham and bab_basligi(0) not in ham
    assert "\r" not in ham and ham.endswith("\n")


def test_komut_anchor_calismasi_yoksa_cikis_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    shutil.rmtree(k.veri_kok / "staged", ignore_errors=True)
    assert _calistir(k, "qa", "hadis-bab").exit_code == 2  # type: ignore[attr-defined]
    assert hadis_bab.RAPOR_ADI.format(koleksiyon="x") == "a19-bab-x.json"
