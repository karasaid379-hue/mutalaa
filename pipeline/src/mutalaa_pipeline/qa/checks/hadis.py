"""Hadis QA kapilari (A19; K-53): G-KAY, G-BUT, G-CAP, G-NOR ve hadis-karsilik.

Kapi islevleri bellekteki `HadisGirdisi` uzerinde calisir; veriyi `qa/run_hadis.py` zincirden
yukler. Bulgular yalniz capa, numara, sayi ve alan adi tasir; hadis metni asla.

* G-KAY: kaynak kaydi tutarli (tur, `metin_degismez`, surum, adres), gelen dosya kilidi ham
  dosyayla ayni, satirlarin `data_version` degeri kayittan.
* G-BUT: her birimin metni ham dosyadan ayni kodla yeniden uretilenle kod noktasi dizisi olarak
  ayni; bos birim yok; Arapca metinde Latin harf (eslenmemis yazi tipi kodu) yok; kontrol ve
  bozuk karakter yok; ceviride ilk kayit adimlari uygulanmis ve kaynak isareti kalmamis.
* G-CAP: capa kanonik, tekil ve numara araligi eksiksiz; `ord` numaradir; `content_hash` tutar;
  capa kilidi ve onceki onayli calisma ile ayni; Arapca kaynakta konum ve numara satirlari
  birimlerle tutarli.
* G-NOR: normalizasyon vektorleri gecer; arama sutunlari metinden yeniden uretilenle ayni.
* hadis-karsilik: her `h:{koleksiyon}:N` icin tam bir `ht:` birimi ve her `ht:` icin bir `h:`.
"""

import re
import unicodedata
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline.adimlar.hadis import (
    ANCHOR_ALANLARI,
    NUMARA_ALANLARI,
    arama_alanlari,
    birim_numarasi,
    kilit_karsilastir,
)
from mutalaa_pipeline.anchor import content_hash, kanonik_metin
from mutalaa_pipeline.anchor.hadith import h_capa
from mutalaa_pipeline.enums import SourceKind
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import tecrid_epub
from mutalaa_pipeline.normalize import NORMALIZER_VERSION
from mutalaa_pipeline.qa.checks.tanzil import KapiSonucu, Onceki
from mutalaa_pipeline.qa.vektorler import vektorleri_calistir
from mutalaa_pipeline.sources.kayit import Kaynak
from mutalaa_pipeline.staged import Satir

ORNEK: Final = 5
_KAYNAK_ISARETI: Final = re.compile(r"\{ ?(?:B ?[0-9]|Buh[âa]r)")
_YALIN_SAYI: Final = re.compile(r"(?<![0-9])(?<![0-9][.,/])[0-9]+(?![0-9])(?![.,/][0-9])")
ILISKILER: Final = frozenset({"tam", "parca", "birlesik"})


@dataclass
class HadisGirdisi:
    slug: str
    kaynak: kayitlar.HadisKaynagi
    kayit: Kaynak
    anchor_satirlari: Sequence[Satir]
    yeniden: Mapping[str, str]  # ham dosyadan yeniden uretim: capa -> metin
    ham_sha256: str
    kilit_sha256: str  # gelen dosya kilidindeki ozet
    numaralar: frozenset[int]  # kaynagin kapsamasi gereken numaralar
    depo_kok: Path
    capa_kilidi: Mapping[str, Sequence[str]]
    kilit_girdisi: Mapping[str, Sequence[str]]
    # hadis-karsilik: Arapca capalar ve ceviri basina (capa listesi; None: anchor calismasi yok)
    arapca_capalari: Sequence[str] | None
    ceviri_capalari: Mapping[str, Sequence[str] | None]
    konum: Sequence[Satir] = ()
    numara: Sequence[Satir] = ()
    onceki: Onceki | None = None


def _liste(capalar: Sequence[object]) -> str:
    gosterilen = ", ".join(ascii(str(c))[1:-1][:64] for c in capalar[:ORNEK])
    fazla = len(capalar) - ORNEK
    return gosterilen + (f" (+{fazla})" if fazla > 0 else "")


def _bulgu(bulgular: list[str], ad: str, liste: Sequence[object], neden: str) -> None:
    if liste:
        bulgular.append(f"{ad}: {len(liste)}: {neden}: {_liste(liste)}")


def latin_harf_var(metin: str) -> bool:
    return any(c.isalpha() and unicodedata.name(c, "").startswith("LATIN") for c in metin)


def bozuk_karakter_var(metin: str, *, serbest_bicim: bool) -> bool:
    """Bozuk (U+FFFD), denetim, vekil, ozel kullanim ya da atanmamis karakter.

    `serbest_bicim` (degismez metin): bicim karakterleri (ornek U+200F) kaynagin parcasidir.
    """
    yasak = ("Cc", "Cs", "Co", "Cn") if serbest_bicim else ("Cc", "Cf", "Cs", "Co", "Cn")
    return any(c == "�" or (c != "\n" and unicodedata.category(c) in yasak) for c in metin)


def dipnot_kalintisi_var(metin: str, provenance: Mapping[str, object]) -> bool:
    """Metinde, bolgenin isaretsiz kalmis bir dipnot numarasiyla ayni yalin sayi var mi."""
    cikarim = provenance.get("cikarim")
    yetim = cikarim.get("yetim_dipnot") if isinstance(cikarim, dict) else None
    if not isinstance(yetim, list):
        return False
    return any(int(es) in yetim for es in _YALIN_SAYI.findall(metin))


def g_kay(g: HadisGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    k = g.kayit
    arapca = g.kaynak.ceviri is None
    beklenen_tur = SourceKind.HADIS if arapca else SourceKind.HADIS_CEVIRI
    if k.slug != g.slug:
        bulgular.append("kaynak kaydi: slug kaynak kimligiyle ayni degil")
    if k.tur is not beklenen_tur:
        bulgular.append(f"kaynak kaydi: tur {beklenen_tur.value} olmali")
    if k.metin_degismez is not arapca:
        bulgular.append(f"kaynak kaydi: metin_degismez {str(arapca).lower()} olmali (K-53 m. 1)")
    if not k.surum:
        bulgular.append("kaynak kaydi: surum yok")
    if k.kaynak_url is None:
        bulgular.append("kaynak kaydi: kaynak_url yok")
    if g.ham_sha256 != g.kilit_sha256:
        bulgular.append("ham dosya ozeti hadis.lock.json kilidiyle ayni degil")
    _bulgu(
        bulgular,
        "data_version",
        [
            s.metin("anchor")
            for s in g.anchor_satirlari
            if s.metin("data_version") != f"{g.slug}@{k.surum}"
        ],
        "kaynak kaydinin surumunden degil",
    )
    return KapiSonucu("G-KAY", tuple(bulgular), {"kayit": 1})


def g_but(g: HadisGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    arapca = g.kaynak.ceviri is None
    bos: list[str] = []
    farkli: list[str] = []
    latin: list[str] = []
    bozuk: list[str] = []
    kanonik: list[str] = []
    isaret: list[str] = []
    soy: list[str] = []
    dipnot: list[str] = []
    var: set[str] = set()
    for s in g.anchor_satirlari:
        capa, metin = s.metin("anchor"), s.metin("text")
        var.add(capa)
        if not metin.strip():
            bos.append(capa)
        if g.yeniden.get(capa) != metin:
            farkli.append(capa)
        if bozuk_karakter_var(metin, serbest_bicim=arapca):
            bozuk.append(capa)
        if arapca:
            if latin_harf_var(metin):
                latin.append(capa)
        else:
            if kanonik_metin(metin) != metin:
                kanonik.append(capa)
            if _KAYNAK_ISARETI.search(metin):
                isaret.append(capa)
            if dipnot_kalintisi_var(metin, s.nesne("provenance")):
                dipnot.append(capa)
        p = s.nesne("provenance")
        if (
            p.get("cikarici") != tecrid_epub.CIKARICI_ADI
            or p.get("cikarici_surumu") != tecrid_epub.CIKARICI_SURUMU
            or p.get("ham_sha256") != g.ham_sha256
        ):
            soy.append(capa)
    eksik = sorted(set(g.yeniden) - var)
    for ad, liste, neden in (
        ("metin", farkli, "ham dosyadan yeniden uretilen kod noktasi dizisiyle ayni degil"),
        ("eksik birim", eksik, "ham dosyada var, staged'de yok"),
        ("bos birim", bos, "metin bos"),
        ("latin harf", latin, "Arapca metinde Latin harf (eslenmemis ozel kod)"),
        ("bozuk karakter", bozuk, "denetim, bozuk ya da ozel kullanim karakteri"),
        ("ilk kayit", kanonik, "ceviri metni kanonik degil"),
        ("kaynak isareti", isaret, "kaynak isareti metinde kalmis"),
        ("dipnot kalintisi", dipnot, "isaretsiz dipnot numarasi metinde yalin sayi olarak kalmis"),
        ("provenance", soy, "cikarici, surum ya da ham ozet tutmuyor"),
    ):
        _bulgu(bulgular, ad, liste, neden)
    sayilar = {"birim": len(g.anchor_satirlari), "farkli": len(farkli), "latin": len(latin)}
    return KapiSonucu("G-BUT", tuple(bulgular), sayilar)


def g_cap(g: HadisGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    bicim: list[str] = []
    ozet: list[str] = []
    alan: list[str] = []
    numaralar: Counter[int] = Counter()
    ozetler: dict[str, str] = {}
    kind = kayitlar.KIND_AR if g.kaynak.ceviri is None else kayitlar.KIND_TR
    for s in g.anchor_satirlari:
        capa = s.metin("anchor")
        ozetler[capa] = s.metin("content_hash")
        if set(s.veri) != ANCHOR_ALANLARI:
            alan.append(capa)
            continue
        n = birim_numarasi(g.kaynak, capa)
        if n is None or s.sayi("ord") != n:
            bicim.append(capa)
            continue
        numaralar[n] += 1
        if content_hash(s.metin("text")) != s.metin("content_hash"):
            ozet.append(capa)
        if (
            s.metin("kind") != kind
            or s.metin("role") != kayitlar.ROL
            or s.metin("metin_durumu") != kayitlar.METIN_DURUMU
            or s.metin("source_id") != g.slug
        ):
            alan.append(capa)
    _bulgu(bulgular, "capa", bicim, "gramere, kaynaga ya da ord numarasina uymuyor")
    _bulgu(bulgular, "alan", alan, "alan kumesi, tur, rol ya da durum gecersiz")
    _bulgu(bulgular, "content_hash", ozet, "metnin ozeti degil")
    _bulgu(bulgular, "yinelenen", sorted(n for n, x in numaralar.items() if x > 1), "numara")
    _bulgu(bulgular, "eksik numara", sorted(g.numaralar - set(numaralar)), "kaynakta yok")
    _bulgu(
        bulgular,
        "aralik disi",
        sorted(set(numaralar) - g.numaralar),
        "bu kaynagin numara kumesinde degil",
    )
    fark = kilit_karsilastir(g.capa_kilidi, g.kilit_girdisi)
    for ad, liste in fark.items():
        _bulgu(bulgular, f"capa kilidi ({ad})", liste, "hadis_capa.lock.json tutmuyor")
    if g.onceki is not None:
        _bulgu(
            bulgular,
            "onceki calisma",
            [c for c, h in g.onceki.ozetler.items() if ozetler.get(c) != h],
            "capa kayboldu ya da metni degisti",
        )
    if g.kaynak.ceviri is None:
        _yapi_denetle(g, bulgular, set(ozetler))
    sayilar = {
        "birim": len(g.anchor_satirlari),
        "konum": len(g.konum),
        "numara_satiri": len(g.numara),
    }
    return KapiSonucu("G-CAP", tuple(bulgular), sayilar)


def _yapi_denetle(g: HadisGirdisi, bulgular: list[str], capalar: set[str]) -> None:
    konumlar = Counter(s.metin("anchor") for s in g.konum)
    _bulgu(
        bulgular,
        "konum",
        sorted(capalar ^ set(konumlar)),
        "her hadisin tam bir konum satiri olmali",
    )
    bozuk: list[str] = []
    taban: set[str] = set()
    for s in g.numara:
        capa = str(s.veri.get("anchor"))
        if (
            set(s.veri) != NUMARA_ALANLARI
            or capa not in capalar
            or s.veri.get("iliski") not in ILISKILER
            or s.veri.get("collection") != g.kaynak.koleksiyon
        ):
            bozuk.append(capa)
        elif s.veri.get("system") == g.kaynak.numara_sistemi:
            taban.add(capa)
    _bulgu(bulgular, "numara satiri", bozuk, "alan, capa ya da iliski gecersiz")
    _bulgu(bulgular, "taban numarasi", sorted(capalar - taban), "taban sistemde satiri yok")


def g_nor(g: HadisGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    vektor = vektorleri_calistir(g.depo_kok)
    _bulgu(bulgular, "normalizasyon vektoru", list(vektor.kalan), "kaldi")
    _bulgu(bulgular, "tr_wide/tr_stem hizasi", list(vektor.hizasiz), "hizasiz vektor")
    farkli: list[str] = []
    bos: list[str] = []
    surum: list[str] = []
    for s in g.anchor_satirlari:
        capa = s.metin("anchor")
        beklenen = arama_alanlari(g.kaynak, s.metin("text"))
        if any(s.veri.get(ad) != deger for ad, deger in beklenen.items()):
            farkli.append(capa)
        if any(deger == "" for deger in beklenen.values()):
            bos.append(capa)
        arama = s.nesne("provenance").get("arama")
        if not isinstance(arama, dict) or arama.get("normalizer_version") != NORMALIZER_VERSION:
            surum.append(capa)
    _bulgu(bulgular, "arama anahtari", farkli, "metinden uretilen degerle ayni degil")
    _bulgu(bulgular, "bos arama anahtari", bos, "metin aranamaz")
    _bulgu(bulgular, "provenance.arama", surum, "normalizer_version bu surum degil")
    sayilar = {"vektor": vektor.toplam, "anahtar_farki": len(farkli)}
    return KapiSonucu("G-NOR", tuple(bulgular), sayilar)


def g_karsilik(g: HadisGirdisi) -> KapiSonucu:
    """Koleksiyonun butununde iki yonlu eslesme (kaynak Arapca ya da ceviri olsun)."""
    bulgular: list[str] = []
    koleksiyon = g.kaynak.koleksiyon
    if g.arapca_capalari is None:
        bulgular.append("Arapca kaynagin anchor calismasi yok")
    eksik_kaynak = sorted(c for c, liste in g.ceviri_capalari.items() if liste is None)
    _bulgu(bulgular, "anchor calismasi yok", eksik_kaynak, "ceviri kaynagi")
    arapca = set(g.arapca_capalari or ())
    karsiliklar: dict[str, list[str]] = {}
    for liste in g.ceviri_capalari.values():
        for capa in liste or ():
            n = int(capa.rsplit(":", 1)[1])
            karsiliklar.setdefault(h_capa(koleksiyon, n), []).append(capa)
    turkcesiz = sorted(arapca - set(karsiliklar), key=_no)
    arapcasiz = sorted((c for h, x in karsiliklar.items() if h not in arapca for c in x), key=_no)
    cift = sorted((h for h, x in karsiliklar.items() if len(x) > 1), key=_no)
    _bulgu(bulgular, "Turkcesiz hadis", turkcesiz, "ht karsiligi yok")
    _bulgu(bulgular, "Arapcasiz ceviri", arapcasiz, "h karsiligi yok")
    _bulgu(bulgular, "cift ceviri", cift, "birden cok ht karsiligi")
    sayilar = {
        "arapca": len(arapca),
        "ceviri": sum(len(x) for x in karsiliklar.values()),
        "turkcesiz": len(turkcesiz),
        "arapcasiz": len(arapcasiz),
        "cift": len(cift),
    }
    return KapiSonucu(kayitlar.KARSILIK_KAPISI, tuple(bulgular), sayilar)


def _no(capa: str) -> int:
    return int(capa.rsplit(":", 1)[1])


KAPI_ISLEVLERI: Final = {
    "G-KAY": g_kay,
    "G-BUT": g_but,
    "G-CAP": g_cap,
    "G-NOR": g_nor,
    kayitlar.KARSILIK_KAPISI: g_karsilik,
}
