"""A19.8: hadis xref QA kapilari (`qa run --source xref-hadis-esleme|xref-hadis-atif`).

Butun veriler SENTETIKTIR (capa ve sayilar); hadis metni yoktur. Veritabani gerekmez.
"""

import copy
import json
from pathlib import Path

import pytest
from test_hadis_atif import hedef_kur, tablo_yaz
from test_hadis_esleme import calistir, config_yaz, girdi_kur

from mutalaa_pipeline.qa import kaynak_kapilari
from mutalaa_pipeline.qa.checks.xref_hadis import (
    ATIF,
    ESLEME,
    KAPI_ISLEVLERI,
    HadisXrefGirdisi,
)
from mutalaa_pipeline.sources.kayit import Kaynak
from mutalaa_pipeline.staged import Satir

SURUM = "xref-hadis-esleme@test"


def _kayitlar() -> dict[str, Kaynak]:
    return {
        slug: Kaynak(slug=slug, tur="hadis", baslik="Deneme", atif_metni="Deneme atif")  # type: ignore[arg-type]
        for slug in ("tecrid-ar", "hadis-ahmedbaset")
    }


def esleme_satiri(**ek: object) -> dict[str, object]:
    temel: dict[str, object] = {
        "src_anchor": "h:tecrid:1",
        "src_span": None,
        "dst_anchor": "h:buhari:2",
        "dst_span": None,
        "type": "atif",
        "score_binde": 900,
        "confidence_binde": 950,
        "evidence": {
            "iliski": "muhtasar-asli",
            "kapsama": 900,
            "yontem": "gosterge+diyanet+hizalama",
            "guven_binde": 950,
            "belirsiz": False,
            "cakisma": False,
            "sira_sapmasi": False,
            "hedef_sayisi": 1,
            "source_id": "hadis-ahmedbaset",
            "src_hash": "0000000000000001",
            "dst_hash": "0000000000000002",
        },
        "origin": "hat",
        "status": "aday",
        "data_version": SURUM,
    }
    temel.update(ek)
    return temel


def atif_satiri(**ek: object) -> dict[str, object]:
    temel: dict[str, object] = {
        "src_anchor": "meal:elmalili:2:1",
        "src_span": [10, 30],
        "dst_anchor": "h:buhari:2",
        "dst_span": None,
        "type": "atif",
        "score_binde": 850,
        "confidence_binde": 850,
        "evidence": {
            "bicim": "kitap_sayi",
            "cozum": "bab",
            "unresolved": False,
            "yontem": "hadis-atif-gramer",
            "source_id": "hadis-ahmedbaset",
            "src_hash": "0000000000000001",
            "dst_hash": "0000000000000002",
            "koleksiyon": "buhari",
            "kitap_no": 1,
            "bab_no": 2,
            "hedef_sayisi": 1,
        },
        "origin": "hat",
        "status": "aday",
        "data_version": SURUM,
    }
    temel.update(ek)
    return temel


def girdi(kaynak: str, *satirlar: dict[str, object]) -> HadisXrefGirdisi:
    return HadisXrefGirdisi(
        kaynak=kaynak,
        kayitlar=_kayitlar(),
        satirlar=[Satir("deneme", i, s) for i, s in enumerate(satirlar, start=1)],
        manifest_satir=len(satirlar),
        data_version=SURUM,
    )


def sonuclar(g: HadisXrefGirdisi) -> dict[str, bool]:
    return {kapi: islev(g).gecti for kapi, islev in KAPI_ISLEVLERI.items()}


def test_gecerli_satirlar_uc_kapiyi_gecer() -> None:
    assert sonuclar(girdi(ESLEME, esleme_satiri())) == {"G-KAY": True, "G-BUT": True, "G-CAP": True}
    assert sonuclar(girdi(ATIF, atif_satiri())) == {"G-KAY": True, "G-BUT": True, "G-CAP": True}


def test_kapi_listesi_g_nor_yok() -> None:
    assert kaynak_kapilari(ESLEME) == ("G-KAY", "G-BUT", "G-CAP")
    assert kaynak_kapilari(ATIF) == ("G-KAY", "G-BUT", "G-CAP")


def kotu(taban: dict[str, object], **degisen: object) -> dict[str, object]:
    s = copy.deepcopy(taban)
    s.update(degisen)
    return s


def kanitli(taban: dict[str, object], **degisen: object) -> dict[str, object]:
    s = copy.deepcopy(taban)
    kanit = s["evidence"]
    assert isinstance(kanit, dict)
    kanit.update(degisen)
    return s


@pytest.mark.parametrize(
    ("satir", "kapi"),
    [
        (kotu(esleme_satiri(), status="onayli"), "G-BUT"),  # aday disinda satir yok
        (kotu(esleme_satiri(), origin="editor"), "G-BUT"),
        (kotu(esleme_satiri(), type="iktibas"), "G-BUT"),
        (kotu(esleme_satiri(), confidence_binde=1001), "G-BUT"),
        (kotu(esleme_satiri(), confidence_binde=0.95), "G-BUT"),  # ondalik yasak
        (kotu(esleme_satiri(), confidence_binde=True), "G-BUT"),
        (kotu(esleme_satiri(), data_version="baska"), "G-BUT"),
        (kotu(esleme_satiri(), ekstra=1), "G-BUT"),
        (kanitli(esleme_satiri(), iliski="baska"), "G-BUT"),
        (kanitli(esleme_satiri(), guven_binde=900), "G-BUT"),  # confidence_binde ile ayni degil
        (kanitli(esleme_satiri(), kapsama=500), "G-BUT"),  # score_binde ile ayni degil
        (kanitli(esleme_satiri(), src_hash="xyz"), "G-BUT"),
        (kanitli(esleme_satiri(), cakisma=True), "G-BUT"),  # cakisma_hedef yok
        (kanitli(esleme_satiri(), kapsama=0.5), "G-BUT"),
        (kanitli(esleme_satiri(), source_id="tecrid-ar"), "G-KAY"),
        (kotu(esleme_satiri(), src_anchor="h:buhari:1"), "G-CAP"),
        (kotu(esleme_satiri(), dst_anchor="h:tecrid:3"), "G-CAP"),
        (kotu(esleme_satiri(), dst_anchor="h:buhari:2@0-5"), "G-CAP"),
        (kotu(esleme_satiri(), src_span=[0, 5]), "G-CAP"),
        (kotu(esleme_satiri(), dst_span=[0, 5]), "G-CAP"),
        (kotu(esleme_satiri(), src_anchor="H:tecrid:1"), "G-CAP"),
    ],
)
def test_bozuk_esleme_satiri_ilgili_kapida_kalir(satir: dict[str, object], kapi: str) -> None:
    durum = sonuclar(girdi(ESLEME, satir))
    assert durum[kapi] is False, durum


@pytest.mark.parametrize(
    ("satir", "kapi"),
    [
        (kanitli(atif_satiri(), cozum="kitap"), "G-BUT"),  # unresolved cozumle uyusmuyor
        (kanitli(atif_satiri(), cozum="kitap", unresolved=False), "G-BUT"),
        (kanitli(atif_satiri(), bicim="serbest"), "G-BUT"),
        (kanitli(atif_satiri(), cozum="belirsiz"), "G-BUT"),
        (kanitli(atif_satiri(), unresolved="hayir"), "G-BUT"),
        (kanitli(atif_satiri(), serbest_alan=1), "G-BUT"),
        (kanitli(atif_satiri(), ayrinti={"a": 1}), "G-BUT"),
        (kanitli(atif_satiri(), dst_hash="0"), "G-BUT"),
        (kanitli(atif_satiri(), source_id="baska-kaynak"), "G-KAY"),
        (kotu(atif_satiri(), src_span=None), "G-CAP"),
        (kotu(atif_satiri(), src_span=[5, 5]), "G-CAP"),
        (kotu(atif_satiri(), src_span=[-1, 5]), "G-CAP"),
        (kotu(atif_satiri(), src_anchor="h:tecrid:1"), "G-CAP"),  # metin birimi olmali
        (kotu(atif_satiri(), dst_anchor="q:2:255"), "G-CAP"),  # hadis capasi olmali
        (kotu(atif_satiri(), dst_anchor="h:bilinmez:1"), "G-CAP"),
        (kotu(atif_satiri(), dst_span=[0, 3]), "G-CAP"),
    ],
)
def test_bozuk_atif_satiri_ilgili_kapida_kalir(satir: dict[str, object], kapi: str) -> None:
    durum = sonuclar(girdi(ATIF, satir))
    assert durum[kapi] is False, durum


def test_kitap_ve_cilt_cozumu_unresolved_ister() -> None:
    kitap = kanitli(atif_satiri(), cozum="kitap", unresolved=True)
    cilt = kanitli(atif_satiri(), cozum="cilt", unresolved=True, bicim="tecrid_cilt_sayfa")
    assert all(sonuclar(girdi(ATIF, s)).values() for s in (kitap, cilt))


def test_bos_dosya_yinelenen_anahtar_ve_manifest_sayisi() -> None:
    assert sonuclar(girdi(ESLEME))["G-BUT"] is False  # bos
    ayni = esleme_satiri()
    assert sonuclar(girdi(ESLEME, ayni, copy.deepcopy(ayni)))["G-CAP"] is False
    g = girdi(ESLEME, esleme_satiri())
    g.manifest_satir = 2
    assert KAPI_ISLEVLERI["G-BUT"](g).gecti is False


def test_kayit_eksikse_g_kay_kalir() -> None:
    g = girdi(ATIF, atif_satiri())
    g.kayitlar = {"hadis-ahmedbaset": g.kayitlar["hadis-ahmedbaset"]}
    assert KAPI_ISLEVLERI["G-KAY"](g).gecti is False


def test_bulgular_metin_tasimaz() -> None:
    g = girdi(ESLEME, kotu(esleme_satiri(), src_anchor="H:Deneme paragrafi"))
    bulgu = " ".join(KAPI_ISLEVLERI["G-CAP"](g).bulgular)
    assert "Deneme" not in bulgu


# --- komut: qa run ------------------------------------------------------------------------


def _rapor(veri: Path, kaynak: str) -> dict[str, object]:
    kayitlar = []
    for yol in sorted((veri / "reports").glob("*.json")):
        d = json.loads(yol.read_text(encoding="utf-8"))
        if d.get("komut") == "qa run" and d.get("kaynak") == kaynak:
            kayitlar.append(d)
    assert kayitlar
    return kayitlar[-1]


def test_qa_run_esleme_uc_kapi_gecer_ve_rapor_alanlari(tmp_path: Path) -> None:
    veri = girdi_kur(tmp_path)
    config = config_yaz(tmp_path, veri)
    assert calistir(config, "enrich", "hadith-map", "--from", "tecrid", "--to", "buhari")[0] == 0
    kod, cikti = calistir(config, "qa", "run", "--source", ESLEME)
    assert kod == 0, cikti
    rapor = _rapor(veri, ESLEME)
    assert rapor["kapilar"] == {"G-KAY": "gecti", "G-BUT": "gecti", "G-CAP": "gecti"}
    (calisma,) = list((veri / "staged" / ESLEME).iterdir())
    assert rapor["anchor_run_id"] == calisma.name
    assert "units_sha256" in rapor
    assert calistir(config, "qa", "run", "--source", ESLEME, "--gate", "G-NOR")[0] == 2
    assert calistir(config, "qa", "run", "--source", ESLEME, "--gate", "G-CAP")[0] == 0


def test_qa_run_atif_gecer_ve_enrich_yoksa_cikis_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    veri = girdi_kur(tmp_path)
    hedef_kur(veri, ["Deneme paragrafi 1 (Buhârî, Îman 2) deneme sonu."])
    tablo_yaz(tmp_path, monkeypatch)
    config = config_yaz(tmp_path, veri)
    assert calistir(config, "qa", "run", "--source", ATIF)[0] == 2  # once enrich hadith-refs
    kod, cikti = calistir(config, "enrich", "hadith-refs", "--target", "elmalili-meal")
    assert kod == 0, cikti
    kod, cikti = calistir(config, "qa", "run", "--source", ATIF)
    assert kod == 0, cikti
    assert _rapor(veri, ATIF)["kapilar"] == {"G-KAY": "gecti", "G-BUT": "gecti", "G-CAP": "gecti"}


def test_qa_run_bozulmus_dosya_cikis_2(tmp_path: Path) -> None:
    veri = girdi_kur(tmp_path)
    config = config_yaz(tmp_path, veri)
    assert calistir(config, "enrich", "hadith-map", "--from", "tecrid", "--to", "buhari")[0] == 0
    (calisma,) = list((veri / "staged" / ESLEME).iterdir())
    dosya = calisma / "xref_hadith_map.jsonl"
    dosya.write_bytes(dosya.read_bytes() + b"\n")
    assert calistir(config, "qa", "run", "--source", ESLEME)[0] == 2  # ozet manifestle tutmuyor
