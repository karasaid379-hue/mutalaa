"""Hadis xref QA kapilari (A19.8; K-53 madde 4): G-KAY, G-BUT, G-CAP.

Iki staged kaynak ayni kapilari paylasir (`xref-hadis-esleme`: Tecrid -> Buhari muhtasar-asli
eslemesi; `xref-hadis-atif`: metin atiflarinin hadis capalarina cozumu). Kapi islevleri bellekteki
`HadisXrefGirdisi` uzerinde calisir; `qa/run_xref_hadis.py` zinciri yukler.

* G-KAY: kaynak kayitlari gecerli; her satirin `evidence.source_id` degeri kayitli ve beklenen
  kaynaktir (`hadis-ahmedbaset`; atifta ayrica `tecrid-ar`).
* G-BUT: satir alan kumesi; `type = 'atif'`, `origin = 'hat'`, `status = 'aday'` (aday disinda
  satir yok); `score_binde` ve `confidence_binde` 0..1000 tam sayi (staged JSON ondalik tasimaz);
  evidence anahtar kumesi ve tipleri; ozet alanlari 16 haneli onaltilik; manifest satir sayisi.
* G-CAP: capalar kanonik, araliksiz birim capasidir (`h:`); esleme kaynagi Tecrid, hedefi Buhari;
  atifta `src_span` gecerli `[bas, son)`, dogal anahtar tekil.

Bulgular ASCII ve kisadir; yalniz sayi, capa ve alan adi tasir (metin yok). `score` ve `confidence`
binde tam sayidir: ondalik sayi staged JSON'da yasaktir, veritabaninda `binde / 1000` olur.
"""

import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Final

from mutalaa_pipeline.anchor import AnchorError, H, format, parse
from mutalaa_pipeline.anchor.hadith import h_coz
from mutalaa_pipeline.qa.checks.tanzil import KapiSonucu
from mutalaa_pipeline.sources.kayit import Kaynak
from mutalaa_pipeline.staged import Satir

ESLEME: Final = "xref-hadis-esleme"
ATIF: Final = "xref-hadis-atif"
KAYNAK_TABAN: Final = "hadis-ahmedbaset"
KAYNAK_TECRID: Final = "tecrid-ar"
GEREKLI_KAYITLAR: Final = (KAYNAK_TECRID, KAYNAK_TABAN)
BINDE: Final = 1000
TUR: Final = "atif"
ORIGIN: Final = "hat"
STATUS: Final = "aday"
ILISKI: Final = "muhtasar-asli"
OZET_DESENI: Final = re.compile(r"[0-9a-f]{16}")

SATIR_ALANLARI: Final = frozenset(
    {
        "src_anchor",
        "src_span",
        "dst_anchor",
        "dst_span",
        "type",
        "score_binde",
        "confidence_binde",
        "evidence",
        "origin",
        "status",
        "data_version",
    }
)
ESLEME_ZORUNLU: Final = frozenset(
    {
        "iliski",
        "kapsama",
        "yontem",
        "guven_binde",
        "belirsiz",
        "cakisma",
        "sira_sapmasi",
        "hedef_sayisi",
        "source_id",
        "src_hash",
        "dst_hash",
    }
)
ESLEME_ISTEGE_BAGLI: Final = frozenset({"cakisma_hedef"})
ATIF_ZORUNLU: Final = frozenset(
    {"bicim", "cozum", "unresolved", "yontem", "source_id", "src_hash", "dst_hash"}
)
ATIF_ISTEGE_BAGLI: Final = frozenset(
    {
        "koleksiyon",
        "hadis_no",
        "hedef_sayisi",
        "cilt",
        "sayfa",
        "kitap_no",
        "sure_no",
        "kitap_ici_no",
        "bab_no",
        "kesildi",
        "neden",
    }
)
ATIF_BICIMLERI: Final = frozenset({"kitap_sayi", "kitap_numara", "numara", "tecrid_cilt_sayfa"})
ATIF_COZUMLERI: Final = frozenset({"numara", "bab", "kitap", "cilt"})
# Cozum -> unresolved: yalniz kitap ve cilt duzeyi cozum belirsizdir (`unresolved = true`).
COZULMEMIS_COZUMLER: Final = frozenset({"kitap", "cilt"})


@dataclass
class HadisXrefGirdisi:
    """Zincirden yuklenmis, kapilarin okudugu veri."""

    kaynak: str  # staged ad: ESLEME ya da ATIF
    kayitlar: Mapping[str, Kaynak]
    satirlar: list[Satir]
    manifest_satir: int | None
    data_version: str = ""

    @property
    def esleme(self) -> bool:
        return self.kaynak == ESLEME

    @property
    def beklenen_kaynaklar(self) -> frozenset[str]:
        return frozenset({KAYNAK_TABAN}) if self.esleme else frozenset(GEREKLI_KAYITLAR)


def _g(deger: object, en_uzun: int = 48) -> str:
    return ascii(deger)[:en_uzun]


def _tam(deger: object) -> bool:
    return isinstance(deger, int) and not isinstance(deger, bool)


def _kanit(s: Satir) -> dict[str, object]:
    deger = s.veri.get("evidence")
    return deger if isinstance(deger, dict) else {}


def _aralik(deger: object) -> tuple[int, int] | None:
    if (
        isinstance(deger, list)
        and len(deger) == 2
        and _tam(deger[0])
        and _tam(deger[1])
        and 0 <= deger[0] < deger[1] <= 2147483647
    ):
        return int(deger[0]), int(deger[1])
    return None


def _birim_capa(deger: object) -> str | None:
    """Kanonik, araliksiz capa ise kendisi; degilse None."""
    if not isinstance(deger, str):
        return None
    try:
        ref = parse(deger)
    except AnchorError:
        return None
    if ref.span is not None or format(ref) != deger:
        return None
    return deger


# --- G-KAY -------------------------------------------------------------------------------


def g_kay(g: HadisXrefGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    for slug in sorted(g.beklenen_kaynaklar):
        if slug not in g.kayitlar:
            bulgular.append(f"{slug}: kaynak kaydi yok")
    for slug, kayit in sorted(g.kayitlar.items()):
        if not kayit.atif_metni:
            bulgular.append(f"{slug}: atif_metni bos")
    gecersiz = 0
    for s in g.satirlar:
        kaynak = _kanit(s).get("source_id")
        if not isinstance(kaynak, str) or kaynak not in g.beklenen_kaynaklar:
            gecersiz += 1
            if gecersiz <= 5:
                bulgular.append(f"satir {s.no}: evidence.source_id beklenen kaynak degil")
    if gecersiz > 5:
        bulgular.append(f"(+{gecersiz - 5} satir daha: evidence.source_id)")
    return KapiSonucu(
        "G-KAY", tuple(bulgular), {"kaynak": len(g.kayitlar), "satir": len(g.satirlar)}
    )


# --- G-BUT -------------------------------------------------------------------------------


def _kanit_hatalari(g: HadisXrefGirdisi, s: Satir, kanit: Mapping[str, object]) -> list[str]:
    zorunlu = ESLEME_ZORUNLU if g.esleme else ATIF_ZORUNLU
    izinli = zorunlu | (ESLEME_ISTEGE_BAGLI if g.esleme else ATIF_ISTEGE_BAGLI)
    hatalar: list[str] = []
    eksik = sorted(zorunlu - set(kanit))
    fazla = sorted(set(kanit) - izinli)
    if eksik:
        hatalar.append(f"evidence alani eksik: {','.join(eksik)}")
    if fazla:
        hatalar.append(f"evidence alani beklenmiyor: {','.join(fazla)}")
    for ad, deger in kanit.items():
        if isinstance(deger, float | dict | list):
            hatalar.append(f"evidence.{ad} yalniz tam sayi, metin ya da mantiksal olabilir")
    for ad in ("src_hash", "dst_hash"):
        deger = kanit.get(ad)
        if not isinstance(deger, str) or OZET_DESENI.fullmatch(deger) is None:
            hatalar.append(f"evidence.{ad} 16 haneli onaltilik degil")
    if not isinstance(kanit.get("yontem"), str):
        hatalar.append("evidence.yontem metin degil")
    if g.esleme:
        hatalar.extend(_esleme_kanit(s, kanit))
    else:
        hatalar.extend(_atif_kanit(kanit))
    return hatalar


def _esleme_kanit(s: Satir, kanit: Mapping[str, object]) -> list[str]:
    hatalar: list[str] = []
    if kanit.get("iliski") != ILISKI:
        hatalar.append("evidence.iliski muhtasar-asli degil")
    for ad in ("kapsama", "guven_binde"):
        deger = kanit.get(ad)
        if not _tam(deger) or not 0 <= int(str(deger)) <= BINDE:
            hatalar.append(f"evidence.{ad} 0..1000 tam sayi degil")
    for ad in ("belirsiz", "cakisma", "sira_sapmasi"):
        if not isinstance(kanit.get(ad), bool):
            hatalar.append(f"evidence.{ad} mantiksal degil")
    hedef = kanit.get("hedef_sayisi")
    if not _tam(hedef) or int(str(hedef)) < 1:
        hatalar.append("evidence.hedef_sayisi pozitif tam sayi degil")
    if kanit.get("guven_binde") != s.veri.get("confidence_binde"):
        hatalar.append("evidence.guven_binde confidence_binde ile ayni degil")
    if kanit.get("kapsama") != s.veri.get("score_binde"):
        hatalar.append("evidence.kapsama score_binde ile ayni degil")
    if kanit.get("cakisma") is True and "cakisma_hedef" not in kanit:
        hatalar.append("cakisma var ama evidence.cakisma_hedef yok")
    return hatalar


def _atif_kanit(kanit: Mapping[str, object]) -> list[str]:
    hatalar: list[str] = []
    if kanit.get("bicim") not in ATIF_BICIMLERI:
        hatalar.append("evidence.bicim bilinmiyor")
    cozum = kanit.get("cozum")
    if cozum not in ATIF_COZUMLERI:
        hatalar.append("evidence.cozum bilinmiyor")
    unresolved = kanit.get("unresolved")
    if not isinstance(unresolved, bool):
        hatalar.append("evidence.unresolved mantiksal degil")
    elif isinstance(cozum, str) and unresolved != (cozum in COZULMEMIS_COZUMLER):
        hatalar.append("evidence.unresolved cozum duzeyiyle uyusmuyor")
    return hatalar


def g_but(g: HadisXrefGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    sayilar = {"satir": len(g.satirlar)}
    if not g.satirlar:
        bulgular.append("staged dosyasi bos")
    if g.manifest_satir is not None and g.manifest_satir != len(g.satirlar):
        bulgular.append(
            f"manifest satir sayisi {g.manifest_satir}, dosyada {len(g.satirlar)} satir var"
        )
    if not g.data_version:
        bulgular.append("manifestte data_version yok")
    hatali = 0
    for s in g.satirlar:
        ek: list[str] = []
        if set(s.veri) != SATIR_ALANLARI:
            ek.append("alan kumesi beklenen degil")
        else:
            if s.veri["type"] != TUR:
                ek.append("type atif degil")
            if s.veri["origin"] != ORIGIN or s.veri["status"] != STATUS:
                ek.append("origin hat ve status aday olmali")
            if s.veri["data_version"] != g.data_version:
                ek.append("data_version manifestle ayni degil")
            for ad in ("score_binde", "confidence_binde"):
                deger = s.veri[ad]
                if not _tam(deger) or not 0 <= int(str(deger)) <= BINDE:
                    ek.append(f"{ad} 0..1000 tam sayi degil")
            kanit = s.veri["evidence"]
            if not isinstance(kanit, dict):
                ek.append("evidence nesne degil")
            else:
                ek.extend(_kanit_hatalari(g, s, kanit))
        if ek:
            hatali += 1
            if hatali <= 10:
                bulgular.append(f"satir {s.no}: {'; '.join(ek)}"[:200])
    if hatali > 10:
        bulgular.append(f"(+{hatali - 10} hatali satir daha)")
    sayilar["hatali_satir"] = hatali
    return KapiSonucu("G-BUT", tuple(bulgular), sayilar)


# --- G-CAP -------------------------------------------------------------------------------


def _capa_hatalari(g: HadisXrefGirdisi, s: Satir) -> list[str]:
    hatalar: list[str] = []
    src = _birim_capa(s.veri.get("src_anchor"))
    dst = _birim_capa(s.veri.get("dst_anchor"))
    if src is None:
        hatalar.append("src_anchor kanonik birim capasi degil")
    if dst is None:
        hatalar.append("dst_anchor kanonik birim capasi degil")
    elif h_coz(dst) is None:
        hatalar.append("dst_anchor h: hadis capasi degil")
    if s.veri.get("dst_span") is not None:
        hatalar.append("dst_span bos olmali")
    if g.esleme:
        if src is not None and (h_coz(src) or ("", 0))[0] != "tecrid":
            hatalar.append("src_anchor h:tecrid capasi degil")
        if dst is not None and (h_coz(dst) or ("", 0))[0] != "buhari":
            hatalar.append("dst_anchor h:buhari capasi degil")
        if s.veri.get("src_span") is not None:
            hatalar.append("src_span bos olmali")
    else:
        if _aralik(s.veri.get("src_span")) is None:
            hatalar.append("src_span gecerli [bas, son) degil")
        if src is not None and isinstance(parse(src).anchor, H):
            hatalar.append("src_anchor metin birimi olmali (h: degil)")
    return hatalar


def g_cap(g: HadisXrefGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    gorulen: set[tuple[object, ...]] = set()
    yinelenen = hatali = 0
    for s in g.satirlar:
        ek = _capa_hatalari(g, s)
        aralik = _aralik(s.veri.get("src_span"))
        anahtar: tuple[object, ...] = (
            s.veri.get("src_anchor"),
            aralik,
            s.veri.get("dst_anchor"),
        )
        if anahtar in gorulen:
            yinelenen += 1
            ek.append("dogal anahtar yinelenmis")
        gorulen.add(anahtar)
        if ek:
            hatali += 1
            if hatali <= 10:
                bulgular.append(f"satir {s.no}: {'; '.join(ek)}"[:200])
    if hatali > 10:
        bulgular.append(f"(+{hatali - 10} hatali satir daha)")
    return KapiSonucu(
        "G-CAP",
        tuple(bulgular),
        {"satir": len(g.satirlar), "hatali_satir": hatali, "yinelenen": yinelenen},
    )


KAPI_ISLEVLERI: Final[Mapping[str, Callable[[HadisXrefGirdisi], KapiSonucu]]] = {
    "G-KAY": g_kay,
    "G-BUT": g_but,
    "G-CAP": g_cap,
}
