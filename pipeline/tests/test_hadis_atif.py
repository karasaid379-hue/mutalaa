# ruff: noqa: RUF001
"""A19.8: hadis atif grameri ve cozumu (`enrich hadith-refs`).

Metinler SENTETIK yer tutucudur: atif bicimleri gercek hadis metni degil, deneme cumleleridir.
"""

import json
from pathlib import Path

import pytest
from test_hadis_esleme import _calisma, calistir, config_yaz, girdi_kur

from mutalaa_pipeline import hadis_koleksiyonlari as hk
from mutalaa_pipeline.enrich import hadith_refs
from mutalaa_pipeline.enrich.hadith_refs import (
    BICIM_KITAP_NUMARA,
    BICIM_KITAP_SAYI,
    BICIM_NUMARA,
    BICIM_TECRID,
    AdSozlugu,
    Atif,
    Cozucu,
    atiflari_bul,
    katla,
)
from mutalaa_pipeline.hadis_koleksiyonlari import KitapAdi, tablo_oku

KITAPLAR = {
    "buhari": [
        KitapAdi(1, "ar", ("Iman", "Bed'i'l-Vahy")),
        KitapAdi(2, "ar", ("Salat",)),
        KitapAdi(3, "ar", ("Tefsir",)),
    ],
    "muslim": [KitapAdi(5, "ar", ("Salat",))],
    "nesai": [KitapAdi(4, "ar", ("Taharet",))],
}


def sozluk() -> AdSozlugu:
    return AdSozlugu(tablo_oku(), KITAPLAR)


def bul(metin: str) -> list[Atif]:
    return atiflari_bul(metin, sozluk()).atiflar


def test_katlama_uzunlugu_ve_ofsetleri_korur() -> None:
    metin = "Buhârî, Îman İIı ÖŞĞ ’ x"
    assert len(katla(metin)) == len(metin)
    assert katla("Buhârî, Îman") == "buhari, iman"
    assert katla("") == ""


@pytest.mark.parametrize(
    ("metin", "bicim", "kitap", "sayi", "hadis_no"),
    [
        ("Buhârî, Îman 12", BICIM_KITAP_SAYI, "iman", 12, None),
        ("Buhârî, Îman, bâb 12", BICIM_KITAP_SAYI, "iman", 12, None),
        ('Buhârî, "Îman", 12', BICIM_KITAP_SAYI, "iman", 12, None),
        ("Buhârî, Îman: 12", BICIM_KITAP_SAYI, "iman", 12, None),
        ("Buhârî, Bed'ü'l-Vahy 3", BICIM_KITAP_SAYI, "bed u l vahy", 3, None),
        ("Buhârî, Îman 12 (No. 3437)", BICIM_KITAP_NUMARA, "iman", 12, 3437),
        ("Buhârî (No. 3437)", BICIM_NUMARA, None, None, 3437),
        ("Buhârî (hadis no: 3437)", BICIM_NUMARA, None, None, 3437),
        ("Müslim, Salât: 65", BICIM_KITAP_SAYI, "salat", 65, None),
    ],
)
def test_bicimler_ve_araliklar(
    metin: str, bicim: str, kitap: str | None, sayi: int | None, hadis_no: int | None
) -> None:
    deneme = f"Deneme paragrafı 1 ({metin}) deneme sonu."
    (a,) = bul(deneme)
    assert (a.bicim, a.kitap, a.sayi, a.hadis_no) == (bicim, kitap, sayi, hadis_no)
    assert deneme[a.bas : a.son] == metin  # parantez dahil degil; kod noktasi ofseti


def test_numara_en_cok_dort_hane_ve_adin_icinde_eslesmez() -> None:
    bulgu = atiflari_bul("Buhârî, Îman 12345.", sozluk())
    assert bulgu.atiflar == [] and bulgu.sayac["numarasiz_ad"] == 1
    assert bul("Buhârîler Îman 12") == []  # ad baska bir sozcugun parcasi
    assert [a.sayi for a in bul("Buhârî, Îman 1234")] == [1234]
    assert bul("Buhârî dedi.") == []  # numarasiz ad atif degil


def test_koleksiyon_adlari_ve_uzun_ad_onceligi() -> None:
    assert [a.koleksiyon for a in bul("Ebû Dâvûd, Salât 5")] == ["ebu-davud"]
    assert [a.koleksiyon for a in bul("İbn Mâce, Salât 5")] == ["ibn-mace"]
    assert [a.koleksiyon for a in bul("Sahîh-i Buhârî, Îman 5")] == ["buhari"]
    assert [a.koleksiyon for a in bul("Nesâî, Taharet 5")] == ["nesai"]


@pytest.mark.parametrize(
    "metin",
    [
        "Tecrid Tercemesi, c. 3, s. 45",
        "Tecrîd Tercümesi, cilt 3, sayfa 45",
        "Tecrid Tercemesi, 3/45",
    ],
)
def test_tecrid_tercemesi_cilt_sayfa(metin: str) -> None:
    (a,) = bul(f"Deneme ({metin}) sonu.")
    assert (a.bicim, a.cilt, a.sayfa) == (BICIM_TECRID, 3, 45)
    assert a.koleksiyon == "tecrid"


# --- cozum -------------------------------------------------------------------------------


def cozucu(**ek: object) -> Cozucu:
    ayar: dict[str, object] = {
        "sozluk": sozluk(),
        "numara": {("buhari", 3437): ["h:buhari:3437"]},
        "bab_hadisleri": {
            ("buhari", 1, 12): ["h:buhari:10", "h:buhari:11"],
            ("nesai", 4, 3): ["h:nesai:7"],
        },
        "kitap_ilk": {
            ("buhari", 1): "h:buhari:1",
            ("buhari", 3): "h:buhari:300",
            ("muslim", 5): "h:muslim:50",
            ("nesai", 4): "h:nesai:1",
        },
        "bab_cozulur": frozenset({"buhari"}),
        "cilt_ilk": {3: "h:tecrid:900"},
    }
    ayar.update(ek)
    return Cozucu(**ayar)  # type: ignore[arg-type]


def coz(c: Cozucu, metin: str) -> list[hadith_refs.Hedef]:
    (a,) = bul(metin)
    return c.coz(a)


def test_basili_numara_dogrudan_cozulur() -> None:
    (h,) = coz(cozucu(), "Buhârî (No. 3437)")
    assert (h.dst_anchor, h.cozum, h.unresolved) == ("h:buhari:3437", "numara", False)
    c = cozucu()
    assert c.coz(Atif(0, 5, BICIM_NUMARA, "buhari", hadis_no=99)) == []
    assert c.sayac["numara_bulunamadi"] == 1


def test_bab_esigi_geciyorsa_bab_altindaki_hadislere_cozulur() -> None:
    hedefler = coz(cozucu(), "Buhârî, Îman 12")
    assert [h.dst_anchor for h in hedefler] == ["h:buhari:10", "h:buhari:11"]
    assert all(h.cozum == "bab" and not h.unresolved for h in hedefler)
    assert hedefler[0].ayrinti["bab_no"] == 12 and hedefler[0].ayrinti["hedef_sayisi"] == 2


def test_bab_cok_hadisliyse_kesilir() -> None:
    cok = [f"h:buhari:{n}" for n in range(1, 40)]
    c = cozucu(bab_hadisleri={("buhari", 1, 12): cok})
    hedefler = coz(c, "Buhârî, Îman 12")
    assert len(hedefler) == hadith_refs.BAB_EN_COK_HADIS
    assert hedefler[0].ayrinti["kesildi"] is True


def test_esigi_gecmeyen_kitapta_ve_bulunmayan_babda_kitap_duzeyi_unresolved() -> None:
    (h,) = coz(cozucu(), "Nesâî, Taharet 3")  # bab verisi var ama koleksiyon esik altinda
    assert (h.dst_anchor, h.cozum, h.unresolved) == ("h:nesai:1", "kitap", True)
    assert h.ayrinti["neden"] == "bab_verisi_esik_alti" and h.ayrinti["bab_no"] == 3
    (g,) = coz(cozucu(), "Buhârî, Îman 99")  # esik gecti ama bab yok
    assert (g.dst_anchor, g.cozum, g.unresolved) == ("h:buhari:1", "kitap", True)
    assert g.ayrinti["neden"] == "bab_bulunamadi"


def test_muslim_kitap_ici_no_ve_tefsir_sure_no_kitap_duzeyinde() -> None:
    (m,) = coz(cozucu(), "Müslim, Salât: 65")
    assert (m.dst_anchor, m.cozum, m.unresolved) == ("h:muslim:50", "kitap", True)
    assert m.ayrinti["kitap_ici_no"] == 65 and "bab_no" not in m.ayrinti
    (t,) = coz(cozucu(), "Buhârî, Tefsîr 2")
    assert (t.dst_anchor, t.cozum, t.unresolved) == ("h:buhari:300", "kitap", True)
    assert t.ayrinti["sure_no"] == 2


def test_bilinmeyen_kitap_adi_ve_cilt() -> None:
    c = cozucu()
    assert coz(c, "Buhârî, Bilinmez 4") == []
    assert c.sayac["kitap_adi_bilinmeyen"] == 1
    (h,) = coz(c, "Tecrid Tercemesi, c. 3, s. 45")
    assert (h.dst_anchor, h.cozum, h.unresolved) == ("h:tecrid:900", "cilt", True)
    assert h.ayrinti["sayfa"] == 45
    assert coz(c, "Tecrid Tercemesi, c. 9, s. 1") == []
    assert c.sayac["cilt_bulunamadi"] == 1


# --- komut -------------------------------------------------------------------------------


def hedef_kur(veri: Path, metinler: list[str]) -> None:
    birimler = [
        {
            "anchor": f"meal:elmalili:2:{n}",
            "text": metin,
            "content_hash": f"{n:064d}",
        }
        for n, metin in enumerate(metinler, start=1)
    ]
    _calisma(veri, "elmalili-meal", "anchor", 4, {"units.jsonl": birimler})


def tablo_yaz(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    yol = tmp_path / "kitap-adlari.json"
    yol.write_text(
        json.dumps(
            {
                "surum": 1,
                "aciklama": "sentetik",
                "koleksiyonlar": {
                    "buhari": [
                        {"kitap_no": 1, "ar": "k1", "tr": ["iman"]},
                        {"kitap_no": 2, "ar": "k2", "tr": ["salat"]},
                    ]
                },
            }
        ),
        encoding="utf-8",
    )
    monkeypatch.setattr(hk, "DEPO_KOKU", tmp_path)
    monkeypatch.setattr(hk, "KITAP_ADLARI_YOLU", yol)
    return yol


def test_komut_atiflari_xref_adayi_yazar_metin_rapora_girmez(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    veri = girdi_kur(tmp_path)
    metinler = [
        "Deneme paragrafı 1 (Buhârî, Îman 2) deneme sonu.",
        "Deneme paragrafı 2 Buhârî, Salât 99 ve Buhârî (No. 5).",
        "Deneme paragrafı 3 (Tecrid Tercemesi, c. 2, s. 7).",
        "Deneme paragrafı 4 Buhârî, Bilinmez 3.",
        "Deneme paragrafı 5, atifsiz.",
    ]
    hedef_kur(veri, metinler)
    tablo_yaz(tmp_path, monkeypatch)
    config = config_yaz(tmp_path, veri)
    kod, cikti = calistir(config, "enrich", "hadith-refs", "--target", "elmalili-meal", "--dry-run")
    assert kod == 0, cikti
    assert not (veri / "staged" / "xref-hadis-atif").exists()

    kod, cikti = calistir(config, "enrich", "hadith-refs", "--target", "elmalili-meal")
    assert kod == 0, cikti
    (calisma,) = list((veri / "staged" / "xref-hadis-atif").iterdir())
    ham = (calisma / "xref_hadith_refs.jsonl").read_bytes()
    satirlar = [json.loads(x) for x in ham.splitlines()]
    ozet = [
        (s["src_anchor"], s["dst_anchor"], s["evidence"]["cozum"], s["evidence"]["unresolved"])
        for s in satirlar
    ]
    assert ozet == [
        ("meal:elmalili:2:1", "h:buhari:2", "bab", False),
        ("meal:elmalili:2:2", "h:buhari:4", "kitap", True),  # Salat: bab 99 yok -> kitap 2'nin ilki
        ("meal:elmalili:2:2", "h:buhari:5", "numara", False),
        ("meal:elmalili:2:3", "h:tecrid:1", "cilt", True),
    ]
    assert all(
        s["status"] == "aday" and s["origin"] == "hat" and s["type"] == "atif" for s in satirlar
    )
    assert all(s["dst_span"] is None and len(s["src_span"]) == 2 for s in satirlar)
    for s in satirlar:  # span, kaynak metindeki atifi gosterir
        no = int(s["src_anchor"].rsplit(":", 1)[1])
        bas, son = s["src_span"]
        assert 0 <= bas < son <= len(metinler[no - 1])
    yan = sorted((veri / "reports").glob("*-hadis-atif.json"))
    assert len(yan) == 1
    rapor = json.loads(yan[0].read_bytes())
    assert (
        rapor["sayilar"]["kitap_adi_bilinmeyen"] == 1 and rapor["bab_atfi"]["buhari"] == "cozulur"
    )
    assert not any(m in yan[0].read_text(encoding="utf-8") for m in metinler[:2])


def test_komut_atifsiz_hedefte_bos_dosya_yazmaz_ve_hata_kodlari(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    veri = girdi_kur(tmp_path)
    hedef_kur(veri, ["Deneme paragrafı 1, atifsiz."])
    tablo_yaz(tmp_path, monkeypatch)
    config = config_yaz(tmp_path, veri)
    kod, cikti = calistir(config, "enrich", "hadith-refs", "--target", "elmalili-meal")
    assert kod == 0, cikti
    assert not (veri / "staged" / "xref-hadis-atif").exists()
    assert calistir(config, "enrich", "hadith-refs")[0] == 2  # --target yok
    assert calistir(config, "enrich", "hadith-refs", "--target", "kayitsiz-kaynak")[0] == 2
