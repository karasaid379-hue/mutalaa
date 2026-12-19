# ruff: noqa: RUF001
"""Kutub-i Sitte Turkce katmaninin ortak parcalari (A19.7; K-53 madde 2, 3, 6).

Kitaba ozgu cikaricilar (`hadith_tr_tirmizi`, `hadith_tr_buhari`) her Arapca hadis icin bir
`Baglanti` verir: hangi Turkce parcalar, hangi sinyaller, hangi uyarilar. Burada bunlar `ht:`
birimlerine cevrilir:

* Turkce birim eslendigi Arapca hadisin numarasini (`n`) tasir.
* Ayni Turkce parcalari paylasan Arapca hadisler (baskinin birlestirdigi) tek birimdir: ilk
  numarayi tasir, otekiler `attrs.kapsar`, numara satirlari `birlesik`.
* Bir Arapca hadise dusen birden cok parca baski sirasiyla birlesir; numara satirlari `parca`.
* Turkce baskinin kendi numarasi yalniz `hadith_number_map` satirlarina gider.
* Her birim gercek kaynaginin `source_id` degerini ve mutercimini tasir (dolgu dahil).

Metin cikarilmis metindir: ilk kayit adimlari (`kanonik_metin`) burada bir kez uygulanir.
Kararlar (elle yonlendirme, dolgu, cevirisiz liste) `hadith_tr_kararlar.json` dosyasindadir ve
AhmedBaset `idInBook` anahtariyla tutulur; proje numarasi degisse de gecerli kalir. Iletiler
yalniz sayi, numara, capa ve kimlik tasir; hadis metni yazilmaz.
"""

import re
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path
from typing import Final

from mutalaa_pipeline.anchor import kanonik_metin
from mutalaa_pipeline.anchor.hadith import h_capa, h_coz, ht_capa
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json
from mutalaa_pipeline.ingest.arsiv_guvenli import GuvenliZip, ZipSiniri, xml_kok
from mutalaa_pipeline.ingest.base import StagedUnit
from mutalaa_pipeline.staged import Satir

CIKARICI_ADI: Final = "hadis-kutub-turkce"
# Cikarici davranisi (surum "1") paragraf metnini yazarken U+00A0'yi U+0020 yapar ve basini sonunu
# `str.strip()` ile kirpar (Unicode bosluklarinin hepsini keser). Bu adim kasitlidir ve kilitli
# yuklu birimlerin `content_hash` degerlerini belirler: davranisi degistirmek yeni bir cikarici
# surumu ve yeniden yukleme (K-53) gerektirir; yalniz yorum ve belgeleme degisikligi surum
# artirmaz.
CIKARICI_SURUMU: Final = "1"
KARARLAR_DOSYASI: Final = Path(__file__).with_name("hadith_tr_kararlar.json")
W: Final = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_ARAPCA_HARF: Final = re.compile("[ء-ۓ]")
_CUMLE_SONU: Final = (".", "!", "?", "…", '"', "'", "”", "’", "»", ")", "]", "}", ">")
# Noktasiz biten ama yuklemle tamamlanan cumle (taranmis metinde son nokta sik duser).
_YUKLEM_SONU: Final = re.compile(
    "(?:[dt][iıuü](?:m|n|k|ler|lar|niz|nız|nuz|nüz)?|[dt][iıuü]r|m[iıuü]ş|yor|[iıuü]m"
    "|[sşz]?[iıuü]n|[ae]cek|[ae]cağ[ıi]z|z|r|m|n)$"
)
_BAS_NOKTALAMA: Final = re.compile(r"""^[\s\-–—.…"'“‘(\[{*?!:;,]+""")
_HARF_TARIFI: Final = re.compile(r"^(?:el|ez|es|en|et|er|eş|ed|ibn|ibnu|bin|bint|bintu)\b")
# Turkce karakter / Arapca harf orani bu araligin disindaysa birim elle incelenir.
ORAN_ALT: Final = 0.45
ORAN_UST: Final = 4.0
# Komsu birimlerden biri kisa, oteki bu orani asiyorsa yorum paragraflari kaymis olabilir.
ORAN_KOMSU: Final = 1.6


@dataclass(frozen=True)
class Paragraf:
    """DOCX paragrafi: `parcalar` = (metin, renk, kalin, boyut) calistirmalari."""

    no: int
    metin: str
    stil: str | None
    hizalama: str | None
    parcalar: tuple[tuple[str, str | None, bool, str | None], ...]


@dataclass(frozen=True)
class ArapcaKayit:
    """`hadis-ahmedbaset` ingest biriminden eslemede kullanilan alanlar."""

    n: int
    capa: str
    id_in_book: int
    basili: tuple[str, ...]  # basili nesir numaralari
    kitap_no: int | None
    bab_no: int | None
    metin: str

    @property
    def basili_tam(self) -> tuple[int, ...]:
        """Basili numaralarin tam kisimlari (kesirli kayit ana numarayla aranir)."""
        sonuc = []
        for b in self.basili:
            bas = b.split(".")[0]
            if bas.isascii() and bas.isdigit():
                sonuc.append(int(bas))
        return tuple(dict.fromkeys(sonuc))


@dataclass(frozen=True)
class Parca:
    """Bir Turkce metin parcasi ve soyu."""

    kimlik: str  # ayni kimligi paylasan Arapca hadisler birlesiktir
    kaynak: str  # gercek kaynak slug'i
    mutercim: str | None
    metin: str
    ham_dosya: str  # `ad` ya da `yardimci/ad`
    no: str | None = None  # baskinin kendi numarasi (yalniz ana kaynakta)
    yer: str = ""  # ham dosyadaki konum (paragraf ya da satir araligi)


@dataclass(frozen=True)
class Baglanti:
    """Bir Arapca hadisin Turkce karsiligi; `parcalar` bossa karsilik bulunamadi."""

    kayit: ArapcaKayit
    parcalar: tuple[Parca, ...] = ()
    sinyaller: tuple[str, ...] = ()
    nedenler: tuple[str, ...] = ()  # doluysa `eslesme = "zayif"`
    uyarilar: tuple[str, ...] = ()  # metin kalitesi (inceleme satirina yazilir)
    baslik_yolu: tuple[str, ...] = ()


@dataclass(frozen=True)
class Sonuc:
    birimler: tuple[StagedUnit, ...]
    eslesmeyen: tuple[int, ...]  # idInBook
    cevirisiz: tuple[int, ...]  # idInBook (gerekceli liste)
    ozet: dict[str, object]


# --- okuma ------------------------------------------------------------------------------------


def docx_paragraflari(ham: bytes) -> list[Paragraf]:
    """DOCX govdesinin bos olmayan paragraflari; arsiv diske acilmaz."""
    govde = xml_kok(GuvenliZip(ham, ZipSiniri()).oku("word/document.xml")).find(W + "body")
    if govde is None:
        raise GirdiHatasi("docx: govde yok")
    sonuc: list[Paragraf] = []
    for no, p in enumerate(govde.iter(W + "p")):
        parcalar: list[tuple[str, str | None, bool, str | None]] = []
        for r in p.iter(W + "r"):
            yazi = ""
            for x in r:
                if x.tag == W + "t":
                    yazi += x.text or ""
                elif x.tag == W + "tab":
                    yazi += " "
                elif x.tag in (W + "br", W + "cr"):
                    yazi += "\n"
            if not yazi:
                continue
            renk: str | None = None
            boyut: str | None = None
            kalin = False
            ozellik = r.find(W + "rPr")
            if ozellik is not None:
                c = ozellik.find(W + "color")
                renk = None if c is None else c.get(W + "val")
                kalin = ozellik.find(W + "b") is not None
                s = ozellik.find(W + "sz")
                boyut = None if s is None else s.get(W + "val")
            parcalar.append((yazi, None if renk == "000000" else renk, kalin, boyut))
        # Cikarici surum 1: NBSP -> bosluk ve `strip()` kasitli (bkz. CIKARICI_SURUMU notu).
        metin = "".join(x[0] for x in parcalar).replace("\xa0", " ").strip()
        if not metin:
            continue
        stil: str | None = None
        hizalama: str | None = None
        pp = p.find(W + "pPr")
        if pp is not None:
            s = pp.find(W + "pStyle")
            stil = None if s is None else s.get(W + "val")
            j = pp.find(W + "jc")
            hizalama = None if j is None else j.get(W + "val")
        sonuc.append(Paragraf(no, metin, stil, hizalama, tuple(parcalar)))
    return sonuc


def arapca_kayitlari(satirlar: Sequence[Satir], koleksiyon: str) -> list[ArapcaKayit]:
    """Arapca ingest `units.jsonl` satirlarindan koleksiyonun kayitlari, `idInBook` sirasinda."""
    sonuc: list[ArapcaKayit] = []
    for s in satirlar:
        h = h_coz(s.metin("anchor"))
        if h is None:
            raise GirdiHatasi(f"arapca birim satir {s.no}: capa gecersiz")
        if h[0] != koleksiyon:
            continue
        attrs = s.nesne("attrs")
        kayit = s.nesne("provenance").get("kaynak_kaydi")
        kimlik = kayit.get("idInBook") if isinstance(kayit, dict) else None
        if type(kimlik) is not int:
            raise GirdiHatasi(f"arapca birim satir {s.no}: idInBook yok")
        numaralar = attrs.get("numaralar")
        basili = tuple(str(x[0]) for x in (numaralar if isinstance(numaralar, list) else []) if x)
        kitap, bab = attrs.get("kitap_no"), attrs.get("bab_no")
        sonuc.append(
            ArapcaKayit(
                n=h[1],
                capa=s.metin("anchor"),
                id_in_book=kimlik,
                basili=basili,
                kitap_no=kitap if type(kitap) is int else None,
                bab_no=bab if type(bab) is int else None,
                metin=s.metin("text"),
            )
        )
    if not sonuc:
        raise GirdiHatasi(f"arapca girdide {koleksiyon} kaydi yok")
    return sorted(sonuc, key=lambda k: k.id_in_book)


def kararlar_oku(slug: str, yol: Path | None = None) -> dict[str, object]:
    """`hadith_tr_kararlar.json` icindeki kaynak bolumu; yoksa bos."""
    hedef = yol or KARARLAR_DOSYASI
    try:
        veri = kati_json(hedef.read_bytes().decode("utf-8"))
        assert isinstance(veri, dict)
        bolum = veri["kaynaklar"].get(slug, {})
        assert isinstance(bolum, dict)
    except (OSError, UnicodeDecodeError, AssertionError, KeyError, AttributeError, ValueError):
        raise GirdiHatasi("hadith_tr_kararlar.json okunamadi ya da bicimi gecersiz") from None
    return bolum


def karar_sozlugu(kararlar: dict[str, object], ad: str) -> dict[int, object]:
    """Karar bolumunun `{idInBook: deger}` sozlugu."""
    ham = kararlar.get(ad, {})
    if not isinstance(ham, dict):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} nesne olmali")
    try:
        return {int(k): v for k, v in ham.items()}
    except ValueError:
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} anahtari tam sayi olmali") from None


# --- yardimcilar ------------------------------------------------------------------------------


def metin_listesi(deger: object) -> tuple[str, ...]:
    """Karar dosyasindaki metin listesi; baska tur ise bos."""
    return tuple(x for x in deger if isinstance(x, str)) if isinstance(deger, list) else ()


def arapca_harf_sayisi(metin: str) -> int:
    return len(_ARAPCA_HARF.findall(metin))


def kalite_uyarilari(turkce: str, arapca_harf: int) -> tuple[str, ...]:
    """Kesik ya da komsu metni yapismis olabilecek birimler (uzunluk orani, cumle sonu)."""
    uyari: list[str] = []
    if arapca_harf:
        oran = len(turkce) / arapca_harf
        if oran < ORAN_ALT:
            uyari.append("kisa")
        elif oran > ORAN_UST:
            uyari.append("uzun")
    bas = _BAS_NOKTALAMA.sub("", turkce)
    if bas[:1].islower() and not _HARF_TARIFI.match(bas):
        uyari.append("kucuk_harfle_basliyor")  # kaynakta ilk harf ya da cumle basi dusmus olabilir
    son = turkce.rstrip()
    if not son.endswith(_CUMLE_SONU) and _YUKLEM_SONU.search(son) is None:
        uyari.append("cumle_sonu_yok")
    return tuple(uyari)


def satirlari_birlestir(satirlar: Iterable[str]) -> str:
    """Paragraf satirlari: cumlenin ortasindan bolunmus satir boslukla, otekiler LF ile."""
    sonuc = ""
    for satir in satirlar:
        s = satir.strip()
        if not s:
            continue
        if not sonuc:
            sonuc = s
        elif not sonuc.endswith((*_CUMLE_SONU, ":")) and s[:1].islower():
            sonuc = f"{sonuc} {s}"
        else:
            sonuc = f"{sonuc}\n{s}"
    return sonuc


# --- birim uretimi ----------------------------------------------------------------------------


def _numara_satirlari(
    sistem: str, ana_kaynak: str, grup: Sequence[Baglanti], parcalar: Sequence[Parca]
) -> list[list[object]]:
    numaralar = list(
        dict.fromkeys(p.no for p in parcalar if p.no is not None and p.kaynak == ana_kaynak)
    )
    sonuc: list[list[object]] = []
    for sira, numara in enumerate(numaralar):
        for yer, b in enumerate(grup):
            if len(grup) > 1:
                iliski, ord_ = "birlesik", yer
            elif len(numaralar) > 1:
                iliski, ord_ = "parca", sira
            else:
                iliski, ord_ = "tam", 0
            sonuc.append([sistem, numara, iliski, ord_, b.kayit.capa])
    return sonuc


def sonuclandir(
    *,
    slug: str,
    ceviri: str,
    koleksiyon: str,
    numara_sistemi: str,
    baglantilar: Sequence[Baglanti],
    cevirisiz: Sequence[int],
    ham_ozetleri: dict[str, str],
) -> Sonuc:
    """Baglantilardan `ht:` birimleri; eslesmeyen ve cevirisiz hadisler ayri listelenir."""
    gruplar: dict[tuple[str, ...], list[Baglanti]] = {}
    eslesmeyen: list[int] = []
    for b in baglantilar:
        if b.kayit.id_in_book in cevirisiz:
            continue
        if not b.parcalar:
            eslesmeyen.append(b.kayit.id_in_book)
            continue
        gruplar.setdefault(tuple(p.kimlik for p in b.parcalar), []).append(b)
    birimler: list[StagedUnit] = []
    oranlar: dict[int, tuple[float, int]] = {}  # ilk numara -> (oran, kapsadigi sayi)
    for grup in gruplar.values():
        grup.sort(key=lambda b: b.kayit.n)
        ilk = grup[0]
        parcalar = ilk.parcalar
        metin = kanonik_metin(satirlari_birlestir(p.metin for p in parcalar))
        if not metin:
            raise GirdiHatasi(f"{ilk.kayit.capa}: Turkce metin bos")
        kaynaklar = {p.kaynak for p in parcalar}
        if len(kaynaklar) != 1:
            raise GirdiHatasi(f"{ilk.kayit.capa}: parcalar birden cok kaynaktan")
        kaynak = parcalar[0].kaynak
        nedenler = sorted({x for b in grup for x in b.nedenler})
        harf = sum(arapca_harf_sayisi(b.kayit.metin) for b in grup)
        uyarilar = sorted(
            {x for b in grup for x in b.uyarilar} | set(kalite_uyarilari(metin, harf))
        )
        attrs: dict[str, object] = {
            "no": ilk.kayit.n,
            "arapca_id": [b.kayit.id_in_book for b in grup],
            "kaynak": kaynak,
            "mutercim": parcalar[0].mutercim,
            "sinyaller": sorted({x for b in grup for x in b.sinyaller}),
            "baslik_yolu": list(ilk.baslik_yolu),
            "numaralar": _numara_satirlari(numara_sistemi, slug, grup, parcalar),
        }
        if len(grup) > 1:
            attrs["kapsar"] = [b.kayit.capa for b in grup[1:]]
        if nedenler:
            attrs["eslesme_nedenleri"] = nedenler
        if uyarilar:
            attrs["kalite_uyarilari"] = uyarilar
        if harf:
            oranlar[ilk.kayit.n] = (len(metin) / harf, len(grup))
        ham_dosya = parcalar[0].ham_dosya
        birimler.append(
            StagedUnit(
                anchor=ht_capa(ceviri, koleksiyon, ilk.kayit.n),
                text=metin,
                attrs=attrs,
                provenance={
                    "cikarici": CIKARICI_ADI,
                    "cikarici_surumu": CIKARICI_SURUMU,
                    "ham_dosya": ham_dosya,
                    "ham_sha256": ham_ozetleri.get(ham_dosya, ""),
                    "yer": [p.yer for p in parcalar],
                    "arapca_capa": h_capa(koleksiyon, ilk.kayit.n),
                },
                source_id=kaynak,
            )
        )
    birimler.sort(key=lambda b: int(b.anchor.rsplit(":", 1)[1]))
    _kayma_isaretle(birimler, oranlar)
    return Sonuc(
        birimler=tuple(birimler),
        eslesmeyen=tuple(sorted(eslesmeyen)),
        cevirisiz=tuple(sorted(cevirisiz)),
        ozet=_ozet(baglantilar, birimler, eslesmeyen, cevirisiz),
    )


def _kayma_isaretle(
    birimler: Sequence[StagedUnit], oranlar: Mapping[int, tuple[float, int]]
) -> None:
    """Ardisik iki birimden biri kisa, oteki asiri uzunsa ikisine `yerlesim_kaymasi` yazar."""
    for onceki, sonraki in pairwise(birimler):
        n1, n2 = (int(b.anchor.rsplit(":", 1)[1]) for b in (onceki, sonraki))
        if n1 not in oranlar or n2 not in oranlar or n1 + oranlar[n1][1] != n2:
            continue
        r1, r2 = oranlar[n1][0], oranlar[n2][0]
        if (r1 < ORAN_ALT and r2 > ORAN_KOMSU) or (r2 < ORAN_ALT and r1 > ORAN_KOMSU):
            for b in (onceki, sonraki):
                liste = b.attrs.get("kalite_uyarilari")
                uyarilar = set(liste) if isinstance(liste, list) else set()
                b.attrs["kalite_uyarilari"] = sorted(uyarilar | {"yerlesim_kaymasi"})


def _ozet(
    baglantilar: Sequence[Baglanti],
    birimler: Sequence[StagedUnit],
    eslesmeyen: Sequence[int],
    cevirisiz: Sequence[int],
) -> dict[str, object]:
    bagli = [b for b in baglantilar if b.parcalar and b.kayit.id_in_book not in cevirisiz]
    zayif = sum(1 for b in bagli if b.nedenler)
    sinyal: dict[str, int] = {}
    uyari: dict[str, int] = {}
    kaynak: dict[str, int] = {}
    for b in bagli:
        anahtar = "+".join(sorted(b.sinyaller)) or "yok"
        sinyal[anahtar] = sinyal.get(anahtar, 0) + 1
    for u in birimler:
        kaynak[str(u.source_id)] = kaynak.get(str(u.source_id), 0) + 1
        liste = u.attrs.get("kalite_uyarilari")
        for x in liste if isinstance(liste, list) else []:
            uyari[str(x)] = uyari.get(str(x), 0) + 1
    toplam = len(baglantilar) - len(cevirisiz)
    return {
        "arapca": len(baglantilar),
        "cevirisiz": len(cevirisiz),
        "bagli": len(bagli),
        "bagli_oran": round(len(bagli) / toplam, 5) if toplam else None,
        "kesin": len(bagli) - zayif,
        "kesin_oran": round((len(bagli) - zayif) / toplam, 5) if toplam else None,
        "zayif": zayif,
        "eslesmedi": len(eslesmeyen),
        "eslesmeyen_id_in_book": sorted(eslesmeyen),
        "eslesmeyen_capalar": sorted(
            b.kayit.capa for b in baglantilar if b.kayit.id_in_book in set(eslesmeyen)
        ),
        "birim": len(birimler),
        "birlesik_birim": sum(1 for u in birimler if "kapsar" in u.attrs),
        "kaynak_basina_birim": kaynak,
        "sinyal": dict(sorted(sinyal.items())),
        "kalite_uyarilari": dict(sorted(uyari.items())),
    }
