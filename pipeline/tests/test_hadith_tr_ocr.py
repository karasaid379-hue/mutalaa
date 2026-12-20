# ruff: noqa: RUF001
"""Ibn Mace ve Ebu Davud Turkcesi (A19.7): OCR yardimcilari ve cikaricilar (SENTETIK veri).

Metinler "Deneme paragrafi" gibi yer tutucudur; hicbir hadis ya da ceviri metni yoktur.
"""

import hashlib
import json

import pytest

from mutalaa_pipeline.export import pg
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest import hadis, hadis_kutub
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import hadith_tr_ebu_davud as ed
from mutalaa_pipeline.ingest import hadith_tr_ibn_mace as im
from mutalaa_pipeline.ingest import hadith_tr_ocr as ocr
from mutalaa_pipeline.ingest.hadith_tr import ArapcaKayit

# --- ortak OCR yardimcilari -----------------------------------------------------------------


def test_satirlardan_bos_satirlari_geri_koyar() -> None:
    assert ocr.satirlardan({1: "a", 4: "b"}) == ["a", "", "", "b"]
    assert ocr.satirlardan({}) == []
    assert ocr.satirlar("a\r\n\nb\rc") == ["a", "", "b", "c"]


def test_ocr_uyarilari_isaretler() -> None:
    temiz = "Deneme paragrafı birdir. " * 8
    assert ocr.ocr_uyarilari(temiz) == ("ocr_metni",)
    assert "arapca_karisik" in ocr.ocr_uyarilari(temiz + "ءءءءءءءء")
    assert "bozuk_karakter" in ocr.ocr_uyarilari("ıı" + "§¶¤" * 10)
    assert "aksan_yok" in ocr.ocr_uyarilari("deneme paragrafi " * 10)
    assert ocr.arapca_harf_orani("ءء ab") == 0.5
    assert ocr.aksan_orani("ab") == 0.0
    assert ocr.aksan_orani("çç") == 1.0


def _arapca(n: int, id_in_book: int, bab: int, basili: str | None = None) -> ArapcaKayit:
    return ArapcaKayit(
        n=n,
        capa=f"h:ibn-mace:{n}",
        id_in_book=id_in_book,
        basili=(basili or str(n),),
        kitap_no=1,
        bab_no=bab,
        metin="ء" * 20,
    )


def test_bab_hizala_yalniz_ayni_boyutlu_bloklari_esler() -> None:
    arapca = [_arapca(n, 100 + n, bab) for n, bab in ((1, 1), (2, 1), (3, 2), (4, 3), (5, 3))]
    # Turkce: 2 + 1 + 2 birimlik gruplar (numaralar 11, 12 / 13 / 14, 15).
    eslesen = ocr.bab_hizala([[11, 12], [13], [14, 15]], arapca)
    assert eslesen == {11: 101, 12: 102, 13: 103, 14: 104, 15: 105}
    # Boyutu uymayan grup eslenmez; yalniz boyutu tutan (tek birimlik) grup eslesir.
    assert ocr.bab_hizala([[11, 12, 13], [14]], arapca) == {14: 103}


def test_tanik_benzerligi_numarali_taniga_en_yakini_secer() -> None:
    metinler = {
        1: "alfa beta gama delta epsilon",
        2: "zeta teta iota kappa lamda",
        3: "omikron piyon rokon sigmal tavun",
        4: "ypsilon fiyon hiyon psiyon omega",
    }
    taniklar = dict(metinler)
    b = ocr.TanikBenzerligi(metinler, taniklar, pencere=2)
    assert b.puan(metinler[1], 1) == pytest.approx(1.0)
    assert b.puan(metinler[1], 2) < 0.2
    assert b.puan("herhangi", 99) == 0.0
    assert b.uyuyor(metinler[2], 2)
    assert not b.uyuyor(metinler[2], 3)
    assert not b.uyuyor(metinler[2], 99)


# --- Ibn Mace ------------------------------------------------------------------------------


def _im_satirlari(n: int, ek_satirlar: dict[int, list[str]] | None = None) -> list[str]:
    ek_satirlar = ek_satirlar or {}
    sonuc: list[str] = []
    for k in range(1, n + 1):
        sonuc += ["", f"{k} ) Deneme paragrafı {k} birinci satır", f"deneme devam satırı {k}"]
        sonuc += ek_satirlar.get(k, [])
    return sonuc


def test_ibn_mace_birimleri_zincir_ve_aciklama_siniri() -> None:
    L = _im_satirlari(6, {2: ["İzah", "Deneme açıklama satırı"]})
    b = im.birimleri(L, 6)
    assert sorted(b) == [1, 2, 3, 4, 5, 6]
    assert all(x.yol == "zincir" for x in b.values())
    assert b[2].neden == "izah"
    assert "açıklama" not in im.birim_metni(L, b[2])
    assert im.birim_metni(L, b[3]) == "Deneme paragrafı 3 birinci satır deneme devam satırı 3"


def test_ibn_mace_birimleri_bozuk_rakami_gevsek_esler() -> None:
    L = _im_satirlari(6)
    L[L.index("3 ) Deneme paragrafı 3 birinci satır")] = "3 Deneme paragrafı 3 birinci satır"
    b = im.birimleri(L, 6)
    assert b[3].yol == "gevsek"
    assert sorted(b) == [1, 2, 3, 4, 5, 6]


def test_ibn_mace_temiz_ve_not_kesme() -> None:
    assert im.temiz(["  Deneme   bir ", "", "ءءءءءء", "Deneme iki"]) == "Deneme bir Deneme iki"
    metin = "Deneme paragrafı sentetik cümle bir. Zevâid'de: deneme not satırı."
    assert im._toplu_kes(metin) == "Deneme paragrafı sentetik cümle bir."
    assert im._toplu_kes("Deneme paragrafı sentetik cümle. DENEME KİTÂBI başlık") == (
        "Deneme paragrafı sentetik cümle."
    )
    assert im._toplu_kes("Zevâid'de: kısa") == "Zevâid'de: kısa"  # ilk 20 karakterde kesilmez


def test_ibn_mace_kesim_karari_gecersizse_girdi_hatasi() -> None:
    with pytest.raises(GirdiHatasi):
        im._kesimler({"kaynak": "C"}, "kesim 1")
    with pytest.raises(GirdiHatasi):
        im._kesimler({"kaynak": "A", "bas": 1}, "kesim 1")
    assert im._kesimler({"kaynak": "B"}, "kesim 1").bas is None
    assert im._kesimler({"kaynak": "A", "bas": 1, "son": 3, "kes": True}, "k").kes


def _sozcuk(n: int) -> str:
    """Her numara icin benzersiz, harflerden olusan yer tutucu sozcuk."""
    harfler = "abcdefghijklmnop"
    return "".join(harfler[int(c, 16)] for c in f"{n:04x}") + "deneme"


def test_ibn_mace_esle_sentetik_bire_bir() -> None:
    n = 6
    ana_satirlar = _im_satirlari(n)
    satirlar = [
        s.replace("birinci satır", f"birinci {_sozcuk(int(s.split()[0]))}")
        if s.split()[:1] and s.split()[0].isdigit()
        else s
        for s in ana_satirlar
    ]
    arapca = [_arapca(k, 1000 + k, 1) for k in range(1, n + 1)]
    ana = "\n".join(satirlar)
    tanik = {str(k): f"Deneme paragrafı {k} birinci {_sozcuk(k)}" for k in range(1, n + 1)}
    baglantilar, cevirisiz, ayrinti = im.esle(ana, {}, arapca, tanik, {})
    assert cevirisiz == []
    assert len(baglantilar) == n
    assert len(baglantilar) == n
    assert isinstance(ayrinti, dict)
    for b in baglantilar:
        assert "numara" in b.sinyaller
        assert b.parcalar[0].mutercim == "Haydar Hatipoğlu"
        assert b.parcalar[0].kaynak == im.SLUG
    with pytest.raises(GirdiHatasi):
        im.esle(ana, {}, arapca, tanik, {"kesim": {"999999": {"kaynak": "A"}}})


# --- Ebu Davud -----------------------------------------------------------------------------


def _ed_satirlari(n: int) -> list[str]:
    sonuc: list[str] = []
    for k in range(1, n + 1):
        sonuc += [f"{k} . . . . Deneme paragrafı {k} birinci satır", f"deneme devam satırı {k}"]
    return sonuc


def test_ebu_davud_birimleri_noktali_numara_kosusu_ve_kapsam() -> None:
    L = _ed_satirlari(8)
    L[L.index("3 . . . . Deneme paragrafı 3 birinci satır")] = "3-4 . . . . Deneme paragrafı 3"
    i4 = L.index("4 . . . . Deneme paragrafı 4 birinci satır")
    del L[i4 : i4 + 2]
    b = ed.birimleri(L, 8)
    assert sorted(b) == [1, 2, 3, 4, 5, 6, 7, 8]
    assert b[4].tur == "kapsam"
    assert ed.birim_metni(L, b[1]) == "Deneme paragrafı 1 birinci satır deneme devam satırı 1"


def test_ebu_davud_aciklama_baslangici_birimi_keser() -> None:
    L = _ed_satirlari(6)
    i = L.index("deneme devam satırı 2")
    L.insert(i + 1, "Açıklamalar")
    L.insert(i + 2, "Deneme açıklama satırı")
    b = ed.birimleri(L, 6)
    assert b[2].sinir == "aciklama"
    assert "açıklama" not in ed.birim_metni(L, b[2])


def test_ebu_davud_temizle_tahric_satirinda_keser_ve_dipnot_atar() -> None:
    parcalar = [
        "12 . . . . Deneme paragrafı sentetik",
        "devam satırı £123 sonu",
        "Buhârî, Deneme 1, 2",
        "Sonraki satır",
    ]
    assert ed.temizle(parcalar) == "Deneme paragrafı sentetik devam satırı sonu"
    # Mellifin kendi sozu ("Ebu Davud der ki") tahric sayilmaz.
    parcalar = ["Deneme paragrafı sentetik", "Ebû Dâvûd der ki: deneme"]
    assert "der ki" in ed.temizle(parcalar)
    assert ed._not_kes("Deneme paragrafı sentetik cümle. Sindî: not") == (
        "Deneme paragrafı sentetik cümle."
    )


def test_ebu_davud_mutercim_belirsiz_ve_kesim_karari_gecersizse_girdi_hatasi() -> None:
    assert ed.MUTERCIM == "belirsiz"
    with pytest.raises(GirdiHatasi):
        ed._kesimler({"kaynak": "X"}, "kesim 1")
    with pytest.raises(GirdiHatasi):
        ed._kesimler({"kaynak": "A", "son": 3}, "kesim 1")


def test_ebu_davud_esle_sentetik_ve_yonlendirme() -> None:
    n = 8
    satirlar = [
        s.replace("birinci satır", f"birinci {_sozcuk(int(s.split()[0]))}")
        if s.split()[:1] and s.split()[0].isdigit()
        else s
        for s in _ed_satirlari(n)
    ]
    arapca = [_arapca(k, 2000 + k, 1) for k in range(1, n + 1)]
    tanik = {str(k): f"Deneme paragrafı {k} birinci {_sozcuk(k)}" for k in range(1, n + 1)}
    ana = "\n".join(satirlar)
    baglantilar, cevirisiz, ayrinti = ed.esle(ana, {}, arapca, tanik, {})
    assert cevirisiz == []
    assert len(baglantilar) == n
    assert isinstance(ayrinti, dict)
    assert all(b.parcalar[0].mutercim == "belirsiz" for b in baglantilar)
    # Yonlendirme: 2001 numarali kayit Turkce 2 numarali birime baglanir (okuma sinyali).
    karar = {"yonlendirme": {"2001": 2, "2002": 1}}
    b2, _, _ = ed.esle(ana, {}, arapca, tanik, karar)
    kayit = {b.kayit.id_in_book: b for b in b2}
    assert "okuma" in kayit[2001].sinyaller
    assert "numara" not in kayit[2001].sinyaller
    assert kayit[2001].parcalar[0].metin.startswith("Deneme paragrafı 2")
    with pytest.raises(GirdiHatasi):
        ed.esle(ana, {}, arapca, tanik, {"yonlendirme": {"999999": 1}})


# --- girdi okuyuculari ve kayit tablosu -----------------------------------------------------


def test_fawaz_turkce_satirlari_cok_dosyali_koleksiyon_atar() -> None:
    def ham(metin: str) -> bytes:
        return json.dumps({"hadiths": [{"hadithnumber": 1, "text": metin}]}).encode()

    satirlar = hadis_kutub.fawaz_turkce_satirlari(
        {"tur-ibnmajah.json": ham("Deneme paragrafı 1"), "tur-abudawud.json": ham("Deneme 2")}
    )
    assert {s["koleksiyon"] for s in satirlar} == {"ibn-mace", "ebu-davud"}
    with pytest.raises(GirdiHatasi):
        hadis_kutub.fawaz_turkce_satirlari({"tur-bilinmeyen.json": ham("x")})


def test_ocr_satirlari_cok_dosyayi_siralayip_birlestirir_ve_koleksiyon_yazar() -> None:
    hamlar = {"02.txt": b"Deneme 3\nDeneme 4\n", "01.txt": b"Deneme 1\n\nDeneme 2"}
    satirlar = hadis_kutub.ocr_satirlari(hamlar, "ibn-mace")
    # 01.txt sonunda satir sonu yok: "Deneme 2" ile "Deneme 3" ayni satirda birlesir (cat gibi).
    assert [(s["sira"], s["metin"]) for s in satirlar] == [
        (1, "Deneme 1"),
        (3, "Deneme 2Deneme 3"),
        (4, "Deneme 4"),
    ]
    assert {s["koleksiyon"] for s in satirlar} == {"ibn-mace"}
    with pytest.raises(GirdiHatasi):
        hadis_kutub.ocr_satirlari({"x.txt": b"\xff\xfe"})


def test_birlesik_ozet_sirayla_birlestirir() -> None:
    a, b = "a" * 64, "b" * 64
    assert hadis.birlesik_ozet([a, b]) == hashlib.sha256((a + b).encode("ascii")).hexdigest()
    assert hadis.birlesik_ozet([a, b]) != hadis.birlesik_ozet([b, a])


def test_kayit_tablosu_ibn_mace_ve_ebu_davud() -> None:
    im_k = kayitlar.KAYNAKLAR[kayitlar.IBN_MACE_HATIPOGLU]
    ed_k = kayitlar.KAYNAKLAR[kayitlar.EBU_DAVUD_SAMIL]
    assert im_k.birim_kaynaklari >= {"ibn-mace-hatipoglu", "ibn-mace-hatipoglu-ocr2"}
    assert ed_k.birim_kaynaklari >= {"ebu-davud-samil", "ebu-davud-samil-yedek"}
    assert pg.EK_KAYNAKLAR["ibn-mace-hatipoglu"] == ("ibn-mace-hatipoglu-ocr2",)
    assert pg.EK_KAYNAKLAR["ebu-davud-samil"] == ("ebu-davud-samil-yedek",)
    assert kayitlar.BIRLESIK_AD == "cilt-birlesik"
