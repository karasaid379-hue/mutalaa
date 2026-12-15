"""Kutub-i Sitte Turkcesi (A19.7): cikarici, birlestirme, QA ve export parcalari (SENTETIK veri).

Metinler "Deneme paragrafi N" gibi yer tutucudur; hicbir hadis ya da ceviri metni yoktur.
"""

import json
from typing import cast

import pytest

from mutalaa_pipeline.adimlar.hadis import turkce_numara_satirlari
from mutalaa_pipeline.anchor import content_hash
from mutalaa_pipeline.export import pg_hadis
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import hadis_kutub, hadith_tr_buhari, hadith_tr_tirmizi
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Paragraf,
    Parca,
    kalite_uyarilari,
    satirlari_birlestir,
    sonuclandir,
)
from mutalaa_pipeline.qa.checks.hadis import HadisGirdisi, g_karsilik
from mutalaa_pipeline.sources.kayit import Kaynak

TIRMIZI = kayitlar.KAYNAKLAR[kayitlar.TIRMIZI_PARLIYAN]
BUHARI = kayitlar.KAYNAKLAR[kayitlar.BUHARI_SOFUOGLU]


def _kayit(n: int, koleksiyon: str = "tirmizi", metin: str = "") -> ArapcaKayit:
    return ArapcaKayit(
        n=n,
        capa=f"h:{koleksiyon}:{n}",
        id_in_book=n + 100,
        basili=(str(n),),
        kitap_no=1,
        bab_no=1,
        metin=metin or "ء" * 20,
    )


def _parca(kimlik: str, metin: str, *, kaynak: str = "tirmizi-parliyan", no: str | None = None):
    return Parca(
        kimlik=kimlik,
        kaynak=kaynak,
        mutercim="Deneme Mutercim" if kaynak == "tirmizi-parliyan" else None,
        metin=metin,
        ham_dosya="deneme.docx" if kaynak == "tirmizi-parliyan" else "yardimci/deneme.json",
        no=no,
        yer="p1-p2",
    )


def _bag(n: int, parca: Parca, **ek: object) -> Baglanti:
    return Baglanti(_kayit(n), (parca,), ("numara", "yapi"), baslik_yolu=("Deneme bab",), **ek)  # type: ignore[arg-type]


def _sonuc(baglantilar: list[Baglanti], cevirisiz: tuple[int, ...] = ()):
    return sonuclandir(
        slug="tirmizi-parliyan",
        ceviri="parliyan",
        koleksiyon="tirmizi",
        numara_sistemi="parliyan",
        baglantilar=baglantilar,
        cevirisiz=cevirisiz,
        ham_ozetleri={"deneme.docx": "a" * 64, "yardimci/deneme.json": "b" * 64},
    )


# --- ortak: kalite, birlestirme, sonuclandirma -----------------------------------------------


def test_kalite_uyarilari_sentetik() -> None:
    assert kalite_uyarilari("Deneme paragrafi 1.", 20) == ()
    assert "kisa" in kalite_uyarilari("Deneme.", 200)
    assert "uzun" in kalite_uyarilari("Deneme paragrafi. " * 40, 10)
    assert "cumle_sonu_yok" in kalite_uyarilari("Deneme paragrafi 1 ve", 20)
    assert "kucuk_harfle_basliyor" in kalite_uyarilari("deneme paragrafi 1.", 20)


def test_satirlari_birlestir_cumle_ortasi_ve_satir_sonu() -> None:
    assert (
        satirlari_birlestir(["Deneme birinci", "ikinci satir."]) == "Deneme birinci ikinci satir."
    )
    assert satirlari_birlestir(["Deneme.", "Yeni satir."]) == "Deneme.\nYeni satir."
    assert satirlari_birlestir(["", "  ", "Deneme."]) == "Deneme."


def test_sonuclandir_tekil_birlesik_cevirisiz_ve_eslesmeyen() -> None:
    liste = [
        _bag(1, _parca("a", "Deneme paragrafi 1.", no="1")),
        _bag(2, _parca("b", "Deneme paragrafi 2 ve 3.", no="2")),
        _bag(3, _parca("b", "Deneme paragrafi 2 ve 3.", no="2")),
        Baglanti(_kayit(4)),  # eslesmedi
        Baglanti(_kayit(5)),  # cevirisiz listesinde
    ]
    s = _sonuc(liste, cevirisiz=(105,))
    assert [b.anchor for b in s.birimler] == ["ht:parliyan:tirmizi:1", "ht:parliyan:tirmizi:2"]
    assert s.eslesmeyen == (104,)
    assert s.cevirisiz == (105,)
    birlesik = s.birimler[1]
    assert birlesik.attrs["kapsar"] == ["h:tirmizi:3"]
    assert birlesik.attrs["arapca_id"] == [102, 103]
    numaralar = cast(list[list[object]], birlesik.attrs["numaralar"])
    assert [(x[2], x[3], x[4]) for x in numaralar] == [
        ("birlesik", 0, "h:tirmizi:2"),
        ("birlesik", 1, "h:tirmizi:3"),
    ]
    assert birlesik.provenance["ham_sha256"] == "a" * 64
    assert s.ozet["eslesmedi"] == 1 and s.ozet["cevirisiz"] == 1 and s.ozet["birlesik_birim"] == 1


def test_sonuclandir_dolgu_gercek_kaynagi_tasir() -> None:
    dolgu = _parca("d", "Deneme dolgu paragrafi.", kaynak="hadis-fawaz-tr")
    s = _sonuc([_bag(1, dolgu, nedenler=("dolgu_mutercimi_belgesiz",))])
    birim = s.birimler[0]
    assert birim.source_id == "hadis-fawaz-tr"
    assert birim.attrs["kaynak"] == "hadis-fawaz-tr" and birim.attrs["mutercim"] is None
    assert birim.attrs["eslesme_nedenleri"] == ["dolgu_mutercimi_belgesiz"]
    assert birim.provenance["ham_sha256"] == "b" * 64
    assert not any(x[0] == "parliyan" for x in cast(list[list[object]], birim.attrs["numaralar"]))


def test_sonuclandir_yerlesim_kaymasi_komsulara_yazilir() -> None:
    uzun = "Deneme paragrafi. " * 8  # 144 karakter, Arapca 20 harf
    kisa = "Deneme."
    s = _sonuc(
        [
            _bag(1, _parca("a", uzun)),
            _bag(2, _parca("b", kisa)),
            _bag(3, _parca("c", "Deneme paragrafi 3.")),
        ]
    )
    uyarilar = [b.attrs.get("kalite_uyarilari") for b in s.birimler]
    assert "yerlesim_kaymasi" in cast(list[str], uyarilar[0])
    assert "yerlesim_kaymasi" in cast(list[str], uyarilar[1])
    assert "yerlesim_kaymasi" not in (uyarilar[2] or [])


def test_turkce_numara_satirlari_ve_gecersiz_satir() -> None:
    s = _sonuc([_bag(1, _parca("a", "Deneme paragrafi 1.", no="7"))])
    satirlar = turkce_numara_satirlari(TIRMIZI, [(b.anchor, b.attrs) for b in s.birimler])
    assert satirlar == [
        {
            "collection": "tirmizi",
            "system": "parliyan",
            "number": "7",
            "anchor": "h:tirmizi:1",
            "iliski": "tam",
            "ord": 0,
        }
    ]
    with pytest.raises(GirdiHatasi):
        turkce_numara_satirlari(TIRMIZI, [("ht:parliyan:tirmizi:1", {"numaralar": [["x"]]})])
    with pytest.raises(GirdiHatasi):
        turkce_numara_satirlari(TIRMIZI, [("ht:parliyan:buhari:1", {"numaralar": []})])


# --- Tirmizi ---------------------------------------------------------------------------------


def _p(metin: str, hizalama: str | None = None) -> Paragraf:
    return Paragraf(1, metin, None, hizalama, ((metin, None, False, None),))


def test_tirmizi_bolum_basligi_iki_bicimde_taninir() -> None:
    assert hadith_tr_tirmizi._tur(_p("BÖLÜM: 35")) == "bab_no"
    assert hadith_tr_tirmizi._tur(_p("BÖLÜM 36")) == "bab_no"
    assert hadith_tr_tirmizi._tur(_p("BÖLÜM 36 deneme")) == "metin"
    assert hadith_tr_tirmizi._tur(_p("12- Deneme paragrafi.")) == "numara"
    assert hadith_tr_tirmizi._tur(_p("Tirmizî: Deneme.")) == "degerlendirme"


# --- Buhari ----------------------------------------------------------------------------------


def test_buhari_ocr_metni_tire_sira_ve_dipnot() -> None:
    satirlar = {1: "12 - Deneme paragra-", 2: "fi birinci 37 ! 37 ! satir", 3: "", 4: "ikinci."}
    assert (
        hadith_tr_buhari.ocr_metni(satirlar, [(1, 4)]) == "Deneme paragrafi birinci satir ikinci."
    )


def test_buhari_kesimler_gecerli_ve_gecersiz() -> None:
    k = hadith_tr_buhari._kesimler([[5, 6], [7, 7, 3], [8, 9, 0, 4]], "docx_kesim")
    assert [(x.ilk_par, x.son_par, x.bas, x.son) for x in k] == [
        (5, 6, 0, 0),
        (7, 7, 3, 0),
        (8, 9, 0, 4),
    ]
    for bozuk in ([], [[5]], [[6, 5]], [[1, 2, 3, 4, 5]], [["a", 1]]):
        with pytest.raises(GirdiHatasi):
            hadith_tr_buhari._kesimler(bozuk, "docx_kesim")


def test_buhari_sahiplenileni_cikar_ortadan_dilim_dusurur() -> None:
    p = Paragraf(10, "Deneme birinci. Deneme ikinci. Deneme ucuncu.", None, None, ())
    kesim = hadith_tr_buhari.Kesim(10, 10, 16, 31)
    kalan = hadith_tr_buhari._sahiplenileni_cikar([p], [kesim])
    assert [x.metin for x in kalan] == ["Deneme birinci. Deneme ucuncu."]
    tam = hadith_tr_buhari.Kesim(10, 10)
    assert hadith_tr_buhari._sahiplenileni_cikar([p], [tam]) == []


def test_buhari_bolumler_uc_noktayla_acilir() -> None:
    ps = [
        Paragraf(1, "-.. Deneme birinci.", None, None, ()),
        Paragraf(2, "devam.", None, None, ()),
        Paragraf(3, "- ... Deneme ikinci.", None, None, ()),
    ]
    assert [[p.no for p in b] for b in hadith_tr_buhari._bolumler(ps)] == [[1, 2], [3]]


# --- yardimci satirlar -----------------------------------------------------------------------


def test_fawaz_turkce_satirlari_kesirli_numarayi_yazildigi_gibi_okur() -> None:
    ham = json.dumps(
        {
            "hadiths": [
                {"hadithnumber": 12, "text": "Deneme paragrafi 1."},
                {"hadithnumber": 12.0, "text": "Deneme paragrafi 2."},
                {"hadithnumber": 3604.02, "text": "Deneme paragrafi 3."},
            ]
        }
    ).encode()
    satirlar = hadis_kutub.fawaz_turkce_satirlari({"tur-tirmidhi.json": ham})
    assert [s["numara"] for s in satirlar] == ["12", "12", "3604.02"]
    assert [s["sira"] for s in satirlar] == [1, 2, 3]
    with pytest.raises(GirdiHatasi):
        hadis_kutub.fawaz_turkce_satirlari({"x.json": b'{"hadiths": [{"text": "x"}]}'})


def test_ocr_satirlari_bos_olmayan_satir_numarasini_korur() -> None:
    ham = b"Deneme 1\r\n\r\nDeneme 3\n"
    satirlar = hadis_kutub.ocr_satirlari({"deneme.txt": ham})
    assert [(s["sira"], s["metin"]) for s in satirlar if s["metin"]] == [
        (1, "Deneme 1"),
        (3, "Deneme 3"),
    ]


# --- kayit tablosu ----------------------------------------------------------------------------


def test_kayit_tablosu_birim_kaynaklari_ve_kapilar() -> None:
    assert TIRMIZI.birim_kaynaklari == {"tirmizi-parliyan", "hadis-fawaz-tr"}
    assert BUHARI.birim_kaynaklari == {"buhari-sofuoglu", "buhari-sofuoglu-ocr", "tecrid-naim"}
    assert TIRMIZI.numarali and not TIRMIZI.konumlu and TIRMIZI.kutub_turkce
    assert kayitlar.KAYNAKLAR["tecrid-ar"].konumlu
    assert kayitlar.KARSILIK_KAPISI in kayitlar.kapilar(TIRMIZI)
    # Alti kitabin Turkcesi tamamlanana kadar taban kendi karsilik kapisini kosmaz.
    assert kayitlar.KARSILIK_KAPISI not in kayitlar.kapilar(
        kayitlar.KAYNAKLAR[kayitlar.HADIS_AHMEDBASET]
    )
    assert pg_hadis.capa_kaliplari(TIRMIZI) == ["ht:parliyan:tirmizi:%"]
    assert pg_hadis.capa_kaliplari(kayitlar.KAYNAKLAR["tecrid-ar"]) == ["h:tecrid:%"]
    assert len(pg_hadis.capa_kaliplari(kayitlar.KAYNAKLAR[kayitlar.HADIS_AHMEDBASET])) == 6


# --- hadis-karsilik --------------------------------------------------------------------------


def _girdi(
    arapca: list[str] | None,
    ceviri: list[str] | None,
    cevirisiz: frozenset[str] = frozenset(),
) -> HadisGirdisi:
    return HadisGirdisi(
        slug="tirmizi-parliyan",
        kaynak=TIRMIZI,
        kayit=cast(Kaynak, None),
        anchor_satirlari=[],
        yeniden={},
        ham_ozetleri={},
        kilit_ozetleri={},
        cikarici=("a", "1"),
        numaralar={},
        depo_kok=cast("object", None),  # type: ignore[arg-type]
        capa_kilidi={},
        kilit_girdisi={},
        arapca_capalari=arapca,
        ceviri_capalari={"tirmizi-parliyan": ceviri},
        cevirisiz=cevirisiz,
    )


def test_karsilik_kapisi_kapsar_ve_cevirisiz_listesini_sayar() -> None:
    arapca = [f"h:tirmizi:{n}" for n in (1, 2, 3, 4)] + ["h:buhari:1"]  # baska kitap sayilmaz
    ceviri = ["ht:parliyan:tirmizi:1", "h:tirmizi:2", "ht:parliyan:tirmizi:3"]  # 2 birlesik
    s = g_karsilik(_girdi(arapca, ceviri, frozenset({"h:tirmizi:4"})))
    assert s.gecti and s.sayilar["arapca"] == 4 and s.sayilar["cevirisiz"] == 1


def test_karsilik_kapisi_iki_yonlu_hata_verir() -> None:
    arapca = [f"h:tirmizi:{n}" for n in (1, 2, 3)]
    s = g_karsilik(_girdi(arapca, ["ht:parliyan:tirmizi:1", "ht:parliyan:tirmizi:9"]))
    metin = " ".join(s.bulgular)
    assert not s.gecti
    assert "Turkcesiz hadis: 2" in metin and "Arapcasiz ceviri: 1" in metin
    cift = g_karsilik(
        _girdi(
            arapca,
            [
                "ht:parliyan:tirmizi:1",
                "h:tirmizi:1",
                "ht:parliyan:tirmizi:2",
                "ht:parliyan:tirmizi:3",
            ],
        )
    )
    assert "cift ceviri" in " ".join(cift.bulgular)
    eskimis = g_karsilik(
        _girdi(arapca, [f"ht:parliyan:tirmizi:{n}" for n in (1, 2, 3)], frozenset({"h:tirmizi:1"}))
    )
    assert "eskimis cevirisiz kaydi" in " ".join(eskimis.bulgular)
    yok = g_karsilik(_girdi(None, None))
    assert not yok.gecti


# --- export: dolgu birimi kaynak kimligi -----------------------------------------------------


def _anchor_satiri(capa: str, n: int, source_id: str) -> dict[str, object]:
    metin = f"Deneme paragrafi {n}."
    return {
        "anchor": capa,
        "kind": "hadis_ceviri",
        "role": "govde",
        "source_id": source_id,
        "ord": n,
        "text": metin,
        "attrs": {},
        "content_hash": content_hash(metin),
        "metin_durumu": "taslak",
        "ar_norm": None,
        "tr_narrow": "deneme",
        "tr_wide": "deneme",
        "tr_stem": "deneme",
        "ayah_lo": None,
        "ayah_hi": None,
        "data_version": "tirmizi-parliyan@ia-20200926",
        "provenance": {},
    }


def test_satirlari_oku_hadis_dolgu_kaynagini_satirda_tutar() -> None:
    satirlar = [
        _anchor_satiri("ht:parliyan:tirmizi:1", 1, "tirmizi-parliyan"),
        _anchor_satiri("ht:parliyan:tirmizi:2", 2, "hadis-fawaz-tr"),
    ]
    veri = "".join(json.dumps(s, ensure_ascii=False) + "\n" for s in satirlar).encode()
    okunan = pg_hadis.satirlari_oku_hadis(veri, TIRMIZI)
    assert [s.source_id for s in okunan] == ["tirmizi-parliyan", "hadis-fawaz-tr"]
    satirlar[1]["source_id"] = "baska-kaynak"
    bozuk = "".join(json.dumps(s, ensure_ascii=False) + "\n" for s in satirlar).encode()
    with pytest.raises(GirdiHatasi):
        pg_hadis.satirlari_oku_hadis(bozuk, TIRMIZI)
