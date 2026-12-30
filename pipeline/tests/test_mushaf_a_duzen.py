"""Mushaf A satir duzeni (K-59): her durma kosulu icin bozuk ornek; gercek veriyle sayimlar.

Sentetik duzen dort sayfa ve uc suredir; sayfa, satir ve isaret sayilari modul sabitleri
degistirilerek kucultulur. Gercek duzen ve `core` git disidir; o testler dosyalar yoksa atlanir.
"""

from collections.abc import Callable
from dataclasses import replace

import pytest

from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.mushaf_a import duzen as d
from mutalaa_pipeline.mushaf_a.duzen import DuzenHatasi, Satir
from mutalaa_pipeline.mushaf_a.metin import Kelime, Metin, metni_oku
from mutalaa_pipeline.mushaf_a.yollar import CORE, DUZEN

# (sure, ayet, kelime sayisi)
AYETLER = ((1, 1, 2), (1, 2, 3), (2, 1, 2), (2, 2, 2), (3, 1, 3))


def _metin() -> Metin:
    kelimeler: dict[str, Kelime] = {}
    son: dict[str, str] = {}
    for sure, ayet, sayi in AYETLER:
        for k in range(1, sayi + 1):
            capa = f"q:{sure}:{ayet}:{k}"
            kelimeler[capa] = Kelime(capa, "x", "x")
        son[f"q:{sure}:{ayet}"] = f"q:{sure}:{ayet}:{sayi}"
    return Metin(kelimeler, son, {})


def _duzen() -> list[Satir]:
    return [
        Satir(1, 1, "sure_adi", sure=1),
        Satir(1, 2, "ayet", kelimeler=("q:1:1:1", "q:1:1:2", "q:1:2:1")),
        Satir(2, 1, "ayet", kelimeler=("q:1:2:2", "q:1:2:3")),
        Satir(2, 2, "sure_adi", sure=2),
        Satir(2, 3, "besmele", sure=2),
        Satir(3, 1, "ayet", kelimeler=("q:2:1:1", "q:2:1:2")),
        Satir(3, 2, "ayet", None, ("q:2:2:1", "q:2:2:2"), "q:2:1"),
        Satir(3, 3, "sure_adi", sure=3),
        Satir(4, 1, "besmele", sure=3),
        Satir(4, 2, "ayet", kelimeler=("q:3:1:1", "q:3:1:2")),
        Satir(4, 3, "ayet", kelimeler=("q:3:1:3",)),
    ]


@pytest.fixture(autouse=True)
def _kucuk(monkeypatch: pytest.MonkeyPatch, request: pytest.FixtureRequest) -> None:
    if "gercek" in request.node.name:
        return
    monkeypatch.setattr(d, "SAYFA", 4)
    monkeypatch.setattr(d, "KISA_SAYFALAR", frozenset({1}))
    monkeypatch.setattr(d, "KISA_SATIR", 2)
    monkeypatch.setattr(d, "SATIR", 3)
    monkeypatch.setattr(d, "SURE", 3)
    monkeypatch.setattr(d, "BESMELESIZ", frozenset({1}))
    monkeypatch.setattr(d, "SATIR_BASI_ISARETI", 1)


def test_dogru_duzen_gecer() -> None:
    d.duzeni_denetle(_duzen(), _metin())


def test_isaret_bir_kez_ve_dogru_yerde() -> None:
    ogeler = {
        (s.page, s.line): [(o.tur, o.capa) for o in g]
        for s, g in d.satir_ogeleri(_duzen(), _metin())
    }
    assert ogeler[(1, 2)] == [
        ("kelime", "q:1:1:1"),
        ("kelime", "q:1:1:2"),
        ("isaret", "q:1:1"),
        ("kelime", "q:1:2:1"),
    ]
    assert ogeler[(3, 1)] == [("kelime", "q:2:1:1"), ("kelime", "q:2:1:2")]
    assert ogeler[(3, 2)][0] == ("isaret", "q:2:1")
    isaretler = [c for g in ogeler.values() for t, c in g if t == "isaret"]
    assert sorted(isaretler) == sorted(_metin().son_kelime)


def _degistir(i: int, **alan: object) -> Callable[[list[Satir]], list[Satir]]:
    def uygula(s: list[Satir]) -> list[Satir]:
        s[i] = replace(s[i], **alan)  # type: ignore[arg-type]
        return s

    return uygula


def _sayfa_kaydir(s: list[Satir]) -> list[Satir]:
    """2. sayfada eksik, 3. sayfada fazla satir; toplam ayni kalir."""
    s[4] = replace(s[4], page=3, line=1)
    for i, no in ((5, 2), (6, 3), (7, 4)):
        s[i] = replace(s[i], line=no)
    return s


def _besmelesiz(s: list[Satir]) -> list[Satir]:
    s[2] = replace(s[2], kelimeler=s[1].kelimeler + s[2].kelimeler)
    s[1] = Satir(1, 2, "besmele", sure=1)
    return s


BOZUK: tuple[tuple[str, Callable[[list[Satir]], list[Satir]], str], ...] = (
    ("eksik_kelime", _degistir(9, kelimeler=("q:3:1:1",)), "q:3:1:3 sirasi bozuk"),
    ("son_kelime_eksik", lambda s: [*s[:9], replace(s[9]), replace(s[10], kelimeler=())], "bos"),
    ("ilk_satir_bos", _degistir(1, kelimeler=()), "bos"),
    ("yinelenen", _degistir(2, kelimeler=("q:1:2:1", "q:1:2:2", "q:1:2:3")), "yineleniyor"),
    ("sira", _degistir(1, kelimeler=("q:1:1:1", "q:1:2:1", "q:1:1:2")), "sirasi bozuk"),
    ("olmayan_capa", _degistir(1, kelimeler=("q:1:1:1", "q:1:1:9", "q:1:2:1")), "q:1:1:9 yok"),
    ("sayfa_eksik", lambda s: s[:8], "sayfa numaralari"),
    ("satir_boslugu", _degistir(6, line=4), "satir numaralari"),
    ("sayfa_kaydi", _sayfa_kaydir, "sayfa 2: satir numaralari"),
    ("besmele_yok", _degistir(4, kind="ayet", sure=None, kelimeler=("q:2:1:1",)), "besmele yok"),
    ("besmele_yanlis_sure", _degistir(4, sure=3), "basligindan hemen sonra degil"),
    ("besmelesiz_surede", _besmelesiz, "ayri besmele"),
    ("baslik_yanlis_yerde", _degistir(3, sure=3), "ilk satirindan once degil"),
    ("baslikta_kelime", _degistir(3, kelimeler=("q:2:1:1",)), "kelime tasiyor"),
    ("isaret_yanlis_ayet", _degistir(6, start_mark_ayah="q:1:2"), "onceki ayetin degil"),
    ("isaret_sayisi", _degistir(6, start_mark_ayah=None), "satir basi isareti 0"),
)


@pytest.mark.parametrize(("ad", "boz", "neden"), BOZUK, ids=[b[0] for b in BOZUK])
def test_bozuk_duzen_durur(ad: str, boz: Callable[[list[Satir]], list[Satir]], neden: str) -> None:
    with pytest.raises(DuzenHatasi, match=neden):
        d.duzeni_denetle(boz(_duzen()), _metin())


def test_satirlarin_sonunda_eksik_kelime_durur() -> None:
    s = _duzen()
    s[10] = replace(s[10], kelimeler=("q:3:1:2",))
    s[9] = replace(s[9], kelimeler=("q:3:1:1",))
    with pytest.raises(DuzenHatasi, match="satirlarda eksik kelime: q:3:1:3"):
        d.duzeni_denetle(s, _metin())


def test_baskiya_uydur_son_kelimeyi_sonraki_satira_tasir(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(d, "SATIR_DUZELTMESI", {(4, 2): "q:3:1:2"})
    s = d.baskiya_uydur(_duzen())
    assert s[9].kelimeler == ("q:3:1:1",)
    assert s[10].kelimeler == ("q:3:1:2", "q:3:1:3")
    d.duzeni_denetle(s, _metin())


@pytest.mark.parametrize(
    "duzeltme",
    [{(4, 2): "q:3:1:1"}, {(3, 1): "q:2:1:2"}, {(1, 2): "q:1:2:1"}],
    ids=["son_kelime_baska", "sonraki_satir_isaretle_basliyor", "sonraki_sayfa"],
)
def test_baskiya_uydur_veri_degisirse_durur(
    monkeypatch: pytest.MonkeyPatch, duzeltme: dict[tuple[int, int], str]
) -> None:
    monkeypatch.setattr(d, "SATIR_DUZELTMESI", duzeltme)
    with pytest.raises(DuzenHatasi, match="satir duzeltmesi"):
        d.baskiya_uydur(_duzen())


@pytest.fixture(scope="module")
def gercek() -> tuple[list[Satir], Metin]:
    kok = depo_koku()
    if not (kok / DUZEN).is_dir() or not (kok / CORE).is_file():
        pytest.skip("duzen ya da core yok (git disi)")
    return d.duzeni_oku(kok / DUZEN), metni_oku(kok / CORE)


def test_gercek_duzen(gercek: tuple[list[Satir], Metin]) -> None:
    satirlar, metin = gercek
    d.duzeni_denetle(satirlar, metin)
    ogeler = d.satir_ogeleri(satirlar, metin)
    isaretler = [(i, o.capa) for _, g in ogeler for i, o in enumerate(g) if o.tur == "isaret"]
    assert len(satirlar) == 9_046 and len(ogeler) == 8_820
    assert len({c for _, c in isaretler}) == len(isaretler) == 6_236
    assert sum(i == 0 for i, _ in isaretler) == 566
    ilk = {(s.page, s.line): s.kelimeler[0] for s, _ in ogeler}
    assert (ilk[(177, 12)], ilk[(443, 13)]) == ("q:8:6:10", "q:36:52:11")


def test_gercek_birlesen_kelimeler_ve_597(gercek: tuple[list[Satir], Metin]) -> None:
    satirlar, metin = gercek
    for ayet, kelime in (("2:181", 3), ("8:6", 4), ("13:37", 8), ("37:130", 3), ("11:13", 3)):
        kelimeler = [k for s in satirlar for k in s.kelimeler if k.startswith(f"q:{ayet}:")]
        assert kelimeler == [k for k in metin.kelimeler if k.startswith(f"q:{ayet}:")]
        assert f"q:{ayet}:{kelime}" in kelimeler
    # Bir satirda dort ayet sonu isareti olan sayfa.
    en_cok = max(
        sum(o.tur == "isaret" for o in g)
        for s, g in d.satir_ogeleri(satirlar, metin)
        if s.page == 597
    )
    assert en_cok >= 3
