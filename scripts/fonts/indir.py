"""A21.0 yazi tipi indirme: kaynak basina YENI bos klasore dosyalari ve SHA256SUMS yazar.

Calistirma (proje kokunden; indirme klasorunden yorumlayici baslatilmaz):

    uv run --project pipeline python -I scripts/fonts/indir.py --kaynak literata-font

Indirilen dosya guvenilmez veridir: yalniz bayt olarak yazilir, calistirilmaz ve acilmaz.
Noto arsivi (zip) diske ACILMAZ; `mutalaa_pipeline.ingest.arsiv_guvenli` ile bellekte okunur,
once uye listesi alinir, beklenen yollar dogrulanir ve yalniz listedeki uyeler yazilir.
Adresler sabit commit ya da surum arsividir (kayan dal yok). Istekler arasi bekleme vardir.
`--kok` ve `--karsilastir` proje kokune goredir ve proje disina cikamaz; `--tarih` YYYY-AA-GG.
"""

import argparse
import hashlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

KOK = Path(__file__).resolve().parents[2]  # proje koku (scripts/fonts/indir.py)
TARIH = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
KULLANICI_AJANI = "font-tedarik/1.0"
BEKLEME_SN = 1.5
DENEME = 3
EN_COK_BAYT = 64 << 20
ZAMAN_ASIMI_SN = 60

GOOGLE_FONTS = "6c1dbe27dcf7d817d4b62cec033ba77fa8e2a5ec"
GF_TABAN = f"https://raw.githubusercontent.com/google/fonts/{GOOGLE_FONTS}/"
LITERATA = "0c2761b727a1b3a7cffd313c37f0f5163dfc7a63"
PLEX = "2e90fe366fdc27c12682db13e5aa20ded3d90908"
# A26.0: surum eki ve onun kaynak commit'indeki lisans (surum manifesti: sourceRevision).
DIGITALKHATT_SURUM = "fonts-v0.1.0"
OLD_MADINA = "04d33f799965b50c10d5518a9c6bcddf508bea98"
NOTO_ZIP_URL = (
    "https://github.com/notofonts/arabic/releases/download/"
    "NotoNaskhArabic-v2.021/NotoNaskhArabic-v2.021.zip"
)
NOTO_ZIP_SHA256 = "6c050ab9bd087d69b733c505a7576e60c528c2f33cd7b91005a5bd7da4514032"
NOTO_UYE_TABAN = "NotoNaskhArabic/unhinted/ttf/"


@dataclass(frozen=True)
class Dosya:
    """Kaynaktaki yol (taban adrese gore) ve klasorde yazilacak ad.

    `taban` verilirse kaynagin tabani yerine gecer (yazi tipi surum ekinde, lisans depoda
    olabilir). `sha256` verilirse indirilen baytlar bununla karsilastirilir; tutmazsa hicbir
    dosya yazilmaz.
    """

    yol: str
    ad: str
    taban: str | None = None
    sha256: str | None = None


@dataclass(frozen=True)
class Kaynak:
    taban: str
    dosyalar: tuple[Dosya, ...] = field(default_factory=tuple)


def _dosyalar(onek: str, adlar: tuple[str, ...], bildirim: str) -> tuple[Dosya, ...]:
    return (*(Dosya(onek + a, a) for a in adlar), Dosya(bildirim, bildirim.rsplit("/", 1)[-1]))


KAYNAKLAR: dict[str, Kaynak] = {
    "literata-font": Kaynak(
        f"https://raw.githubusercontent.com/googlefonts/literata/{LITERATA}/",
        _dosyalar(
            "fonts/ttf/",
            tuple(
                f"Literata-{s}.ttf"
                for s in ("Regular", "Italic", "Medium", "SemiBold", "Bold", "BoldItalic")
            ),
            "OFL.txt",
        ),
    ),
    "ibm-plex-sans-font": Kaynak(
        f"https://raw.githubusercontent.com/IBM/plex/{PLEX}/",
        _dosyalar(
            "packages/plex-sans/fonts/complete/ttf/",
            tuple(
                f"IBMPlexSans-{s}.ttf"
                for s in ("Regular", "Italic", "Medium", "SemiBold", "Bold", "BoldItalic")
            ),
            "packages/plex-sans/fonts/complete/ttf/license.txt",
        ),
    ),
    "amiri-font": Kaynak(
        GF_TABAN,
        _dosyalar(
            "ofl/amiri/",
            ("Amiri-Regular.ttf", "Amiri-Bold.ttf"),
            "ofl/amiri/OFL.txt",
        ),
    ),
    "scheherazade-new-font": Kaynak(
        GF_TABAN,
        _dosyalar(
            "ofl/scheherazadenew/",
            tuple(f"ScheherazadeNew-{s}.ttf" for s in ("Regular", "Medium", "SemiBold", "Bold")),
            "ofl/scheherazadenew/OFL.txt",
        ),
    ),
    "digitalkhatt-old-madina-font": Kaynak(
        f"https://github.com/DigitalKhatt/typesetting/releases/download/{DIGITALKHATT_SURUM}/",
        (
            Dosya(
                "DigitalKhattOldMadina-VF.ttf",
                "DigitalKhattOldMadina-VF.ttf",
                sha256="3d9e680655a5412816abb4f75fc3df9bd8f42ab69c0af686a3478f2aa526ba37",
            ),
            Dosya(
                "LICENSE",
                "LICENSE",
                taban=f"https://raw.githubusercontent.com/DigitalKhatt/oldmadinafont/{OLD_MADINA}/",
                sha256="58e6ca87b7fb4cc354370ad91e0e8bc473172f9435bf1b910efe3de21811a5aa",
            ),
        ),
    ),
    # Karsilastirma ve olcum icin (data/gelen'e yazilmaz; yalniz --karsilastir ile .tmp altina).
    "amiri-quran-font": Kaynak(
        GF_TABAN,
        _dosyalar("ofl/amiriquran/", ("AmiriQuran-Regular.ttf",), "ofl/amiriquran/OFL.txt"),
    ),
    # Literata opsz kaniti (check_fonts.py): ayni commit'in degisken dosyalari, yalniz olcum.
    "literata-olcum": Kaynak(
        f"https://raw.githubusercontent.com/googlefonts/literata/{LITERATA}/",
        (
            Dosya("fonts/variable/Literata%5Bopsz,wght%5D.ttf", "Literata[opsz,wght].ttf"),
            Dosya(
                "fonts/variable/Literata-Italic%5Bopsz,wght%5D.ttf",
                "Literata-Italic[opsz,wght].ttf",
            ),
        ),
    ),
}
SADECE_KARSILASTIRMA = ("amiri-quran-font", "literata-olcum")
NOTO_KAYNAK = "noto-naskh-arabic-font"
NOTO_TTF = tuple(f"NotoNaskhArabic-{s}.ttf" for s in ("Regular", "Medium", "SemiBold", "Bold"))
NOTO_BEKLENEN_UYELER = (*(NOTO_UYE_TABAN + a for a in NOTO_TTF), "OFL.txt")


class Hata(Exception):
    """Girdi ya da ag hatasi (cikis kodu 2)."""


def goreli_yol(kok: Path, yol: str) -> Path:
    """Proje kokune gore yol; mutlak yol, `..` ve surucu harfi reddedilir.

    `check_fonts.goreli_yol` ile ayni denetim; `-I` altinda betik klasoru iceri aktarilamadigi
    icin kopyadir (esitligi `pipeline/tests/test_font_indir.py` denetler).
    """
    p = PurePosixPath(yol.replace("\\", "/"))
    if p.is_absolute() or ".." in p.parts or ":" in yol:
        raise Hata(f"yol proje icinde ve goreli olmali: {yol}")
    return kok / Path(*p.parts)


def indir(adres: str) -> bytes:
    """Tek adresi indirir (https, bilinen sunucu, boyut siniri, yeniden deneme)."""
    parca = urllib.parse.urlsplit(adres)
    if parca.scheme != "https" or parca.hostname not in ("raw.githubusercontent.com", "github.com"):
        raise Hata("adres https ve GitHub sunucusu olmali")
    son: Exception | None = None
    for deneme in range(DENEME):
        if deneme:
            time.sleep(BEKLEME_SN * (2**deneme))
        istek = urllib.request.Request(adres, headers={"User-Agent": KULLANICI_AJANI})
        try:
            with urllib.request.urlopen(istek, timeout=ZAMAN_ASIMI_SN) as yanit:
                host = urllib.parse.urlsplit(yanit.geturl()).hostname or ""
                if host != "github.com" and not host.endswith(".githubusercontent.com"):
                    raise Hata(f"beklenmeyen yonlendirme sunucusu: {host}")
                veri = yanit.read(EN_COK_BAYT + 1)
        except (urllib.error.URLError, TimeoutError, OSError) as hata:
            son = hata
            continue
        if len(veri) > EN_COK_BAYT:
            raise Hata("yanit boyut sinirini asiyor")
        return veri
    raise Hata(f"indirilemedi: {adres} ({type(son).__name__})")


def git_blob_sha1(veri: bytes) -> str:
    return hashlib.sha1(b"blob %d\x00" % len(veri) + veri, usedforsecurity=False).hexdigest()


def yeni_klasor(kok: Path, kaynak: str, tarih: str) -> Path:
    """`<kok>/<kaynak>/<tarih>` klasorunu YENI olusturur; var ise durur."""
    hedef = kok / kaynak / tarih
    if hedef.exists():
        raise Hata(f"hedef klasor zaten var: {hedef.as_posix()}")
    hedef.mkdir(parents=True, exist_ok=False)
    return hedef


def ozetleri_yaz(hedef: Path, dosyalar: dict[str, bytes]) -> None:
    """`sha256sum` bicimli SHA256SUMS (ikili kip, LF; adlar bayt sirasinda)."""
    satirlar = [
        f"{hashlib.sha256(dosyalar[ad]).hexdigest()} *{ad}\n"
        for ad in sorted(dosyalar, key=lambda a: a.encode("utf-8"))
    ]
    (hedef / "SHA256SUMS").write_bytes("".join(satirlar).encode("utf-8"))


def yaz(hedef: Path, dosyalar: dict[str, bytes]) -> None:
    for ad, veri in dosyalar.items():
        (hedef / ad).write_bytes(veri)
    ozetleri_yaz(hedef, dosyalar)
    for ad in sorted(dosyalar):
        veri = dosyalar[ad]
        ozet = hashlib.sha256(veri).hexdigest()
        print(f"{len(veri):>9}  sha256={ozet}  blob={git_blob_sha1(veri)}  {ad}")


def dosyayi_al(k: Kaynak, d: Dosya) -> bytes:
    """Dosyayi indirir; beklenen ozet verilmisse dogrular."""
    veri = indir((d.taban or k.taban) + d.yol)
    ozet = hashlib.sha256(veri).hexdigest()
    if d.sha256 is not None and ozet != d.sha256:
        raise Hata(f"SHA-256 beklenenle tutmuyor: {d.ad} ({ozet})")
    return veri


def dogrudan(kaynak: str, kok: Path, tarih: str) -> None:
    k = KAYNAKLAR[kaynak]
    if (kok / kaynak / tarih).exists():
        raise Hata(f"hedef klasor zaten var: {(kok / kaynak / tarih).as_posix()}")
    dosyalar: dict[str, bytes] = {}
    for i, d in enumerate(k.dosyalar):
        if i:
            time.sleep(BEKLEME_SN)
        dosyalar[d.ad] = dosyayi_al(k, d)
    # Klasor yalniz butun dosyalar alininca acilir: yarim klasor kalmaz.
    yaz(yeni_klasor(kok, kaynak, tarih), dosyalar)


def noto(kok: Path, tarih: str, sadece_liste: bool) -> None:
    from mutalaa_pipeline.ingest.arsiv_guvenli import GuvenliZip

    veri = indir(NOTO_ZIP_URL)
    ozet = hashlib.sha256(veri).hexdigest()
    print(f"zip: {len(veri)} bayt sha256={ozet}")
    if ozet != NOTO_ZIP_SHA256:
        raise Hata("zip SHA-256 beklenenle tutmuyor")
    z = GuvenliZip(veri)
    adlar = z.adlar()
    print(f"uye sayisi: {len(adlar)} (toplam acik {z.toplam_acik_bayt} bayt)")
    for ad in sorted(adlar):
        print(f"  {z.boyut(ad):>9}  {ad}")
    eksik = [a for a in NOTO_BEKLENEN_UYELER if not z.var_mi(a)]
    if eksik:
        raise Hata(f"beklenen uye yok: {eksik}")
    if sadece_liste:
        return
    hedef = yeni_klasor(kok, NOTO_KAYNAK, tarih)
    dosyalar = {a.rsplit("/", 1)[-1]: z.oku(a) for a in NOTO_BEKLENEN_UYELER}
    yaz(hedef, dosyalar)


def karsilastir(kaynak: str, ara: Path) -> None:
    """Kaynagi `ara` altina yazar (data/gelen disinda, ornegin .tmp); SHA256SUMS yazmaz."""
    k = KAYNAKLAR[kaynak]
    ara.mkdir(parents=True, exist_ok=True)
    for i, d in enumerate(k.dosyalar):
        if i:
            time.sleep(BEKLEME_SN)
        veri = dosyayi_al(k, d)
        (ara / d.ad).write_bytes(veri)
        print(f"{len(veri):>9}  sha256={hashlib.sha256(veri).hexdigest()}  {d.ad}")


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--kaynak", required=True, choices=[*KAYNAKLAR, NOTO_KAYNAK])
    ap.add_argument("--tarih", default="2026-12-21")
    ap.add_argument("--kok", default="data/gelen")
    ap.add_argument("--sadece-liste", action="store_true", help="Noto: yalniz uye listesi")
    ap.add_argument("--karsilastir", metavar="KLASOR", help="data/gelen yerine bu klasore yaz")
    a = ap.parse_args(argv)
    if a.kaynak in SADECE_KARSILASTIRMA and not a.karsilastir:
        print(f"HATA: {a.kaynak} yalniz --karsilastir ile indirilir", file=sys.stderr)
        return 2
    if a.kaynak == NOTO_KAYNAK and a.karsilastir:
        print(f"HATA: {a.kaynak} --karsilastir ile indirilemez (arsiv)", file=sys.stderr)
        return 2
    try:
        if not TARIH.fullmatch(a.tarih):
            raise Hata(f"tarih YYYY-AA-GG olmali: {a.tarih}")
        if a.karsilastir:
            karsilastir(a.kaynak, goreli_yol(KOK, a.karsilastir))
        elif a.kaynak == NOTO_KAYNAK:
            noto(goreli_yol(KOK, a.kok), a.tarih, a.sadece_liste)
        else:
            dogrudan(a.kaynak, goreli_yol(KOK, a.kok), a.tarih)
    except Hata as hata:
        print(f"HATA: {hata}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
