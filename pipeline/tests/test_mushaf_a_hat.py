"""Mushaf A hat adimlari (A26.2, K-59): alim, `page_map` satirlari, uc kapi, kati okuma.

Sentetik duzen dort sayfadir (`mushaf_a_yardimci`); genislik sahte olcerle hesaplanir. Gercek
veriyle sinama yalniz dosyalar varken kosar.
"""

import json
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from typing import Any, cast

import pytest
from hat_yardimci import ctx_kur, depo_kur
from mushaf_a_yardimci import duzen_kur, kucult, metin_kur

from mutalaa_pipeline import lineage
from mutalaa_pipeline.adimlar.anchor_mushaf_a import page_map_satirlari, satirlari_coz
from mutalaa_pipeline.export import pg_mushaf_a
from mutalaa_pipeline.export.ortak import GirdiHatasi, depo_koku
from mutalaa_pipeline.ingest import medine_duzen as m
from mutalaa_pipeline.mushaf_a.duzen import Satir
from mutalaa_pipeline.mushaf_a.sekil import Sekillendirici
from mutalaa_pipeline.qa import run_mushaf_a as qa
from mutalaa_pipeline.runctx import QaKaldi
from mutalaa_pipeline.sources.kayit import Kaynak
from mutalaa_pipeline.staged import satir_baytlari, satirlari_oku

COMMIT = "a" * 40
TARIH = "2026-01-02"
ORTALI = {(4, 3)}
_TUR = {"ayet": "text", "sure_adi": "surah-header", "besmele": "basmala"}


class SahteOlcer:
    """Her karakter 100 birim; em 1000 birim."""

    upem = 1000

    def genislik(self, metin: str) -> int:
        return 100 * len(metin)


SEK = cast(Sekillendirici, SahteOlcer())


@pytest.fixture(autouse=True)
def _kucuk(monkeypatch: pytest.MonkeyPatch, request: pytest.FixtureRequest) -> None:
    if "gercek" not in request.node.name:
        kucult(monkeypatch)


def _kelime(capa: str, metin: str) -> dict[str, str]:
    return {"location": capa.removeprefix("q:"), "word": metin}


def _sayfa(no: int) -> bytes:
    satirlar = []
    for s in duzen_kur():
        if s.page != no:
            continue
        # Ayri ayet sonu girdisi harf tasimaz; konumu ayetin sonuncu kelimesinden sonradir.
        kelimeler = [_kelime(f"{s.start_mark_ayah}:9", "\u0661")] if s.start_mark_ayah else []
        kelimeler += [_kelime(k, "\u0628") for k in s.kelimeler]
        satirlar.append({"line": s.line, "type": _TUR[s.kind], "words": kelimeler})
    return json.dumps({"page": no, "lines": satirlar}).encode()


def _gelen_yaz(tmp_path: Path, sayfalar: dict[str, bytes], tarih: str = TARIH) -> None:
    klasor = tmp_path / "data" / "gelen" / m.KAYNAK / tarih / "mushaf" / "QPC1"
    klasor.mkdir(parents=True, exist_ok=True)
    for ad, veri in sayfalar.items():
        (klasor / ad).write_bytes(veri)


def _sayfalar() -> dict[str, bytes]:
    return {f"page-{no:03d}.json": _sayfa(no) for no in range(1, 5)}


def _kilit(sayfalar: dict[str, bytes]) -> m.DuzenKilidi:
    liste = "".join(f"{lineage.sha256_bayt(v)}  {ad}\n" for ad, v in sayfalar.items())
    return m.DuzenKilidi(
        url="https://example.invalid/x",
        commit=COMMIT,
        alinma_tarihi=TARIH,
        dosya=len(sayfalar),
        ozet=lineage.sha256_bayt(liste.encode()),
    )


@pytest.fixture
def kok(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr("mutalaa_pipeline.mushaf_a.duzen.SATIR_DUZELTMESI", {})
    _gelen_yaz(tmp_path, _sayfalar())
    return depo_kur(tmp_path, m.KAYNAK, tur="mushaf_duzeni", surum=COMMIT)


# --- alim -----------------------------------------------------------------------------------


def test_alim_ham_kopya_ve_satirlar_metin_tasimaz(tmp_path: Path, kok: Path) -> None:
    kilit = _kilit(_sayfalar())
    ctx = ctx_kur(tmp_path, kok, kaynaklar=[m.KAYNAK], temiz_git=True)
    assert m.run_ingest(ctx, kilit=kilit).satir == len(duzen_kur())
    ham = tmp_path / "data" / "raw" / m.KAYNAK / TARIH
    assert sorted(p.name for p in ham.iterdir()) == ["fetch.json", *_sayfalar()]
    veri = (ctx.staged_dizin(m.KAYNAK) / m.SATIRLAR_ADI).read_bytes()
    assert satirlari_coz(satirlari_oku(veri, "deneme")) == duzen_kur()
    assert b"\\u0628" not in veri and "\u0628".encode() not in veri

    ikinci = ctx_kur(tmp_path, kok, kaynaklar=[m.KAYNAK], temiz_git=True)
    assert m.run_ingest(ikinci, kilit=kilit).atlandi


def test_alim_kilit_ya_da_commit_tutmazsa_hicbir_sey_yazmaz(tmp_path: Path, kok: Path) -> None:
    kilit = _kilit(_sayfalar())
    for bozuk, neden in (
        (replace(kilit, ozet="0" * 64), "kilitle tutmuyor"),
        (replace(kilit, commit="b" * 40), "commit degil"),
        (replace(kilit, dosya=5), "page-005.json yok"),
    ):
        with pytest.raises(GirdiHatasi, match=neden):
            m.run_ingest(ctx_kur(tmp_path, kok, kaynaklar=[m.KAYNAK]), kilit=bozuk)
    assert not (tmp_path / "data" / "raw").exists()
    assert not (tmp_path / "data" / "staged").exists()


def test_alim_ham_klasor_degismez(tmp_path: Path, kok: Path) -> None:
    m.run_ingest(ctx_kur(tmp_path, kok, kaynaklar=[m.KAYNAK]), kilit=_kilit(_sayfalar()))
    yeni = {**_sayfalar(), "page-001.json": _sayfa(1) + b"\n"}
    _gelen_yaz(tmp_path, yeni)
    with pytest.raises(GirdiHatasi, match="data/raw degismez"):
        m.run_ingest(ctx_kur(tmp_path, kok, kaynaklar=[m.KAYNAK]), kilit=_kilit(yeni))


# --- page_map satirlari -----------------------------------------------------------------------


def _satirlar(duzen: list[Satir] | None = None) -> list[dict[str, object]]:
    return page_map_satirlari(duzen or duzen_kur(), metin_kur(), SEK, ORTALI, COMMIT)


def test_page_map_satirlari() -> None:
    satir = {(s["page"], s["line"]): s for s in _satirlar()}
    assert satir[(1, 1)] == {
        "page": 1,
        "line": 1,
        "line_type": "sure_adi",
        "centered": True,
        "start_anchor": "q:1:1",
        "end_anchor": "q:1:1",
        "start_mark_ayah": None,
        "width_milli": None,
        "source_id": m.KAYNAK,
        "data_version": f"{m.KAYNAK}@{COMMIT}",
    }
    ilk = satir[(1, 2)]
    assert (ilk["start_anchor"], ilk["end_anchor"]) == ("q:1:1:1", "q:1:2:1")
    # Uc kelime (100), iki karakterlik isaret (200) ve dort oge arasinda uc bosluk (200).
    assert ilk["width_milli"] == 3 * 100 + 200 + 3 * 200
    # Satir basindaki isaret de genislige girer.
    basta = satir[(3, 2)]
    assert basta["start_mark_ayah"] == "q:2:1"
    assert basta["width_milli"] == 2 * 100 + 2 * 200 + 3 * 200
    assert [yer for yer, s in satir.items() if s["line_type"] == "ayet" and s["centered"]] == [
        (4, 3)
    ]


def test_bozuk_duzen_satir_uretmez() -> None:
    duzen = duzen_kur()
    duzen[6] = replace(duzen[6], start_mark_ayah="q:1:2")
    with pytest.raises(QaKaldi, match="onceki ayetin degil"):
        _satirlar(duzen)


def test_ortali_listesinde_olmayan_satir_durdurur() -> None:
    with pytest.raises(QaKaldi, match="1/1"):
        page_map_satirlari(duzen_kur(), metin_kur(), SEK, {(1, 1)}, COMMIT)


# --- kapilar ----------------------------------------------------------------------------------

SAYILAR = {
    "pages": 4,
    "lines": 11,
    "ayah_lines": 6,
    "surah_headers": 3,
    "basmala_lines": 2,
    "words": 12,
    "ayah_marks": 5,
    "marks_at_line_start": 1,
}


def _girdi(tmp_path: Path, **degisim: Any) -> qa.MushafAGirdisi:
    kayit = cast(Kaynak, type("K", (), {"surum": COMMIT})())
    paylasilan = {
        **qa.paylasilan_oku(depo_koku()),
        "source_commit": COMMIT,
        "counts": SAYILAR,
    }
    varsayilan: dict[str, Any] = {
        "kayit": kayit,
        "kilit": _kilit(_sayfalar()),
        "paylasilan": paylasilan,
        "ham_klasor": tmp_path / "data" / "gelen" / m.KAYNAK / TARIH / "mushaf" / "QPC1",
        "duzen_satirlari": [m.satir_nesnesi(s) for s in duzen_kur()],
        "satirlar": _satirlar(),
        "metin": metin_kur(),
        "font": b"",
    }
    return qa.MushafAGirdisi(**{**varsayilan, **degisim})


@pytest.fixture
def _sahte_yazi_tipi(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(qa, "Sekillendirici", lambda _veri: SEK)
    monkeypatch.setattr(qa, "ortalananlar", lambda _yol: ORTALI)


@pytest.mark.usefixtures("kok", "_sahte_yazi_tipi")
def test_uc_kapi_gecer(tmp_path: Path) -> None:
    girdi = _girdi(tmp_path)
    for kapi, islev in qa.KAPI_ISLEVLERI.items():
        assert islev(girdi).bulgular == (), kapi


@pytest.mark.usefixtures("kok", "_sahte_yazi_tipi")
def test_g_but_degisen_dosyayi_ve_satiri_bulur(tmp_path: Path) -> None:
    satirlar = _satirlar()
    satirlar[1] = {**satirlar[1], "width_milli": 1}
    (bulgu,) = qa.g_but(_girdi(tmp_path, satirlar=satirlar)).bulgular
    assert "1 satir yeniden uretilenden farkli (ilk 2)" in bulgu
    assert qa.g_but(_girdi(tmp_path, satirlar=satirlar[:-1])).bulgular
    assert qa.g_but(_girdi(tmp_path, duzen_satirlari=[])).bulgular
    _gelen_yaz(tmp_path, {"page-002.json": b"{}"})
    assert "ham dosyalar" in qa.g_but(_girdi(tmp_path)).bulgular[0]


@pytest.mark.usefixtures("kok")
@pytest.mark.parametrize("alan", ["source_commit", "font_sha256", "harfbuzz", "features"])
def test_g_kay_paylasilan_dosya_ayrilirsa_kalir(tmp_path: Path, alan: str) -> None:
    girdi = _girdi(tmp_path)
    bozuk = replace(girdi, paylasilan={**girdi.paylasilan, alan: "x"})
    assert alan in qa.g_kay(bozuk).bulgular[0]


def _alan(i: int, **alan: object) -> Callable[[list[dict[str, object]]], None]:
    def uygula(s: list[dict[str, object]]) -> None:
        s[i] = {**s[i], **alan}

    return uygula


def _sayfa_kaydir(s: list[dict[str, object]]) -> None:
    """2. sayfada eksik, 3. sayfada fazla satir; toplam ayni kalir."""
    s[4] = {**s[4], "page": 3, "line": 1}
    for i, no in ((5, 2), (6, 3), (7, 4)):
        s[i] = {**s[i], "line": no}


BOZUK: tuple[tuple[str, Callable[[list[dict[str, object]]], None], str], ...] = (
    ("eksik_kelime", _alan(9, end_anchor="q:3:1:1"), "sirasi bozuk"),
    ("son_kelime_eksik", _alan(10, start_anchor="q:3:1:2", end_anchor="q:3:1:2"), "yineleniyor"),
    ("olmayan_capa", _alan(1, start_anchor="q:1:1:9"), "kelime araligi gecersiz"),
    ("ters_aralik", _alan(1, end_anchor="q:1:1:1", start_anchor="q:1:1:2"), "araligi gecersiz"),
    ("yinelenen_kelime", _alan(2, start_anchor="q:1:2:1"), "yineleniyor"),
    ("satir_yok", lambda s: s.pop(), "satir numaralari"),
    ("sayfa_kaydi", _sayfa_kaydir, "sayfa 2: satir numaralari"),
    ("isaret_yanlis", _alan(6, start_mark_ayah="q:1:2"), "onceki ayetin degil"),
    ("isaret_yok", _alan(6, start_mark_ayah=None), "satir basi isareti 0"),
    ("baslik_yanlis_sure", _alan(3, start_anchor="q:3:1", end_anchor="q:3:1"), "ilk satirindan"),
    ("baslik_kelime", _alan(3, start_anchor="q:2:1:1", end_anchor="q:2:1:1"), "ilk ayetini"),
    ("baslik_genislik", _alan(3, width_milli=5), "isaret ya da genislik"),
    ("besmele_yok", _alan(4, line_type="sure_adi"), "besmele yok"),
    ("besmelesiz_surede", _alan(1, line_type="besmele"), "ilk ayetini"),
)


@pytest.mark.usefixtures("kok")
@pytest.mark.parametrize(("ad", "boz", "neden"), BOZUK, ids=[b[0] for b in BOZUK])
def test_g_cap_bozuk_satirda_kalir(
    tmp_path: Path, ad: str, boz: Callable[[list[dict[str, object]]], None], neden: str
) -> None:
    satirlar = _satirlar()
    boz(satirlar)
    (bulgu,) = qa.g_cap(_girdi(tmp_path, satirlar=satirlar)).bulgular
    assert neden in bulgu


@pytest.mark.usefixtures("kok")
def test_g_cap_paylasilan_sayilarla_karsilastirir(tmp_path: Path) -> None:
    girdi = _girdi(tmp_path)
    bozuk = replace(girdi, paylasilan={**girdi.paylasilan, "counts": {**SAYILAR, "words": 13}})
    assert qa.g_cap(bozuk).bulgular == ("words: 12, beklenen 13",)


# --- yukleme oncesi kati okuma ------------------------------------------------------------------


def _bayt(satirlar: list[dict[str, object]]) -> bytes:
    return b"".join(satir_baytlari(s) for s in satirlar)


def test_yukleme_satirlari_kati_okunur() -> None:
    okunan = pg_mushaf_a.satirlari_coz(_bayt(_satirlar()), m.KAYNAK)
    assert len(okunan) == len(duzen_kur())
    assert (okunan[6].start_mark_ayah, okunan[6].line_type) == ("q:2:1", "ayet")
    for i, alan in (
        (1, {"start_anchor": "q:1:1"}),
        (0, {"start_anchor": "q:1:1:1"}),
        (1, {"width_milli": None}),
        (0, {"width_milli": 5}),
        (0, {"start_mark_ayah": "q:1:1"}),
        (6, {"start_mark_ayah": "q:2:1:1"}),
        (1, {"line_type": "text"}),
        (1, {"centered": 1}),
        (1, {"line": 1}),
        (1, {"data_version": "x"}),
        (1, {"fazla": 1}),
    ):
        satirlar = _satirlar()
        satirlar[i] = {**satirlar[i], **alan}
        with pytest.raises(GirdiHatasi):
            pg_mushaf_a.satirlari_coz(_bayt(satirlar), m.KAYNAK)


# --- gercek veri --------------------------------------------------------------------------------


def test_gercek_satirlar_telefonda_olculen_degerlerle_ayni() -> None:
    kok = depo_koku()
    olcum = kok / "apps/mobile/src/features/dev-tools/mushaf-a-olcum.json"
    son = lineage.son_basarili(kok / "data" / "staged" / m.KAYNAK, "anchor")
    if son is None or not olcum.is_file():
        pytest.skip("anchor calismasi ya da olcum dosyasi yok (git disi)")
    satirlar = [
        s.veri for s in satirlari_oku((son[1] / "page_lines.jsonl").read_bytes(), "page_lines")
    ]
    beklenen = [s[:7] for s in json.loads(olcum.read_text(encoding="utf-8"))["satirlar"]]
    assert [
        [
            s["page"],
            s["line"],
            s["start_mark_ayah"] or "",
            s["start_anchor"],
            s["end_anchor"],
            int(bool(s["centered"])),
            s["width_milli"],
        ]
        for s in satirlar
        if s["line_type"] == "ayet"
    ] == beklenen
