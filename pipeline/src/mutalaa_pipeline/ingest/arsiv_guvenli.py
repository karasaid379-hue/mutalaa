"""Indirilen zip, DOCX ve EPUB arsivlerinin bellekte guvenli okunmasi (A20.1, A19.1; K-42).

Indirilen arsiv guvenilmeyen veridir: diske ACILMAZ, hicbir uyesi calistirilmaz; uyeler yalniz
bayt olarak bellekte okunur. Acilista butun uye adlari ve boyutlari denetlenir:

* yol: bos, `\\` ya da NUL iceren, `/` ile baslayan (mutlak), surucu harfli ya da `:` iceren,
  `..` parcasi iceren adlar reddedilir; ayni ad iki kez bulunamaz;
* tur: sembolik baglanti ve sifreli uye reddedilir; yalniz depolanmis ve deflate sikistirmasi;
* sinirlar (`ZipSiniri`): arsiv boyutu, uye sayisi, tek uye acik boyutu, toplam acik boyut ve
  uye basina sikistirma orani (zip bombasi; varsayilan 100:1).

Okuma sirasinda uye, bildirilen boyutu asamaz ve CRC denetimi `zipfile` tarafindan yapilir.
Ic ice arsiv (zip icinde EPUB) `ic_zip` ile yine bellekte ve kendi sinirlariyla acilir.

XML (DOCX `word/document.xml`, EPUB `container.xml` ve OPF) `xml_kok` ile okunur: varlik
(`<!ENTITY`) bildirimi ve ic altkume tasiyan `<!DOCTYPE` reddedilir (varlik genislemesi ve dis
varlik saldirilari). DOCX paragraflari `docx_paragraflari`, EPUB okuma sirasi `epub_okuma_sirasi`
ile alinir. Iletiler yalniz sayi ve kisaltilmis ad tasir; uye icerigi asla.
"""

import io
import posixpath
import re
import stat
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from pathlib import PurePosixPath
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi

IZINLI_SIKISTIRMA: Final = (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)


@dataclass(frozen=True)
class ZipSiniri:
    """Zip bombasi ve yol saldirisi sinirlari.

    Olculen gercek arsivler (A19.1): Risale zip'i 1.051 uye, 76 MB acik, en yuksek oran 6,0;
    EPUB ve DOCX'lerde en yuksek oran 8,2. Varsayilanlar bunlarin cok ustundedir.
    """

    en_cok_zip_bayt: int = 256 << 20
    en_cok_uye: int = 5000
    en_cok_uye_bayt: int = 64 << 20
    en_cok_toplam_bayt: int = 512 << 20
    en_cok_oran: int = 100  # acik boyut / sikisik boyut (uye basina)
    # Acik secim (varsayilan kapali): adin basindaki TEK `/` atilir, kalan ad butun denetimlerden
    # gecer ve uye o adla okunur. Ornek: Diyanet 2019 ePUB zip'inin butun uyeleri `/` ile baslar
    # (A19.1). Arsiv diske acilmadigi icin bu ad tek basina tehlikeli degildir; kirpilmis adlar
    # cakisirsa (`/a` ve `a`) yinelenen ad hatasi verilir.
    bas_bolu_kirp: bool = False


VARSAYILAN_SINIR: Final = ZipSiniri()


def _ad_ozeti(ad: str) -> str:
    kesik = ad if len(ad) <= 60 else ad[:57] + "..."
    return kesik.encode("ascii", "backslashreplace").decode("ascii")


def uye_adi_guvenli_mi(ad: str) -> bool:
    """Zip uye adi guvenligi: mutlak yol, `..`, surucu harfi, ters bolu ve NUL reddedilir."""
    if ad == "" or "\\" in ad or "\x00" in ad or ":" in ad:
        return False
    govde = ad[:-1] if ad.endswith("/") else ad
    yol = PurePosixPath(govde)
    return not (yol.is_absolute() or ".." in yol.parts or govde == "")


def _uye_adi(bilgi: zipfile.ZipInfo, sinir: ZipSiniri) -> str:
    ad = bilgi.filename
    if sinir.bas_bolu_kirp and ad.startswith("/") and not ad.startswith("//"):
        ad = ad[1:]
    if not uye_adi_guvenli_mi(ad):
        raise GirdiHatasi(f"zip: guvensiz uye adi ({_ad_ozeti(bilgi.filename)})")
    return ad


def _uye_denetle(bilgi: zipfile.ZipInfo) -> None:
    ad = _ad_ozeti(bilgi.filename)
    if bilgi.flag_bits & 0x1:
        raise GirdiHatasi(f"zip: sifreli uye ({ad})")
    if stat.S_ISLNK(bilgi.external_attr >> 16):
        raise GirdiHatasi(f"zip: sembolik baglanti uye ({ad})")
    if not bilgi.is_dir() and bilgi.compress_type not in IZINLI_SIKISTIRMA:
        raise GirdiHatasi(f"zip: desteklenmeyen sikistirma ({ad})")


class GuvenliZip:
    """Bellekteki zip baytlarini denetleyip uyeleri bayt olarak okur (diske yazmaz)."""

    def __init__(self, veri: bytes, sinir: ZipSiniri = VARSAYILAN_SINIR) -> None:
        if len(veri) > sinir.en_cok_zip_bayt:
            raise GirdiHatasi(f"zip: cok buyuk ({len(veri)} bayt)")
        try:
            self._zip = zipfile.ZipFile(io.BytesIO(veri))
        except (zipfile.BadZipFile, OSError, ValueError):
            raise GirdiHatasi("zip: gecerli bir zip degil") from None
        self._sinir = sinir
        bilgiler = self._zip.infolist()
        if len(bilgiler) > sinir.en_cok_uye:
            raise GirdiHatasi(f"zip: uye sayisi siniri asiyor ({len(bilgiler)})")
        self._uyeler: dict[str, zipfile.ZipInfo] = {}
        toplam = 0
        for bilgi in bilgiler:
            ad = _uye_adi(bilgi, sinir)
            _uye_denetle(bilgi)
            if ad in self._uyeler:
                raise GirdiHatasi(f"zip: yinelenen uye adi ({_ad_ozeti(bilgi.filename)})")
            if bilgi.file_size > sinir.en_cok_uye_bayt:
                raise GirdiHatasi(f"zip: uye cok buyuk ({_ad_ozeti(bilgi.filename)})")
            if bilgi.file_size > 0 and (
                bilgi.compress_size == 0
                or bilgi.file_size > bilgi.compress_size * sinir.en_cok_oran
            ):
                raise GirdiHatasi(
                    f"zip: sikistirma orani siniri asiyor ({_ad_ozeti(bilgi.filename)})"
                )
            toplam += bilgi.file_size
            if toplam > sinir.en_cok_toplam_bayt:
                raise GirdiHatasi("zip: toplam acik boyut siniri asiyor")
            self._uyeler[ad] = bilgi
        self.toplam_acik_bayt = toplam

    def __len__(self) -> int:
        return len(self._uyeler)

    def adlar(self) -> list[str]:
        """Dizin olmayan uyelerin adlari (zip sirasinda)."""
        return [ad for ad, b in self._uyeler.items() if not b.is_dir()]

    def var_mi(self, ad: str) -> bool:
        bilgi = self._uyeler.get(ad)
        return bilgi is not None and not bilgi.is_dir()

    def boyut(self, ad: str) -> int:
        return self._bilgi(ad).file_size

    def _bilgi(self, ad: str) -> zipfile.ZipInfo:
        bilgi = self._uyeler.get(ad)
        if bilgi is None or bilgi.is_dir():
            raise GirdiHatasi(f"zip: uye yok ({_ad_ozeti(ad)})")
        return bilgi

    def oku(self, ad: str) -> bytes:
        """Uyenin baytlari; bildirilen boyutu asan ya da CRC'si tutmayan uye `GirdiHatasi`."""
        bilgi = self._bilgi(ad)
        try:
            with self._zip.open(bilgi) as akis:
                veri = akis.read(bilgi.file_size + 1)
        except (zipfile.BadZipFile, OSError, EOFError, RuntimeError, ValueError):
            raise GirdiHatasi(f"zip: uye okunamadi ({_ad_ozeti(ad)})") from None
        if len(veri) != bilgi.file_size:
            raise GirdiHatasi(f"zip: uye boyutu bildirilenle tutmuyor ({_ad_ozeti(ad)})")
        return veri

    def ic_zip(self, ad: str, sinir: ZipSiniri = VARSAYILAN_SINIR) -> "GuvenliZip":
        """Uyesi zip olan arsivi (zip icindeki EPUB ya da DOCX) bellekte ve denetleyerek acar."""
        return GuvenliZip(self.oku(ad), sinir)


# --- XML ---------------------------------------------------------------------------------------

_VARLIK: Final = re.compile(rb"<!ENTITY", re.IGNORECASE)
_DOCTYPE_IC_ALTKUME: Final = re.compile(rb"<!DOCTYPE[^>\[]*\[", re.IGNORECASE)
# UTF-16/UTF-32 BOM'lari: kodlama ASCII desenlerini ham baytlarda gizler (UTF-32 LE BOM'u UTF-16 LE
# BOM'uyla baslar; ayri sinanir ama sonuc ayni).
_UTF_16_32_BOM: Final = (b"\xff\xfe\x00\x00", b"\x00\x00\xfe\xff", b"\xff\xfe", b"\xfe\xff")


def xml_kok(veri: bytes, ad: str = "xml") -> ET.Element:
    """Guvenilmeyen XML'i okur; varlik bildirimi ya da DOCTYPE ic altkumesi `GirdiHatasi`.

    Varlik denetimi ham baytlarda ASCII desenleriyle yapilir; UTF-16/UTF-32 kodlu belgede bu
    desenler gorunmez. Bu yuzden UTF-16/32 BOM'u ya da ilk dort baytta NUL olan belge reddedilir.
    """
    if veri.startswith(_UTF_16_32_BOM) or b"\x00" in veri[:4]:
        raise GirdiHatasi(
            f"xml: varlik bildirimi denetlenemez, UTF-16/32 reddedildi ({_ad_ozeti(ad)})"
        )
    if _VARLIK.search(veri) or _DOCTYPE_IC_ALTKUME.search(veri):
        raise GirdiHatasi(f"xml: varlik bildirimi reddedildi ({_ad_ozeti(ad)})")
    try:
        return ET.fromstring(veri)
    except ET.ParseError:
        raise GirdiHatasi(f"xml: okunamadi ({_ad_ozeti(ad)})") from None


# --- DOCX --------------------------------------------------------------------------------------

_W: Final = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
DOCX_GOVDE: Final = "word/document.xml"


def docx_paragraflari(z: GuvenliZip) -> list[str]:
    """`word/document.xml` govdesindeki paragraflarin metni (belge sirasinda).

    `w:t` metni oldugu gibi birlestirilir; `w:tab` U+0009, `w:br` ve `w:cr` U+000A olur.
    Bicim, dipnot ve ust bilgi okunmaz. Metne hicbir donusum uygulanmaz.
    """
    if not z.var_mi(DOCX_GOVDE):
        raise GirdiHatasi("docx: word/document.xml yok")
    kok = xml_kok(z.oku(DOCX_GOVDE), DOCX_GOVDE)
    govde = kok.find(f"{_W}body")
    if govde is None:
        raise GirdiHatasi("docx: govde yok")
    paragraflar: list[str] = []
    for p in govde.iter(f"{_W}p"):
        parcalar: list[str] = []
        for e in p.iter():
            if e.tag == f"{_W}t":
                parcalar.append(e.text or "")
            elif e.tag == f"{_W}tab":
                parcalar.append("\t")
            elif e.tag in (f"{_W}br", f"{_W}cr"):
                parcalar.append("\n")
        paragraflar.append("".join(parcalar))
    return paragraflar


# --- EPUB --------------------------------------------------------------------------------------

_CONTAINER: Final = "META-INF/container.xml"
_OCF: Final = "{urn:oasis:names:tc:opendocument:xmlns:container}"
_OPF: Final = "{http://www.idpf.org/2007/opf}"


def _goreli_uye(taban: str, href: str) -> str:
    """OPF'e gore goreli `href`'i arsiv icindeki uye adina cevirir; disari cikan yol hatadir."""
    yol = urllib.parse.unquote(href.split("#", 1)[0])
    ad = posixpath.normpath(posixpath.join(taban, yol)) if taban else posixpath.normpath(yol)
    if not uye_adi_guvenli_mi(ad):
        raise GirdiHatasi(f"epub: guvensiz href ({_ad_ozeti(href)})")
    return ad


def epub_okuma_sirasi(z: GuvenliZip) -> list[str]:
    """EPUB'un `spine` sirasindaki icerik uyeleri (container.xml -> OPF -> manifest)."""
    if not z.var_mi(_CONTAINER):
        raise GirdiHatasi("epub: META-INF/container.xml yok")
    kap = xml_kok(z.oku(_CONTAINER), _CONTAINER)
    rootfile = kap.find(f".//{_OCF}rootfile")
    if rootfile is None or not rootfile.get("full-path"):
        raise GirdiHatasi("epub: rootfile yok")
    opf_ad = _goreli_uye("", rootfile.get("full-path", ""))
    if not z.var_mi(opf_ad):
        raise GirdiHatasi(f"epub: OPF yok ({_ad_ozeti(opf_ad)})")
    opf = xml_kok(z.oku(opf_ad), opf_ad)
    taban = posixpath.dirname(opf_ad)
    manifest: dict[str, str] = {}
    for oge in opf.iter(f"{_OPF}item"):
        kimlik, href = oge.get("id"), oge.get("href")
        if kimlik and href:
            manifest[kimlik] = _goreli_uye(taban, href)
    sira: list[str] = []
    for itemref in opf.iter(f"{_OPF}itemref"):
        ad = manifest.get(itemref.get("idref", ""))
        if ad is None:
            raise GirdiHatasi("epub: spine manifest disi oge gosteriyor")
        if not z.var_mi(ad):
            raise GirdiHatasi(f"epub: spine uyesi yok ({_ad_ozeti(ad)})")
        sira.append(ad)
    if not sira:
        raise GirdiHatasi("epub: spine bos")
    return sira
