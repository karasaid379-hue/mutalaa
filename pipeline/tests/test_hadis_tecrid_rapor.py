# ruff: noqa: RUF001
"""A19.5: Tecrid ornek ve Shamela karsilastirma raporlari (SENTETIK veri; metin yok).

Arapca parcalar ebced dizileridir ("abjad hawwaz ..."); hareketler ve saygi ifadesi yalniz
karsilastirma mantigini sinar.
"""

import json
from pathlib import Path

import pytest
from hadis_yardimci import HadisKoku, hadis_koku_kur
from typer.testing import CliRunner, Result

from mutalaa_pipeline import cli
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku
from mutalaa_pipeline.qa import hadis_tecrid as h

runner = CliRunner()
FATHA, SUKUN, SHADDA, DAMMA = "َ", "ْ", "ّ", "ُ"
SAYGI = "صلى الله عليه وسلم"
SLUGLAR = ("tecrid-ar", "tecrid-naim", "tecrid-miras")


# --- temel harf ve hareke ----------------------------------------


def test_harf_birimleri_hareketi_harfe_baglar_ve_digerlerini_atar() -> None:
    metin = f"ا{FATHA}ب{SHADDA}{FATHA} 12 جد، ﷺ"
    assert h.harf_birimleri(metin) == [
        ("ا", (FATHA,)),
        ("ب", (SHADDA, FATHA)),
        ("ج", ()),
        ("د", ()),
    ]
    assert h.harf_birimleri(f"{FATHA}ا") == [("ا", ())]  # harften onceki hareke yoksayilir


def test_saygi_ifadesi_iki_yazimda_da_cikarilir() -> None:
    acik = f"ابجد {SAYGI} هوز"
    bitisik = "ابجد ﷺ هوز"
    assert h.karsilastir(bitisik, acik).katlanmis_esit
    assert not h.karsilastir(bitisik, acik).ham_esit  # ham dizide acik yazi fazladan harftir
    assert h.karsilastir(acik, acik).ham_esit
    # uzun ifade kisa olanin yerine tam cikar ("رضي الله عنهما" "رضي الله عنه" olarak kalmaz)
    assert h.karsilastir("ابجد رضي الله عنهما", "ابجد ﵄").katlanmis_esit


def test_karsilastir_ayni_metin_ve_hareke_farki_turleri() -> None:
    a = f"ا{FATHA}ب{SHADDA}{FATHA}ج{SUKUN}د"
    k = h.karsilastir(a, a)
    assert k.katlanmis_esit and k.benzerlik == 1.0 and k.hareke_fark_toplami == 0
    assert (k.hizali_harf, k.hareke_ayni) == (4, 4)

    # sira farki: ayni hareke kumesi (shadda + fatha), farkli kod noktasi sirasi
    sira = h.karsilastir(a, f"ا{FATHA}ب{FATHA}{SHADDA}ج{SUKUN}د")
    assert sira.hareke_sira_farki == 1 and sira.hareke_fark_toplami == 0

    # yalniz ePUB'ta hareke var / yalniz Shamela'da / ikisinde de farkli
    assert h.karsilastir(a, "ابجد").hareke_epub_fazla == 3
    assert h.karsilastir("ابجد", a).hareke_shamela_fazla == 3
    farkli = h.karsilastir(f"ا{FATHA}ب", f"ا{DAMMA}ب")
    assert (farkli.hareke_farkli, farkli.katlanmis_esit) == (1, True)
    assert farkli.hareke_fark_toplami == 1


def test_elif_ya_bicimi_katlanir_ama_ayri_sayilir() -> None:
    k = h.karsilastir("أبجد", "ابجد")
    assert k.katlanmis_esit and not k.saygisiz_esit
    assert k.harf_bicim_farki == 1
    assert h.karsilastir("ابى", "ابي").katlanmis_esit


def test_fazla_harf_benzerligi_dusurur_ve_en_uzun_fazlayi_verir() -> None:
    k = h.karsilastir("ابجد هوز", "ابجد حطي هوز")
    assert not k.katlanmis_esit
    assert (k.epub_en_uzun_fazla, k.shamela_en_uzun_fazla) == (0, 3)
    assert 0.8 < k.benzerlik < 1.0 and k.hizali_harf == 7
    bos = h.karsilastir("12", "!")
    assert bos.benzerlik == 1.0 and bos.epub_harf == 0


# --- numara kopruleri ----------------------------------------


def test_bilesenler_tam_parca_ve_birlesik() -> None:
    b = h.bilesenler([(1, 10), (2, 11), (2, 12), (3, 20), (4, 20), (5, 30)])
    assert [(x.diyanet, x.shamela, x.iliski) for x in b] == [
        ((1,), (10,), "tam"),
        ((2,), (11, 12), "parca"),
        ((3, 4), (20,), "birlesik"),
        ((5,), (30,), "tam"),
    ]


def test_karsilastirma_raporu_sayilari_metin_icermez() -> None:
    ar = {n: f"ابجد{FATHA} هوز {n}" for n in (1, 2, 3, 4, 5)}
    sh = {
        10: ar[1],  # tam, esit
        11: "ابجد هوز",  # ayni harf, hareke yok
        12: "ابجد",  # 3 icin parca: 12 + 13
        13: "هوز",
        14: "ابجد هوز ابجد هوز",  # 4 ve 5 birlesik
        15: "yok sayilacak sayisiz numara",
    }
    cilt = {1: 2, 2: 2, 3: 3, 4: 3, 5: 3}
    r = h.karsilastirma_raporu(
        epub=ar,
        cilt=cilt,
        shamela=sh,
        baglar=[(1, 10), (2, 11), (3, 12), (3, 13), (4, 14), (5, 14)],
    )
    genel = r["genel"]
    assert isinstance(genel, dict)
    assert genel["hadis"] == 5 and genel["katlanmis_esit"] == 5
    assert r["diyanetsiz_shamela_numaralari"] == [15]
    assert r["shamelasiz_diyanet"] == []
    assert r["esik"] is None
    iliski = r["iliski"]
    assert isinstance(iliski, dict)
    assert (iliski["tam"]["hadis"], iliski["parca"]["hadis"], iliski["birlesik"]["hadis"]) == (
        2,
        1,
        2,
    )
    assert genel["hareke_farkli"] == 0
    assert set(r["ciltler"]) == {"2", "3"}  # type: ignore[arg-type]
    assert [satir[0] for satir in r["hadisler"]] == [1, 2, 3, 4, 5]  # type: ignore[union-attr]
    # rapor metin icermez: tum degerler capa, sayi ya da etikettir
    assert "ابجد" not in json.dumps(r, ensure_ascii=False)


def test_karsilastirma_raporu_eksik_baglar_ve_bilinmeyen_numara() -> None:
    r = h.karsilastirma_raporu(
        epub={1: "ابجد", 2: "هوز"}, cilt={1: 2, 2: 2}, shamela={7: "ابجد"}, baglar=[(1, 7)]
    )
    assert r["shamelasiz_diyanet"] == ["h:tecrid:2"]
    with pytest.raises(GirdiHatasi):
        h.karsilastirma_raporu(epub={1: "ا"}, cilt={1: 2}, shamela={}, baglar=[(1, 7)])


# --- ornek secimi ---------------


def _cift(n: int, cilt: int = 2, *, ar: int = 100, tr: int = 150, **ek: object) -> h.Cift:
    alanlar: dict[str, object] = {
        "n": n,
        "cilt": cilt,
        "kaynak": "tecrid-naim",
        "ar_kod_noktasi": ar,
        "tr_kod_noktasi": tr,
        "buhari": (n,),
        "zayif": False,
        "nedenler": (),
        "uyarilar": (),
        "sinyaller": (),
        "tr_arapca_harf": 0,
    }
    alanlar.update(ek)
    return h.Cift(**alanlar)  # type: ignore[arg-type]


def test_cilt_ornegi_bas_orta_son_ve_en_uzun() -> None:
    uyeler = [_cift(n, tr=150 + (1000 if n in (13, 57, 90) else 0)) for n in range(1, 101)]
    secim = dict(h.cilt_ornegi(uyeler))
    assert len(secim) == 30
    tabaka = {t: sorted(n for n, x in secim.items() if x == t) for t in set(secim.values())}
    assert tabaka["bas"] == list(range(1, 9))
    assert tabaka["son"] == list(range(94, 101))
    assert len(tabaka["orta"]) == 7 and all(40 <= n <= 60 for n in tabaka["orta"])
    assert {13, 57, 90} <= set(tabaka["en_uzun"]) | set(tabaka["orta"])
    assert len(tabaka["en_uzun"]) + len(tabaka["orta"]) == 15
    assert h.cilt_ornegi(uyeler) == h.cilt_ornegi(
        list(reversed(uyeler))
    )  # girdi sirasindan bagimsiz


def test_kucuk_cilt_tumunu_alir() -> None:
    assert h.cilt_ornegi([_cift(n) for n in range(1, 11)]) == [(n, "tum") for n in range(1, 11)]


def test_kitap_ornegi_katmanli_sabit_tohumlu() -> None:
    tum = [
        _cift(
            n,
            cilt=2 + n % 3,
            zayif=n % 25 == 0,
            uyarilar=("araya_giren",) if n % 40 == 0 else (),
        )
        for n in range(1, 301)
    ]
    secim = h.kitap_ornegi(tum, 7)
    assert len(secim) == 30 and len({n for n, _ in secim}) == 30
    tabaka = [t for _, t in secim]
    assert tabaka.count("zayif") == 4 and tabaka.count("uyarili") <= 6
    assert all(n % 25 == 0 for n, t in secim if t == "zayif")
    assert secim == h.kitap_ornegi(list(reversed(tum)), 7)  # ayni tohum, ayni liste
    assert secim != h.kitap_ornegi(tum, 8)
    cilt_sayilari = {
        c: sum(1 for n, t in secim if t == "kesin" and 2 + n % 3 == c) for c in (2, 3, 4)
    }
    assert max(cilt_sayilari.values()) - min(cilt_sayilari.values()) <= 1  # orantili


def test_sinir_sinyalleri_metin_yazmaz() -> None:
    assert h.sinir_sinyalleri("ابجد " * 10, "Deneme tercümesi. " * 5) == ()
    assert "turkce_kucuk_harfle_basliyor" in h.sinir_sinyalleri("ابجد", "deneme sözcükler yer.")
    assert "turkce_cumle_sonu_yok" in h.sinir_sinyalleri("ابجد", "Deneme sözcükler yer")
    assert "turkce_buhari_isareti_kaldi" in h.sinir_sinyalleri("ابجد", "Deneme. {B12 Buhârî}")
    assert "turkce_buhari_isareti_kaldi" not in h.sinir_sinyalleri("ابجد", "Deneme {ek söz} yer.")
    assert "uzunluk_orani_disi" in h.sinir_sinyalleri("ا" * 100, "Deneme." + "x" * 700 + ".")
    assert h.sinir_sinyalleri("", "") == ("arapca_bos", "turkce_bos")


def test_ciftler_eksik_ya_da_yinelenen_numarada_girdi_hatasi() -> None:
    def ar(n: int) -> dict[str, object]:
        return {"anchor": f"h:tecrid:{n}", "text": "ابجد", "attrs": {"cilt": 2, "buhari": [n]}}

    def tr(n: int) -> tuple[str, dict[str, object]]:
        return "tecrid-naim", {"anchor": f"ht:naim:tecrid:{n}", "text": "Deneme.", "attrs": {}}

    assert [c.n for c in h.ciftler([ar(1), ar(2)], [tr(1), tr(2)])] == [1, 2]
    with pytest.raises(GirdiHatasi):
        h.ciftler([ar(1), ar(2)], [tr(1)])
    with pytest.raises(GirdiHatasi):
        h.ciftler([ar(1), ar(1)], [tr(1)])
    with pytest.raises(GirdiHatasi):
        h.ciftler([ar(1)], [tr(1), tr(1)])


def test_kapi2_numara_yinelenen_ve_bozuk_karakter() -> None:
    liste = [_cift(n, cilt=2) for n in (1, 2, 3)] + [_cift(n, cilt=3) for n in (4, 6)]
    metinler = {n: ("ابجد", "Deneme.") for n in (1, 2, 3, 4, 6)}
    sonuc = h.kapi2_ciltleri(liste, metinler, 6)
    c3 = sonuc["3"]
    assert isinstance(c3, dict)
    assert c3["numara_yakalama"]["gecti"] is False  # 4 ile 6 arasinda 5 eksik: 2/3 < %99
    assert sonuc["2"]["numara_yakalama"]["gecti"] is True  # type: ignore[index]
    assert sonuc["2"]["bozuk_karakter"]["gecti"] is True  # type: ignore[index]
    assert sonuc["toplu"]["numara_yakalama"]["gecti"] is False  # type: ignore[index]  # 5/6
    metinler[2] = ("ابجد", "Deneme �.")
    bozuk = h.kapi2_ciltleri(liste, metinler, 6)["2"]
    assert bozuk["bozuk_karakter"]["gecti"] is False  # type: ignore[index]


# --- komutlar (sentetik zincir) ----------------------------------------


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


def test_komutlar_zincir_yokken_cikis_2(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    for komut in ("hadis-ornek", "hadis-shamela"):
        sonuc = calistir(k, "qa", komut)
        assert sonuc.exit_code == 2, sonuc.output


def test_hadis_shamela_ve_hadis_ornek_komutlari(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = hadis_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    raporlar = k.veri_kok / "reports"

    kuru = basarili(k, "qa", "hadis-shamela", "--dry-run")
    assert "dry-run" in kuru.output
    assert not (raporlar / h.SHAMELA_RAPORU).exists()
    basarili(k, "qa", "hadis-shamela")
    rapor = json.loads((raporlar / h.SHAMELA_RAPORU).read_bytes())
    assert rapor["esik"] is None
    assert rapor["genel"]["hadis"] == 4
    assert rapor["diyanetsiz_shamela_numaralari"] == [
        5
    ]  # fiksturdeki Diyanet karsiliksiz editor eki
    assert [satir[0] for satir in rapor["hadisler"]] == [1, 2, 3, 4]
    ilk = rapor["hadisler"][0]
    assert ilk[rapor["kolonlar"].index("katlanmis_esit")] == 1  # ozel kodlar da ayni harfe cozulur

    basarili(k, "qa", "hadis-ornek", "--dry-run")
    assert not (raporlar / h.CILT_RAPORU).exists()
    basarili(k, "qa", "hadis-ornek")
    cilt = json.loads((raporlar / h.CILT_RAPORU).read_bytes())
    assert list(cilt["ciltler"]) == ["2"]
    c2 = cilt["ciltler"]["2"]
    assert c2["ornek_adedi"] == 4 and c2["sinir_hatasi_okuma"]["durum"] == "bekliyor"
    assert c2["kapi2"]["numara_yakalama"]["gecti"] is True
    assert cilt["kapi2_toplu"]["bulunan"] == 4
    kitap = json.loads((raporlar / h.KITAP_RAPORU).read_bytes())
    assert kitap["evren"] == 4 and kitap["ornek_adedi"] == 4
    capalar = sorted(e["arapca_capa"] for e in kitap["ornek"])
    assert capalar == [f"h:tecrid:{n}" for n in (1, 2, 3, 4)]

    # idempotent: ayni girdiden ayni rapor baytlari
    onceki = (raporlar / h.CILT_RAPORU).read_bytes(), (raporlar / h.KITAP_RAPORU).read_bytes()
    basarili(k, "qa", "hadis-ornek")
    assert (
        (raporlar / h.CILT_RAPORU).read_bytes(),
        (raporlar / h.KITAP_RAPORU).read_bytes(),
    ) == onceki
    # rapor metin icermez
    for ad in (h.CILT_RAPORU, h.KITAP_RAPORU, h.SHAMELA_RAPORU):
        assert "Deneme" not in (raporlar / ad).read_text(encoding="utf-8")


def test_kitap_ornegi_kucuk_evrende_tamamlanir() -> None:
    kucuk = [_cift(n) for n in range(1, 5)]
    assert [n for n, _ in h.kitap_ornegi(kucuk, 1)] == [1, 2, 3, 4]
    # temiz havuz yetmeyince kalan ciftler hash sirasiyla tamamlanir (zayif dahil edilmez)
    karisik = [_cift(n, zayif=n <= 10) for n in range(1, 41)]
    secim = h.kitap_ornegi(karisik, 3)
    assert len(secim) == 30 and [t for _, t in secim].count("zayif") == 4
