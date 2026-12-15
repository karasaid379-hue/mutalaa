"""Kutub-i Sitte testleri icin SENTETIK girdiler: AhmedBaset JSON, fawaz JSON, OpenITI mARkdown.

Metinler harf adlarindan uretilen yer tutucu cumlelerdir (hadis metni degildir).
"""

import json
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

import pytest

from mutalaa_pipeline import lineage
from mutalaa_pipeline.adimlar import hadis as hadis_adimlari
from mutalaa_pipeline.ingest import hadis as hadis_ingest
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest import hadis_kutub
from mutalaa_pipeline.ingest.hadis_kutub_oku import DUZEYLER

TARIH = "2026-12-13"
# NFC bunu U+0623'e birlestirir; degismez metinde oldugu gibi kalmalidir.
AYRIK_HEMZE = "\u0627\u0654"
KELIMELER = [
    "جيم",
    "حاء",
    "دال",
    "ذال",
    "راء",
    "زاي",
    "سين",
    "شين",
    "صاد",
    "ضاد",
    "طاء",
    "ظاء",
    "عين",
    "غين",
    "فاء",
    "قاف",
    "كاف",
    "لام",
    "ميم",
    "نون",
    "هاء",
    "واو",
    "ياء",
    "الف",
    "باء",
    "تاء",
    "ثاء",
    "خاء",
]


def cumle(tohum: int, uzunluk: int = 12) -> str:
    """Belirleyici yer tutucu cumle; farkli tohumlar farkli cumle verir."""
    x = (tohum * 2654435761 + 12345) % 2**31
    kelimeler = []
    for _ in range(uzunluk):
        x = (x * 1103515245 + 12345) % 2**31
        kelimeler.append(KELIMELER[(x >> 8) % len(KELIMELER)])
    return " ".join(kelimeler)


def ab_json(
    metinler: Sequence[str],
    *,
    bolumler: Sequence[int | None] | None = None,
    basliklar: dict[int | None, str] | None = None,
    ingilizce: Sequence[str] | None = None,
) -> bytes:
    """AhmedBaset kitap dosyasi; `bolumler`: kayit basina `chapterId`."""
    bolumler = list(bolumler) if bolumler is not None else [1] * len(metinler)
    basliklar = basliklar or {b: f"كتاب {cumle(900 + (b or 0), 3)}" for b in set(bolumler)}
    veri = {
        "id": 1,
        "metadata": {"id": 1, "length": len(metinler)},
        "chapters": [
            {"id": b, "bookId": 1, "arabic": ad, "english": ""} for b, ad in basliklar.items()
        ],
        "hadiths": [
            {
                "id": i,
                "idInBook": i,
                "chapterId": bolumler[i - 1],
                "bookId": 1,
                "arabic": m,
                "english": {"narrator": "", "text": ingilizce[i - 1] if ingilizce else ""},
            }
            for i, m in enumerate(metinler, start=1)
        ],
    }
    return json.dumps(veri, ensure_ascii=False).encode("utf-8")


def fawaz_json(kayitlar_: Sequence[tuple[str, str]]) -> bytes:
    """fawaz kitap dosyasi: `(hadithnumber, text)`; numara JSON sayisi olarak yazilir."""
    hadisler = [
        {
            "hadithnumber": float(n) if "." in n else int(n),
            "arabicnumber": 0,
            "text": t,
            "grades": [],
            "reference": {"book": 1, "hadith": 1},
        }
        for n, t in kayitlar_
    ]
    return json.dumps({"metadata": {"name": "x"}, "hadiths": hadisler}, ensure_ascii=False).encode(
        "utf-8"
    )


def ingilizce_cumle(tohum: int, uzunluk: int = 14) -> str:
    """Sentetik Ingilizce yer tutucu (NATO alfabesi sozcukleri)."""
    sozcukler = [
        "alpha",
        "bravo",
        "charlie",
        "delta",
        "echo",
        "foxtrot",
        "golf",
        "hotel",
        "india",
        "juliett",
        "kilo",
        "lima",
        "mike",
        "november",
        "oscar",
        "papa",
        "quebec",
        "romeo",
        "sierra",
        "tango",
        "uniform",
        "victor",
        "whiskey",
        "xray",
        "yankee",
        "zulu",
    ]
    x = (tohum * 2654435761 + 7) % 2**31
    sonuc = []
    for _ in range(uzunluk):
        x = (x * 1103515245 + 12345) % 2**31
        sonuc.append(sozcukler[(x >> 8) % len(sozcukler)])
    return " ".join(sonuc)


def openiti_md(
    kisa: str,
    kitaplar: Sequence[tuple[str, Sequence[tuple[str | None, Sequence[tuple[int, str]]]]]],
) -> bytes:
    """OpenITI mARkdown: `[(kitap basligi, [(bab basligi | None, [(numara, metin)])])]`."""
    kitap_i, bab_i, hadis_i, _ = DUZEYLER[kisa]
    satirlar = ["######OpenITI#", "#META# sentetik", ""]
    for kitap, babler in kitaplar:
        satirlar.append(f"### {kitap_i or bab_i} {kitap}")
        for bab, hadisler in babler:
            if bab is not None:
                satirlar.append(f"### {bab_i} {bab}")
            for numara, metin in hadisler:
                satirlar.append(f"### {hadis_i} {numara} - {metin}")
                satirlar.append("# devam satiri PageV01P001")
    return ("\n".join(satirlar) + "\n").encode("utf-8")


def kitap_basligi(tohum: int) -> str:
    return f"كتاب {cumle(500 + tohum, 3)}"


def bab_basligi(tohum: int) -> str:
    return f"باب {cumle(700 + tohum, 3)}"


# --- zincir kokleri -----------------------------------------------------------------------------


@dataclass
class KutubKoku:
    veri_kok: Path
    config: Path
    capa_kilidi: Path
    kararlar: Path
    kilit: Path


def varsayilan_kitap(sira: int, sayi: int = 5) -> tuple[bytes, bytes, bytes]:
    """`(ab, fawaz, openiti)` baytlari: `sayi` hadis, hepsi basili numarali ve baba bagli."""
    kisa = kayitlar.KUTUB_KITAPLARI[sira].kisa
    metinler = [cumle(100 * sira + n) for n in range(1, sayi + 1)]
    metinler[0] = AYRIK_HEMZE + " " + metinler[0]  # NFC dokunmamali
    ab = ab_json(metinler, basliklar={1: kitap_basligi(sira)})
    fw = fawaz_json([(str(n), m) for n, m in enumerate(metinler, start=1)])
    oi = openiti_md(
        kisa,
        [
            (
                kitap_basligi(sira),
                [(bab_basligi(sira), [(n, m) for n, m in enumerate(metinler, start=1)])],
            )
        ],
    )
    return ab, fw, oi


def kutub_koku_kur(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    *,
    kitaplar: dict[int, tuple[bytes, bytes, bytes]] | None = None,
) -> KutubKoku:
    """Gecici gelen klasorleri (19 dosya), kilit, yapilandirma ve kararlar dosyasi."""
    veri = tmp_path / "data"
    dosyalar: dict[tuple[str, str], bytes] = {}
    for sira, kitap in enumerate(kayitlar.KUTUB_KITAPLARI):
        ab, fw, oi = (kitaplar or {}).get(sira) or varsayilan_kitap(sira)
        dosyalar[(kayitlar.HADIS_AHMEDBASET, kitap.ab_dosya)] = ab
        dosyalar[(kayitlar.HADIS_FAWAZ, kitap.fawaz_dosya)] = fw
        dosyalar[(kayitlar.HADIS_OPENITI, kitap.openiti_dosya)] = oi
        if kitap.ingilizce_dosya:
            sayi = len(json.loads(fw)["hadiths"])
            dosyalar[(kayitlar.HADIS_FAWAZ_EN, kitap.ingilizce_dosya)] = fawaz_json(
                [(str(n), ingilizce_cumle(n)) for n in range(1, sayi + 1)]
            )
    kilit_kayitlari = []
    for (klasor, ad), bayt in dosyalar.items():
        hedef = veri / "gelen" / klasor / TARIH
        hedef.mkdir(parents=True, exist_ok=True)
        (hedef / ad).write_bytes(bayt)
        kilit_kayitlari.append(
            {
                "klasor": klasor,
                "ad": ad,
                "boyut": len(bayt),
                "sha256": lineage.sha256_bayt(bayt),
                "url": "https://ornek.invalid/" + ad,
            }
        )
    kilit = tmp_path / "hadis.lock.json"
    kilit.write_text(json.dumps({"surum": 1, "dosyalar": kilit_kayitlari}), encoding="utf-8")
    capa_kilidi = tmp_path / "hadis_capa.lock.json"
    kararlar = tmp_path / "hadis_kutub_kararlar.json"
    kararlar.write_text(json.dumps({"surum": 1, "istisnalar": []}), encoding="utf-8")
    config = tmp_path / "mutalaa.toml"
    config.write_text(f"[genel]\nveri_kok = {json.dumps(veri.as_posix())}\n", encoding="utf-8")
    monkeypatch.setattr(hadis_ingest, "KILIT_DOSYASI", kilit)
    monkeypatch.setattr(hadis_adimlari, "CAPA_KILIDI", capa_kilidi)
    monkeypatch.setattr(hadis_kutub, "KARARLAR_DOSYASI", kararlar)
    # Bu zincir yalniz Arapca tabani sinar: Turkce kaynak yokmus gibi taban karsilik kapisi kosmaz.
    monkeypatch.setattr(kayitlar, "ceviri_kaynaklari", lambda koleksiyon: ())
    return KutubKoku(veri, config, capa_kilidi, kararlar, kilit)
