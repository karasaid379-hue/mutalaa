"""Hadis QA kapilari (A19; K-53): G-KAY, G-BUT, G-CAP, G-NOR ve hadis-karsilik.

Kapi islevleri bellekteki `HadisGirdisi` uzerinde calisir; veriyi `qa/run_hadis.py` zincirden
yukler. Bulgular yalniz capa, numara, sayi ve alan adi tasir; hadis metni asla.

* G-KAY: kaynak kaydi tutarli (tur, `metin_degismez`, surum, adres; Kutub-i Sitte'de girdi
  kaynaklarinin kayitlari da), gelen dosya kilidi ham dosyayla ayni, satirlarin `data_version`
  degeri kayittan.
* G-BUT: her birimin metni ham dosyadan ayni kodla yeniden uretilenle kod noktasi dizisi olarak
  ayni; bos birim yok; Arapca metinde Latin harf (eslenmemis yazi tipi kodu) yok; kontrol ve
  bozuk karakter yok; ceviride ilk kayit adimlari uygulanmis ve kaynak isareti kalmamis.
  Kutub-i Sitte'de yeniden uretim numara ve bab kararini da kapsar (capa hangi metne gider) ve
  girdi kaynaklarinin `tanik.jsonl` satirlari ham dosyadan yeniden uretilenle karsilastirilir.
* G-CAP: capa kanonik, tekil ve numara araligi eksiksiz; `ord` numaradir; `content_hash` tutar;
  capa kilidi ve onceki onayli calisma ile ayni; Arapca kaynakta konum ve numara satirlari
  birimlerle tutarli; Kutub-i Sitte'de numara ve konum satirlari yeniden uretilenle ayni,
  tabana eklenen kayitlar tabanin son numarasindan sonra ve ardisik.
* G-NOR: normalizasyon vektorleri gecer; arama sutunlari metinden yeniden uretilenle ayni.
* hadis-karsilik: her `h:{koleksiyon}:N` icin tam bir `ht:` birimi ve her `ht:` icin bir `h:`.
  Birlesik ceviri biriminin `attrs.kapsar` capalari da karsilanmis sayilir; gerekcesi karar
  dosyasinda olan "cevirisi yok" kayitlari eksik sayilmaz (K-53 madde 4).
"""

import re
import unicodedata
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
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
from mutalaa_pipeline.anchor.hadith import h_capa, h_coz, ht_coz
from mutalaa_pipeline.enums import SourceKind
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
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
    ham_ozetleri: Mapping[str, str]  # ham dosya adi -> ham dosyanin SHA-256 ozeti
    kilit_ozetleri: Mapping[str, str]  # ham dosya adi -> gelen dosya kilidindeki ozet
    cikarici: tuple[str, str]  # (ad, surum): birimlerin `provenance` degeriyle ayni olmali
    numaralar: Mapping[str, frozenset[int]]  # koleksiyon -> kaynagin kapsamasi gereken numaralar
    depo_kok: Path
    capa_kilidi: Mapping[str, Sequence[str]]
    kilit_girdisi: Mapping[str, Sequence[str]]
    # hadis-karsilik: Arapca capalar ve ceviri basina (capa listesi; None: anchor calismasi yok)
    arapca_capalari: Sequence[str] | None
    ceviri_capalari: Mapping[str, Sequence[str] | None]
    konum: Sequence[Satir] = ()
    numara: Sequence[Satir] = ()
    onceki: Onceki | None = None
    # Kutub-i Sitte: girdi kaynaklarinin kayitlari, yeniden uretilen satirlar, tanik farki.
    yardimcilar: Mapping[str, Kaynak] = field(default_factory=dict)
    yeniden_konum: frozenset[tuple[object, ...]] | None = None
    yeniden_numara: frozenset[tuple[object, ...]] | None = None
    tanik_farki: Sequence[str] = ()
    # Gerekceli "cevirisi yok" listesindeki Arapca capalar (yalniz hadis-karsilik).
    cevirisiz: frozenset[str] = frozenset()
    # Gozden gecirilmis kaynak anomalileri (metin_degismez): (capa, konum, kod noktasi).
    kararlar: frozenset[tuple[str, int, int]] = frozenset()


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


def anomali_konumlari(metin: str, *, serbest_bicim: bool) -> list[tuple[int, int, str]]:
    """Latin harf ve bozuk karakterlerin `(konum, kod noktasi, tur)` listesi (`latin`, `bozuk`)."""
    sonuc: list[tuple[int, int, str]] = []
    for konum, c in enumerate(metin):
        if c.isalpha() and unicodedata.name(c, "").startswith("LATIN"):
            sonuc.append((konum, ord(c), "latin"))
        elif bozuk_karakter_var(c, serbest_bicim=serbest_bicim):
            sonuc.append((konum, ord(c), "bozuk"))
    return sonuc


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
    _bulgu(
        bulgular,
        "ham dosya",
        sorted(ad for ad, ozet in g.ham_ozetleri.items() if g.kilit_ozetleri.get(ad) != ozet),
        "ozeti hadis.lock.json kilidiyle ayni degil",
    )
    for slug, yardimci in g.yardimcilar.items():
        girdi = kayitlar.KAYNAKLAR.get(slug, g.kaynak)
        tur = SourceKind.HADIS if girdi.ceviri is None else SourceKind.HADIS_CEVIRI
        if yardimci.slug != slug or yardimci.tur is not tur:
            bulgular.append(f"girdi kaynagi {slug}: kayit slug ya da tur ({tur.value}) degil")
        if not yardimci.surum or yardimci.kaynak_url is None:
            bulgular.append(f"girdi kaynagi {slug}: surum ya da kaynak_url yok")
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
    kararli: set[tuple[str, int, int]] = set()
    for s in g.anchor_satirlari:
        capa, metin = s.metin("anchor"), s.metin("text")
        var.add(capa)
        if not metin.strip():
            bos.append(capa)
        if g.yeniden.get(capa) != metin:
            farkli.append(capa)
        anomaliler = anomali_konumlari(metin, serbest_bicim=arapca)
        yeni = [a for a in anomaliler if (capa, a[0], a[1]) not in g.kararlar]
        kararli.update((capa, a[0], a[1]) for a in anomaliler if (capa, a[0], a[1]) in g.kararlar)
        if any(a[2] == "bozuk" for a in yeni):
            bozuk.append(capa)
        if arapca:
            if any(a[2] == "latin" for a in yeni):
                latin.append(capa)
        else:
            if kanonik_metin(metin) != metin:
                kanonik.append(capa)
            if _KAYNAK_ISARETI.search(metin):
                isaret.append(capa)
            if dipnot_kalintisi_var(metin, s.nesne("provenance")):
                dipnot.append(capa)
        p = s.nesne("provenance")
        if (p.get("cikarici"), p.get("cikarici_surumu")) != g.cikarici or p.get(
            "ham_sha256"
        ) != g.ham_ozetleri.get(str(p.get("ham_dosya"))):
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
        ("tanik", list(g.tanik_farki), "tanik.jsonl ham dosyadan yeniden uretilenle ayni degil"),
        (
            "eskimis karar",
            sorted(f"{c}@{k}" for c, k, _ in g.kararlar - kararli),
            "hadis_kutub_kararlar.json kaydi metinde yok",
        ),
    ):
        _bulgu(bulgular, ad, liste, neden)
    sayilar = {
        "birim": len(g.anchor_satirlari),
        "farkli": len(farkli),
        "latin": len(latin),
        "kararli_anomali": len(kararli),
    }
    return KapiSonucu("G-BUT", tuple(bulgular), sayilar)


def g_cap(g: HadisGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    bicim: list[str] = []
    ozet: list[str] = []
    alan: list[str] = []
    numaralar: Counter[tuple[str, int]] = Counter()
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
        numaralar[(_koleksiyon(capa), n)] += 1
        if content_hash(s.metin("text")) != s.metin("content_hash"):
            ozet.append(capa)
        if (
            s.metin("kind") != kind
            or s.metin("role") != kayitlar.ROL
            or s.metin("metin_durumu") != kayitlar.METIN_DURUMU
            or s.metin("source_id") not in g.kaynak.birim_kaynaklari
        ):
            alan.append(capa)
    _bulgu(bulgular, "capa", bicim, "gramere, kaynaga ya da ord numarasina uymuyor")
    _bulgu(bulgular, "alan", alan, "alan kumesi, tur, rol ya da durum gecersiz")
    _bulgu(bulgular, "content_hash", ozet, "metnin ozeti degil")
    cok = len(g.numaralar) > 1

    def etiket(c: str, n: int) -> str | int:
        return f"{c}:{n}" if cok else n

    beklenen = {(c, n) for c, kume in g.numaralar.items() for n in kume}
    _bulgu(
        bulgular, "yinelenen", sorted(etiket(*k) for k, x in numaralar.items() if x > 1), "numara"
    )
    _bulgu(
        bulgular,
        "eksik numara",
        sorted(etiket(*k) for k in beklenen - set(numaralar)),
        "kaynakta yok",
    )
    _bulgu(
        bulgular,
        "aralik disi",
        sorted(etiket(*k) for k in set(numaralar) - beklenen),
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
    elif g.kaynak.kutub_turkce:
        _ceviri_numara_denetle(g, bulgular)
    sayilar = {
        "birim": len(g.anchor_satirlari),
        "konum": len(g.konum),
        "numara_satiri": len(g.numara),
    }
    return KapiSonucu("G-CAP", tuple(bulgular), sayilar)


def _koleksiyon(capa: str) -> str:
    h, ht = h_coz(capa), ht_coz(capa)
    return h[0] if h is not None else (ht[1] if ht is not None else "")


def _yapi_denetle(g: HadisGirdisi, bulgular: list[str], capalar: set[str]) -> None:
    konumlar = Counter(s.metin("anchor") for s in g.konum)
    _bulgu(
        bulgular,
        "konum",
        sorted(capalar ^ set(konumlar)),
        "her hadisin tam bir konum satiri olmali",
    )
    ek: set[str] = set()  # tabana sonradan eklenen kayitlar (kendi basili numaralari yok)
    for s in g.anchor_satirlari:
        numara = s.nesne("provenance").get("numara")
        if isinstance(numara, dict) and numara.get("tur") == "ek":
            ek.add(s.metin("anchor"))
    bozuk: list[str] = []
    kimlik: dict[str, set[str]] = {}  # capa -> taban sistemde numarasi kendi n'sine esit satirlar
    for s in g.numara:
        capa = str(s.veri.get("anchor"))
        koleksiyon = _koleksiyon(capa)
        if (
            set(s.veri) != NUMARA_ALANLARI
            or capa not in capalar
            or s.veri.get("iliski") not in ILISKILER
            or s.veri.get("collection") != koleksiyon
            or koleksiyon not in g.kaynak.koleksiyonlar
        ):
            bozuk.append(capa)
        elif s.veri.get("system") == g.kaynak.taban_sistemi(koleksiyon):
            kimlik.setdefault(capa, set()).add(str(s.veri.get("number")))
    _bulgu(bulgular, "numara satiri", bozuk, "alan, capa ya da iliski gecersiz")
    eksik = [c for c in capalar if c not in ek and str(_no(c)) not in kimlik.get(c, set())]
    fazla = [c for c in capalar if c in ek and str(_no(c)) in kimlik.get(c, set())]
    _bulgu(bulgular, "taban numarasi", sorted(eksik), "taban sistemde kendi numarasiyla satiri yok")
    _bulgu(bulgular, "ek numara", sorted(fazla), "tabana eklenen kaydin taban sistemde satiri var")
    _ek_denetle(bulgular, capalar, ek)
    for ad, beklenen, gelen in (
        ("konum", g.yeniden_konum, {_konum_anahtari(s) for s in g.konum}),
        ("numara", g.yeniden_numara, {_numara_anahtari(s) for s in g.numara}),
    ):
        if beklenen is not None:
            fark = sorted(str(x[0 if ad == "konum" else 3]) for x in beklenen ^ gelen)
            _bulgu(
                bulgular, f"{ad} yeniden uretim", fark, "ham dosyadan yeniden uretilenle ayni degil"
            )


def _ceviri_numara_denetle(g: HadisGirdisi, bulgular: list[str]) -> None:
    """Cevirinin kendi numara satirlari: alanlar gecerli ve yeniden uretilenle ayni."""
    bozuk: list[str] = []
    for s in g.numara:
        capa = str(s.veri.get("anchor"))
        if (
            set(s.veri) != NUMARA_ALANLARI
            or h_coz(capa) is None
            or _koleksiyon(capa) != g.kaynak.koleksiyon
            or s.veri.get("collection") != g.kaynak.koleksiyon
            or s.veri.get("system") != g.kaynak.numara_sistemi
            or s.veri.get("iliski") not in ILISKILER
        ):
            bozuk.append(capa)
    _bulgu(bulgular, "numara satiri", bozuk, "alan, capa, sistem ya da iliski gecersiz")
    if g.yeniden_numara is None:
        bulgular.append("numara yeniden uretim: yok")
        return
    fark = sorted(str(x[3]) for x in g.yeniden_numara ^ {_numara_anahtari(s) for s in g.numara})
    _bulgu(bulgular, "numara yeniden uretim", fark, "ham dosyadan yeniden uretilenle ayni degil")


def _ek_denetle(bulgular: list[str], capalar: set[str], ek: set[str]) -> None:
    """Eklenen numaralar koleksiyonun taban numaralarindan sonra ve kendi aralarinda ardisik."""
    for koleksiyon in sorted({_koleksiyon(c) for c in capalar}):
        taban = sorted(_no(c) for c in capalar if _koleksiyon(c) == koleksiyon and c not in ek)
        eklenen = sorted(_no(c) for c in ek if _koleksiyon(c) == koleksiyon)
        if not eklenen:
            continue
        if taban and eklenen[0] <= taban[-1]:
            bulgular.append(f"ek numara: {koleksiyon}: taban numarasindan sonra baslamiyor")
        if eklenen != list(range(eklenen[0], eklenen[0] + len(eklenen))):
            bulgular.append(f"ek numara: {koleksiyon}: ardisik degil")


def _konum_anahtari(s: Satir) -> tuple[object, ...]:
    v = s.veri
    return (
        v.get("anchor"),
        v.get("book_no"),
        v.get("book_name"),
        v.get("bab_no"),
        v.get("bab_name"),
        v.get("ord"),
    )


def _numara_anahtari(s: Satir) -> tuple[object, ...]:
    v = s.veri
    return (
        v.get("collection"),
        v.get("system"),
        v.get("number"),
        v.get("anchor"),
        v.get("iliski"),
        v.get("ord"),
    )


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
    """Kaynagin koleksiyonlarinda iki yonlu eslesme (kaynak Arapca ya da ceviri olsun)."""
    bulgular: list[str] = []
    koleksiyonlar = set(g.kaynak.koleksiyonlar)
    if g.arapca_capalari is None:
        bulgular.append("Arapca kaynagin anchor calismasi yok")
    eksik_kaynak = sorted(c for c, liste in g.ceviri_capalari.items() if liste is None)
    _bulgu(bulgular, "anchor calismasi yok", eksik_kaynak, "ceviri kaynagi")
    arapca = {c for c in g.arapca_capalari or () if _koleksiyon(c) in koleksiyonlar}
    karsiliklar: dict[str, list[str]] = {}
    for liste in g.ceviri_capalari.values():
        for capa in liste or ():
            koleksiyon = _koleksiyon(capa)
            if koleksiyon in koleksiyonlar:
                karsiliklar.setdefault(h_capa(koleksiyon, _no(capa)), []).append(capa)
    cevirisiz = {c for c in g.cevirisiz if _koleksiyon(c) in koleksiyonlar}
    turkcesiz = sorted(arapca - set(karsiliklar) - cevirisiz, key=_sira)
    arapcasiz = sorted((c for h, x in karsiliklar.items() if h not in arapca for c in x), key=_sira)
    cift = sorted((h for h, x in karsiliklar.items() if len(x) > 1), key=_sira)
    eskimis = sorted(cevirisiz & set(karsiliklar) | (cevirisiz - arapca), key=_sira)
    _bulgu(bulgular, "Turkcesiz hadis", turkcesiz, "ht karsiligi yok")
    _bulgu(bulgular, "Arapcasiz ceviri", arapcasiz, "h karsiligi yok")
    _bulgu(bulgular, "cift ceviri", cift, "birden cok ht karsiligi")
    _bulgu(bulgular, "eskimis cevirisiz kaydi", eskimis, "cevirisi var ya da hadis yok")
    sayilar = {
        "arapca": len(arapca),
        "ceviri": sum(len(x) for x in karsiliklar.values()),
        "turkcesiz": len(turkcesiz),
        "arapcasiz": len(arapcasiz),
        "cift": len(cift),
        "cevirisiz": len(cevirisiz),
    }
    return KapiSonucu(kayitlar.KARSILIK_KAPISI, tuple(bulgular), sayilar)


def _sira(capa: str) -> tuple[str, int]:
    return _koleksiyon(capa), _no(capa)


def _no(capa: str) -> int:
    return int(capa.rsplit(":", 1)[1])


KAPI_ISLEVLERI: Final = {
    "G-KAY": g_kay,
    "G-BUT": g_but,
    "G-CAP": g_cap,
    "G-NOR": g_nor,
    kayitlar.KARSILIK_KAPISI: g_karsilik,
}
