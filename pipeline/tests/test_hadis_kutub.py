"""Kutub-i Sitte Arapca taban hatti (A19.7): okuyucular, hizalama, numara, bab, zincir.

Tum metinler SENTETIK yer tutucudur.
"""

import json
from pathlib import Path

import pytest
from hadis_kutub_yardimci import (
    AYRIK_HEMZE,
    KutubKoku,
    ab_json,
    bab_basligi,
    cumle,
    fawaz_json,
    ingilizce_cumle,
    kitap_basligi,
    kutub_koku_kur,
    openiti_md,
)
from typer.testing import CliRunner, Result

from mutalaa_pipeline import cli
from mutalaa_pipeline.adimlar.hadis import kilit_baytlari, kutub_numara_satirlari
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import hadis_kutub
from mutalaa_pipeline.ingest.hadis_kutub_hizala import (
    NEDEN_BOLUNMUS,
    NEDEN_KANITSIZ,
    NEDEN_KARSILIKSIZ,
    NEDEN_KESIRLI,
    kitabi_isle,
    numara_baglari,
)
from mutalaa_pipeline.ingest.hadis_kutub_oku import (
    ab_oku,
    fawaz_oku,
    normalize_en,
    openiti_oku,
)

runner = CliRunner()
SLUG = kayitlar.HADIS_AHMEDBASET


def isle(
    metinler: list[str],
    fawaz: list[tuple[str, str]],
    kisa: str = "bukhari",
    *,
    openiti: list[tuple[int, str]] | None = None,
    bolumler: list[int | None] | None = None,
    babler: list[tuple[str | None, list[tuple[int, str]]]] | None = None,
) -> list[object]:
    """Tek kitabi isler; `(birimler, ozet)` dondurur."""
    ab = ab_oku(ab_json(metinler, bolumler=bolumler), "x.json")
    fw = fawaz_oku(fawaz_json(fawaz), "y.json")
    blok = openiti or []
    yapi = openiti_oku(
        openiti_md(
            kisa, [(kitap_basligi(0), babler or [(bab_basligi(0), blok or [(1, "x")])])]
        ).decode("utf-8"),
        kisa,
        "z.mARkdown",
    )
    sonuc = kitabi_isle(ab, fw, yapi, openiti_numara_guvenilir=kisa != "muslim")
    return [sonuc.birimler, sonuc.ozet]


# --- okuyucular -----------------------------------------------------------------------------


def test_ab_metni_kod_noktasi_aynen_ve_mukaddime_basa_alinir() -> None:
    metinler = [AYRIK_HEMZE + " " + cumle(1), cumle(2), cumle(3)]
    ab = ab_oku(ab_json(metinler, bolumler=[1, 2, 0]), "m.json")
    assert [k.id_in_book for k in ab.kayitlar] == [3, 1, 2]  # chapterId 0 basta
    assert ab.kayitlar[1].metin == metinler[0]  # NFC yok: ayrik hemze duruyor
    assert AYRIK_HEMZE in ab.kayitlar[1].metin


def test_ab_bicim_hatalari_reddedilir() -> None:
    with pytest.raises(GirdiHatasi):
        ab_oku(b"{}", "a.json")
    with pytest.raises(GirdiHatasi):
        ab_oku(b"\xff\xfe", "a.json")
    yinelenen = json.loads(ab_json([cumle(1), cumle(2)]))
    yinelenen["hadiths"][1]["idInBook"] = 1
    with pytest.raises(GirdiHatasi):
        ab_oku(json.dumps(yinelenen).encode(), "a.json")


def test_fawaz_numara_yazildigi_gibi_ve_kesirli_ayrilir() -> None:
    kayit = fawaz_oku(fawaz_json([("5", cumle(1)), ("5.1", cumle(2)), ("6", "")]), "f.json")
    assert [(k.numara, k.tam) for k in kayit] == [("5", True), ("5.1", False), ("6", True)]
    assert kayit[2].norm == ""  # bos metinli yuva


@pytest.mark.parametrize(
    "numara",
    [
        "1e5",  # ustel gosterim
        "1E5",
        "1e99999",  # Decimal'de InvalidOperation degil, buyuk us
        "1_000",  # alt cizgi
        " 5",  # bosluk
        "5 ",
        "5\n",
        "+5",
        "-5",
        ".5",
        "5.",
        "5.1.2",
        "\u0665",  # Arapca-Hint rakami (Decimal kabul eder)
        "\uff15",  # tam genislikte 5
        "NaN",
        "Infinity",
        "",
    ],
)
def test_fawaz_gevsek_hadithnumber_reddedilir(numara: str) -> None:
    ham = json.dumps({"hadiths": [{"hadithnumber": numara, "text": cumle(1)}]}).encode("utf-8")
    with pytest.raises(GirdiHatasi, match="hadithnumber"):
        fawaz_oku(ham, "f.json")


def test_fawaz_json_sayi_gosterimleri_kati_desene_uyar() -> None:
    ham = b'{"hadiths": [{"hadithnumber": 1e5, "text": "x"}]}'
    with pytest.raises(GirdiHatasi, match="hadithnumber"):
        fawaz_oku(ham, "f.json")  # JSON sayisi 1e5: parse_float dizgesi "1e5"
    ham = b'{"hadiths": [{"hadithnumber": 12.0, "text": "x"}, {"hadithnumber": 7, "text": "y"}]}'
    assert [k.numara for k in fawaz_oku(ham, "f.json")] == ["12", "7"]


def test_openiti_kitap_bab_ve_numarali_bloklar() -> None:
    md = openiti_md(
        "bukhari",
        [
            (
                kitap_basligi(1),
                [
                    (bab_basligi(1), [(1, cumle(1)), (2, cumle(2))]),
                    (bab_basligi(2), [(3, cumle(3))]),
                ],
            )
        ],
    ).decode("utf-8")
    yapi = openiti_oku(md, "bukhari", "b.mARkdown")
    assert [(b.no, b.kitap, b.bab) for b in yapi.bloklar] == [(1, 1, 1), (2, 1, 1), (3, 1, 2)]
    assert list(yapi.kitaplar) == [1] and list(yapi.babler) == [(1, 1), (1, 2)]


@pytest.mark.parametrize("kisa", ["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah"])
def test_openiti_her_kitabin_isaret_duzeyi(kisa: str) -> None:
    md = openiti_md(kisa, [(kitap_basligi(1), [(bab_basligi(1), [(7, cumle(7))])])]).decode("utf-8")
    yapi = openiti_oku(md, kisa, "k.mARkdown")
    assert [(b.no, b.kitap, b.bab) for b in yapi.bloklar] == [(7, 1, 1)]


# --- numara ---------------------------------------------------------------------------------


def test_numara_kaymaz_birlesik_kesirli_ve_karsiliksiz() -> None:
    a, b, c, d, e = (cumle(n) for n in (1, 2, 3, 4, 5))
    # fawaz: 1=a, 2=b, 3=b (ayni metin: birlesik), 4=c, 4.1=d (yalniz kesirli)
    birimler, ozet = isle(
        [a, b, c, d, e],
        [("1", a), ("2", b), ("3", b), ("4", c), ("4.1", d)],
    )
    nlar = {x.id_in_book: x for x in birimler}  # type: ignore[attr-defined]
    assert [nlar[i].n for i in (1, 2, 3)] == [1, 2, 4]  # 3 numarasi bos kalir; kimse kaymaz
    assert nlar[2].basili == ("2", "3")
    assert nlar[4].ek_neden == NEDEN_KESIRLI and nlar[4].n == 5  # tabanin son numarasi 4
    assert nlar[4].basili == ("4.1",)
    assert nlar[5].ek_neden == NEDEN_KARSILIKSIZ and nlar[5].n == 6
    assert ozet["ek_numara_araligi"] == [5, 6]  # type: ignore[index]
    baglar = numara_baglari(birimler)  # type: ignore[arg-type]
    assert ("2", 2, "birlesik", 0) in baglar and ("3", 2, "birlesik", 1) in baglar
    assert ("4.1", 5, "tam", 0) in baglar
    assert not any(n == 6 for _, n, _, _ in baglar)  # karsiliksiz kaydin basili numarasi yok


def test_ek_numaralar_idinbook_sirasiyla_ve_araya_kayit_eklenince_numara_degismez() -> None:
    metinler = [cumle(n) for n in range(1, 7)]
    fw = [("1", metinler[0]), ("2", metinler[1]), ("3", metinler[3])]
    # AB: 1,2, (3. kayit fawaz'da yok), 4, (5 ve 6 yok)
    ilk, _ = isle(metinler[:4] + metinler[4:], fw)
    nlar = {x.id_in_book: x.n for x in ilk}  # type: ignore[attr-defined]
    assert (nlar[1], nlar[2], nlar[4]) == (1, 2, 3)
    assert [nlar[i] for i in (3, 5, 6)] == [4, 5, 6]  # idInBook sirasiyla
    # fawaz'a bir numara daha eklenince yalniz eklenenler yer degistirir; basili numaralar sabit
    fw2 = [*fw, ("4", metinler[2])]
    ikinci, _ = isle(metinler, fw2)
    n2 = {x.id_in_book: x.n for x in ikinci}  # type: ignore[attr-defined]
    assert (n2[1], n2[2], n2[4], n2[3]) == (1, 2, 3, 4)


def test_bolunmus_kayit_numarayi_paylasir_ikincisi_ek_numara_alir() -> None:
    a, c = cumle(1), cumle(3)
    p1, p2 = cumle(10), cumle(11)
    birimler, _ = isle([a, p1, p2, c], [("1", a), ("2", p1 + " " + p2), ("3", c)])
    nlar = {x.id_in_book: x for x in birimler}  # type: ignore[attr-defined]
    assert nlar[2].n == 2 and nlar[3].ek_neden == NEDEN_BOLUNMUS and nlar[3].n == 4
    baglar = numara_baglari(birimler)  # type: ignore[arg-type]
    assert ("2", 2, "parca", 0) in baglar and ("2", 4, "parca", 1) in baglar


def test_bos_fawaz_yuvasi_ve_openiti_ayni_numara_ile_numara_alir() -> None:
    a, b1, b2, c = cumle(1), cumle(2), cumle(3), cumle(4)
    # fawaz: 1=a, 2=bos yuva, 3=c; AB'de iki kayit (b1, b2) bu bosluga denk gelir:
    # sayilar esit degil, sira ile eslesme yok. OpenITI yalniz bos yuvadaki
    # numarayi (2) b1'e verir; b2 tabana eklenir.
    birimler, ozet = isle(
        [a, b1, b2, c],
        [("1", a), ("2", ""), ("3", c)],
        openiti=[(1, a), (2, b1), (3, b2), (4, c)],
        babler=[(bab_basligi(0), [(1, a), (2, b1), (3, b2), (4, c)])],
    )
    nlar = {x.id_in_book: x for x in birimler}  # type: ignore[attr-defined]
    assert nlar[2].n == 2 and nlar[2].numara_kaynagi == "fawaz+openiti" and nlar[2].ek_neden is None
    assert nlar[3].ek_neden == NEDEN_KARSILIKSIZ and nlar[3].n == 4  # 3 numarali yuva dolu degil
    assert nlar[4].n == 3
    assert ozet["tanik_ile_atanan"] == 1  # type: ignore[index]


def test_openiti_numarasi_bos_yuva_degilse_ya_da_muslimde_kullanilmaz() -> None:
    a, b, c = cumle(1), cumle(2), cumle(3)
    # fawaz'da 2 numarasi hic yok (yuva bile degil): OpenITI numara vermez
    birimler, _ = isle(
        [a, b, c],
        [("1", a), ("3", c)],
        openiti=[(1, a), (2, b), (3, c)],
        babler=[(bab_basligi(0), [(1, a), (2, b), (3, c)])],
    )
    nlar = {x.id_in_book: x for x in birimler}  # type: ignore[attr-defined]
    assert nlar[2].ek_neden == NEDEN_KARSILIKSIZ and nlar[2].n == 4
    # Muslim: OpenITI numarasi Darussalam degildir; bos yuvaya numara vermez
    b2, d = cumle(8), cumle(9)
    birimler, ozet = isle(
        [a, b, b2, d],
        [("1", a), ("2", ""), ("3", d)],
        "muslim",
        openiti=[(1, a), (2, b), (3, b2), (4, d)],
        babler=[(bab_basligi(0), [(1, a), (2, b), (3, b2), (4, d)])],
    )
    nlar = {x.id_in_book: x for x in birimler}  # type: ignore[attr-defined]
    assert nlar[2].ek_neden == NEDEN_KARSILIKSIZ and nlar[3].ek_neden == NEDEN_KARSILIKSIZ
    assert ozet["tanik_ile_atanan"] == 0  # type: ignore[index]


# --- kanit kurali: bos fawaz yuvasi ------------------------------------------------------------


def muslim_isle(
    metinler: list[str], fawaz: list[tuple[str, str]], en: list[str], tanik: list[tuple[str, str]]
) -> object:
    ab = ab_oku(ab_json(metinler, ingilizce=en), "x.json")
    fw = fawaz_oku(fawaz_json(fawaz), "y.json")
    ing = fawaz_oku(fawaz_json(tanik), "e.json", normalize_en)
    yapi = openiti_oku(
        openiti_md("muslim", [(kitap_basligi(0), [(bab_basligi(0), [(1, "x")])])]).decode("utf-8"),
        "muslim",
        "z.mARkdown",
    )
    return kitabi_isle(ab, fw, yapi, openiti_numara_guvenilir=False, ingilizce=ing)


def test_muslim_bos_yuva_yalniz_konumla_dolmaz_ingilizce_tanikla_dolar() -> None:
    a, b, c = cumle(1), cumle(2), cumle(3)
    en = [ingilizce_cumle(n) for n in (1, 2, 3)]
    fawaz = [("1", a), ("2", ""), ("3", c)]
    # tanikta da 2 numarasi bos: tek kayit tek yuva olsa da numara verilmez
    sonuc = muslim_isle([a, b, c], fawaz, en, [("1", en[0]), ("2", ""), ("3", en[2])])
    ikinci = {x.id_in_book: x for x in sonuc.birimler}[2]  # type: ignore[attr-defined]
    assert ikinci.ek_neden == NEDEN_KANITSIZ and ikinci.n == 4 and ikinci.basili == ()
    assert sonuc.ozet["bos_yuva"] == {  # type: ignore[attr-defined]
        "toplam": 1,
        "dolan": 0,
        "kalan_tanik_metni_yok": 1,
        "kalan_eslesen_kayit_yok": 0,
    }
    # tanik ayni numarada ayni metni veriyorsa numara atanir
    sonuc = muslim_isle([a, b, c], fawaz, en, [("1", en[0]), ("2", en[1]), ("3", en[2])])
    ikinci = {x.id_in_book: x for x in sonuc.birimler}[2]  # type: ignore[attr-defined]
    assert ikinci.n == 2 and ikinci.ek_neden is None and ikinci.ingilizce_tanigi == "uyumlu"


def test_muslim_uyumsuz_ve_bos_tanik_raporlanir() -> None:
    a, b = cumle(1), cumle(2)
    en = [ingilizce_cumle(1), ingilizce_cumle(2)]
    sonuc = muslim_isle([a, b], [("1", a), ("2", b)], en, [("1", ingilizce_cumle(50)), ("2", "")])
    assert sonuc.ozet["ingilizce_tanigi"] == {"tanik_bos": 1, "uyumsuz": 1}  # type: ignore[attr-defined]
    assert [x.n for x in sonuc.birimler] == [1, 2]  # type: ignore[attr-defined]  # numara degismez


def test_bolunmus_bos_yuva_birlesik_tanik_metniyle_dolar() -> None:
    a, c = cumle(1), cumle(4)
    b1, b2 = cumle(2, 20), cumle(3, 24)
    birimler, ozet = isle(
        [a, b1, b2, c],
        [("1", a), ("2", ""), ("3", c)],
        babler=[(bab_basligi(0), [(1, a), (2, b1 + " " + b2), (3, c)])],
    )
    nlar = {x.id_in_book: x for x in birimler}  # type: ignore[attr-defined]
    assert nlar[2].n == 2 and nlar[2].ek_neden is None
    assert nlar[3].n == 4 and nlar[3].ek_neden == NEDEN_BOLUNMUS
    baglar = numara_baglari(birimler)  # type: ignore[arg-type]
    assert ("2", 2, "parca", 0) in baglar and ("2", 4, "parca", 1) in baglar
    assert ozet["tanik_ile_atanan"] == 1  # type: ignore[index]


# --- bab ------------------------------------------------------------------------------------


def test_bab_numaraya_ve_metne_gore_baglanir_bulunamayan_bos_kalir() -> None:
    m = [cumle(n) for n in range(1, 5)]
    babler = [
        (bab_basligi(1), [(1, m[0]), (2, m[1])]),
        (bab_basligi(2), [(3, m[2])]),  # 4. hadis OpenITI'de yok
    ]
    birimler, ozet = isle(m, [(str(n), t) for n, t in enumerate(m, 1)], babler=babler)
    bab = [(x.id_in_book, x.bab_no) for x in birimler]  # type: ignore[attr-defined]
    assert bab[:3] == [(1, 1), (2, 1), (3, 2)]
    assert bab[3][1] is None  # uydurma yok
    assert ozet["bab_baglanan"] == 3 and ozet["bab_orani"] == 0.75  # type: ignore[index]
    assert {x.bab_adi for x in birimler if x.bab_no == 1} == {  # type: ignore[attr-defined]
        " ".join(bab_basligi(1).split())
    }


def test_bab_no_bolumde_birden_cok_openiti_kitabi_olsa_da_tekildir() -> None:
    m = [cumle(n) for n in range(1, 9)]
    md = openiti_md(
        "bukhari",
        [
            (kitap_basligi(1), [(bab_basligi(1), [(n, m[n - 1]) for n in (1, 2, 3, 4)])]),
            (kitap_basligi(2), [(bab_basligi(2), [(n, m[n - 1]) for n in (5, 6, 7, 8)])]),
        ],
    ).decode("utf-8")
    ab = ab_oku(ab_json(m), "x.json")  # tek bolum, iki OpenITI kitabi
    fw = fawaz_oku(fawaz_json([(str(n), t) for n, t in enumerate(m, 1)]), "y.json")
    sonuc = kitabi_isle(ab, fw, openiti_oku(md, "bukhari", "z"), openiti_numara_guvenilir=True)
    assert [b.bab_no for b in sonuc.birimler] == [1, 1, 1, 1, 2, 2, 2, 2]
    assert len({b.bab_no for b in sonuc.birimler}) == 2


# --- kayit tablosu, kilit ve satirlar -----------------------------------------------------------


def test_kayit_tablosu_alti_koleksiyon_ve_kapilar() -> None:
    k = kayitlar.KAYNAKLAR[SLUG]
    assert k.koleksiyonlar == ("buhari", "muslim", "ebu-davud", "tirmizi", "nesai", "ibn-mace")
    assert k.taban_sistemi("muslim") == "darussalam" and k.taban_sistemi("nesai") == "kaynak-baski"
    assert kayitlar.kapilar(k) == kayitlar.HADIS_KAPILARI  # altisinin de Turkcesi kayitli
    assert kayitlar.kapilar(kayitlar.KAYNAKLAR["tecrid-ar"]) == kayitlar.HADIS_KAPILARI
    assert kayitlar.yardimci_mi(kayitlar.HADIS_FAWAZ) and not kayitlar.hadis_mi(
        kayitlar.HADIS_OPENITI
    )
    assert all(
        d.ab_dosya.endswith(".json") and d.openiti_dosya.endswith(".mARkdown")
        for d in kayitlar.KUTUB_KITAPLARI
    )


def test_kilit_koleksiyon_sonra_numara_sirasinda_yazilir() -> None:
    kilit = {
        SLUG: {
            "h:muslim:2": ["a", "2", "x"],
            "h:buhari:10": ["a", "10", "x"],
            "h:buhari:9": ["a", "9", "x"],
        }
    }
    metin = kilit_baytlari(kilit).decode()
    assert metin.index("h:buhari:9") < metin.index("h:buhari:10") < metin.index("h:muslim:2")


def test_numara_satiri_gecersizse_reddedilir() -> None:
    k = kayitlar.KAYNAKLAR[SLUG]
    iyi = {"numaralar": [["3", "tam", 0]]}
    assert kutub_numara_satirlari(k, [("h:buhari:3", iyi)])[0]["system"] == "kaynak-baski"
    for kotu in ({"numaralar": [["3", "bilinmeyen", 0]]}, {"numaralar": "x"}, {}):
        with pytest.raises(GirdiHatasi):
            kutub_numara_satirlari(k, [("h:buhari:3", kotu)])
    with pytest.raises(GirdiHatasi):
        kutub_numara_satirlari(k, [("h:tecrid:3", iyi)])


def test_kararlar_dosyasi_okunur_ve_bozuksa_reddedilir(tmp_path: Path) -> None:
    yol = tmp_path / "k.json"
    yol.write_text(
        json.dumps(
            {
                "surum": 1,
                "istisnalar": [
                    {"anchor": "h:buhari:1", "konum": 4, "kod_noktasi": "U+0009", "neden": "x"}
                ],
            }
        ),
        encoding="utf-8",
    )
    assert hadis_kutub.kararlar_oku(yol) == {("h:buhari:1", 4, 9)}
    yol.write_text(json.dumps({"istisnalar": [{"anchor": "h:buhari:1"}]}), encoding="utf-8")
    with pytest.raises(GirdiHatasi):
        hadis_kutub.kararlar_oku(yol)
    assert hadis_kutub.kararlar_oku()  # depodaki gozden gecirilmis tablo


# --- komut zinciri ----------------------------------------------------------------------------


def calistir(k: KutubKoku, *arguman: str) -> Result:
    return runner.invoke(cli.app, [*arguman, "--config", str(k.config), "--kok", str(depo_koku())])


def basarili(k: KutubKoku, *arguman: str) -> Result:
    sonuc = calistir(k, *arguman)
    assert sonuc.exit_code == 0, (arguman, sonuc.output)
    return sonuc


def zincir_kur(k: KutubKoku) -> None:
    for slug in (*kayitlar.KAYNAKLAR[SLUG].yardimcilar, SLUG):
        basarili(k, "ingest", "hadis", "--source", slug)
    basarili(k, "normalize", "--source", SLUG)
    basarili(k, "anchor", "--source", SLUG, "--kilit-olustur")


def satirlar(k: KutubKoku, slug: str, ad: str = "units.jsonl") -> list[dict[str, object]]:
    for klasor in sorted((k.veri_kok / "staged" / slug).iterdir(), reverse=True):
        manifest = json.loads((klasor / "manifest.json").read_bytes())
        if manifest["adim"] == "anchor":
            return [json.loads(x) for x in (klasor / ad).read_bytes().splitlines()]
    raise AssertionError("anchor calismasi yok")


def test_zincir_dort_kapiyi_gecer_ve_cikti_biçimi(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    sonuc = basarili(k, "qa", "run", "--source", SLUG)
    assert "hadis-karsilik" not in sonuc.output  # dort kapi
    birimler = satirlar(k, SLUG)
    assert len(birimler) == 30
    assert birimler[0]["anchor"] == "h:buhari:1" and AYRIK_HEMZE in str(birimler[0]["text"])
    assert {b["anchor"].split(":")[1] for b in birimler} == set(  # type: ignore[attr-defined]
        kayitlar.KAYNAKLAR[SLUG].koleksiyonlar
    )
    ilk = birimler[0]
    assert ilk["metin_durumu"] == "taslak" and ilk["kind"] == "hadis"
    assert ilk["provenance"]["numara"]["tur"] == "baski"  # type: ignore[index]
    assert ilk["attrs"]["baslik_yolu"] == [  # type: ignore[index]
        " ".join(kitap_basligi(0).split()),
        " ".join(bab_basligi(0).split()),
    ]
    konum = satirlar(k, SLUG, "konum.jsonl")
    assert len(konum) == 30 and all(r["bab_no"] == 1 for r in konum)
    numara = satirlar(k, SLUG, "numara.jsonl")
    assert {(r["collection"], r["system"]) for r in numara} == {
        ("buhari", "kaynak-baski"),
        ("muslim", "darussalam"),
        ("ebu-davud", "kaynak-baski"),
        ("tirmizi", "kaynak-baski"),
        ("nesai", "kaynak-baski"),
        ("ibn-mace", "kaynak-baski"),
    }
    assert (
        json.loads(k.capa_kilidi.read_bytes())["kaynaklar"][SLUG]["h:muslim:5"][0] == "darussalam"
    )


def test_yeniden_calistirma_ayni_ciktiyi_verir_ve_kilit_degismez(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    ilk = satirlar(k, SLUG)
    kilit = k.capa_kilidi.read_bytes()
    for adim in (("ingest", "hadis"), ("normalize",), ("anchor",)):
        basarili(k, *adim, "--source", SLUG, "--force")
    assert satirlar(k, SLUG) == ilk
    assert k.capa_kilidi.read_bytes() == kilit


def test_ek_numara_ve_bos_bab_zincirde_isaretlenir(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    metinler = [cumle(n) for n in (1, 2, 3, 4)]
    # 1. kayit fawaz'da da OpenITI'de de yok: tabana eklenir (4 numarasi), bab bos kalir
    fw = fawaz_json([("1", metinler[1]), ("2", metinler[2]), ("3", metinler[3])])
    oi = openiti_md(
        "bukhari",
        [
            (
                kitap_basligi(0),
                [(bab_basligi(0), [(1, metinler[1]), (2, metinler[2]), (3, metinler[3])])],
            )
        ],
    )
    ab = ab_json(metinler, basliklar={1: kitap_basligi(0)})
    k = kutub_koku_kur(tmp_path, monkeypatch, kitaplar={0: (ab, fw, oi)})
    zincir_kur(k)
    basarili(k, "qa", "run", "--source", SLUG)
    buhari = {b["anchor"]: b for b in satirlar(k, SLUG) if str(b["anchor"]).startswith("h:buhari:")}
    assert sorted(buhari) == ["h:buhari:1", "h:buhari:2", "h:buhari:3", "h:buhari:4"]
    ek = buhari["h:buhari:4"]
    assert ek["provenance"]["numara"]["neden"] == "karsiliksiz"  # type: ignore[index]
    assert ek["text"] == metinler[0]
    assert ek["attrs"]["baslik_yolu"] == [" ".join(kitap_basligi(0).split())]  # type: ignore[index]
    assert buhari["h:buhari:1"]["text"] == metinler[1]  # basili numaralar kaymaz
    konum = {r["anchor"]: r for r in satirlar(k, SLUG, "konum.jsonl")}
    assert konum["h:buhari:4"]["bab_no"] is None and konum["h:buhari:3"]["bab_no"] == 1
    numara = [r for r in satirlar(k, SLUG, "numara.jsonl") if r["anchor"] == "h:buhari:4"]
    assert numara == []  # basili numarasi yok: taban sistemde satir yazilmaz


def test_listesiz_latin_harf_g_but_kalir_listedeki_gecer(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    metinler = [cumle(n) for n in range(1, 6)]
    metinler[1] += " v"
    ab = ab_json(metinler, basliklar={1: kitap_basligi(0)})
    fw = fawaz_json([(str(n), m) for n, m in enumerate(metinler, 1)])
    oi = openiti_md(
        "bukhari", [(kitap_basligi(0), [(bab_basligi(0), list(enumerate(metinler, 1)))])]
    )
    k = kutub_koku_kur(tmp_path, monkeypatch, kitaplar={0: (ab, fw, oi)})
    zincir_kur(k)
    sonuc = calistir(k, "qa", "run", "--source", SLUG)
    assert sonuc.exit_code == 1 and "latin harf" in sonuc.output
    konum = len(metinler[1]) - 1
    k.kararlar.write_text(
        json.dumps(
            {
                "surum": 1,
                "istisnalar": [
                    {
                        "anchor": "h:buhari:2",
                        "konum": konum,
                        "kod_noktasi": "U+0076",
                        "neden": "sentetik",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    basarili(k, "qa", "run", "--source", SLUG)
    # kayit metinde yoksa (eskimis) yine kalir
    k.kararlar.write_text(
        json.dumps(
            {
                "surum": 1,
                "istisnalar": [
                    {
                        "anchor": "h:buhari:2",
                        "konum": 0,
                        "kod_noktasi": "U+0076",
                        "neden": "sentetik",
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    sonuc = calistir(k, "qa", "run", "--source", SLUG)
    assert sonuc.exit_code == 1 and "eskimis karar" in sonuc.output


def test_girdi_kaynagi_ingest_edilmeden_taban_cikis_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    assert calistir(k, "ingest", "hadis", "--source", SLUG).exit_code == 2
    assert not (k.veri_kok / "staged" / SLUG).exists()


def test_kilitte_olmayan_ya_da_degismis_gelen_dosya_cikis_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    hedef = k.veri_kok / "gelen" / kayitlar.HADIS_FAWAZ / "2026-12-13" / "ara-bukhari.json"
    hedef.write_bytes(hedef.read_bytes() + b" ")
    assert calistir(k, "ingest", "hadis", "--source", kayitlar.HADIS_FAWAZ).exit_code == 2
    assert not (k.veri_kok / "raw").exists()


def test_capa_kilidi_kayan_numarada_cikis_2(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    kilit = json.loads(k.capa_kilidi.read_bytes())
    girdiler = kilit["kaynaklar"][SLUG]
    girdiler["h:buhari:1"], girdiler["h:buhari:2"] = girdiler["h:buhari:2"], girdiler["h:buhari:1"]
    k.capa_kilidi.write_text(json.dumps(kilit), encoding="utf-8")
    assert calistir(k, "anchor", "--source", SLUG, "--force").exit_code == 2


def test_hazir_olmayan_girdi_kaynagi_kaydi_g_kay_kalir(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    k = kutub_koku_kur(tmp_path, monkeypatch)
    zincir_kur(k)
    basarili(k, "qa", "run", "--source", SLUG)
    ham = k.veri_kok / "raw" / kayitlar.HADIS_OPENITI
    assert ham.is_dir()  # girdi kaynaginin kendi ham kopyasi var
    assert {p.name for p in next(ham.iterdir()).iterdir()} >= {"fetch.json"}
