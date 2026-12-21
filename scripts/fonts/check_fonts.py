"""A21.0 yazi tipi denetimi: PostScript adi, Turkce kapsam, Arapca sekillendirme, U+FD40-FD4F,
Scheherazade New agirlik denkligi ve Literata opsz kaniti.

Calistirma (proje kokunden):

    uv run --no-project --with fonttools==4.69.1 --with uharfbuzz==0.57.0 \\
        python -I scripts/fonts/check_fonts.py

Girdiler `data/gelen/<kaynak>/<tarih>/` klasorleridir (`SHA256SUMS` ile dogrulanir); yollar
proje kokune goredir ve proje disina cikamaz. Kur'an parcalari
`shared/test-vectors/normalize/ar.jsonl` dosyasindaki `ar-tz-*` kayitlaridir (Tanzil
Uthmani'den alinmis; metin burada yazilmaz, NFC ya da baska donusum uygulanmaz). Rapor
(`data/reports/a21-yazi-tipi-denetimi.json`) metin icermez: yalniz kimlik, sayi ve onaltili
kod noktasi yazilir.

Cikis kodlari: 0 temiz, 1 basarisiz denetim var, 2 girdi ya da arac surumu hatasi.
"""

import argparse
import hashlib
import io
import json
import sys
from dataclasses import dataclass
from importlib import metadata
from itertools import pairwise
from pathlib import Path, PurePosixPath
from typing import Any

FONTTOOLS_SURUMU = "4.69.1"
UHARFBUZZ_SURUMU = "0.57.0"

# aile -> (kaynak klasoru, tarih, tur, dosya govdeleri)
AGIRLIKLAR_LATIN = ("Regular", "Italic", "Medium", "SemiBold", "Bold", "BoldItalic")
AGIRLIKLAR_ARAPCA4 = ("Regular", "Medium", "SemiBold", "Bold")


@dataclass(frozen=True)
class Aile:
    kimlik: str
    klasor: str
    tur: str  # "latin" ya da "arapca"
    onek: str
    agirliklar: tuple[str, ...]
    bildirim: str


AILELER: tuple[Aile, ...] = (
    Aile("literata", "literata-font/2026-12-21", "latin", "Literata-", AGIRLIKLAR_LATIN, "OFL.txt"),
    Aile(
        "ibm-plex-sans",
        "ibm-plex-sans-font/2026-12-21",
        "latin",
        "IBMPlexSans-",
        AGIRLIKLAR_LATIN,
        "license.txt",
    ),
    Aile("amiri", "amiri-font/2026-12-21", "arapca", "Amiri-", ("Regular", "Bold"), "OFL.txt"),
    Aile(
        "amiri-quran",
        "amiri-quran-font/2026-11-10",
        "arapca",
        "AmiriQuran-",
        ("Regular",),
        "OFL.txt",
    ),
    Aile(
        "noto-naskh-arabic",
        "noto-naskh-arabic-font/2026-12-21",
        "arapca",
        "NotoNaskhArabic-",
        AGIRLIKLAR_ARAPCA4,
        "OFL.txt",
    ),
    Aile(
        "scheherazade-new",
        "scheherazade-new-font/2026-12-21",
        "arapca",
        "ScheherazadeNew-",
        AGIRLIKLAR_ARAPCA4,
        "OFL.txt",
    ),
)

# Turkce harfler (kod noktasi olarak; buyuk-kucuk donusumu yok, iki hal de acik yazilir).
TURKCE_KUCUK = "abc\u00e7defg\u011fh\u0131ijklmno\u00f6prs\u015ftu\u00fcvyz"
TURKCE_BUYUK = "ABC\u00c7DEFG\u011eHI\u0130JKLMNO\u00d6PRS\u015eTU\u00dcVYZ"
TURKCE_YABANCI = "qwxQWX"  # Turkce metinde gecen yabanci ozel adlar icin
TURKCE_SAPKALI = "\u00e2\u00ee\u00fb\u00c2\u00ce\u00db"  # a i u + sapka
TURKCE_HEPSI = TURKCE_KUCUK + TURKCE_BUYUK + TURKCE_YABANCI + TURKCE_SAPKALI

SAYGI_ARALIGI = range(0xFD40, 0xFD50)  # BC-91
SAYGI_ILGILI = (0xFD3E, 0xFD3F, 0xFDFA)
# K-54 madde 6: bu iki ailede U+FD40-FD4F tam (16/16) ve anahatli olmalidir.
SAYGI_GEREKEN = ("noto-naskh-arabic", "scheherazade-new")

LITERATA_OPSZ = (7, 12, 36, 72)
LITERATA_ESLEME = (
    ("Literata-Regular", "Literata[opsz,wght].ttf", 400),
    ("Literata-Medium", "Literata[opsz,wght].ttf", 500),
    ("Literata-SemiBold", "Literata[opsz,wght].ttf", 600),
    ("Literata-Bold", "Literata[opsz,wght].ttf", 700),
    ("Literata-Italic", "Literata-Italic[opsz,wght].ttf", 400),
    ("Literata-BoldItalic", "Literata-Italic[opsz,wght].ttf", 700),
)


class GirdiHatasi(Exception):
    """Girdi ya da arac surumu hatasi (cikis kodu 2)."""


def hex_kod(kod: int) -> str:
    return f"U+{kod:04X}"


def goreli_yol(kok: Path, yol: str) -> Path:
    """Proje kokune gore yol; mutlak yol, `..` ve surucu harfi reddedilir."""
    p = PurePosixPath(yol.replace("\\", "/"))
    if p.is_absolute() or ".." in p.parts or ":" in yol:
        raise GirdiHatasi(f"yol proje icinde ve goreli olmali: {yol}")
    return kok / Path(*p.parts)


def surumleri_dogrula() -> dict[str, str]:
    surumler = {
        "fonttools": metadata.version("fonttools"),
        "uharfbuzz": metadata.version("uharfbuzz"),
    }
    if surumler["fonttools"] != FONTTOOLS_SURUMU or surumler["uharfbuzz"] != UHARFBUZZ_SURUMU:
        raise GirdiHatasi(
            f"arac surumleri sabit: fonttools=={FONTTOOLS_SURUMU}, uharfbuzz=={UHARFBUZZ_SURUMU}"
        )
    return surumler


# --- girdi -------------------------------------------------------------------------------------


def ozetleri_oku(klasor: Path) -> dict[str, str]:
    yol = klasor / "SHA256SUMS"
    if not yol.is_file():
        raise GirdiHatasi(f"SHA256SUMS yok: {klasor.as_posix()}")
    ham = yol.read_bytes()
    if b"\r" in ham:
        raise GirdiHatasi(f"SHA256SUMS CR iceriyor: {klasor.as_posix()}")
    sonuc: dict[str, str] = {}
    for satir in ham.decode("utf-8").split("\n"):
        if not satir:
            continue
        ozet, bosluk, ad = satir.partition(" *")
        if bosluk == "" or len(ozet) != 64:
            raise GirdiHatasi(f"SHA256SUMS satiri gecersiz: {klasor.as_posix()}")
        sonuc[ad] = ozet
    return sonuc


def vektor_parcalari(yol: Path) -> list[tuple[str, str]]:
    """`ar-tz-*` kayitlarinin (kimlik, girdi) cifti; metin donusturulmez."""
    parcalar: list[tuple[str, str]] = []
    for satir in yol.read_text(encoding="utf-8").split("\n"):
        if not satir.strip():
            continue
        kayit = json.loads(satir)
        if str(kayit["id"]).startswith("ar-tz-"):
            parcalar.append((str(kayit["id"]), str(kayit["input"])))
    return parcalar


def tanzil_ayetleri(yol: Path) -> list[str]:
    """`sure|ayet|metin` satirlarinin metinleri (dosya UTF-8; donusum yok)."""
    ayetler: list[str] = []
    for satir in yol.read_bytes().decode("utf-8").split("\n"):
        if not satir or satir.startswith("#"):
            continue
        parca = satir.split("|", 2)
        if len(parca) == 3:
            ayetler.append(parca[2])
    return ayetler


# --- yazi tipi ---------------------------------------------------------------------------------


def ad_kaydi(font: Any, kimlik: int) -> str | None:
    kayit = font["name"].getName(kimlik, 3, 1, 0x409) or font["name"].getName(kimlik, 1, 0, 0)
    return None if kayit is None else str(kayit.toUnicode())


def temel_bilgi(font: Any, ad: str, veri: bytes) -> dict[str, Any]:
    os2 = font["OS/2"]
    return {
        "dosya": ad,
        "bayt": len(veri),
        "sha256": hashlib.sha256(veri).hexdigest(),
        "postscript_adi": ad_kaydi(font, 6),
        "surum_dizesi": ad_kaydi(font, 5),
        "glif_sayisi": len(font.getGlyphOrder()),
        "cmap_sayisi": len(font.getBestCmap()),
        "agirlik_sinifi": int(os2.usWeightClass),
        "eksen_var": "fvar" in font,
        "tablolar": sorted(font.reader.tables),
    }


def gdef_isaret_kumesi(font: Any) -> set[int]:
    """GDEF glif sinifi 3 (isaret) olan glif numaralari."""
    if "GDEF" not in font:
        return set()
    sinif = getattr(font["GDEF"].table, "GlyphClassDef", None)
    if sinif is None:
        return set()
    return {font.getGlyphID(ad) for ad, c in sinif.classDefs.items() if c == 3}


def gpos_ozeti(font: Any) -> dict[str, Any]:
    """GPOS ozellik etiketleri ve gecerli arama turleri (Extension acilmis)."""
    if "GPOS" not in font:
        return {"var": False, "ozellikler": [], "arama_turleri": []}
    gpos = font["GPOS"].table
    turler: set[int] = set()
    for arama in gpos.LookupList.Lookup:
        tur = arama.LookupType
        if tur == 9 and arama.SubTable:
            tur = arama.SubTable[0].ExtSubTable.LookupType
        turler.add(int(tur))
    ozellikler = sorted({r.FeatureTag for r in gpos.FeatureList.FeatureRecord})
    return {"var": True, "ozellikler": ozellikler, "arama_turleri": sorted(turler)}


# --- (a) PostScript adi ------------------------------------------------------------------------


def denetle_postscript(bilgiler: list[dict[str, Any]]) -> dict[str, Any]:
    farkli = []
    gecersiz = []
    gorulen: dict[str, str] = {}
    yinelenen = []
    for b in bilgiler:
        govde = b["dosya"][: -len(".ttf")]
        ps = b["postscript_adi"]
        if (
            ps is None
            or not (0 < len(ps) <= 63)
            or any(not (c.isascii() and (c.isalnum() or c == "-")) for c in ps)
        ):
            gecersiz.append(b["dosya"])
            continue
        if ps in gorulen:
            yinelenen.append(b["dosya"])
        gorulen[ps] = b["dosya"]
        if ps != govde:
            farkli.append(
                {"dosya": b["dosya"], "postscript_adi": ps, "assets_dosya_adi": ps + ".ttf"}
            )
    durum = "basarisiz" if gecersiz or yinelenen else ("bulgu" if farkli else "gecti")
    return {
        "durum": durum,
        "dosya_sayisi": len(bilgiler),
        "ayni": len(bilgiler) - len(farkli) - len(gecersiz),
        "farkli": farkli,
        "gecersiz_ad": gecersiz,
        "yinelenen_ad": yinelenen,
    }


# --- (b) Turkce kapsam -------------------------------------------------------------------------


def denetle_turkce(font: Any) -> dict[str, Any]:
    cmap = font.getBestCmap()
    eksik = [hex_kod(ord(c)) for c in TURKCE_HEPSI if ord(c) not in cmap]
    return {
        "toplam": len(TURKCE_HEPSI),
        "var": len(TURKCE_HEPSI) - len(eksik),
        "eksik": eksik,
        "yuzde": round(100 * (len(TURKCE_HEPSI) - len(eksik)) / len(TURKCE_HEPSI), 2),
    }


# --- (c) Arapca sekillendirme ------------------------------------------------------------------


def sekillendir(hb: Any, hbfont: Any, metin: str, ozellikler: dict[str, bool] | None) -> Any:
    tampon = hb.Buffer()
    tampon.add_str(metin)
    tampon.guess_segment_properties()
    hb.shape(hbfont, tampon, ozellikler or {})
    return tampon


def konum_ozeti(tampon: Any) -> list[tuple[int, int, int, int, int]]:
    return [
        (i.codepoint, p.x_advance, p.y_advance, p.x_offset, p.y_offset)
        for i, p in zip(tampon.glyph_infos, tampon.glyph_positions, strict=True)
    ]


def parca_denetle(
    hb: Any,
    hbfont: Any,
    gpossuz: Any,
    metin: str,
    isaretler: set[int],
) -> dict[str, Any]:
    """Parcayi GPOS'lu ve GPOS'suz (tablo bellekte silinmis kopya) sekillendirir, karsilastirir."""
    tampon = sekillendir(hb, hbfont, metin, None)
    kapali = sekillendir(hb, gpossuz, metin, None)
    bilgi = tampon.glyph_infos
    konum = tampon.glyph_positions
    kumeler = [i.cluster for i in bilgi]
    sagdan_sola = all(a >= b for a, b in pairwise(kumeler))
    isaret_idx = [n for n, i in enumerate(bilgi) if i.codepoint in isaretler]
    konumlu = [n for n in isaret_idx if konum[n].x_offset != 0 or konum[n].y_offset != 0]
    acik = konum_ozeti(tampon)
    kapal = konum_ozeti(kapali)
    ayni_dizi = [a[0] for a in acik] == [b[0] for b in kapal]  # GSUB sonucu ayni olmali
    farkli = [n for n, (a, b) in enumerate(zip(acik, kapal, strict=False)) if a != b]
    notdef = sum(1 for i in bilgi if i.codepoint == 0)
    return {
        "kod_noktasi": len(metin),
        "glif": len(bilgi),
        "notdef": notdef,
        "yon": str(tampon.direction),
        "betik": str(tampon.script),
        "kume_sagdan_sola": sagdan_sola,
        "isaret_glifi": len(isaret_idx),
        "isaret_ofsetli": len(konumlu),
        "gsub_dizisi_ayni": ayni_dizi,
        "gpos_etkili_glif": len(farkli),
        "isaret_gpos_ile_konumlu": len(set(farkli) & set(isaret_idx)),
    }


def parca_gecti(r: dict[str, Any]) -> bool:
    isaret_tamam = r["isaret_glifi"] == 0 or (
        r["isaret_ofsetli"] >= 1 and r["isaret_gpos_ile_konumlu"] >= 1
    )
    return bool(
        r["gsub_dizisi_ayni"]
        and r["notdef"] == 0
        and r["yon"] == "rtl"
        and r["betik"] == "Arab"
        and r["kume_sagdan_sola"]
        and isaret_tamam
    )


def denetle_sekillendirme(
    hb: Any,
    font: Any,
    veri: bytes,
    parcalar: list[tuple[str, str]],
    ayetler: list[str],
) -> dict[str, Any]:
    from fontTools.ttLib import TTFont

    hbfont = hb.Font(hb.Face(hb.Blob(veri)))
    kopya = TTFont(io.BytesIO(veri))
    if "GPOS" in kopya:
        del kopya["GPOS"]
    cikti = io.BytesIO()
    kopya.save(cikti)
    gpossuz = hb.Font(hb.Face(hb.Blob(cikti.getvalue())))
    isaretler = gdef_isaret_kumesi(font)
    gpos = gpos_ozeti(font)
    cmap = font.getBestCmap()
    sonuclar = {}
    for kimlik, metin in parcalar:
        r = parca_denetle(hb, hbfont, gpossuz, metin, isaretler)
        r["eksik_cmap"] = sorted({hex_kod(ord(c)) for c in metin if ord(c) not in cmap})
        r["gecti"] = parca_gecti(r)
        sonuclar[kimlik] = r
    gpos_isaret = 4 in gpos["arama_turleri"] and "mark" in gpos["ozellikler"]
    ozet: dict[str, Any] = {
        "gpos_ozellikleri": gpos["ozellikler"],
        "gpos_arama_turleri": gpos["arama_turleri"],
        "gpos_mark_base_var": gpos_isaret,
        "gdef_isaret_glifi": len(isaretler),
        "parcalar": sonuclar,
    }
    # Tum Tanzil Uthmani (bilgi): ayet basina .notdef ve cmap'te olmayan ayirt edici kod noktalari.
    if ayetler:
        notdefli = 0
        sagdan_sola_degil = 0
        for metin in ayetler:
            t = sekillendir(hb, hbfont, metin, None)
            if any(i.codepoint == 0 for i in t.glyph_infos):
                notdefli += 1
            kumeler = [i.cluster for i in t.glyph_infos]
            if str(t.direction) != "rtl" or any(a < b for a, b in pairwise(kumeler)):
                sagdan_sola_degil += 1
        tum = {ord(c) for m in ayetler for c in m}
        ozet["tum_ayet"] = {
            "ayet": len(ayetler),
            "ayirt_edici_kod_noktasi": len(tum),
            "cmap_eksik": [hex_kod(k) for k in sorted(tum) if k not in cmap],
            "notdefli_ayet": notdefli,
            "sagdan_sola_olmayan_ayet": sagdan_sola_degil,
        }
    ozet["gecti"] = gpos_isaret and all(r["gecti"] for r in sonuclar.values())
    return ozet


# --- (d) U+FD40-FD4F ---------------------------------------------------------------------------


def anahat_dolu(font: Any, kod: int) -> bool:
    ad = font.getBestCmap()[kod]
    if "glyf" not in font:
        return True
    govde = font["glyf"][ad]
    return bool(govde.numberOfContours != 0)


def denetle_saygi(font: Any) -> dict[str, Any]:
    cmap = font.getBestCmap()
    var = [k for k in SAYGI_ARALIGI if k in cmap]
    anahatli = [k for k in var if anahat_dolu(font, k)]
    return {
        "var": len(var),
        "toplam": len(SAYGI_ARALIGI),
        "eksik": [hex_kod(k) for k in SAYGI_ARALIGI if k not in cmap],
        "anahatli": len(anahatli),
        "ilgili_var": {hex_kod(k): (k in cmap) for k in SAYGI_ILGILI},
    }


# --- (e) Scheherazade New agirlik denkligi -----------------------------------------------------


def glyf_ozeti(font: Any) -> dict[str, int]:
    glyf = font["glyf"]
    bilesik = 0
    nokta = 0
    for ad in font.getGlyphOrder():
        g = glyf[ad]
        if g.isComposite():
            bilesik += 1
        elif g.numberOfContours > 0:
            nokta += len(g.coordinates)
    return {"bilesik_glif": bilesik, "dolu_glif_nokta": nokta}


def bilesen_adlari(font: Any) -> set[str]:
    glyf = font["glyf"]
    adlar: set[str] = set()
    for ad in font.getGlyphOrder():
        g = glyf[ad]
        if g.isComposite():
            adlar.update(c.glyphName for c in g.components)
    return adlar


def denetle_scheherazade(fontlar: dict[str, Any]) -> dict[str, Any]:
    referans = "Regular"
    cmap = {a: set(f.getBestCmap()) for a, f in fontlar.items()}
    adlar = {a: set(f.getGlyphOrder()) for a, f in fontlar.items()}
    cmap_ayni = all(cmap[a] == cmap[referans] for a in fontlar)
    tablo_boyut = {
        a: {t: int(f.reader.tables[t].length) for t in ("glyf", "GPOS", "GSUB", "post", "hmtx")}
        for a, f in fontlar.items()
    }
    ozet = {a: glyf_ozeti(f) for a, f in fontlar.items()}
    # Regular'da fazla olan glifler: cmap'ten erisilemeyen bilesen parcalari mi?
    digerleri = [a for a in fontlar if a != referans]
    ortak_digerleri = set.intersection(*(adlar[a] for a in digerleri))
    yalniz_regular = sorted(adlar[referans] - ortak_digerleri)
    yalniz_digerleri = sorted(set.union(*(adlar[a] for a in digerleri)) - adlar[referans])
    cmap_glifleri = {fontlar[referans].getBestCmap()[k] for k in cmap[referans]}
    erisilemez = [ad for ad in yalniz_regular if ad not in cmap_glifleri]
    regular_bilesenleri = bilesen_adlari(fontlar[referans])
    bilesen_olan = [ad for ad in yalniz_regular if ad in regular_bilesenleri]
    digerleri_bilesen = {a: len(bilesen_adlari(fontlar[a])) for a in digerleri}
    denk = (
        cmap_ayni
        and not yalniz_digerleri
        and len(erisilemez) == len(yalniz_regular)
        and len(bilesen_olan) == len(yalniz_regular)
    )
    return {
        "cmap_kod_noktasi": {a: len(c) for a, c in cmap.items()},
        "cmap_ayni": cmap_ayni,
        "glif_sayisi": {a: len(g) for a, g in adlar.items()},
        "yalniz_regular_glifleri": yalniz_regular,
        "yalniz_digerlerinde_glif": yalniz_digerleri,
        "yalniz_regular_hepsi_cmap_disi": len(erisilemez) == len(yalniz_regular),
        "yalniz_regular_hepsi_bilesen": len(bilesen_olan) == len(yalniz_regular),
        "tablo_boyutu": tablo_boyut,
        "glyf_ozeti": ozet,
        "digerlerinde_bilesen_adlari": digerleri_bilesen,
        "gecti": denk,
    }


# --- (f) Literata opsz kaniti ------------------------------------------------------------------


def literata_kaniti(klasor: Path, olcum: Path) -> dict[str, Any]:
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer

    degisken: dict[str, Any] = {}
    for _, dosya, _ in LITERATA_ESLEME:
        if dosya not in degisken:
            yol = olcum / dosya
            if not yol.is_file():
                raise GirdiHatasi(f"opsz olcum dosyasi yok: {yol.as_posix()}")
            degisken[dosya] = yol.read_bytes()
    eksenler = {}
    for dosya, veri in degisken.items():
        v = TTFont(io.BytesIO(veri))
        eksenler[dosya] = {
            "sha256": hashlib.sha256(veri).hexdigest(),
            "bayt": len(veri),
            "eksenler": {
                a.axisTag: {"en_az": a.minValue, "varsayilan": a.defaultValue, "en_cok": a.maxValue}
                for a in v["fvar"].axes
            },
            "adli_ornekler_opsz": sorted(
                {float(i.coordinates["opsz"]) for i in v["fvar"].instances}
            ),
        }
    sonuc: dict[str, Any] = {}
    for govde, dosya, agirlik in LITERATA_ESLEME:
        statik = TTFont(klasor / f"{govde}.ttf")
        genislik = {n: statik["hmtx"][n][0] for n in statik.getGlyphOrder()}
        farklar: dict[str, int] = {}
        for opsz in LITERATA_OPSZ:
            v = TTFont(io.BytesIO(degisken[dosya]))
            ornek = instancer.instantiateVariableFont(
                v, {"opsz": opsz, "wght": agirlik}, inplace=False
            )
            hm = {n: ornek["hmtx"][n][0] for n in ornek.getGlyphOrder()}
            farklar[str(opsz)] = sum(1 for n, w in genislik.items() if hm.get(n) != w)
        en_yakin = min(farklar, key=lambda k: farklar[k])
        sonuc[govde] = {
            "glif": len(genislik),
            "hmtx_fark_opsz": farklar,
            "en_yakin_opsz": int(en_yakin),
            "ad_ailesi": ad_kaydi(statik, 1),
            "xavg_char_width": int(statik["OS/2"].xAvgCharWidth),
            "fvar_var": "fvar" in statik,
            "stat_var": "STAT" in statik,
        }
    varsayilan_12 = all(
        e["eksenler"]["opsz"]["varsayilan"] == 12.0 and e["adli_ornekler_opsz"] == [12.0]
        for e in eksenler.values()
    )
    hepsi_12 = all(r["en_yakin_opsz"] == 12 for r in sonuc.values())
    return {
        "degisken_dosyalar": eksenler,
        "dosyalar": sonuc,
        "degisken_varsayilan_ve_adli_ornekler_12": varsayilan_12,
        "hepsi_en_yakin_12": hepsi_12,
        "gecti": varsayilan_12 and hepsi_12,
    }


# --- ana ---------------------------------------------------------------------------------------


def calistir(a: argparse.Namespace) -> dict[str, Any]:
    surumler = surumleri_dogrula()
    import uharfbuzz as hb
    from fontTools.ttLib import TTFont

    kok = Path.cwd()
    gelen = goreli_yol(kok, a.gelen)
    parcalar = vektor_parcalari(goreli_yol(kok, a.vektor))
    if not parcalar:
        raise GirdiHatasi("vektor dosyasinda ar-tz-* kaydi yok")
    ayetler = tanzil_ayetleri(goreli_yol(kok, a.tanzil)) if a.tanzil else []

    ozet_hatalari: list[str] = []
    bilgiler_hepsi: list[dict[str, Any]] = []
    aile_raporu: dict[str, Any] = {}
    yazi_tipleri: dict[str, dict[str, Any]] = {}
    for aile in AILELER:
        klasor = goreli_yol(gelen, aile.klasor)
        beklenen = ozetleri_oku(klasor)
        dosyalar: dict[str, Any] = {}
        bilgiler: list[dict[str, Any]] = []
        for agirlik in aile.agirliklar:
            ad = f"{aile.onek}{agirlik}.ttf"
            yol = klasor / ad
            if not yol.is_file():
                raise GirdiHatasi(f"dosya yok: {yol.as_posix()}")
            veri = yol.read_bytes()
            if beklenen.get(ad) != hashlib.sha256(veri).hexdigest():
                ozet_hatalari.append(f"{aile.klasor}/{ad}")
            font = TTFont(io.BytesIO(veri))
            dosyalar[agirlik] = (font, veri)
            bilgiler.append(temel_bilgi(font, ad, veri))
        bildirim = klasor / aile.bildirim
        if (
            not bildirim.is_file()
            or beklenen.get(aile.bildirim) != hashlib.sha256(bildirim.read_bytes()).hexdigest()
        ):
            ozet_hatalari.append(f"{aile.klasor}/{aile.bildirim}")
        bilgiler_hepsi.extend(bilgiler)
        yazi_tipleri[aile.kimlik] = {a: f for a, (f, _) in dosyalar.items()}
        aile_raporu[aile.kimlik] = {
            "klasor": f"data/gelen/{aile.klasor}",
            "tur": aile.tur,
            "bildirim": {"dosya": aile.bildirim, "bayt": bildirim.stat().st_size},
            "dosyalar": bilgiler,
        }
        if aile.tur == "latin":
            tr = {
                b["dosya"]: denetle_turkce(yazi_tipleri[aile.kimlik][agirlik])
                for b, agirlik in zip(bilgiler, aile.agirliklar, strict=True)
            }
            aile_raporu[aile.kimlik]["turkce_kapsam"] = tr
        else:
            sekil = {}
            saygi = {}
            for b, agirlik in zip(bilgiler, aile.agirliklar, strict=True):
                font, veri = dosyalar[agirlik]
                sekil[b["dosya"]] = denetle_sekillendirme(hb, font, veri, parcalar, ayetler)
                saygi[b["dosya"]] = denetle_saygi(font)
            aile_raporu[aile.kimlik]["sekillendirme"] = sekil
            aile_raporu[aile.kimlik]["saygi_isaretleri"] = saygi

    denetimler: dict[str, Any] = {}
    denetimler["ozet_butunlugu"] = {
        "durum": "basarisiz" if ozet_hatalari else "gecti",
        "tutmayan": ozet_hatalari,
    }
    denetimler["a_postscript_adi"] = denetle_postscript(bilgiler_hepsi)

    turkce_eksik = [
        d
        for kimlik in ("literata", "ibm-plex-sans")
        for d, r in aile_raporu[kimlik]["turkce_kapsam"].items()
        if r["yuzde"] != 100.0
    ]
    denetimler["b_turkce_kapsam"] = {
        "durum": "basarisiz" if turkce_eksik else "gecti",
        "harf_sayisi": len(TURKCE_HEPSI),
        "eksik_dosyalar": turkce_eksik,
    }

    sekil_kotu = [
        d
        for k, r in aile_raporu.items()
        if "sekillendirme" in r
        for d, s in r["sekillendirme"].items()
        if not s["gecti"]
    ]
    denetimler["c_arapca_sekillendirme"] = {
        "durum": "basarisiz" if sekil_kotu else "gecti",
        "parca_kimlikleri": [k for k, _ in parcalar],
        "basarisiz_dosyalar": sekil_kotu,
    }

    saygi_eksik = [
        d
        for k in SAYGI_GEREKEN
        for d, s in aile_raporu[k]["saygi_isaretleri"].items()
        if s["var"] != 16 or s["anahatli"] != 16
    ]
    denetimler["d_fd40_fd4f"] = {
        "durum": "basarisiz" if saygi_eksik else "gecti",
        "gereken_aileler": list(SAYGI_GEREKEN),
        "gereken_ailelerde_eksik": saygi_eksik,
        "kapsama_ozeti": {
            k: {d: f"{s['var']}/{s['toplam']}" for d, s in r["saygi_isaretleri"].items()}
            for k, r in aile_raporu.items()
            if "saygi_isaretleri" in r
        },
    }

    sch = denetle_scheherazade(yazi_tipleri["scheherazade-new"])
    denetimler["e_scheherazade_agirlik_denkligi"] = {
        "durum": "gecti" if sch["gecti"] else "basarisiz",
        **sch,
    }

    lit = literata_kaniti(
        goreli_yol(gelen, "literata-font/2026-12-21"), goreli_yol(kok, a.literata_olcum)
    )
    denetimler["f_literata_opsz"] = {"durum": "gecti" if lit["gecti"] else "basarisiz", **lit}

    basarisiz = sorted(k for k, d in denetimler.items() if d["durum"] == "basarisiz")
    bulgu = sorted(k for k, d in denetimler.items() if d["durum"] == "bulgu")
    return {
        "rapor": "a21-yazi-tipi-denetimi",
        "surum": 1,
        "araclar": {**surumler, "harfbuzz": str(hb.version_string())},
        "girdiler": {
            "vektor": a.vektor,
            "ar_tz_parca_sayisi": len(parcalar),
            "tanzil_ayet_sayisi": len(ayetler),
        },
        "sonuc": {
            "durum": "basarisiz" if basarisiz else "temiz",
            "basarisiz": basarisiz,
            "bulgu": bulgu,
        },
        "denetimler": denetimler,
        "ailer": aile_raporu,
    }


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--gelen", default="data/gelen")
    ap.add_argument("--vektor", default="shared/test-vectors/normalize/ar.jsonl")
    ap.add_argument("--tanzil", default="data/gelen/tanzil/2026-11-02/quran-uthmani.txt")
    ap.add_argument("--literata-olcum", default=".tmp/a21/literata-olcum")
    ap.add_argument("--cikti", default="data/reports/a21-yazi-tipi-denetimi.json")
    a = ap.parse_args(argv)
    try:
        rapor = calistir(a)
        cikti = goreli_yol(Path.cwd(), a.cikti)
    except (GirdiHatasi, OSError, ValueError, KeyError) as hata:
        print(f"HATA: {type(hata).__name__}: {hata}", file=sys.stderr)
        return 2
    cikti.parent.mkdir(parents=True, exist_ok=True)
    govde = json.dumps(rapor, ensure_ascii=True, indent=2, sort_keys=True) + "\n"
    cikti.write_bytes(govde.encode("utf-8"))
    sonuc = rapor["sonuc"]
    print(f"rapor: {a.cikti}")
    for ad, d in rapor["denetimler"].items():
        print(f"  {ad}: {d['durum']}")
    print(f"sonuc: {sonuc['durum']} basarisiz={sonuc['basarisiz']} bulgu={sonuc['bulgu']}")
    return 1 if sonuc["durum"] == "basarisiz" else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
