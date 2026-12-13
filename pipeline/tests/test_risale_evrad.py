# ruff: noqa: RUF001
"""Evrad kitaplari (`evr` rafi; K-52 madde 4, 12 ve 16): ACIKCA SENTETIK veri.

Hicbir Kur'an, evrad ya da Risale metni yoktur: "Deneme ..." yer tutucular ve Arap alfabesinin
harf dizisi (`AR`) kullanilir. Sure basligi ve besmele siniflamasi icin yalniz modulun kendi
onek sabitleri (`SURE_KELIMESI`, `BESMELE_ONEKI`) sentetik harflerle birlestirilir; ayet sonu
isareti U+FD3F rakam U+FD3E bicimindedir.
"""

import json
from collections import Counter
from typing import Any

import pytest

from mutalaa_pipeline.anchor.risale import (
    EVR_RAFI,
    SIRA_TURLERI,
    Kitap,
    RnkBaglanti,
    baslik_bolum_adi,
    bolum_kalibi,
    sure_bolum_adi,
)
from mutalaa_pipeline.ingest import risale_rnk as R
from mutalaa_pipeline.ingest import risale_rnk_staged as S
from mutalaa_pipeline.ingest.risale_rnk_bolum_yedegi import (
    BESMELE_ONEKI,
    SURE_KELIMESI,
    SureBasi,
    YedekDugum,
    ayet_numaralari,
    sure_baslari,
    sure_hizala,
)
from mutalaa_pipeline.lineage import sha256_bayt

AR = "ابتثجحخ"  # Arap alfabesi harfleri (sentetik)
RAKAM = "٠١٢٣٤٥٦٧٨٩"  # Arapca-Hint rakamlari


def ayet(n: int) -> str:
    """Sentetik ayet sonu isareti: U+FD3F, Arapca-Hint rakamlari, U+FD3E."""
    return "﴿" + "".join(RAKAM[int(c)] for c in str(n)) + "﴾"


def blok(metin: str) -> str:
    """RNK Arapca blok satiri: `~...|@`."""
    return f"~{metin}|@"


def txt(satirlar: list[str]) -> bytes:
    return ("\n".join(satirlar) + "\n").encode("utf-8")


def dugum(baslik: str, sayfa: int, cocuklar: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    return {"title": baslik, "textInBook": "", "pageNo": sayfa, "children": cocuklar or []}


def json_baytlari(kok: dict[str, Any], *, raf: str = EVR_RAFI, ilk: int = 1, son: int = 3) -> bytes:
    veri = {
        "meta_data": {
            "uid": "deneme",
            "shelf_id": raf,
            "name": "Deneme",
            "language": "ar",
            "first_page": ilk,
            "last_page": son,
        },
        "contents": kok,
    }
    return json.dumps(veri, ensure_ascii=False).encode("utf-8")


def kitap(raf: str = EVR_RAFI, slug: str = "deneme-evrad") -> Kitap:
    return Kitap(
        slug=slug,
        baslik="Deneme Evrad",
        dil="ar",
        yon="rtl",
        metin_kaynagi="rnk",
        diyanet_karsiligi="rnk",
        diyanet=None,
        rnk=RnkBaglanti(raf, "deneme", "Deneme Evrad", None, 1),
        dogrulandi=True,
    )


def donustur(veri: bytes, js: bytes, *, raf: str = EVR_RAFI) -> S.KitapSonucu:
    return S.kitap_donustur(
        raf=raf,
        uid="deneme",
        txt=veri,
        json_veri=js,
        txt_sha256=sha256_bayt(veri),
        kitaplar=[kitap(raf)],
    )


# ---------------------------------------------------------------------------
# adres kaliplari (K-52 madde 12)


def test_ukde_ve_sure_siralamali_bolum_turleri() -> None:
    assert {"ukde", "sure"} <= set(SIRA_TURLERI)
    assert baslik_bolum_adi("1. ukde") == "ukde-1"
    assert baslik_bolum_adi("100. Ukde") == "ukde-100"
    assert bolum_kalibi("ukde-7") is not None and bolum_kalibi("sure-114") is not None
    assert bolum_kalibi("ukde-07") is None


@pytest.mark.parametrize(
    ("baslik", "beklenen"),
    [
        ("1-Deneme", "sure-1"),
        ("114-Deneme Sure", "sure-114"),
        ("  12 - Deneme", "sure-12"),
        ("115-Deneme", None),  # 114'ten buyuk
        ("0-Deneme", None),
        ("01-Deneme", None),
        ("Deneme 1", None),
        ("1-", None),
    ],
)
def test_sure_bolum_adi(baslik: str, beklenen: str | None) -> None:
    assert sure_bolum_adi(baslik) == beklenen


def test_sure_kalibi_yalniz_evrad_kitabinda_uygulanir() -> None:
    dugumler = S.json_oku(json_baytlari(dugum("Kok", 1, [dugum("1-Deneme", 1)]))).dugumler
    assert S.bolum_agaci(dugumler, sure_kalibi=True).yollar[1] == ("sure-1",)
    # Risale kitabinda "1- ..." bicimli baslik kalip disidir (bugunku kural)
    assert S.bolum_agaci(dugumler).yollar[1] != ("sure-1",)


# ---------------------------------------------------------------------------
# paragraf kurali: evr = ar kurali + blok sonu


def test_evr_rafi_ar_kurali_ve_kapanan_blok_sayfadan_sonra_devam_etmez() -> None:
    satirlar = [
        "#1",
        blok(f"{AR} bir"),
        f"Deneme {AR}",
        "#2",
        f"devam {AR}",
        blok(f"{AR} iki"),
        "#3",
        blok(f"{AR} uc"),
    ]
    veri = txt(satirlar)
    ar = R.ayristir(veri, "ar")
    evr = R.ayristir(veri, EVR_RAFI)
    # ar rafinda kapanan blogun ardindan sayfa gelince sonraki satir devamdir (cumle sonu yok)
    assert len(ar.birimler) == 3
    # evr rafinda: girintisiz satir paragraftir; cumlesi bitmeyen duz satir devam eder, kapanan
    # `~...@` blogundan sonra sayfa gelse de yeni paragraf baslar
    assert len(evr.birimler) == 4
    assert [b.metin.startswith("devam") for b in evr.birimler] == [False] * 4
    assert evr.birimler[1].metin == f"Deneme {AR} devam {AR}"
    assert all(s.ofs == 0 for s in evr.sayfalar if s.n == 3)
    assert R.yeniden_kur_ayristirma(evr) == veri
    assert R.yeniden_kur_ayristirma(ar) == veri


@pytest.mark.parametrize(
    "ara_satir",
    ["Deneme tercume satiri", "{Deneme dipnotu}", " Deneme girintili satir"],
    ids=["tercume", "dipnot", "girintili"],
)
def test_evr_rafinda_araya_satir_girse_de_ayri_bloklar_sayfa_sinirinda_birlesmez(
    ara_satir: str,
) -> None:
    ilk, ikinci = f"{AR} bir", f"{AR} iki"
    veri = txt(["#1", blok(ilk), ara_satir, "#2", blok(ikinci)])

    evr = R.ayristir(veri, EVR_RAFI)

    iceren = [b for b in evr.birimler if ikinci in b.metin]
    assert len(iceren) == 1
    assert ilk not in iceren[0].metin
    assert iceren[0].metin == ikinci
    assert R.yeniden_kur_ayristirma(evr) == veri


@pytest.mark.parametrize(
    "blok_satirlari",
    [
        [blok(f"{AR} bir") + "{Deneme satir ici dipnot}"],
        [f"~{AR} bir{{Deneme cok satirli", "dipnot sonu}|@"],
    ],
    ids=["satir-ici-dipnot", "dipnot-kapanis-satirinda"],
)
def test_evr_rafinda_blok_dipnotla_kapansa_da_sayfadan_sonra_yeni_paragraf(
    blok_satirlari: list[str],
) -> None:
    sonraki = f"duz {AR}"
    veri = txt(["#1", *blok_satirlari, "#2", sonraki])

    evr = R.ayristir(veri, EVR_RAFI)

    iceren = [b for b in evr.birimler if sonraki in b.metin]
    assert len(iceren) == 1
    assert iceren[0].metin == sonraki
    assert R.yeniden_kur_ayristirma(evr) == veri


def test_evr_rafinda_acik_blok_sayfa_sinirinda_surer() -> None:
    # blok bir sayfada acilip sonrakinde kapaniyorsa tek paragraftir
    veri = txt(["#1", f"~{AR} bir", "#2", f"{AR} iki|@"])

    evr = R.ayristir(veri, EVR_RAFI)

    assert len(evr.birimler) == 1
    assert R.yeniden_kur_ayristirma(evr) == veri


# ---------------------------------------------------------------------------
# sure basi adaylari ve hizalama


def test_ayet_numaralari_arapca_hint_rakamlari() -> None:
    assert ayet_numaralari(f"{AR} {ayet(1)} {AR} {ayet(286)}") == [1, 286]
    assert ayet_numaralari(AR) == []


def _birimler(paragraflar: list[str]) -> list[R.Birim]:
    sonuc = []
    for i, metin in enumerate(paragraflar):
        b = R.Birim(sira=i, tur="paragraf", ilk_satir=i + 1)
        b.parcalar.append(metin)
        b.uzunluk = len(metin)
        sonuc.append(b)
    return sonuc


def test_sure_baslari_baslik_besmele_ve_numara_geri_donusu() -> None:
    birimler = _birimler(
        [
            f"{SURE_KELIMESI} {AR}",  # 0 sure basligi
            f"{BESMELE_ONEKI} {AR}",  # 1 numarasiz besmele
            f"{AR} {ayet(1)}",  # 2
            f"{AR} {ayet(2)}",  # 3
            f"{AR} {ayet(5)}",  # 4 numara geri donmedi (secme ayetler)
            f"{AR} {ayet(3)}",  # 5 geri donus: basliksiz sure basi
            "Deneme",  # 6 numarasiz not birimi: sure acmaz
            f"{SURE_KELIMESI} {AR}",  # 7 sure basligi, ayet numarasi geri donmese de acar
            f"{AR} {ayet(9)}",  # 8
        ]
    )
    baslar = sure_baslari(birimler, lambda satir: 1 if satir <= 5 else 2)
    assert [(b.birim, b.sayfa, b.en_buyuk_ayet) for b in baslar] == [
        (0, 1, 5),
        (5, 2, 3),
        (7, 2, 9),
    ]


def test_sure_hizala_ayni_sayfa_komsu_sayfa_ve_atlama() -> None:
    dugumler = [
        YedekDugum(1, 1, 1),
        YedekDugum(2, 1, 2),
        YedekDugum(3, 7, 3),  # adayi yok (yakin sayfada aday yok)
        YedekDugum(4, 5, 4),  # aday bir sayfa once
    ]
    baslar = [
        SureBasi(10, 1, 7),
        SureBasi(20, 1, 286),
        SureBasi(30, 4, 100),
        SureBasi(40, 9, 3),  # fazla aday (sayfa uzak)
    ]
    assert sure_hizala(dugumler, baslar) == {0: 0, 1: 1, 3: 2}


def test_sure_hizala_ayet_sayisini_asan_aday_eslesmez() -> None:
    # sure 1'in ayet sayisi 7: en buyuk numarasi 8 olan aday ona verilmez
    assert sure_hizala([YedekDugum(1, 1, 1)], [SureBasi(10, 1, 8)]) == {}


# ---------------------------------------------------------------------------
# uctan uca kitap donusumu


def _cevsen_benzeri() -> tuple[bytes, bytes]:
    satirlar = ["#1", "<Deneme Evrad>", blok(f"{AR} giris")]
    for n in (1, 2, 3):
        if n > 1:
            satirlar.append(f"#{n}")
        satirlar += [blok(f"{AR} govde {n}"), blok(f"{AR} nakarat {n}")]
    kok = dugum("Deneme Evrad", 1, [dugum(f"{n}. ukde", n) for n in (1, 2, 3)])
    return txt(satirlar), json_baytlari(kok)


def test_evrad_basligi_olmayan_ukde_sayfa_basindan_acilir() -> None:
    veri, js = _cevsen_benzeri()
    sonuc = donustur(veri, js)
    capalar = [b.anchor for b in sonuc.birimler]
    assert capalar == [
        "rn:deneme-evrad:p1",  # kitap basligi kok dugumle eslesir, kokte kalir
        "rn:deneme-evrad:ukde-1:p1",  # sayfa 1'in basi basliksa ondan sonraki birim
        "rn:deneme-evrad:ukde-1:p2",
        "rn:deneme-evrad:ukde-1:p3",
        "rn:deneme-evrad:ukde-2:p1",
        "rn:deneme-evrad:ukde-2:p2",
        "rn:deneme-evrad:ukde-3:p1",
        "rn:deneme-evrad:ukde-3:p2",
    ]
    ist = sonuc.kitap["bolum_yedegi"]
    assert isinstance(ist, dict)
    assert ist["yedek_sayfa_basi_dugum"] == 3
    assert ist["yedek_onceki_baslik_atlandi"] == 1
    acilis = [b.attrs["bolum_acilisi"] for b in sonuc.birimler if "bolum_acilisi" in b.attrs]
    assert [(a["pageNo"], a["kural"]) for a in acilis] == [(1, "sayfa-basi")] + [
        (n, "sayfa-basi") for n in (2, 3)
    ]
    assert sonuc.rnk is not None and R.yeniden_kur_ayristirma(sonuc.rnk) == veri


def test_risale_rafinda_yedek_kural_yok_bugunku_capalar_degismez() -> None:
    veri, _ = _cevsen_benzeri()
    kok = dugum("Deneme Evrad", 1, [dugum(f"{n}. ukde", n) for n in (1, 2, 3)])
    sonuc = donustur(veri, json_baytlari(kok, raf="ar"), raf="ar")
    assert {b.attrs["bolum_yolu"] == [] for b in sonuc.birimler} == {True}
    assert "bolum_yedegi" not in sonuc.kitap


def _hizb_benzeri() -> tuple[bytes, bytes]:
    satirlar = [
        "#1",
        "<Deneme Evrad>",
        blok(f"{SURE_KELIMESI} {AR}"),
        blok(f"{AR} {ayet(1)}"),
        blok(f"{AR} {ayet(2)}"),
        blok(f"{SURE_KELIMESI} {AR}"),  # ikinci sure ayni sayfanin ortasinda
        blok(f"{BESMELE_ONEKI} {AR}"),
        blok(f"{AR} {ayet(1)}"),
        "#2",
        blok(f"{AR} {ayet(3)}"),
        blok(f"{AR} {ayet(1)}"),  # basliksiz ucuncu sure: numara geri dondu
        "#3",
        blok(f"{AR} {ayet(4)}"),
    ]
    kok = dugum(
        "Deneme Evrad",
        1,
        [dugum("1-Deneme", 1), dugum("2-Deneme", 1), dugum("3-Deneme", 2)],
    )
    return txt(satirlar), json_baytlari(kok)


def test_ayni_sayfadaki_sureler_sayfa_icinde_bolunur() -> None:
    veri, js = _hizb_benzeri()
    sonuc = donustur(veri, js)
    yollar = [tuple(b.attrs["bolum_yolu"]) for b in sonuc.birimler]
    assert yollar == [
        (),
        ("sure-1",),
        ("sure-1",),
        ("sure-1",),
        ("sure-2",),
        ("sure-2",),
        ("sure-2",),
        ("sure-2",),
        ("sure-3",),
        ("sure-3",),
    ]
    ist = sonuc.kitap["bolum_yedegi"]
    assert isinstance(ist, dict)
    assert ist["yedek_sure_dugum"] == 3 and ist.get("yedek_sure_belirsiz", 0) == 0
    # iki sure de sayfanin ilk birimi (kitap basligi) disinda acilir: ikisi de sayfa icinde bolundu
    assert ist["yedek_sure_ortak_sayfa"] == 2 and ist["yedek_sure_ortak_sayfa_bolundu"] == 2
    kurallar = Counter(
        b.attrs["bolum_acilisi"]["kural"] for b in sonuc.birimler if "bolum_acilisi" in b.attrs
    )
    assert kurallar == {"sure-basi": 3}


def test_hizalanamayan_sure_sayfa_basindan_acilir_ve_sayilir() -> None:
    veri, _ = _hizb_benzeri()
    # sure 2 icin sayfada aday yok (sayfa 3 ve 2 aday tasimiyor): belirsiz -> sayfa basi
    kok = dugum(
        "Deneme Evrad",
        1,
        [dugum("1-Deneme", 1), dugum("2-Deneme", 1), dugum("3-Deneme", 2), dugum("4-Deneme", 3)],
    )
    sonuc = donustur(veri, json_baytlari(kok))
    ist = sonuc.kitap["bolum_yedegi"]
    assert isinstance(ist, dict)
    assert ist["yedek_sure_belirsiz"] == 1
    assert sonuc.birimler[-1].attrs["bolum_yolu"] == ["sure-4"]
    assert sonuc.birimler[-1].attrs["bolum_acilisi"]["kural"] == "sayfa-basi"


def test_eslesmeyen_baslik_satiri_ayni_sayfadaki_dugume_verilir() -> None:
    satirlar = [
        "#1",
        "<Deneme Evrad>",
        blok(f"{AR} bir"),
        "#2",
        "&Deneme Yazim Farki A>",
        blok(f"{AR} iki"),
        "&Deneme Yazim Farki B>",
        blok(f"{AR} uc"),
    ]
    kok = dugum("Deneme Evrad", 1, [dugum("Deneme Bolum A", 2), dugum("Deneme Bolum B", 2)])
    sonuc = donustur(txt(satirlar), json_baytlari(kok))
    yollar = [tuple(b.attrs["bolum_yolu"]) for b in sonuc.birimler]
    assert yollar == [
        (),
        (),
        ("deneme-bolum-a",),
        ("deneme-bolum-a",),
        ("deneme-bolum-b",),
        ("deneme-bolum-b",),
    ]
    ist = sonuc.kitap["bolum_yedegi"]
    assert isinstance(ist, dict) and ist["yedek_eslesmeyen_baslik"] == 2
    assert ist.get("yedek_bos_bolum", 0) == 0


def test_evrad_donusumu_idempotent() -> None:
    veri, js = _hizb_benzeri()
    a, b = donustur(veri, js), donustur(veri, js)
    assert [(x.anchor, x.text, x.attrs) for x in a.birimler] == [
        (x.anchor, x.text, x.attrs) for x in b.birimler
    ]
    assert len({x.anchor for x in a.birimler}) == len(a.birimler)
