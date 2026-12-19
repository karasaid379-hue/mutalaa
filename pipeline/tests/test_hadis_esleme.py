"""A19.8: Tecrid -> Buhari esleme (`enrich hadith-map`); guven, belirsizlik, cakisma, cikti.

Butun metinler SENTETIK yer tutucudur (`cumle`); hadis metni degildir.
"""

import json
from collections.abc import Sequence
from pathlib import Path

import pytest
from hadis_kutub_yardimci import cumle
from typer.testing import CliRunner

from mutalaa_pipeline import cli, lineage
from mutalaa_pipeline.enrich import hadith_map
from mutalaa_pipeline.enrich.hadith_map import (
    BuhariHadis,
    BuhariKitabi,
    TecridHadis,
    esle,
    guven_hesapla,
    olcum_raporu,
    xref_satiri,
)
from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.staged import satir_baytlari

runner = CliRunner()


def sozcukler(tohum: int, uzunluk: int = 20) -> tuple[str, ...]:
    return tuple(cumle(tohum, uzunluk).split())


def kitap(tohumlar: Sequence[int], numaralar: dict[int, list[int]] | None = None) -> BuhariKitabi:
    """`tohumlar[i]` tohumlu metin, `h:buhari:{i+1}`; numara tablosu `{no: [hadis n]}`."""
    hadisler = [
        BuhariHadis(f"h:buhari:{i}", sozcukler(t), f"{i:016d}") for i, t in enumerate(tohumlar, 1)
    ]
    tablo = numaralar if numaralar is not None else {i: [i] for i in range(1, len(tohumlar) + 1)}
    return BuhariKitabi(hadisler, {no: [f"h:buhari:{n}" for n in ns] for no, ns in tablo.items()})


def tecrid(
    n: int,
    kelimeler: tuple[str, ...],
    *,
    diyanet: tuple[int, ...] = (),
    shamela: tuple[int, ...] = (),
) -> TecridHadis:
    return TecridHadis(n, kelimeler, diyanet, shamela, f"{n:016d}")


TOHUMLAR = [11, 12, 13, 14, 15]


def test_guven_kurali_uc_iki_tek_ve_yalniz_hizalama() -> None:
    assert guven_hesapla(3, True, 1000) == 1000
    assert guven_hesapla(3, True, 600) >= 950
    assert guven_hesapla(2, True, 700) == 800
    assert guven_hesapla(2, False, 0) == 800
    assert guven_hesapla(1, True, 1000) == 700  # yalniz hizalama en cok 0,7
    assert guven_hesapla(1, True, 600) == 420
    assert guven_hesapla(1, False, 0) == 500  # tek gosterge, hizalama dogrulamiyor


def test_uc_sinyal_muhtasar_metin_950_ustu() -> None:
    k = kitap(TOHUMLAR)
    ozet = sozcukler(13)[:14]  # Tecrid, 3. Buhari hadisinin muhtasari
    s = esle([tecrid(1, ozet, diyanet=(3,), shamela=(3,))], k)
    assert len(s.adaylar) == 1
    a = s.adaylar[0]
    assert k.hadisler[a.hedef].anchor == "h:buhari:3"
    assert set(a.sinyaller) == {"gosterge", "diyanet", "hizalama"}
    assert a.guven >= 950 and a.kapsama == 1000
    assert not (a.belirsiz or a.cakisma or a.sira_sapmasi)


def test_iki_sinyal_800_ve_yalniz_hizalama_700_tavani() -> None:
    k = kitap(TOHUMLAR)
    ozet = sozcukler(12)[:14]
    gosterge_hizalama = esle([tecrid(1, ozet, shamela=(2,))], k).adaylar
    assert [a.guven for a in gosterge_hizalama] == [800]
    diyanet_hizalama = esle([tecrid(1, ozet, diyanet=(2,))], k).adaylar
    assert [a.guven for a in diyanet_hizalama] == [800]
    yalniz = esle([tecrid(1, ozet)], k).adaylar
    assert len(yalniz) == 1 and yalniz[0].sinyaller == ("hizalama",)
    assert 0 < yalniz[0].guven <= 700
    iki_gosterge = esle([tecrid(1, sozcukler(99, 14), shamela=(2,), diyanet=(2,))], k).adaylar
    assert [(a.guven, a.sinyaller) for a in iki_gosterge] == [(800, ("gosterge", "diyanet"))]


def test_tek_gosterge_hizalama_dogrulamazsa_500() -> None:
    k = kitap(TOHUMLAR)
    s = esle([tecrid(1, sozcukler(99, 14), shamela=(4,))], k)
    assert [(a.guven, a.sinyaller, a.cakisma) for a in s.adaylar] == [(500, ("gosterge",), False)]


def test_cakisma_gostergeli_aday_once_hizalama_adayi_kirpilir() -> None:
    k = kitap(TOHUMLAR)
    ozet = sozcukler(12)[:14]  # metin 2. hadise ait, Shamela 4'u gosteriyor
    s = esle([tecrid(1, ozet, shamela=(4,))], k)
    ilk, ikinci = s.adaylar
    assert k.hadisler[ilk.hedef].anchor == "h:buhari:4" and ilk.sinyaller == ("gosterge",)
    assert k.hadisler[ikinci.hedef].anchor == "h:buhari:2" and ikinci.sinyaller == ("hizalama",)
    assert ilk.cakisma and ikinci.cakisma
    assert ilk.guven - ikinci.guven >= hadith_map.BELIRSIZ_FARK  # hizalama adayi kirpilir
    assert not (ilk.belirsiz or ikinci.belirsiz)
    assert ilk.cakisma_hedef == ikinci.hedef and ikinci.cakisma_hedef == ilk.hedef


def test_belirsizlik_esit_iki_hizalama_adayi_ikisi_de_belirsiz() -> None:
    k = kitap([11, 12, 12, 14])  # 2. ve 3. hadis ayni metin
    s = esle([tecrid(1, sozcukler(12)[:14])], k)
    assert len(s.adaylar) == 2
    assert all(a.belirsiz and a.sinyaller == ("hizalama",) for a in s.adaylar)
    assert {k.hadisler[a.hedef].anchor for a in s.adaylar} == {"h:buhari:2", "h:buhari:3"}


def test_cogul_numara_es_hedeftir_belirsiz_degildir() -> None:
    k = kitap(TOHUMLAR)
    s = esle([tecrid(1, sozcukler(99, 14), shamela=(2, 3), diyanet=(2, 3))], k)
    assert sorted(k.hadisler[a.hedef].anchor for a in s.adaylar) == ["h:buhari:2", "h:buhari:3"]
    assert all(a.guven == 800 and not a.belirsiz and a.es_hedef == 2 for a in s.adaylar)


def test_eslesmeyen_hadis_listelenir() -> None:
    s = esle([tecrid(7, sozcukler(99, 14))], kitap(TOHUMLAR))
    assert s.adaylar == [] and s.eslesmeyen == [7]


def test_sira_sapmasi_yalniz_isaretler_guveni_degistirmez() -> None:
    hadisler = [(1, 21), (900, 22), (3, 23)]
    k = BuhariKitabi(
        [BuhariHadis(f"h:buhari:{n}", sozcukler(t), "") for n, t in hadisler],
        {n: [f"h:buhari:{n}"] for n, _ in hadisler},
    )
    t = [
        tecrid(1, sozcukler(21)[:14], shamela=(1,), diyanet=(1,)),
        tecrid(2, sozcukler(22)[:14], shamela=(900,), diyanet=(900,)),
        tecrid(3, sozcukler(23)[:14], shamela=(3,), diyanet=(3,)),
    ]
    s = esle(t, k)
    assert {a.tecrid_n: a.sira_sapmasi for a in s.adaylar} == {1: False, 2: True, 3: False}
    assert all(a.guven >= 950 for a in s.adaylar)


def test_xref_satiri_ve_olcum_raporu_metin_tasimaz() -> None:
    k = kitap(TOHUMLAR)
    t = [
        tecrid(1, sozcukler(13)[:14], diyanet=(3,), shamela=(3,)),
        tecrid(2, sozcukler(12)[:14], shamela=(4,)),
        tecrid(3, sozcukler(99, 14)),
    ]
    s = esle(t, k)
    harita = {x.n: x for x in t}
    satir = xref_satiri(s.adaylar[0], k, harita, "surum-1")
    assert satir["src_anchor"] == "h:tecrid:1" and satir["dst_anchor"] == "h:buhari:3"
    assert satir["origin"] == "hat" and satir["status"] == "aday" and satir["type"] == "atif"
    assert satir["src_span"] is None and satir["dst_span"] is None
    ev = satir["evidence"]
    assert isinstance(ev, dict)
    assert ev["iliski"] == "muhtasar-asli" and ev["yontem"] == "gosterge+diyanet+hizalama"
    assert ev["guven_binde"] == satir["confidence_binde"] and ev["belirsiz"] is False
    assert ev["src_hash"] == "0000000000000001" and ev["dst_hash"] == "0000000000000003"
    json.dumps(satir)  # float yok: staged satir baytlari kati
    satir_baytlari(satir)
    rapor = olcum_raporu(t, k, s)
    assert rapor["tecrid_hadis"] == 3 and rapor["eslesmeyen"] == {
        "sayi": 1,
        "capalar": ["h:tecrid:3"],
    }
    assert rapor["cakisma"] == {"sayi": 1, "capalar": ["h:tecrid:2"]}
    ham = json.dumps(rapor)
    assert not any(kelime in ham for h in t for kelime in h.kelimeler[:3])


# --- komut -------------------------------------------------------------------------------

ANCHOR_RUN = "01a28000-0000-7000-8000-00000000000{}"


def _calisma(
    veri: Path, kaynak: str, adim: str, sira: int, dosyalar: dict[str, list[dict[str, object]]]
) -> None:
    """Elle kurulmus manifestli staged calismasi (JSONL dosyalari kanonik)."""
    run = ANCHOR_RUN.format(sira)
    klasor = veri / "staged" / kaynak / run
    klasor.mkdir(parents=True)
    ciktilar = []
    for ad, satirlar in dosyalar.items():
        bayt = b"".join(satir_baytlari(s) for s in satirlar)
        (klasor / ad).write_bytes(bayt)
        ciktilar.append(
            {
                "yol": f"staged/{kaynak}/{run}/{ad}",
                "sha256": lineage.sha256_bayt(bayt),
                "satir": len(satirlar),
            }
        )
    manifest = {"run_id": run, "adim": adim, "girdiler": [], "ciktilar": ciktilar}
    (klasor / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


def girdi_kur(tmp_path: Path) -> Path:
    veri = tmp_path / "data"
    buhari = [(n, 10 + n) for n in range(1, 6)]
    taban_units = [
        {
            "anchor": f"h:buhari:{n}",
            "ar_norm": cumle(t, 20),
            "content_hash": f"{n:064d}",
            "attrs": {},
        }
        for n, t in buhari
    ]
    taban_numara = [
        {
            "anchor": f"h:buhari:{n}",
            "collection": "buhari",
            "iliski": "tam",
            "number": str(n),
            "ord": 0,
            "system": "kaynak-baski",
        }
        for n, _ in buhari
    ]
    taban_konum = [
        {
            "anchor": f"h:buhari:{n}",
            "book_name": f"kitap {1 if n <= 3 else 2}",
            "book_no": 1 if n <= 3 else 2,
            "bab_name": None,
            "bab_no": n,
            "ord": n,
        }
        for n, _ in buhari
    ]
    _calisma(
        veri,
        "hadis-ahmedbaset",
        "anchor",
        1,
        {"units.jsonl": taban_units, "numara.jsonl": taban_numara, "konum.jsonl": taban_konum},
    )
    # Tecrid 1 ve 2: 1. kitaba (Buhari 2 ve 3) ait, ayni baslik; 3: 2. kitaptan (Buhari 4)
    ar_units = []
    for n, t, buhari_no, baslik in (
        (1, 12, 2, "Kitâbü'l-Îmân"),
        (2, 13, 3, "Kitâbü'l-Îmân"),
        (3, 14, 4, "Kitâbü's-Salat"),
    ):
        ar_units.append(
            {
                "anchor": f"h:tecrid:{n}",
                "ar_norm": " ".join(cumle(t, 20).split()[:14]),
                "content_hash": f"{n:064d}",
                "attrs": {"buhari": [buhari_no], "baslik_yolu": [baslik], "cilt": 2},
            }
        )
    ar_numara = [
        {
            "anchor": f"h:tecrid:{n}",
            "collection": "tecrid",
            "iliski": "tam",
            "number": str(100 + n),
            "ord": 0,
            "system": "risale-2009",
        }
        for n in (1, 2, 3)
    ]
    _calisma(veri, "tecrid-ar", "anchor", 2, {"units.jsonl": ar_units, "numara.jsonl": ar_numara})
    tanik = [
        {"no": 100 + n, "ek_no": None, "buhari": [b], "metin": "x"}
        for n, b in ((1, 2), (2, 3), (3, 4))
    ]
    _calisma(veri, "tecrid-shamela", "ingest", 3, {"tanik.jsonl": tanik})
    return veri


def config_yaz(tmp_path: Path, veri: Path) -> Path:
    config = tmp_path / "mutalaa.toml"
    config.write_text(f"[genel]\nveri_kok = {json.dumps(veri.as_posix())}\n", encoding="utf-8")
    return config


def calistir(config: Path, *arguman: str) -> tuple[int, str]:
    sonuc = runner.invoke(cli.app, [*arguman, "--config", str(config), "--kok", str(depo_koku())])
    return sonuc.exit_code, sonuc.output


def test_komut_dry_run_yazmaz_gercek_calisma_aday_yazar(tmp_path: Path) -> None:
    veri = girdi_kur(tmp_path)
    config = config_yaz(tmp_path, veri)
    kod, cikti = calistir(
        config, "enrich", "hadith-map", "--from", "tecrid", "--to", "buhari", "--dry-run"
    )
    assert kod == 0, cikti
    assert not (veri / "staged" / "xref-hadis-esleme").exists()
    assert not (veri / "reports" / "a19-hadis-esleme-olcum.json").exists()

    kod, cikti = calistir(config, "enrich", "hadith-map", "--from", "tecrid", "--to", "buhari")
    assert kod == 0, cikti
    (calisma,) = list((veri / "staged" / "xref-hadis-esleme").iterdir())
    satirlar = [
        json.loads(x) for x in (calisma / "xref_hadith_map.jsonl").read_bytes().splitlines()
    ]
    assert [s["src_anchor"] for s in satirlar] == ["h:tecrid:1", "h:tecrid:2", "h:tecrid:3"]
    assert all(s["status"] == "aday" and s["origin"] == "hat" for s in satirlar)
    assert [s["dst_anchor"] for s in satirlar] == ["h:buhari:2", "h:buhari:3", "h:buhari:4"]
    assert all(s["confidence_binde"] >= 950 for s in satirlar)  # Shamela + Diyanet + hizalama
    rapor = json.loads((veri / "reports" / "a19-hadis-esleme-olcum.json").read_bytes())
    assert rapor["birincil_guven_bandi"]["950+"] == 3 and rapor["eslesmeyen"]["sayi"] == 0
    assert rapor["uyum"]["uc_sinyal_ayni_hadis"] == 3


def test_komut_desteklenmeyen_cift_ve_eksik_girdi_cikis_2(tmp_path: Path) -> None:
    veri = girdi_kur(tmp_path)
    config = config_yaz(tmp_path, veri)
    assert calistir(config, "enrich", "hadith-map", "--from", "buhari", "--to", "tecrid")[0] == 2
    bos = tmp_path / "bos"
    cikis_kodu, _ = calistir(
        config_yaz(tmp_path, bos), "enrich", "hadith-map", "--from", "tecrid", "--to", "buhari"
    )
    assert cikis_kodu == 2


def test_ad_tablosu_tecrid_basliklarindan_oylanir(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from mutalaa_pipeline import hadis_koleksiyonlari as hk

    veri = girdi_kur(tmp_path)
    config = config_yaz(tmp_path, veri)
    assert calistir(config, "enrich", "hadith-map", "--from", "tecrid", "--to", "buhari")[0] == 0
    hedef = tmp_path / "kitap-adlari.json"
    monkeypatch.setattr(hk, "DEPO_KOKU", tmp_path)
    monkeypatch.setattr(hk, "KITAP_ADLARI_YOLU", hedef)
    from mutalaa_pipeline.adimlar import enrich_hadith_refs as adim

    monkeypatch.setattr(adim, "KITAP_ADLARI_YOLU", hedef)
    kod, cikti = calistir(config, "enrich", "hadith-refs", "--ad-tablosu-uret")
    assert kod == 0, cikti
    tablo = json.loads(hedef.read_bytes())["koleksiyonlar"]["buhari"]
    # Tecrid 1 ve 2 ayni baslikla Buhari 1. kitabina (oy 2), Tecrid 3 tek oyla (en az 2 sart)
    assert [(k["kitap_no"], k["tr"]) for k in tablo] == [(1, ["iman"]), (2, [])]
    assert all(k["ar"].startswith("kitap") for k in tablo)
    assert hk.kitap_adlari_oku(hedef)["buhari"][0].tr == ("iman",)
