# ruff: noqa: RUF001
"""Hadis hatti (A19): cikarici, capa, esleme, kilit ve komut zinciri (SENTETIK veri)."""

import io
import json
import zipfile
from pathlib import Path

import pytest
from hadis_yardimci import (
    ARAPCA,
    AYRIK_HEMZE,
    HadisKoku,
    dis_zip,
    hadis_blogu,
    hadis_koku_kur,
    htm_zip,
    kod,
    p,
    varsayilan_govde,
)
from typer.testing import CliRunner, Result

from mutalaa_pipeline import cli
from mutalaa_pipeline.adimlar.hadis import kilit_karsilastir, zayif_nedenleri
from mutalaa_pipeline.anchor import AnchorError
from mutalaa_pipeline.anchor.hadith import h_capa, h_coz, ht_capa, ht_coz
from mutalaa_pipeline.config import tecrid_sinirlari
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku
from mutalaa_pipeline.ingest import tecrid_epub, tecrid_shamela
from mutalaa_pipeline.ingest.hadis_esleme import TanikGirdisi, esle, iliskilendir
from mutalaa_pipeline.qa.checks.hadis import dipnot_kalintisi_var

SLUGLAR = ("tecrid-ar", "tecrid-naim", "tecrid-miras")
runner = CliRunner()


def cikar(govde: str | None = None) -> tecrid_epub.EpubCikarimi:
    return tecrid_epub.cikar(dis_zip(govde))


# --- cikarici --------------------------------------------------------------------------------


def test_yinelenen_blok_dusulur_ve_raporlanir() -> None:
    c = cikar()
    assert [k.no for k in c.kayitlar] == [1, 2, 3, 4]
    assert c.yinelenen == [2]
    assert c.yinelenen_farkli == []


def test_yinelenen_blokta_icerik_farki_bildirilir() -> None:
    govde = hadis_blogu(1, ARAPCA[1], "Deneme {B1 Buhârî}") + hadis_blogu(
        1, ARAPCA[1] + " ", "Deneme {B1 Buhârî}"
    )
    assert cikar(govde).yinelenen_farkli == [1]


def test_ozel_kod_span_sinifina_gore_cevrilir() -> None:
    ilk = cikar().kayitlar[0]
    assert "ﷺ" in ilk.arapca  # span kisaltma sinifi, s
    assert "﵁" in ilk.arapca  # span kisaltma sinifi, d
    assert ilk.arapca.count("﵁") == 2  # arabic-ra d de kaynaktaki glifi izler
    assert "﵄" not in ilk.arapca
    assert not any("a" <= c <= "z" for c in ilk.arapca.lower())
    assert "latin_harf" not in ilk.uyarilar


def test_eslenmeyen_latin_harf_sessizce_silinmez() -> None:
    ilk = cikar(hadis_blogu(1, ARAPCA[1] + kod("z"), "Deneme {B1 Buhârî}")).kayitlar[0]
    assert ilk.arapca.endswith("z")
    assert "latin_harf" in ilk.uyarilar


def test_arapca_kod_noktalari_aynen_ve_dipnot_isaretleri_cikar() -> None:
    ilk = cikar().kayitlar[0]
    assert AYRIK_HEMZE in ilk.arapca  # NFC uygulanmadi
    assert "7" not in ilk.arapca and "12" not in ilk.arapca


def test_tercume_isarette_biter_dipnot_ve_isaret_alinmaz() -> None:
    ilk = cikar().kayitlar[0]
    assert ilk.bitis == "isaret"
    assert ilk.buhari == (12, 13)
    assert "{" not in ilk.tercume and "dipnotu" not in ilk.tercume


def test_isaretsiz_tercume_serh_ayracinda_durur() -> None:
    uc = cikar().kayitlar[2]
    assert uc.bitis == "baslik_ortasi"
    assert "isaretsiz" in uc.uyarilar
    assert "serhi" not in uc.tercume


def test_isaretten_sonraki_serh_alinmaz_ve_uyari_yazilir() -> None:
    dort = cikar().kayitlar[3]
    assert "serhi" not in dort.tercume
    assert "isaret_sonrasi_metin" in dort.uyarilar


def test_konum_kitap_ve_yalniz_ilk_hadiste_bab() -> None:
    k = cikar().kayitlar
    assert k[0].kitap_adi == "KİTÂB-I DENEME" and k[0].bab_adi == "Deneme Bâbı"
    assert k[1].bab_adi is None and k[1].kitap_no == 1


def test_isaret_numaralari_aralik_ve_numarasiz() -> None:
    assert tecrid_epub.isaret_numaralari("{B150-152 Buhârî}")[0] == [150, 151, 152]
    assert tecrid_epub.isaret_numaralari("{Buhârî, Deneme}") == ([], "")


def test_kod_tablosu_yanlis_ad_reddedilir(tmp_path: Path) -> None:
    yol = tmp_path / "k.json"
    kayit = {"sinif": "arabic-ra", "harf": "d", "kod": "U+FD44", "ad": "YANLIS AD"}
    yol.write_text(json.dumps({"kodlar": [kayit]}), encoding="utf-8")
    with pytest.raises(GirdiHatasi):
        tecrid_epub.kodlari_oku(yol)


# --- tanik, capa, esleme, kilit ----------------------------------------------------------------


def test_shamela_on_yazi_listesi_hadis_sanilmaz() -> None:
    kayitlar = tecrid_shamela.cikar(htm_zip()).kayitlar
    assert [k.no for k in kayitlar] == [1, 2, 3, 4, 5]
    assert kayitlar[0].buhari == (12,)
    assert "بخاري" not in kayitlar[0].metin
    assert "تنبيه" not in kayitlar[0].metin


def test_hadis_capalari_kapali_koleksiyon_listesi() -> None:
    assert h_capa("tecrid", 7) == "h:tecrid:7"
    assert ht_capa("naim", "tecrid", 7) == "ht:naim:tecrid:7"
    assert h_coz("h:tecrid:7") == ("tecrid", 7)
    assert ht_coz("ht:naim:tecrid:7") == ("naim", "tecrid", 7)
    assert h_coz("ht:naim:tecrid:7") is None and h_coz("h:uydurma:7") is None
    with pytest.raises(AnchorError):
        h_capa("uydurma", 1)


def test_iliski_tam_parca_birlesik() -> None:
    baglar = {(b.number, b.n): (b.iliski, b.ord) for b in iliskilendir([(1, 1), (2, 2), (3, 2)])}
    assert baglar == {(1, 1): ("tam", 0), (2, 2): ("parca", 0), (3, 2): ("parca", 1)}
    birlesik = iliskilendir([(9, 4), (9, 5)])
    assert [(b.n, b.iliski, b.ord) for b in birlesik] == [(4, "birlesik", 0), (5, "birlesik", 1)]


def test_esleme_karsiligi_olmayan_tanik_numarasini_listeler() -> None:
    taban = [(n, ARAPCA[n]) for n in (1, 2, 3, 4)]
    tanik = [TanikGirdisi(n + 1, None, ARAPCA[n]) for n in (1, 2, 3, 4)]
    tanik.append(TanikGirdisi(1, None, "زيادة لا تقابلها اي كلمة"))
    sonuc = esle(taban, tanik)
    assert [(b.number, b.n) for b in sonuc.baglar] == [(2, 1), (3, 2), (4, 3), (5, 4)]
    assert sonuc.eslesmeyen_numara == [1]
    assert sonuc.eslesmeyen_hadis == []


def test_kilit_kayan_kaybolan_degisen_ve_yeni() -> None:
    kilitli = {"h:tecrid:1": ["s", "1", "aa"], "h:tecrid:2": ["s", "2", "bb"]}
    assert not any(kilit_karsilastir(kilitli, dict(kilitli)).values())
    kayan = kilit_karsilastir(kilitli, {"h:tecrid:1": ["s", "1", "bb"]})
    assert kayan["kayan"] == ["h:tecrid:1"] and kayan["kaybolan"] == ["h:tecrid:2"]
    degisen = kilit_karsilastir(kilitli, {**kilitli, "h:tecrid:2": ["s", "2", "cc"]})
    assert degisen["degisen"] == ["h:tecrid:2"]
    assert kilit_karsilastir({}, kilitli)["yeni"] == list(kilitli)


def test_zayif_nedenleri() -> None:
    ham: dict[str, object] = {"bitis": "isaret", "arapca_uzunluk": 100, "uyarilar": []}
    assert zayif_nedenleri("x" * 150, ham) == []
    assert zayif_nedenleri("x" * 70, ham) == ["uzunluk_orani"]
    assert zayif_nedenleri("x" * 501, ham) == ["uzunluk_orani"]
    assert zayif_nedenleri("x" * 150, {**ham, "bitis": "diger"}) == ["isaretsiz"]
    assert zayif_nedenleri("x" * 150, {**ham, "uyarilar": ["araya_giren"]}) == ["araya_giren"]


# --- komut zinciri -----------------------------------------------------------------------------


def calistir(k: HadisKoku, *arguman: str) -> Result:
    return runner.invoke(cli.app, [*arguman, "--config", str(k.config), "--kok", str(depo_koku())])


def basarili(k: HadisKoku, *arguman: str) -> Result:
    sonuc = calistir(k, *arguman)
    assert sonuc.exit_code == 0, (arguman, sonuc.output)
    return sonuc


def zincir_kur(k: HadisKoku) -> None:
    basarili(k, "ingest", "hadis", "--source", "tecrid-shamela")
    for slug in SLUGLAR:
        basarili(k, "ingest", "hadis", "--source", slug)
        basarili(k, "normalize", "--source", slug)
        basarili(k, "anchor", "--source", slug, "--kilit-olustur")


def satirlar(k: HadisKoku, slug: str, ad: str = "units.jsonl") -> list[dict[str, object]]:
    for klasor in sorted((k.veri_kok / "staged" / slug).iterdir(), reverse=True):
        manifest = json.loads((klasor / "manifest.json").read_bytes())
        if manifest["adim"] == "anchor":
            return [json.loads(x) for x in (klasor / ad).read_bytes().splitlines()]
    raise AssertionError("anchor calismasi yok")


def raporlar(k: HadisKoku, slug: str) -> dict[str, object]:
    son: dict[str, object] = {}
    for yol in sorted((k.veri_kok / "reports").glob("*.json")):
        veri = json.loads(yol.read_bytes())
        if veri.get("komut") == "qa run" and veri.get("kaynak") == slug:
            son = veri
    return son


def test_zincir_bes_kapiyi_gecer(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    for slug in SLUGLAR:
        basarili(k, "qa", "run", "--source", slug)
    ar = satirlar(k, "tecrid-ar")
    assert [s["anchor"] for s in ar] == [f"h:tecrid:{n}" for n in (1, 2, 3, 4)]
    assert AYRIK_HEMZE in str(ar[0]["text"])
    assert ar[0]["attrs"]["baslik_yolu"] == ["KİTÂB-I DENEME", "Deneme Bâbı"]  # type: ignore[index]
    assert [s["anchor"] for s in satirlar(k, "tecrid-miras")] == [
        "ht:miras:tecrid:3",
        "ht:miras:tecrid:4",
    ]
    miras = satirlar(k, "tecrid-miras")
    assert miras[0]["attrs"]["eslesme_nedenleri"] == ["isaretsiz"]  # type: ignore[index]
    numara = satirlar(k, "tecrid-ar", "numara.jsonl")
    sistemler = {s["system"] for s in numara}
    assert sistemler == {"tecrid-diyanet", "buhari", "risale-2009"}
    assert len(satirlar(k, "tecrid-ar", "konum.jsonl")) == 4
    assert raporlar(k, "tecrid-ar")["numara_eslesmesi"]["eslesmeyen_tanik_numaralari"] == [5]  # type: ignore[index]


def test_karsilik_kapisi_eksik_ceviride_kalir(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    basarili(k, "ingest", "hadis", "--source", "tecrid-shamela")
    for slug in ("tecrid-ar", "tecrid-naim"):
        basarili(k, "ingest", "hadis", "--source", slug)
        basarili(k, "normalize", "--source", slug)
        basarili(k, "anchor", "--source", slug, "--kilit-olustur")
    sonuc = calistir(k, "qa", "run", "--source", "tecrid-ar", "--gate", "hadis-karsilik")
    assert sonuc.exit_code == 1
    assert "h:tecrid:3" in sonuc.output


def test_eslenmeyen_latin_harf_g_but_kalir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    govde = varsayilan_govde().replace(p("Hadis-metni", ARAPCA[2]), p("Hadis-metni", kod("z")))
    k = hadis_koku_kur(tmp_path, monkeypatch, govde=govde)
    zincir_kur(k)
    sonuc = calistir(k, "qa", "run", "--source", "tecrid-ar")
    assert sonuc.exit_code == 1
    assert "latin harf" in sonuc.output


def test_capa_kilidi_yoksa_ve_kayarsa_cikis_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    basarili(k, "ingest", "hadis", "--source", "tecrid-naim")
    basarili(k, "normalize", "--source", "tecrid-naim")
    assert calistir(k, "anchor", "--source", "tecrid-naim").exit_code == 2  # kilit yok
    basarili(k, "anchor", "--source", "tecrid-naim", "--kilit-olustur")
    kilit = json.loads(k.capa_kilidi.read_bytes())
    girdiler = kilit["kaynaklar"]["tecrid-naim"]
    ilk, ikinci = "ht:naim:tecrid:1", "ht:naim:tecrid:2"
    girdiler[ilk], girdiler[ikinci] = girdiler[ikinci], girdiler[ilk]
    k.capa_kilidi.write_text(json.dumps(kilit), encoding="utf-8")
    onceki = k.capa_kilidi.read_bytes()
    sonuc = calistir(k, "anchor", "--source", "tecrid-naim", "--kilit-olustur", "--force")
    assert sonuc.exit_code == 2
    assert k.capa_kilidi.read_bytes() == onceki  # var olan kayit degismez


def test_kilitsiz_gelen_dosya_reddedilir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    hedef = next((k.veri_kok / "gelen" / "tecrid-diyanet-2019").rglob("*.zip"))
    tampon = io.BytesIO(hedef.read_bytes())
    with zipfile.ZipFile(tampon, "a") as z:
        z.writestr("ek.txt", "deneme")
    hedef.write_bytes(tampon.getvalue())
    assert calistir(k, "ingest", "hadis", "--source", "tecrid-ar").exit_code == 2
    assert not (k.veri_kok / "raw").exists()


# --- denetim sonrasi duzeltmeler --------------------------------------------------------------


def govde_kur(tercume_ek: str, *, arapca: str = ARAPCA[1], basi: str = "Deneme bir") -> str:
    """Tek hadis: Arapca, baslik, ilk paragraf ve arkasina verilen bloklar."""
    return hadis_blogu(1, arapca, basi, sonrasi=tercume_ek)


SON = "Deneme son paragraf {B1 Buhârî, Deneme}"


def test_gorselsiz_metinli_resim_paragrafi_satirlariyla_alinir() -> None:
    k = cikar(
        govde_kur(p("resim", "Deneme satır a<br/>Deneme satır b") + p("normalnesil", SON))
    ).kayitlar[0]
    assert "Deneme satır a\nDeneme satır b" in k.tercume
    assert "atlanan_metin" not in k.uyarilar


def test_gorsel_tasiyan_resim_ve_ayrac_alinmaz_atlanan_metin_bildirilir() -> None:
    govde = govde_kur(
        p("resim", '<img src="a.png" alt=""/>')
        + p("resimalti", "Deneme resim altı")
        + p("normalnesil", SON)
    )
    k = cikar(govde).kayitlar[0]
    assert "resim altı" not in k.tercume
    assert "atlanan_metin" in k.uyarilar
    ham: dict[str, object] = {
        "bitis": "isaret",
        "arapca_uzunluk": len(k.tercume),
        "uyarilar": list(k.uyarilar),
    }
    assert zayif_nedenleri(k.tercume, ham) == ["atlanan_metin"]


def test_tercumesi_ara_basligi_tercumenin_devamidir() -> None:
    govde = govde_kur(
        p("ortayazi", "Duanın TERCÜMESİ")
        + p("normalnesil", "Deneme dua paragrafı")
        + p("normalnesil", "Deneme kapanış paragrafı")
        + p("ortayazi", "İZAHI")
        + p("normalnesil", "Deneme şerhi"),
        basi="Deneme bir {B1 Buhârî, Deneme}",
    )
    k = cikar(govde).kayitlar[0]
    assert "dua paragrafı" in k.tercume and "kapanış paragrafı" in k.tercume
    assert "şerhi" not in k.tercume
    assert "alt_tercume" in k.uyarilar


def test_devam_karari_yalniz_listedeki_kayitta_bir_paragraf_alir() -> None:
    govde = govde_kur(
        p("normalnesil", "Deneme müellif notu") + p("normalnesil", "Deneme şerhi"),
        basi="Deneme bir {B1 Buhârî, Deneme}",
    )
    assert "müellif" not in cikar(govde).kayitlar[0].tercume
    k = tecrid_epub.cikar(dis_zip(govde), devam=frozenset({1})).kayitlar[0]
    assert k.tercume.endswith("Deneme müellif notu")
    assert "devam_karari" in k.uyarilar and "isaret_sonrasi_metin" in k.uyarilar
    with pytest.raises(GirdiHatasi):
        tecrid_epub.cikar(dis_zip(govde_kur("", basi="Deneme {B1 Buhârî}")), devam=frozenset({1}))


def test_karar_dosyasi_okunur() -> None:
    assert tecrid_epub.kararlari_oku() == frozenset({323, 597, 1551})


def test_tercume_alanindaki_arapca_devami_arapcaya_tasinir() -> None:
    devam = "حوق ثلج كنز"  # ebced disi sentetik dizi
    govde = govde_kur(
        p("ARAP-A-METİN", devam)
        + p("ARAP-A-METİN", ARAPCA[1].split()[0])
        + p("normalnesil", "TERCÜMESİ: Deneme beyit {B1 Buhârî, Deneme}")
    )
    k = cikar(govde).kayitlar[0]
    assert k.arapca.split("\n")[1:] == [devam, ARAPCA[1].split()[0]]
    assert devam not in k.tercume and "TERCÜMESİ: Deneme beyit" in k.tercume
    assert "arapca_devami" in k.uyarilar and "tercumede_arapca" not in k.uyarilar


def test_tercumede_arapcada_olmayan_alinti_tasinmaz_ama_zayiftir() -> None:
    govde = govde_kur(p("ARAP-A-METİN", "حوق ثلج كنز") + p("normalnesil", SON))
    k = cikar(govde).kayitlar[0]
    assert "حوق" in k.tercume and "حوق" not in k.arapca
    assert "tercumede_arapca" in k.uyarilar
    tekrar = cikar(govde_kur(p("ARAP-A-METİN", ARAPCA[1]) + p("normalnesil", SON))).kayitlar[0]
    assert "tercumede_arapca" not in tekrar.uyarilar


def test_elle_dipnot_ve_yetim_dipnot_numarasi_cikar() -> None:
    dipnot = '<a class="_idFootnoteAnchor">{}</a> Deneme dipnotu'
    govde = govde_kur(
        p("normalnesil", 'Deneme <span class="manuel-dipnot--x">23</span> söz')
        + p("normalnesil", "Deneme 1 ölçek ve 45 sayısı. 179")
        + p("normalnesil", 'Deneme<sup class="_st-Simge">1</sup> son {B1 Buhârî, Deneme}')
        + p("normalnesil", dipnot.format(1))
        + p("normalnesil", dipnot.format(179))
    )
    k = cikar(govde).kayitlar[0]
    assert "23" not in k.tercume and "179" not in k.tercume
    assert "1 ölçek" in k.tercume and "45 sayısı." in k.tercume
    assert k.yetim_dipnot == (179,)


def test_yalin_dipnot_kalintisi_denetimi() -> None:
    soy: dict[str, object] = {"cikarim": {"yetim_dipnot": [179, 2]}}
    assert dipnot_kalintisi_var("Deneme 179 söz", soy)
    assert not dipnot_kalintisi_var("Deneme 12.000 ve 2,5 söz 45", soy)
    assert not dipnot_kalintisi_var("Deneme 179", {})


def test_ayractaki_butun_buhari_numaralari() -> None:
    isaret = "{B1975 Buhârî, Savm, 55; B1977 Buhârî, Savm, 57; M1 Müslim, 2; BS5 Beyhakī.}"
    assert tecrid_epub.isaret_numaralari(isaret) == ([1975, 1977], "B1975; B1977")


def test_satir_sonunda_bolunen_kitap_adi_birlesir() -> None:
    govde = '<h1 class="baslik">Kitâbü’t- <br/>Deneme</h1>' + hadis_blogu(1, ARAPCA[1], SON)
    assert cikar(govde).kayitlar[0].kitap_adi == "Kitâbü’t-Deneme"


def test_bosluk_kurali_komsular_arasindaki_tek_numarayi_baglar() -> None:
    orta = "ميم نون سين"
    uzun = orta + " " + " ".join(["زيادة طويلة جدا"] * 6)
    taban = [(1, ARAPCA[2]), (2, orta), (3, ARAPCA[4])]
    tanik = [
        TanikGirdisi(10, None, ARAPCA[2]),
        TanikGirdisi(11, None, uzun),
        TanikGirdisi(12, None, ARAPCA[4]),
    ]
    sonuc = esle(taban, tanik)
    assert [(b.number, b.n, b.iliski) for b in sonuc.baglar] == [
        (10, 1, "tam"),
        (11, 2, "tam"),
        (12, 3, "tam"),
    ]
    ilgisiz = [tanik[0], TanikGirdisi(11, None, "غير ذلك كله"), tanik[2]]
    assert esle(taban, ilgisiz).eslesmeyen_hadis == [2]


def test_mutercim_istisnalari_numara_kumesini_degistirir(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ek = "miras_ek = [2]\nortak_mutercim = [1]\n"
    k = hadis_koku_kur(tmp_path, monkeypatch, naim_son=3, ek=ek)
    sinirlar = tecrid_sinirlari(k.config)
    assert sorted(sinirlar.numaralar("naim")) == [1, 3]
    assert sorted(sinirlar.numaralar("miras")) == [2, 4]
    zincir_kur(k)
    for slug in SLUGLAR:
        basarili(k, "qa", "run", "--source", slug)
    naim = satirlar(k, "tecrid-naim")
    assert [s["anchor"] for s in naim] == ["ht:naim:tecrid:1", "ht:naim:tecrid:3"]
    assert naim[0]["attrs"]["mutercim_ortak"] == ["naim", "miras"]  # type: ignore[index]
    assert "mutercim_ortak" not in naim[1]["attrs"]  # type: ignore[operator]
    assert [s["anchor"] for s in satirlar(k, "tecrid-miras")] == [
        "ht:miras:tecrid:2",
        "ht:miras:tecrid:4",
    ]
    k.config.write_text(
        k.config.read_text(encoding="utf-8").replace("miras_ek = [2]", "miras_ek = [9]"),
        encoding="utf-8",
    )
    with pytest.raises(GirdiHatasi):
        tecrid_sinirlari(k.config)
