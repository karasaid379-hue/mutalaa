# ruff: noqa: RUF001
"""Diyanet 2019 Tecrid ePUB cikaricisi (A19; K-53 madde 1 ve 5).

Girdi, ic ice sekiz EPUB tasiyan dis zip'in baytlaridir; diske hicbir sey acilmaz. Cikti, hadis
numarasi basina Arapca blok ve AYNI blogun tercume paragraflaridir: cift yayincinin dizgisinden
gelir, esleme hesaplanmaz. Arapca metin `metin_degismez` kaynaktir: asagidaki cikarma adimlari
(bunlar cikariciya aittir; K-53 madde 1) disinda hicbir donusum yapilmaz.

Cikarma adimlari (degisirse `CIKARICI_SURUMU` artar):

* paragraf metni XHTML metin dugumleridir (varlik cozumu XML okuyucusunundur); `br` U+000A;
* dipnot isareti (`sup._st-Simge`, `a._idFootnoteLink`, `a._idFootnoteAnchor`,
  `span.manuel-dipnot...`) ve Arapca blokta yalniz rakam ve bosluktan olusan `span.idebold`
  cikarilir; cikarilan ogenin yalniz bosluk karakterleri kalir (sozcukler bitismez);
* tercume paragrafinin SONUNDA duz metin olarak kalmis sayi, ayni bolgedeki bir dipnotun
  numarasiysa ve o dipnotun bolgede baska isareti yoksa (yetim dipnot) cikarilir;
* `span.arabic-kisaltma` ve `span.arabic-ra` icindeki yazi tipine ozgu Latin harfler kanitli
  eslemeyle (`tecrid_kodlar.json`; anahtar span sinifi ve harf) tek kod noktali saygi ifadesine
  cevrilir; eslemede olmayan Latin harf oldugu gibi kalir ve kayit `latin_harf` uyarisi alir (QA
  kapisi kalir);
* birden cok paragraf U+000A ile birlestirilir.

Bolge ve sinir kurali (hadis numarasi basligindan sonraki numaraya kadar):

* Arapca: tercume basligindan onceki `Hadis-metni` paragraflari;
* tercume: basliktan sonraki govde paragraflari (`normalnesil`, `ARAP-A-METIN` ve gorsel
  tasimayan metinli `resim`; `br` satir yapisini korur); `{B...}`
  kaynak isaretli paragrafta (ve ardisik isaretli paragraflarda) biter. Isaret sert sinirdan
  (IZAHI / RIVAYETLER / yildiz basligi, h1, alt baslik, sonraki numara) ONCE aranir; arada kalan
  dipnot ve noktali ayirici atlanir, ara baslik tercumede kalir ve kayit `araya_giren` uyarisi
  alir. Isaret yoksa tercume ilk govde disi blokta (ayirici, baslik, dipnot) biter ve kayit
  `isaretsiz` olur. Resim ve resim alti yazisi atlanir, siniri belirlemez;
* isaretli paragraftan hemen sonra gelen "... TERCUMESI" ara basligi ve altindaki govde
  paragraflari tercumenin devamidir;
* isaretten sonraki paragrafin Arapca blogun son cumlelerinin cevirisi oldugu kayitlar
  yapidan okunamaz; incelenmis liste `tecrid_kararlar.json` icindedir (`tercume_devami`);
* tercume icindeki `ARAP-A-METIN` dizisi Arapcada yoksa ve ardindaki paragraf "TERCUMESI:"
  diye basliyorsa hadisin devamidir: Arapcaya eklenir, tercumeden cikar (`arapca_devami`);
  Arapcada olmayan baska bir Arapca paragraf tercumede kalir ve `tercumede_arapca` uyarisi alir;
* tercume basligi ile sonu arasinda atlanan metinli paragraf `atlanan_metin` uyarisi alir;
* tercume icindeki `Hadis-metni`, onceki Arapcanin tekrari ise (harf iskeleti icinde geciyorsa)
  tercumenin parcasidir; degilse Arapcaya eklenir ve `arapca_bolunmus` uyarisi alir;
* dipnot (dipnot baglantili ya da rakamli `idebold` ile baslayan paragraf) ve serh alinmaz.

Konum: `h1.baslik` metni "Kit..." ile basliyorsa kitap; kitap icindeki oteki `h1` yalniz hemen
ardindan gelen ilk hadisin babidir (bolum sonu basilida isaretli degildir; uydurulmaz).

Iletiler yalniz sayi, numara ve dosya adi tasir; hadis metni yazilmaz.
"""

import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.arsiv_guvenli import (
    GuvenliZip,
    ZipSiniri,
    epub_okuma_sirasi,
    xml_kok,
)

CIKARICI_ADI: Final = "tecrid-diyanet-epub"
CIKARICI_SURUMU: Final = "2"
KODLAR_DOSYASI: Final = Path(__file__).with_name("tecrid_kodlar.json")
KARARLAR_DOSYASI: Final = Path(__file__).with_name("tecrid_kararlar.json")

DIS_SINIR: Final = ZipSiniri(en_cok_zip_bayt=128 << 20, bas_bolu_kirp=True)
IC_SINIR: Final = ZipSiniri(en_cok_zip_bayt=64 << 20)

_X: Final = "{http://www.w3.org/1999/xhtml}"
_EPUB_ADI: Final = re.compile(r"(?P<cilt>[0-9]+)\.epub\Z")
_RAKAM: Final = re.compile(r"[0-9]+")
_RAKAM_VE_BOSLUK: Final = re.compile(r"[ 0-9]*[0-9][ 0-9]*")
_KOD_SINIFLARI: Final = ("arabic-kısaltma", "arabic-ra")
_LATIN: Final = re.compile(r"[A-Za-z]")
_HINT_RAKAMI: Final = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
# `{B123 Buhari, ...}` ya da numarasiz `{Buhari, ...}`; `{BS..` (Beyhaki) ve `{BM..` degildir.
_ISARET: Final = re.compile(r"\{ ?(?:B ?[0-9٠-٩]|Buhârî)[^{}]*\}")
_ARALIK: Final = re.compile(r"(?<![0-9])([0-9]+) ?[-–] ?B?([0-9]+)(?![0-9])")
_BUHARI_ADI: Final = re.compile(r"Buh[âa]r")
_FOOTNOTE_METNI: Final = re.compile(r"[0-9]+ ?\{")
_FOOTNOTE_NUMARASI: Final = re.compile(r"\s*[0-9]+\s+")
_B_NUMARASI: Final = re.compile(r"B ?[0-9]")
_SATIR_SONU_TIRESI: Final = re.compile(r"(?<=\w[-‐‑])[ \t]*\n\s*")
_ELIF_YA: Final = str.maketrans("أإآٱى", "ااااي")
_IC_TERCUME_ETIKETI: Final = "tercümesi:"
_YILDIZ: Final = frozenset("* ")
_NOKTALI: Final = frozenset("•. *")
_AYRAC: Final = frozenset("….  ")
_GOVDE_SINIFLARI: Final = ("normalnesil", "ARAP-A-METİN")
EN_UZUN_ARALIK: Final = 20


def tr_kucuk(metin: str) -> str:
    """Kulturden bagimsiz Turkce kucuk harf (I/i acik eslenir)."""
    return metin.replace("İ", "i").replace("I", "ı").lower()


KodEslemesi = Mapping[tuple[str, str], str]


def kodlari_oku(yol: Path = KODLAR_DOSYASI) -> dict[tuple[str, str], str]:
    """`tecrid_kodlar.json`: (span sinifi, harf) -> tek kod noktasi.

    Unicode adi tutmayan, sinifi taninmayan ya da yinelenen kayit hatadir.
    """
    try:
        veri = json.loads(yol.read_text(encoding="utf-8"))
        sonuc: dict[tuple[str, str], str] = {}
        for kayit in veri["kodlar"]:
            sinif, harf = kayit["sinif"], kayit["harf"]
            hedef, ad = chr(int(kayit["kod"][2:], 16)), kayit["ad"]
            if (
                sinif not in _KOD_SINIFLARI
                or len(harf) != 1
                or (sinif, harf) in sonuc
                or unicodedata.name(hedef) != ad
            ):
                raise GirdiHatasi("tecrid_kodlar.json: kayit tutarsiz (sinif, harf ya da ad)")
            sonuc[sinif, harf] = hedef
    except (OSError, ValueError, KeyError, TypeError):
        raise GirdiHatasi("tecrid_kodlar.json okunamadi ya da bicimi gecersiz") from None
    return sonuc


def kararlari_oku(yol: Path = KARARLAR_DOSYASI) -> frozenset[int]:
    """`tecrid_kararlar.json`: isaretten sonraki paragrafi da tercume olan hadis numaralari."""
    try:
        veri = json.loads(yol.read_text(encoding="utf-8"))
        numaralar = [kayit["no"] for kayit in veri["tercume_devami"]]
        if any(type(n) is not int or n <= 0 for n in numaralar) or len(set(numaralar)) != len(
            numaralar
        ):
            raise GirdiHatasi("tecrid_kararlar.json: numara listesi gecersiz")
    except (OSError, ValueError, KeyError, TypeError):
        raise GirdiHatasi("tecrid_kararlar.json okunamadi ya da bicimi gecersiz") from None
    return frozenset(numaralar)


@dataclass(frozen=True)
class HadisKaydi:
    """Bir numarali hadis: Arapca blok, tercume (isaretler cikarilmis, kanoniksiz) ve konum."""

    no: int
    cilt: int
    dosya: str  # "<ic epub>!<xhtml>": Arapca blogun ilk paragrafinin yeri
    arapca: str
    tercume: str
    buhari: tuple[int, ...]
    isaretler: tuple[str, ...]  # isaretin numara parcasi (ornek "B150-152")
    bitis: str  # "isaret" ya da isaretsiz kayitta siniri belirleyen blok turu
    kitap_no: int | None
    kitap_adi: str | None
    bab_adi: str | None
    uyarilar: tuple[str, ...]
    kodlar: tuple[tuple[str, str], ...]  # (span sinifi, harf), gectigi sirada
    yetim_dipnot: tuple[int, ...] = ()  # isaretsiz kalmis dipnot numaralari (bolge icinde)

    @property
    def isaretli(self) -> bool:
        return self.bitis == "isaret"


@dataclass
class EpubCikarimi:
    kayitlar: list[HadisKaydi]
    yinelenen: list[int] = field(default_factory=list)
    yinelenen_farkli: list[int] = field(default_factory=list)
    ciltler: int = 0
    kitap: int = 0
    bab_basligi: int = 0


# --- oge metni ------------------------------------------------------------------------------


def _elle_dipnot(oge: ET.Element) -> bool:
    return any(s.startswith("manuel-dipnot") for s in (oge.get("class") or "").split())


@dataclass
class _Toplayici:
    arapca: bool
    kodlar: KodEslemesi
    parcalar: list[str] = field(default_factory=list)
    gecen: list[tuple[str, str]] = field(default_factory=list)

    def metin_ekle(self, metin: str | None, kod_sinifi: str | None) -> None:
        if not metin:
            return
        if kod_sinifi is None:
            self.parcalar.append(metin)
            return
        cikti: list[str] = []
        for harf in metin:
            if _LATIN.fullmatch(harf):
                self.gecen.append((kod_sinifi, harf))
                cikti.append(self.kodlar.get((kod_sinifi, harf), harf))
            else:
                cikti.append(harf)
        self.parcalar.append("".join(cikti))

    def bosluklari_ekle(self, oge: ET.Element) -> None:
        """Cikarilan ogeden yalniz bosluk karakterleri kalir."""
        self.parcalar.append("".join(c for c in "".join(oge.itertext()) if c.isspace()))

    def yuru(self, oge: ET.Element, kod_sinifi: str | None) -> None:
        etiket = oge.tag.removeprefix(_X)
        siniflar = (oge.get("class") or "").split()
        if etiket == "br":
            self.parcalar.append("\n")
            return
        dipnot_linki = etiket == "a" and any(
            s.startswith("_idFootnoteLink") or s.startswith("_idFootnoteAnchor") for s in siniflar
        )
        if (etiket == "sup" and "_st-Simge" in siniflar) or dipnot_linki or _elle_dipnot(oge):
            self.bosluklari_ekle(oge)
            return
        if (
            self.arapca
            and etiket == "span"
            and "idebold" in siniflar
            and _RAKAM_VE_BOSLUK.fullmatch("".join(oge.itertext()))
        ):
            self.bosluklari_ekle(oge)
            return
        if etiket == "span":
            kod_sinifi = next((s for s in siniflar if s in _KOD_SINIFLARI), kod_sinifi)
        self.metin_ekle(oge.text, kod_sinifi)
        for cocuk in oge:
            self.yuru(cocuk, kod_sinifi)
            self.metin_ekle(cocuk.tail, kod_sinifi)


def oge_metni(
    oge: ET.Element, *, arapca: bool, kodlar: KodEslemesi
) -> tuple[str, list[tuple[str, str]]]:
    """Bir paragrafin cikarilmis metni ve ozel kod gecisleri."""
    t = _Toplayici(arapca, kodlar)
    t.yuru(oge, None)
    return "".join(t.parcalar), t.gecen


# --- blok turu ------------------------------------------------------------------------------


def _ilk_sinif(oge: ET.Element) -> str:
    siniflar = (oge.get("class") or "").split()
    return siniflar[0] if siniflar else ""


def _dipnot_mu(oge: ET.Element, ham: str) -> bool:
    cocuk = next(iter(oge), None)
    if (
        cocuk is not None
        and not (oge.text or "").strip()
        and "idebold" in (cocuk.get("class") or "").split()
        and _FOOTNOTE_NUMARASI.fullmatch("".join(cocuk.itertext()) + " ")
        and ham[:1].isdigit()
        and _FOOTNOTE_NUMARASI.match(ham)
    ):
        return True  # anchor'siz dipnot: "12 ..." (nokta ya da parantez tasimaz)
    ilk = oge.find(f".//{_X}a")
    if ilk is not None and "_idFootnoteAnchor" in (ilk.get("class") or ""):
        once = "".join(oge.itertext()).split("".join(ilk.itertext()) or "\x00", 1)[0]
        if not once.strip():
            return True
    return _FOOTNOTE_METNI.match(ham) is not None


def _gorsel_tasir(oge: ET.Element) -> bool:
    return any(c.tag.rsplit("}", 1)[-1] in ("img", "svg", "image", "object") for c in oge.iter())


def blok_turu(oge: ET.Element) -> str:
    """`h1`, `numara`, `arapca`, `tercume_basligi`, `nokta`, `baslik_ortasi`, `ayrac`, `gorsel`,
    `dipnot`, `govde`, `diger` ya da `bos`."""
    ham = "".join(oge.itertext()).strip()
    if oge.tag == f"{_X}h1":
        return "h1" if ham else "bos"
    sinif = _ilk_sinif(oge)
    if sinif == "kitapickapak2":
        return "numara" if _RAKAM.fullmatch(ham) else "bos"
    if not ham:
        return "bos"
    if sinif == "Hadis-metni":
        return "arapca"
    if sinif == "ortayazi":
        kucuk = tr_kucuk(ham)
        if "tercüme" in kucuk or "terceme" in kucuk:
            return "tercume_basligi"
        return "nokta" if set(ham) <= _NOKTALI else "baslik_ortasi"
    if sinif == "resim":
        if set(ham) <= _AYRAC:
            return "ayrac"
        if _gorsel_tasir(oge) or not any(c.isalpha() for c in ham):
            return "gorsel"
        # sinif adi `resim` ama gorsel yok: satirli govde metni
        return "dipnot" if _dipnot_mu(oge, ham) else "govde"
    if sinif.startswith(("kucuk_resim", "orta_resim")) or sinif in ("resimalti", ""):
        return "gorsel"
    if _dipnot_mu(oge, ham):
        return "dipnot"
    return "govde" if sinif in _GOVDE_SINIFLARI else "diger"


@dataclass(frozen=True)
class _Blok:
    tur: str
    oge: ET.Element
    cilt: int
    dosya: str


def _bloklar(zip_bayt: bytes) -> Iterator[_Blok]:
    dis = GuvenliZip(zip_bayt, DIS_SINIR)
    epublar: list[tuple[int, str]] = []
    for ad in dis.adlar():
        eslesme = _EPUB_ADI.search(ad)
        if eslesme is None:
            # adlandirma bozuk olabilir (8. ciltte virgul); yine de .epub uyesi beklenir
            if ad.endswith(".epub"):
                raise GirdiHatasi("tecrid: cilt numarasi okunamayan epub uyesi")
            continue
        epublar.append((int(eslesme.group("cilt")), ad))
    if not epublar or len({c for c, _ in epublar}) != len(epublar):
        raise GirdiHatasi("tecrid: epub cilt listesi bos ya da yinelenen")
    for cilt, ad in sorted(epublar):
        ic = dis.ic_zip(ad, IC_SINIR)
        for uye in epub_okuma_sirasi(ic):
            govde = xml_kok(ic.oku(uye), uye).find(f"{_X}body")
            if govde is None:
                continue
            dosya = f"{ad.rsplit('/', 1)[-1]}!{uye.rsplit('/', 1)[-1]}"
            for oge in govde.iter():
                if oge.tag in (f"{_X}p", f"{_X}h1"):
                    yield _Blok(blok_turu(oge), oge, cilt, dosya)


# --- isaret ---------------------------------------------------------------------------------


def isaret_numaralari(isaret: str) -> tuple[list[int], str]:
    """`{B12, B13 Buhari, ...; B14 Buhari, ...}` -> ([12, 13, 14], "B12, B13; B14").

    Ayrac icindeki `;` ile ayrilmis her `B<numara>` bolumu okunur; baska kaynak bolumleri
    (`M..`, `BS..`) ve aciklamalar atlanir. Numarasiz isarette ([], "").
    """
    govde = isaret[1:].translate(_HINT_RAKAMI)
    sayilar: list[int] = []
    parcalar: list[str] = []

    def ekle(n: int) -> None:
        if n not in sayilar:
            sayilar.append(n)

    for bolum in govde.split(";"):
        ad = _BUHARI_ADI.search(bolum)
        parca = (bolum[: ad.start()] if ad else bolum).strip(" ,;.}")
        if _B_NUMARASI.match(parca) is None:
            continue
        parcalar.append(parca)
        kalan = parca
        for es in _ARALIK.finditer(parca):
            ilk, son = int(es.group(1)), int(es.group(2))
            if 0 < son - ilk <= EN_UZUN_ARALIK:
                for n in range(ilk, son + 1):
                    ekle(n)
                kalan = kalan.replace(es.group(0), " ")
        for metin in _RAKAM.findall(kalan):
            ekle(int(metin))
    return sorted(sayilar), "; ".join(parcalar)


# --- kayit --------------------------------------------------------------------------------


@dataclass
class _Bolge:
    no: int
    cilt: int
    dosya: str
    kitap_no: int | None
    kitap_adi: str | None
    bab_adi: str | None
    bloklar: list[_Blok] = field(default_factory=list)


def _harf_iskeleti(metin: str) -> str:
    """Yalniz Arap harfleri (hareke, rakam, noktalama ve saygi bitisikleri duser; elif ve ya
    bicimleri esitlenir). Yalniz "bu parca Arapca blokta var mi" sorusu icindir."""
    return "".join(
        c for c in metin if "\u0621" <= c <= "\u06d3" and unicodedata.category(c) == "Lo"
    ).translate(_ELIF_YA)


def _sert_sinir(b: _Blok) -> bool:
    """Tercumenin hicbir durumda asamayacagi blok."""
    if b.tur in ("h1", "diger"):
        return True
    if b.tur != "baslik_ortasi":
        return False
    ham = "".join(b.oge.itertext()).strip()
    kucuk = tr_kucuk(ham)
    return "izah" in kucuk or "rivayet" in kucuk or set(ham) <= _YILDIZ


def _isaretli_mi(b: _Blok) -> bool:
    return b.tur == "govde" and _ISARET.search("".join(b.oge.itertext())) is not None


def _tercume_bloklari(
    bloklar: list[_Blok], *, devam: bool = False
) -> tuple[list[_Blok], str, list[str]]:
    """(tercume bloklari, bitis, uyarilar). `bloklar` basliktan sonraki, resimsiz bloklardir.

    `devam`: isaretten sonraki ilk govde paragrafi da tercumedir (`tecrid_kararlar.json`).
    """
    ilk_isaret = None
    for i, b in enumerate(bloklar):
        if _sert_sinir(b):
            break
        if _isaretli_mi(b):
            ilk_isaret = i
            break
    if ilk_isaret is None:
        alinan: list[_Blok] = []
        for b in bloklar:
            if b.tur != "govde" and b.tur != "arapca":
                return alinan, b.tur, ["isaretsiz"]
            alinan.append(b)
        return alinan, "bolge_sonu", ["isaretsiz"]

    uyarilar: list[str] = []
    alinan = []
    for b in bloklar[: ilk_isaret + 1]:
        if b.tur in ("dipnot", "ayrac"):
            uyarilar.append("araya_giren")
            continue
        if b.tur not in ("govde", "arapca"):
            uyarilar.append("araya_giren")
        alinan.append(b)
    sonraki = ilk_isaret + 1
    while sonraki < len(bloklar) and _isaretli_mi(bloklar[sonraki]):
        alinan.append(bloklar[sonraki])
        uyarilar.append("ardisik_isaret")
        sonraki += 1
    while sonraki < len(bloklar) and bloklar[sonraki].tur == "tercume_basligi":
        uyarilar.append("alt_tercume")
        alinan.append(bloklar[sonraki])
        sonraki += 1
        while sonraki < len(bloklar) and bloklar[sonraki].tur == "govde":
            alinan.append(bloklar[sonraki])
            sonraki += 1
    if devam:
        hedef = sonraki
        while hedef < len(bloklar) and bloklar[hedef].tur == "dipnot":
            hedef += 1
        if hedef >= len(bloklar) or bloklar[hedef].tur != "govde":
            raise GirdiHatasi("tecrid_kararlar.json: tercume_devami paragrafi bulunamadi")
        alinan.append(bloklar[hedef])
        uyarilar.append("devam_karari")
        sonraki = hedef + 1
    if sonraki < len(bloklar) and bloklar[sonraki].tur == "govde":
        uyarilar.append("isaret_sonrasi_metin")
    return alinan, "isaret", uyarilar


def _ham(b: _Blok) -> str:
    return "".join(b.oge.itertext())


def _yetim_dipnotlar(bloklar: list[_Blok]) -> tuple[int, ...]:
    """Bolgede dipnotu olup metinde isareti bulunmayan dipnot numaralari."""
    numaralar: set[int] = set()
    isaretli: set[int] = set()
    for b in bloklar:
        if b.tur == "dipnot":
            es = _RAKAM.match(_ham(b).strip())
            if es is not None:
                numaralar.add(int(es.group(0)))
            continue
        for oge in b.oge.iter():
            siniflar = oge.get("class") or ""
            if (
                (oge.tag == f"{_X}sup" and "_st-Simge" in siniflar)
                or "_idFootnoteLink" in siniflar
                or _elle_dipnot(oge)
            ):
                metin = "".join(oge.itertext()).strip()
                if _RAKAM.fullmatch(metin):
                    isaretli.add(int(metin))
    return tuple(sorted(numaralar - isaretli))


def _sondaki_yetimi_at(metin: str, yetim: tuple[int, ...]) -> str:
    """Paragraf sonunda duz metin kalmis yetim dipnot numarasi."""
    es = re.search(r"\s*(?<![0-9.,/])([0-9]+)\s*\Z", metin)
    if es is None or int(es.group(1)) not in yetim:
        return metin
    return metin[: es.start()]


def _arapca_mi(metin: str) -> bool:
    harfler = [c for c in metin if c.isalpha()]
    return bool(harfler) and all("\u0600" <= c <= "\u06ff" for c in harfler)


def _arapca_devami(govde: list[_Blok], iskelet: str) -> list[_Blok]:
    """Tercume icinde Arapcanin devami olan `ARAP-A-METIN` paragraflari."""
    sonuc: list[_Blok] = []
    dizi: list[_Blok] = []
    for b in govde:
        if b.tur == "govde" and _ilk_sinif(b.oge) == "ARAP-A-METİN":
            dizi.append(b)
            continue
        etiket = tr_kucuk(_ham(b).strip()).startswith(_IC_TERCUME_ETIKETI)
        if etiket and any(_harf_iskeleti(_ham(x)) not in iskelet for x in dizi):
            sonuc.extend(dizi)
        dizi = []
    return sonuc


def _atlanan_metin(bloklar: list[_Blok], baslik: _Blok | None, alinan: list[_Blok]) -> bool:
    """Tercume basligi ile son alinan paragraf arasinda alinmayan metinli paragraf var mi."""
    if baslik is None or not alinan:
        return False
    sira = {id(b): i for i, b in enumerate(bloklar)}
    secili = {id(b) for b in alinan}
    return any(
        id(b) not in secili and b.tur != "dipnot" and any(c.isalpha() for c in _ham(b))
        for b in bloklar[sira[id(baslik)] + 1 : sira[id(alinan[-1])]]
    )


def _kayit_kur(bolge: _Bolge, kodlar: KodEslemesi, devam: frozenset[int]) -> HadisKaydi:
    bloklar = [b for b in bolge.bloklar if b.tur not in ("bos", "gorsel")]
    uyarilar: list[str] = []
    baslik = next((i for i, b in enumerate(bloklar) if b.tur == "tercume_basligi"), None)
    if baslik is None:
        uyarilar.append("tercume_basligi_yok")
        arapca_son = -1
        for i, b in enumerate(bloklar):
            if b.tur == "arapca":
                arapca_son = i
            elif b.tur == "govde" and arapca_son >= 0:
                break
        baslik = arapca_son
    onceki = bloklar[: max(baslik, 0) + 1]
    arapca_bloklari = [b for b in onceki if b.tur == "arapca"]
    if any(b.tur == "govde" for b in onceki):
        uyarilar.append("tercume_oncesi_metin")

    govde, bitis, sinir_uyarilari = _tercume_bloklari(
        bloklar[baslik + 1 :], devam=bolge.no in devam
    )
    uyarilar.extend(sinir_uyarilari)
    if _atlanan_metin(bolge.bloklar, bloklar[baslik] if baslik >= 0 else None, govde):
        uyarilar.append("atlanan_metin")
    iskelet = _harf_iskeleti("".join(_ham(b) for b in arapca_bloklari))
    devam_bloklari = _arapca_devami(govde, iskelet)
    if devam_bloklari:
        uyarilar.append("arapca_devami")
        arapca_bloklari.extend(devam_bloklari)
        tasinan = {id(b) for b in devam_bloklari}
        govde = [b for b in govde if id(b) not in tasinan]
        iskelet = _harf_iskeleti("".join(_ham(b) for b in arapca_bloklari))
    yetim = _yetim_dipnotlar(bolge.bloklar)

    tercume_parcalari: list[str] = []
    isaretler: list[str] = []
    buhari: list[int] = []
    gecen: list[tuple[str, str]] = []
    for b in govde:
        if b.tur == "arapca" and _harf_iskeleti(_ham(b)) not in iskelet:
            arapca_bloklari.append(b)
            uyarilar.append("arapca_bolunmus")
            continue
        if _arapca_mi(_ham(b)) and _harf_iskeleti(_ham(b)) not in iskelet:
            uyarilar.append("tercumede_arapca")
        metin, kod = oge_metni(b.oge, arapca=False, kodlar=kodlar)
        bulunan = [es.group(0) for es in _ISARET.finditer(metin)]
        for isaret in bulunan:
            sayilar, parca = isaret_numaralari(isaret)
            buhari.extend(n for n in sayilar if n not in buhari)
            isaretler.append(parca)
        gecen.extend(kod)
        temiz = _ISARET.sub("", metin) if bulunan else metin
        tercume_parcalari.append(_sondaki_yetimi_at(temiz, yetim))

    arapca_parcalari: list[str] = []
    arapca_kodlari: list[tuple[str, str]] = []
    for b in arapca_bloklari:
        metin, kod = oge_metni(b.oge, arapca=True, kodlar=kodlar)
        arapca_parcalari.append(metin)
        arapca_kodlari.extend(kod)
    arapca = "\n".join(arapca_parcalari)
    if not arapca.strip():
        uyarilar.append("arapca_yok")
    if not "".join(tercume_parcalari).strip():
        uyarilar.append("tercume_yok")
    if _LATIN.search(arapca):
        uyarilar.append("latin_harf")
    return HadisKaydi(
        no=bolge.no,
        cilt=bolge.cilt,
        dosya=arapca_bloklari[0].dosya if arapca_bloklari else bolge.dosya,
        arapca=arapca,
        tercume="\n".join(tercume_parcalari),
        buhari=tuple(buhari),
        isaretler=tuple(isaretler),
        bitis=bitis,
        kitap_no=bolge.kitap_no,
        kitap_adi=bolge.kitap_adi,
        bab_adi=bolge.bab_adi,
        uyarilar=tuple(dict.fromkeys(uyarilar)),
        kodlar=tuple(arapca_kodlari + gecen),
        yetim_dipnot=yetim,
    )


def _baslik_metni(oge: ET.Element, kodlar: KodEslemesi) -> str:
    metin = oge_metni(oge, arapca=False, kodlar=kodlar)[0]
    # satir sonunda tirede bolunmus baslik: tire kalir, bosluk girmez
    return " ".join(_SATIR_SONU_TIRESI.sub("", metin).split())


def cikar(
    zip_bayt: bytes, kodlar: KodEslemesi | None = None, devam: frozenset[int] | None = None
) -> EpubCikarimi:
    """Dis zip'ten hadis kayitlari (numara sirasinda, numara basina tek kayit)."""
    esleme = kodlari_oku() if kodlar is None else kodlar
    devam = kararlari_oku() if devam is None else devam
    bolgeler: list[_Bolge] = []
    bolge: _Bolge | None = None
    kitap_no: int = 0
    kitap_adi: str | None = None
    bab: str | None = None
    bab_sayisi = 0
    ciltler: set[int] = set()
    for blok in _bloklar(zip_bayt):
        if blok.tur == "h1":
            metin = _baslik_metni(blok.oge, esleme)
            if tr_kucuk(metin).startswith("kit"):
                if kitap_adi is None or tr_kucuk(metin) != tr_kucuk(kitap_adi):
                    kitap_no += 1
                    kitap_adi = metin
                bab = None
            elif kitap_adi is not None and metin:
                bab = metin
            if bolge is not None:
                bolge.bloklar.append(blok)
            continue
        if blok.tur == "numara":
            no = int("".join(blok.oge.itertext()).strip())
            ciltler.add(blok.cilt)
            bolge = _Bolge(
                no,
                blok.cilt,
                blok.dosya,
                kitap_no if kitap_adi is not None else None,
                kitap_adi,
                bab,
            )
            if bab is not None:
                bab_sayisi += 1
            bab = None
            bolgeler.append(bolge)
            continue
        if bolge is not None and blok.cilt == bolge.cilt:
            bolge.bloklar.append(blok)

    kayitlar: dict[int, HadisKaydi] = {}
    sonuc = EpubCikarimi(kayitlar=[], ciltler=len(ciltler), kitap=kitap_no)
    for b in bolgeler:
        kayit = _kayit_kur(b, esleme, devam)
        onceki = kayitlar.get(kayit.no)
        if onceki is None:
            kayitlar[kayit.no] = kayit
            continue
        sonuc.yinelenen.append(kayit.no)
        if (onceki.arapca, onceki.tercume) != (kayit.arapca, kayit.tercume):
            sonuc.yinelenen_farkli.append(kayit.no)
    if not kayitlar:
        raise GirdiHatasi("tecrid: epub'ta hadis numarasi bulunamadi")
    sonuc.kayitlar = [kayitlar[n] for n in sorted(kayitlar)]
    sonuc.bab_basligi = bab_sayisi
    return sonuc
