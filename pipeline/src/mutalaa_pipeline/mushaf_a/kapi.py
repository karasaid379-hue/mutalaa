"""A26.1 metin kapisi: Mushaf A'nin cizdigi her parca yazi tipiyle dogru cikiyor mu?

    uv --directory pipeline run --group olcum python -m mutalaa_pipeline.mushaf_a.kapi

Denetler: sayimlar; yazi tipinde olmayan kod noktasi, `.notdef` ve noktali daire; ust uste binen
isaretler; ortak vektorun (`shared/test-vectors/mushaf-a/cizim.jsonl`) `core`dan uretilen kapali
listeyle esitligi; satirin butun olarak ve oge oge sekillendirilmesinin ayni sonucu vermesi; Tanzil
ile duzen verisinin yazim farki (istisna kaydiyla ayni olmali); bitisik harflerin birlesmesi;
satirin sutuna yerlesmesinin sinirlari ve son bosluklarla komsu ogelerin birbirine binmemesi;
telefonda bakilacak bicim listesinin (`mushaf-a-ayrisma.json`) degismemis olmasi.

Rapor (`data/reports/a26-metin-kapisi.json`) metin icermez: capa, sayi ve glif adi yazar.
`--vektor-yaz` vektor dosyasini ve bicim listesini yeniden uretir.
Cikis: 0 gecti, 1 kapi kaldi, 2 girdi hatasi.
"""

import argparse
import json
import sys
from collections import Counter
from itertools import pairwise
from pathlib import Path
from typing import Any, Final

from mutalaa_pipeline.export.ortak import depo_koku
from mutalaa_pipeline.mushaf_a.birlesme import (
    EN_COK_BASAMAK,
    GOZLE,
    bicim,
    birlesmeler,
    ornekler,
)
from mutalaa_pipeline.mushaf_a.cakisma import EN_AZ_ALAN, Cakismalar
from mutalaa_pipeline.mushaf_a.cizim import esleme_var
from mutalaa_pipeline.mushaf_a.duzen import duzeni_denetle, duzeni_oku, satir_ogeleri
from mutalaa_pipeline.mushaf_a.metin import Metin, ayet_sonu, metni_oku, sure_adlari
from mutalaa_pipeline.mushaf_a.olcu import (
    EN_COK_EK,
    EN_COK_KUCULME,
    oge_metni,
    olc,
    yerlestir,
)
from mutalaa_pipeline.mushaf_a.sekil import FONT_SHA256, PROFIL, Sekillendirici, fontu_oku
from mutalaa_pipeline.mushaf_a.yazim import ISTISNA, duzen_kelimeleri, yazim_farklari
from mutalaa_pipeline.mushaf_a.yollar import CORE, DUZEN, FONT, ORTALI, UST_VERI, ortalananlar

VEKTOR: Final = "shared/test-vectors/mushaf-a/cizim.jsonl"
AYRISMA: Final = "apps/mobile/src/features/dev-tools/mushaf-a-ayrisma.json"
RAPOR: Final = "data/reports/a26-metin-kapisi.json"

SAYILAR: Final = {
    "kelime": 77_429,
    "isaret": 6_236,
    "besmele": 112,
    "sure_adi": 114,
    "durak": 4_359,
    "sekte_bosluklu": 5,
    "secde": 15,
    "cgj": 0,
    "liste": 350,
}
# Gozle bakildi (2026-12-30): tenvinin ucu komsu harfe ya da medde hafifce degiyor, okuma acik.
HAFIF_TEMAS: Final = frozenset(
    {
        "q:2:49:15",
        "q:2:228:5",
        "q:2:280:4",
        "q:2:280:7",
        "q:7:141:15",
        "q:11:76:14",
        "q:11:104:5",
        "q:11:108:18",
        "q:14:6:23",
        "q:37:7:5",
        "q:51:29:4",
        "q:56:30:2",
        "q:56:44:2",
    }
)
HAFIF_ALAN: Final = 3_000
# Bitisik harf ciftlerinin sayisi: eksik cikarsa denetim bazi birlesmeleri gormuyordur.
BIRLESME: Final = 165_799
# Gozle bakildi (2026-12-30): dar satirda kef'in ust kolu onceki kelimenin ucuna degiyor.
KOMSU_TEMAS: Final = frozenset(
    {
        "q:13:16:34",
        "q:17:14:2",
        "q:17:42:6",
        "q:33:13:22",
        "q:35:9:16",
        "q:60:10:9",
        "q:61:14:4",
        "q:69:19:9",
    }
)
# Butun satirda yazi tipi durak isaretini komsu kelime icin 110 birim yukseltiyor; tek basina
# cizilen kelimede yukselmez.
YUKSELEN_DURAK: Final = frozenset(
    {"q:2:73:3", "q:2:187:58", "q:3:103:27", "q:6:122:18", "q:35:9:15", "q:35:36:14"}
)


def _kacis(metin: str) -> str:
    return "".join(f"\\u{ord(c):04x}" if ord(c) > 0x7E else c for c in metin)


def vektor_satirlari(metin: Metin) -> list[str]:
    """Kapali listenin tamami; metin `core`dan gelir."""
    liste = [k for k in metin.kelimeler.values() if esleme_var(k.capa, k.metin)]
    return [
        f'{{"id":"ma-{no:04d}","input":{{"capa":"{k.capa}","metin":"{_kacis(k.metin)}"}},'
        f'"expected":"{_kacis(k.cizim)}"}}'
        for no, k in enumerate(liste, start=1)
    ]


def _sayilar(metin: Metin, adlar: dict[int, str], liste: int) -> dict[str, int]:
    ham = "\n".join(k.metin for k in metin.kelimeler.values())
    sekte = ham.count(" \u06dc")
    return {
        "kelime": len(metin.kelimeler),
        "isaret": len(metin.son_kelime),
        "besmele": len(metin.besmeleler),
        "sure_adi": len(adlar),
        "durak": sum(ham.count(f" {chr(c)}") for c in range(0x06D6, 0x06DC)),
        "sekte_bosluklu": sekte,
        "secde": ham.count("\u06e9"),
        "cgj": ham.count("\u034f"),
        "liste": liste,
    }


def _satir_kiyasi(metin: Metin, sek: Sekillendirici, duzen: Path) -> dict[str, list[str]]:
    """Butun satirdaki kelime ile tek basina cizilen kelime.

    Glif adlari ayni olmali. Yatay fark yalniz son harfin bosluga yaklasmasidir (kelimeler arasi
    kerning): kelimenin glifleri en cok iki ayri kayma gosterir. Baska her sey `aciklanamayan`dir.
    """
    satirlar = duzeni_oku(duzen)
    duzeni_denetle(satirlar, metin)
    sonuc: dict[str, list[str]] = {"kerning": [], "yukselen_durak": [], "aciklanamayan": []}
    for satir, ogeler in satir_ogeleri(satirlar, metin):
        parcalar = [oge_metni(o, metin) for o in ogeler]
        butun = sek.sekil(" ".join(parcalar))
        bas = 0
        for oge, parca in zip(reversed(ogeler), reversed(parcalar), strict=True):
            tek = sek.sekil(parca)  # HarfBuzz sagdan sola: soldaki oge once
            icinde = butun[bas : bas + len(tek)]
            bas += len(tek) + 1
            yer = f"{satir.page}/{satir.line} {oge.capa}"
            if [g.ad for g in tek] != [g.ad for g in icinde]:
                sonuc["aciklanamayan"].append(yer)
                continue
            kayma = {b.x - icinde[0].x - (a.x - tek[0].x) for a, b in zip(tek, icinde, strict=True)}
            dikey = {a.ad for a, b in zip(tek, icinde, strict=True) if a.y != b.y}
            if len(kayma) > 2 or any(not ad.startswith("waqf.") for ad in dikey):
                sonuc["aciklanamayan"].append(yer)
            elif dikey:
                sonuc["yukselen_durak"].append(yer)
            elif tek[0].ilerleme != icinde[0].ilerleme or len(kayma) == 2:
                sonuc["kerning"].append(yer)
        if bas != len(butun) + 1:
            sonuc["aciklanamayan"].append(f"{satir.page}/{satir.line}")
    return sonuc


def _birlesme(metin: Metin, cak: Cakismalar) -> dict[str, Any]:
    liste = birlesmeler(((k.capa, k.cizim) for k in metin.kelimeler.values()), cak)
    kopan = [(b.sol, b.sag, b.ornek) for b in liste if b.basamak is None]
    olculen = [(b.basamak, b) for b in liste if b.basamak is not None]
    en_cok = max((x for x, _ in olculen), default=0)
    toplam = sum(b.sayi for b in liste)
    bakilan = [b for x, b in olculen if x >= GOZLE]
    return {
        "gecti": not kopan and en_cok <= EN_COK_BASAMAK and toplam == BIRLESME,
        "birlesme": toplam,
        "benzersiz": len(liste),
        "kopan": kopan,
        "en_cok_basamak": en_cok,
        "bakilan": {"benzersiz": len(bakilan), "kullanim": sum(b.sayi for b in bakilan)},
        "bakilan_bicim": len({bicim(b) for b in bakilan}),
        "ornekler": ornekler(liste),
    }


def _geometri(metin: Metin, cak: Cakismalar, duzen: Path, ortali: Path) -> dict[str, Any]:
    """Her satirin yerlesimi ve komsu ogelerin ortak alani (son bosluklarla)."""
    ortalanan = ortalananlar(ortali)
    kuculen: list[tuple[float, str]] = []
    acilan: list[tuple[float, str]] = []
    temas: list[tuple[str, int]] = []
    for satir, ogeler in satir_ogeleri(duzeni_oku(duzen), metin):
        o = olc(satir, ogeler, metin, cak.sek)
        yer = f"{satir.page}/{satir.line}"
        y = yerlestir(o.width_milli, o.oge, o.obek, (satir.page, satir.line) in ortalanan)
        kuculen.append((1 - y.olcek, yer))
        acilan.append((y.ek, yer))
        for once, sonra in pairwise(ogeler):
            ek = 0.0 if sonra.tur == "isaret" else y.ek
            alan = cak.komsu(oge_metni(once, metin), oge_metni(sonra, metin), y.ara + ek)
            if alan > EN_AZ_ALAN:
                temas.append((f"{yer} {sonra.capa}", alan))
    kotu = [(yer, a) for yer, a in temas if yer.split()[1] not in KOMSU_TEMAS or a > HAFIF_ALAN]
    biten = KOMSU_TEMAS - {yer.split()[1] for yer, _ in temas}
    kuculen.sort(reverse=True)
    acilan.sort(reverse=True)
    return {
        "gecti": kuculen[0][0] <= EN_COK_KUCULME
        and acilan[0][0] <= EN_COK_EK
        and not kotu
        and not biten,
        "satir": len(kuculen),
        "ortalanan": len(ortalanan),
        "kuculen_yuzde_5": sum(k > 0.05 for k, _ in kuculen),
        "kuculen_yuzde_10": sum(k > 0.10 for k, _ in kuculen),
        "en_cok_kuculen": [(yer, round(k, 4)) for k, yer in kuculen[:15]],
        "ek_600_ustu": sum(e > 600 for e, _ in acilan),
        "ek_1000_ustu": sum(e > 1_000 for e, _ in acilan),
        "en_cok_acilan": [(yer, round(e)) for e, yer in acilan[:15]],
        "komsu_temas": kotu,
        "komsu_temas_biten": sorted(biten),
        "komsu_hafif_temas": temas,
    }


def _liste_ayni(yol: Path, vektor: list[str]) -> None:
    """Kapali listenin kelimeleri degisiyorsa durur: yeni karar ister (K-59 madde 5)."""
    if not yol.is_file():
        return
    eski, yeni = (
        {json.loads(s)["input"]["capa"] for s in satirlar}
        for satirlar in (yol.read_text(encoding="utf-8").splitlines(), vektor)
    )
    if eski != yeni:
        raise ValueError(
            f"kapali liste degisti (K-59 madde 5): cikan {sorted(eski - yeni)},"
            f" giren {sorted(yeni - eski)}; karar verildiyse once {VEKTOR} silinir"
        )


def denetle(kok: Path, vektor_yaz: bool) -> dict[str, Any]:
    metin = metni_oku(kok / CORE)
    adlar = sure_adlari(kok / UST_VERI)
    sek = Sekillendirici(fontu_oku(kok / FONT))
    cak = Cakismalar(sek)
    vektor = vektor_satirlari(metin)
    if vektor_yaz:
        _liste_ayni(kok / VEKTOR, vektor)
        govde = "".join(f"{s}\n" for s in vektor)
        (kok / VEKTOR).write_text(govde, encoding="utf-8", newline="\n")

    parcalar = [(k.capa, k.cizim) for k in metin.kelimeler.values()]
    parcalar += [(a, ayet_sonu(int(a.rsplit(":", 1)[1]))) for a in metin.son_kelime]
    parcalar += [(f"besmele:{a}", m) for a, m in metin.besmeleler.items()]
    parcalar += [(f"sure:{no}", ad) for no, ad in adlar.items()]
    halka = sek.cmap.get(0x25CC)
    eksik_kod: Counter[str] = Counter()
    notdef: list[str] = []
    noktali: list[str] = []
    cakisan: dict[str, list[tuple[str, str, int]]] = {}
    for kimlik, parca in parcalar:
        eksik_kod.update(f"U+{ord(c):04X}" for c in parca if ord(c) not in sek.cmap)
        glifler = {g.ad for g in sek.sekil(parca)}
        if ".notdef" in glifler:
            notdef.append(kimlik)
        if halka in glifler:
            noktali.append(kimlik)
        if bulunan := cak.bul(parca):
            cakisan[kimlik] = list(bulunan)
    sayilar = _sayilar(metin, adlar, len(vektor))
    kotu = {
        kimlik: ciftler
        for kimlik, ciftler in cakisan.items()
        if kimlik not in HAFIF_TEMAS or any(alan > HAFIF_ALAN for *_, alan in ciftler)
    }
    yol = kok / VEKTOR
    vektor_ayni = yol.is_file() and yol.read_text(encoding="utf-8").splitlines() == vektor
    satir_farki = _satir_kiyasi(metin, sek, kok / DUZEN)
    geometri = _geometri(metin, cak, kok / DUZEN, ORTALI)
    birlesme = _birlesme(metin, cak)
    liste_yolu = kok / AYRISMA
    if vektor_yaz:
        liste = json.dumps(birlesme["ornekler"], separators=(",", ":"))
        liste_yolu.write_text(liste + "\n", encoding="utf-8", newline="\n")
    yazim = yazim_farklari(metin, duzen_kelimeleri(kok / DUZEN))
    kosullar = {
        "sayilar": sayilar == SAYILAR,
        "eksik_glif": not eksik_kod and not notdef,
        "noktali_daire": not noktali,
        "cakisma": not kotu and set(cakisan) == HAFIF_TEMAS,
        "kapali_liste": vektor_ayni,
        "satir_kiyasi": not satir_farki["aciklanamayan"]
        and {y.split()[1] for y in satir_farki["yukselen_durak"]} == YUKSELEN_DURAK,
        "geometri": geometri["gecti"],
        "birlesme": birlesme["gecti"],
        "bicim_listesi": liste_yolu.is_file()
        and json.loads(liste_yolu.read_text(encoding="utf-8")) == birlesme["ornekler"],
        "yazim": yazim == json.loads(ISTISNA.read_text(encoding="utf-8")),
    }
    return {
        "gecti": all(kosullar.values()),
        "kosullar": kosullar,
        "font_sha256": FONT_SHA256,
        "profil": PROFIL,
        "sayilar": sayilar,
        "eksik_kod_noktasi": dict(eksik_kod),
        "notdef": notdef[:50],
        "noktali_daire": noktali[:50],
        "cakisma": kotu,
        "hafif_temas": {k: v for k, v in cakisan.items() if k in HAFIF_TEMAS},
        "geometri": geometri,
        "birlesme": birlesme,
        "yazim_farki": yazim,
        "satir_farki": {
            ad: {"sayi": len(yerler), "ornek": yerler[:20]} for ad, yerler in satir_farki.items()
        },
    }


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--vektor-yaz", action="store_true")
    a = ap.parse_args(argv)
    kok = depo_koku()
    try:
        sonuc = denetle(kok, a.vektor_yaz)
    except (ValueError, OSError) as hata:
        print(f"HATA: {hata}", file=sys.stderr)
        return 2
    rapor = kok / RAPOR
    rapor.parent.mkdir(parents=True, exist_ok=True)
    govde = json.dumps(sonuc, ensure_ascii=False, indent=2) + "\n"
    rapor.write_text(govde, encoding="utf-8", newline="\n")
    print(govde)
    return 0 if sonuc["gecti"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
