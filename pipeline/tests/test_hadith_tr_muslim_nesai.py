# ruff: noqa: RUF001
"""Muslim (fawaz + Davudoglu DOCX) ve Nesai (ePUB dizgi) Turkcesi (A19.7): SENTETIK veri.

Metinler "Deneme paragrafi" gibi yer tutucudur; hicbir hadis ya da ceviri metni yoktur.
"""

import io
import json
import zipfile

import pytest

from mutalaa_pipeline.export import pg
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import hadis_kutub
from mutalaa_pipeline.ingest import hadith_tr_muslim as muslim
from mutalaa_pipeline.ingest import hadith_tr_nesai as nesai
from mutalaa_pipeline.ingest.hadith_tr import ArapcaKayit


def _arapca(n: int, id_in_book: int, koleksiyon: str, kitap_no: int = 1) -> ArapcaKayit:
    return ArapcaKayit(
        n=n,
        capa=f"h:{koleksiyon}:{n}",
        id_in_book=id_in_book,
        basili=(str(n),),
        kitap_no=kitap_no,
        bab_no=1,
        metin="ء" * 20,
    )


# --- Nesai ----------------------------------------------------------------------------------


def test_nesai_zincir_en_uzun_artan_numara_dizisini_secer() -> None:
    # (paragraf, numara): 900 paragrafi dizi disi, 7 ve 8 zincire girer.
    aday = [(0, 5), (1, 6), (2, 900), (3, 7), (4, 8)]
    assert nesai._zincir(aday) == [(0, 5), (1, 6), (3, 7), (4, 8)]
    assert nesai._zincir([]) == []


def test_nesai_tahric_ayir_sondaki_parantezleri_ayirir() -> None:
    govde, tahric = nesai.tahric_ayir("Deneme paragrafı bir. (Nesâî: 5) (Buhârî: 7)")
    assert govde == "Deneme paragrafı bir."
    assert "Nesâî: 5" in tahric and "Buhârî: 7" in tahric
    # Tahricsiz metin degismez; govde ortasindaki parantez kalir.
    assert nesai.tahric_ayir("Deneme (açıklama) paragrafı.") == ("Deneme (açıklama) paragrafı.", "")
    # Tahricten sonra gelen ara baslik govdeye girmez.
    govde, _ = nesai.tahric_ayir("Deneme paragrafı. (Nesâî: 5) 6- Deneme başlığı")
    assert govde == "Deneme paragrafı."


def test_nesai_birimleri_numaralari_zincirler_ve_basligi_atlar() -> None:
    p = [
        "1- Deneme paragrafı bir.",
        "devam paragrafı bir",
        "2- Deneme paragrafı iki. (Nesâî: 2)",
        "DENEME KİTABI BAŞLIĞI",
        "3- Deneme paragrafı üç.",
    ]
    b = nesai.birimleri(p)
    assert sorted(b) == [1, 2, 3]
    assert b[1].metin == "Deneme paragrafı bir. devam paragrafı bir"
    assert b[2].metin == "Deneme paragrafı iki." and b[2].tahric.startswith("(Nesâî")
    assert b[3].tahric == "" and not b[3].onarildi


def test_nesai_birimleri_bilinen_yanlis_basili_numarayi_onarir() -> None:
    p = [f"{n}- Deneme paragrafı {n}." for n in (1541, 1442, 1543)]
    b = nesai.birimleri(p)
    assert sorted(b) == [1541, 1542, 1543]
    assert b[1542].onarildi and not b[1541].onarildi


def _nesai_ham(monkeypatch: pytest.MonkeyPatch, p: list[str]) -> bytes:
    monkeypatch.setattr(nesai, "paragraflar", lambda ham: p)
    return b"x"


def test_nesai_esle_hizalama_varyant_zayif_ve_eksik(monkeypatch: pytest.MonkeyPatch) -> None:
    ham = _nesai_ham(
        monkeypatch,
        ["1- Deneme paragrafı bir.", "2- Deneme paragrafı iki. (Nesâî: 3)", "3- Deneme üç."],
    )
    arapca = [_arapca(i, 100 + i, "nesai") for i in (1, 2, 3, 4)]
    kararlar: dict[str, object] = {
        "hizalama": {"101": 1, "102": 2, "103": 2},
        "varyant": {"103": 102},
        "zayif": {"101": ["tercume_cok_kisa"]},
        "uyari": {"102": ["elle_duzeltildi"]},
        "cevirisiz": {},
    }
    bag, cevirisiz, ay = nesai.esle(ham, arapca, kararlar)
    assert cevirisiz == []
    assert [bool(b.parcalar) for b in bag] == [True, True, True, False]
    assert bag[0].nedenler == ("tercume_cok_kisa",)
    assert bag[1].uyarilar == ("elle_duzeltildi",) and "elle_isaretli" in bag[1].nedenler
    # Varyant: ayri birim (ayri parca kimligi), ayni Turkce metin, nedeni isaretli.
    assert bag[2].parcalar[0].kimlik == "2@103" and bag[1].parcalar[0].kimlik == "2@102"
    assert bag[2].parcalar[0].metin == bag[1].parcalar[0].metin
    assert "varyant_paylasimli" in bag[2].nedenler
    assert bag[0].parcalar[0].mutercim == "belirsiz" and bag[0].parcalar[0].kaynak == nesai.SLUG
    assert ay["ceviri_birimi"] == 3 and ay["tahricli_birim"] == 1
    assert ay["kullanilmayan_turkce_numara"] == [3]
    assert ay["varyant"] == 1


def test_nesai_esle_gecersiz_kararlari_reddeder(monkeypatch: pytest.MonkeyPatch) -> None:
    ham = _nesai_ham(monkeypatch, ["1- Deneme paragrafı bir."])
    arapca = [_arapca(1, 101, "nesai")]
    with pytest.raises(GirdiHatasi, match="bilinmeyen idInBook"):
        nesai.esle(ham, arapca, {"hizalama": {"999": 1}})
    with pytest.raises(GirdiHatasi, match="olmayan Turkce numara"):
        nesai.esle(ham, arapca, {"hizalama": {"101": 5}})
    with pytest.raises(GirdiHatasi, match="tam sayi"):
        nesai.esle(ham, arapca, {"hizalama": {"101": "1"}})


# --- Muslim ---------------------------------------------------------------------------------


def test_muslim_kes_serh_ve_editor_notunu_atar() -> None:
    govde = "Bize Deneme paragrafı rivayet etti. Deneme sözü."
    assert muslim.kes(govde + " İzah 123 de") == govde
    assert muslim.kes(govde + " İZAH’TAN SONRA DA HADİS VAR") == govde
    assert muslim.kes(govde + " Diğer tahric edenler: Deneme") == govde
    assert muslim.kes(govde + " izah: Deneme açıklaması") == govde
    # Bastaki editor imi atilir; ilk 20 karakter icindeki isaret kesmez.
    assert muslim.kes("{…} " + govde) == govde
    assert muslim.kes("{m-79} " + govde) == govde
    assert muslim.kes("İzah 5 de Deneme") == "İzah 5 de Deneme"


def _fawaz(*hadisler: tuple[object, object, str]) -> bytes:
    veri = {"hadiths": [{"hadithnumber": n, "arabicnumber": f, "text": t} for n, f, t in hadisler]}
    return json.dumps(veri).encode("utf-8")


def test_muslim_fawaz_yuvalari_yer_tutucu_fuad_ve_serh() -> None:
    ham = _fawaz(
        (1, 10, "Bize Deneme paragrafı birdir. Diğer tahric Deneme"),
        (2, 56.03, "BU SAYFA AHMED DAVUDOĞLU ŞERHLİ TERCÜMESİ ŞİMDİLİK YOK"),
        (3, 0, "  "),
    )
    y = muslim.fawaz_yuvalari(ham)
    assert y[1].metin == "Bize Deneme paragrafı birdir." and y[1].fuad == 10 and not y[1].ham_bos
    assert y[2].metin == "" and y[2].fuad == 56 and y[2].ham_bos
    assert y[3].metin == "" and y[3].fuad is None and y[3].ham_bos
    with pytest.raises(GirdiHatasi, match="beklenen bicimde degil"):
        muslim.fawaz_yuvalari(b"{}")
    with pytest.raises(GirdiHatasi, match="beklenen bicimde degil"):
        muslim.fawaz_yuvalari(b"\xff\xfe")


def test_muslim_davudoglu_birimleri_fuad_ve_serh_kesimi() -> None:
    p = [
        (1, "1- (5) Bize Deneme paragrafı bir."),
        (1, "devam paragrafı"),
        (1, "Şerh: Deneme açıklama paragrafı."),
        (1, "2- (6) Bize Deneme paragrafı iki."),
        (1, "(Bize) Deneme paragrafı F'siz."),
        (2, "3- (7) Bize Deneme paragrafı üç."),
    ]
    b = muslim.davudoglu_birimleri(p)
    assert [(x.cilt, x.fuad, x.grup) for x in b] == [(1, 5, 5), (1, 6, 6), (2, 7, 7)]
    assert b[0].metin == "Bize Deneme paragrafı bir. devam paragrafı"
    assert muslim.davudoglu_birimleri([]) == []


def test_muslim_iskelet_ad_karsilastirmasi() -> None:
    assert "bkr" in muslim.ar_iskeleti("بكر")
    assert "bkr" in muslim.tr_iskeleti("Bize Bekir geldi")
    assert muslim.tr_iskeleti("deneme") == set()  # buyuk harfle baslayan sozcuk yok


def test_muslim_esle_gecersiz_kararlari_reddeder() -> None:
    ham = _fawaz((1, 1, "Bize Deneme paragrafı birdir."))
    arapca = [_arapca(1, 101, "muslim")]
    with pytest.raises(GirdiHatasi, match="bilinmeyen idInBook"):
        muslim.esle(ham, [], arapca, {"yonlendirme": {"999": [1]}})
    with pytest.raises(GirdiHatasi, match="yonlendirme"):
        muslim.esle(ham, [], arapca, {"yonlendirme": {"101": "1"}})


# --- DOCX satirlari ve kayit tablosu -----------------------------------------------------------

_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def _docx(*paragraflar: str) -> bytes:
    govde = "".join(f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraflar)
    xml = (
        f'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="{_W}">'
        f"<w:body>{govde}</w:body></w:document>"
    )
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w") as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        z.writestr("word/document.xml", xml)
    return tampon.getvalue()


def test_docx_satirlari_ciltleri_sirayla_ve_bos_paragrafsiz_verir() -> None:
    satirlar = hadis_kutub.docx_satirlari(
        {
            "davudoglu-cilt2.docx": _docx("Deneme paragrafı 3"),
            "davudoglu-cilt1.docx": _docx("Deneme paragrafı 1", "", "Deneme paragrafı 2"),
        }
    )
    assert [(s["cilt"], s["sira"], s["metin"]) for s in satirlar] == [
        (1, 1, "Deneme paragrafı 1"),
        (1, 2, "Deneme paragrafı 2"),
        (2, 3, "Deneme paragrafı 3"),
    ]
    assert {s["koleksiyon"] for s in satirlar} == {"muslim"} and {s["tur"] for s in satirlar} == {
        "paragraf"
    }


def test_kayit_tablosu_muslim_ve_nesai() -> None:
    m = kayitlar.KAYNAKLAR[kayitlar.MUSLIM_DAVUDOGLU]
    n = kayitlar.KAYNAKLAR[kayitlar.NESAI_DIZGI]
    assert m.birim_kaynaklari >= {"muslim-davudoglu", "muslim-davudoglu-docx"}
    assert n.birim_kaynaklari >= {"nesai-dizgi"}
    assert kayitlar.MUSLIM_DOCX in kayitlar.YARDIMCI_KAYNAKLAR
    assert len(kayitlar.YARDIMCI_KAYNAKLAR[kayitlar.MUSLIM_DOCX]) == 9
    assert pg.EK_KAYNAKLAR["muslim-davudoglu"] == ("muslim-davudoglu-docx",)
    assert pg.EK_KAYNAKLAR["nesai-dizgi"] == ()
    assert nesai.SLUG == kayitlar.NESAI_DIZGI and muslim.SLUG == kayitlar.MUSLIM_DAVUDOGLU
    assert muslim.DOCX_SLUG == kayitlar.MUSLIM_DOCX


def test_nesai_esle_ikinci_tarama_onayi_nedenleri_kaldirir(monkeypatch: pytest.MonkeyPatch) -> None:
    ham = _nesai_ham(monkeypatch, ["1- Deneme paragrafı bir.", "2- Deneme paragrafı iki."])
    arapca = [_arapca(i, 100 + i, "nesai") for i in (1, 2, 3)]
    kararlar: dict[str, object] = {
        "hizalama": {"101": 1, "102": 2, "103": 2},
        "varyant": {"103": 102},
        "zayif": {"101": ["tercume_cok_kisa"], "103": ["komsu_belirgin_ustun"]},
        "onay": {"101": "iki-tarama", "103": "iki-tarama"},
    }
    bag, _, _ = nesai.esle(ham, arapca, kararlar)
    assert bag[0].nedenler == () and bag[0].sinyaller == ("hizalama", "ocr_onay")
    # Onayli varyant: neden kalkar, ortak tercume uyari olarak kalir.
    assert bag[2].nedenler == () and bag[2].uyarilar == ("varyant_paylasimli",)
    # Onaysiz kayit eskisi gibi.
    assert bag[1].sinyaller == ("hizalama",) and bag[1].nedenler == ()
    with pytest.raises(GirdiHatasi, match="bilinmeyen idInBook"):
        nesai.esle(ham, arapca, {"hizalama": {"101": 1}, "onay": {"999": "iki-tarama"}})


def test_muslim_dv_atla_bilinmeyen_kaydi_reddeder() -> None:
    ham = _fawaz((1, 1, "Bize Deneme paragrafı birdir."))
    with pytest.raises(GirdiHatasi, match="dv_atla"):
        muslim.esle(ham, [], [_arapca(1, 101, "muslim")], {"dv_atla": {"999": "gerekce"}})


def test_muslim_kes_bastaki_cilt_imi() -> None:
    assert muslim.kes("m-70 Bize Deneme paragrafı birdir.") == "Bize Deneme paragrafı birdir."
