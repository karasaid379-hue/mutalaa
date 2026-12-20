"""Hadis normalize ve capa adimlari (A19; K-53). Koleksiyon parametrelidir.

`mutalaa normalize --source <hadis>`: son `ingest hadis` calismasini okur. Arapca birime yalniz
`ar_norm`, ceviri birimine yalniz `tr_narrow`, `tr_wide`, `tr_stem` eklenir; `text` degismez
(Arapca `metin_degismez`; cevirinin ilk kayit adimlari ingest'te bir kez uygulanmistir).

`mutalaa anchor --source <hadis>`: `export pg` alanlarini ekler (`kind`, `role`, `ord` = hadis
numarasi, `content_hash`, `metin_durumu`, `data_version`, son `attrs`) ve capa kilidini
(`hadis_capa.lock.json`: capa -> [sistem, numara, content_hash]) denetler: kilitteki capa kaybolur,
metni degisir ya da baska capaya kayarsa G-CAP (cikis 2). Kilide girmemis capa ancak
`--kilit-olustur` ile eklenir; var olan kilit kaydi hicbir zaman kendiliginden degismez.

Arapca kaynakta ayrica `konum.jsonl` (`hadith_location`) ve `numara.jsonl`
(`hadith_number_map`) yazilir; Kutub-i Sitte Turkcesi yalniz `numara.jsonl` yazar (cevirinin kendi
numaralari, `attrs.numaralar`). Tecrid: taban sistemi, `buhari` dipnot numaralari ve tanik sistemi.
Kutub-i Sitte: ingest'in verdigi basili numaralar (`attrs.numaralar`); numarasi olmayan ya da
yalniz kesirli numarali kayit (`attrs.ek_neden`) tabanin sonundaki yeni numarayi alir, taban
sistemde satiri olmaz (yalniz kesirli numarasi varsa o satir yazilir).

`attrs`: `baslik_yolu` (kitap adi, varsa bab adi; yayinlayici etiketi), `cilt`, `buhari`; ceviri
biriminde zayif eslesmede `eslesme = "zayif"` ve `eslesme_nedenleri`. Iletiler yalniz sayi, numara
ve capa tasir.
"""

import json
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.adimlar.anchor_tanzil import AnchorSonucu
from mutalaa_pipeline.adimlar.normalize_tanzil import INGEST_ALANLARI, NormalizeSonucu
from mutalaa_pipeline.anchor import content_hash
from mutalaa_pipeline.anchor.hadith import h_capa, h_coz, ht_coz
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json
from mutalaa_pipeline.ingest import hadis_kaynaklari as kayitlar
from mutalaa_pipeline.ingest.hadis_esleme import (
    YONTEM,
    YONTEM_SURUMU,
    Bag,
    EslemeSonucu,
    TanikGirdisi,
    esle,
    iliskilendir,
)
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.lineage import TANIK_ADI
from mutalaa_pipeline.normalize import NORMALIZER_VERSION, normalize_ar, search_keys
from mutalaa_pipeline.runctx import RunContext
from mutalaa_pipeline.staged import Satir, dosya_yaz, satirlari_yaz, units_yaz
from mutalaa_pipeline.zincir import (
    ANCHOR_ADIMI,
    INGEST_ADIMI,
    NORMALIZE_ADIMI,
    Calisma,
    dosya_oku,
    girdi_olarak,
    girdileri_ayni,
    saglam_olmali,
    son_calisma,
    units_oku,
)

TR_ALANLARI: Final = ("tr_narrow", "tr_wide", "tr_stem")
NORMALIZE_ALANLARI: Final = INGEST_ALANLARI | {"ar_norm", *TR_ALANLARI}
ANCHOR_ALANLARI: Final = NORMALIZE_ALANLARI | {
    "kind",
    "role",
    "ord",
    "ayah_lo",
    "ayah_hi",
    "content_hash",
    "metin_durumu",
    "data_version",
}
KONUM_ADI: Final = "konum.jsonl"
NUMARA_ADI: Final = "numara.jsonl"
KONUM_ALANLARI: Final = frozenset({"anchor", "book_no", "book_name", "bab_no", "bab_name", "ord"})
NUMARA_ALANLARI: Final = frozenset({"collection", "system", "number", "anchor", "iliski", "ord"})
CAPA_KILIDI: Final = Path(__file__).parents[1] / "ingest" / "hadis_capa.lock.json"
# Turkce/Arapca kod noktasi orani bu araligin disindaysa eslesme elle incelenir (A19 gorevi).
ORAN_ALT: Final = 0.8
ORAN_UST: Final = 5.0
# Cikarim uyarilarindan tercume sinirini kesin olmaktan cikaranlar.
ZAYIF_UYARILARI: Final = (
    "araya_giren",
    "tercume_oncesi_metin",
    "arapca_bolunmus",
    "atlanan_metin",
    "tercumede_arapca",
)


def kaynak_denetle(source: str) -> kayitlar.HadisKaynagi:
    if not kayitlar.hadis_mi(source):
        raise GirdiHatasi(f"bu adim hadis kaynaklari icindir: {', '.join(kayitlar.KAYNAKLAR)}")
    return kayitlar.KAYNAKLAR[source]


def birim_numarasi(kaynak: kayitlar.HadisKaynagi, capa: str) -> int | None:
    """Kaynagin kendi capa ailesindeki hadis numarasi; degilse None."""
    if kaynak.ceviri is None:
        h = h_coz(capa)
        return h[1] if h is not None and h[0] in kaynak.koleksiyonlar else None
    ht = ht_coz(capa)
    if ht is None or (ht[0], ht[1]) != (kaynak.ceviri, kaynak.koleksiyon):
        return None
    return ht[2]


def arama_alanlari(kaynak: kayitlar.HadisKaynagi, metin: str) -> dict[str, str | None]:
    """Kaynagin diline gore arama sutunlari (Arapca: `ar_norm`; ceviri: Turkce anahtarlar)."""
    if kaynak.ceviri is None:
        return {"ar_norm": normalize_ar(metin), "tr_narrow": None, "tr_wide": None, "tr_stem": None}
    a = search_keys(metin)
    return {"ar_norm": None, "tr_narrow": a.tr_narrow, "tr_wide": a.tr_wide, "tr_stem": a.tr_stem}


def normalize_satirlari(
    kaynak: kayitlar.HadisKaynagi, satirlar: Sequence[Satir]
) -> list[dict[str, object]]:
    sonuc: list[dict[str, object]] = []
    for satir in satirlar:
        yer = f"ingest {kaynak.slug} units.jsonl: satir {satir.no}"
        if set(satir.veri) != INGEST_ALANLARI:
            raise GirdiHatasi(f"{yer}: alan kumesi ingest cikisi degil")
        if satir.metin("source_id") not in kaynak.birim_kaynaklari:
            raise GirdiHatasi(f"{yer}: source_id {kaynak.slug} degil")
        if birim_numarasi(kaynak, satir.metin("anchor")) is None:
            raise GirdiHatasi(f"{yer}: capa bu kaynagin capa ailesine ait degil")
        cikti = dict(satir.veri)
        cikti.update(arama_alanlari(kaynak, satir.metin("text")))
        kok = dict(satir.nesne("provenance"))
        kok["arama"] = {"normalizer_version": NORMALIZER_VERSION}
        cikti["provenance"] = kok
        sonuc.append(cikti)
    return sonuc


def run_normalize(ctx: RunContext, slug: str) -> NormalizeSonucu:
    kaynak = kaynak_denetle(slug)
    ctx.require_sources(slug)
    ingest = son_calisma(ctx, slug, INGEST_ADIMI, ipucu=f"once: ingest hadis --source {slug}")
    saglam_olmali(ctx, ingest)
    girdiler = [girdi_olarak(ingest)]
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(slug), ctx.adim)
    onceki_manifest = onceki[2] if onceki else None
    if girdileri_ayni(onceki_manifest, girdiler) and lineage.atlanabilir(
        onceki=onceki_manifest,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.sayi("atlandi", 1)
        return NormalizeSonucu(
            run_id=ctx.run_id,
            atlandi=True,
            birim_sayisi=0,
            klasor=None,
            onceki_run_id=onceki[0] if onceki else None,
        )
    satirlar = normalize_satirlari(kaynak, units_oku(ingest, f"ingest {slug} units.jsonl"))
    cikti = units_yaz(ctx, slug, satirlar)
    birim = cikti.satir or 0
    ctx.sayi("birim", birim)
    if ctx.dry_run:
        return NormalizeSonucu(run_id=ctx.run_id, atlandi=False, birim_sayisi=birim, klasor=None)
    klasor = ctx.staged_dizin(slug)
    ctx.manifest_yaz(
        klasor,
        girdiler=girdiler,
        ciktilar=[cikti],
        parmak=parmak,
        ayrintilar={
            "kaynak": slug,
            "normalizer_version": NORMALIZER_VERSION,
            "birim": birim,
        },
    )
    ctx.gunluk.yaz("INFO", "normalize_bitti", source_id=slug, sayilar={"birim": birim})
    return NormalizeSonucu(run_id=ctx.run_id, atlandi=False, birim_sayisi=birim, klasor=klasor)


# --- attrs ----------------------------------------------------------------------------------


def _metin_listesi(deger: object) -> list[str]:
    return [x for x in deger if isinstance(x, str)] if isinstance(deger, list) else []


def _sayi_listesi(deger: object) -> list[int]:
    return [x for x in deger if type(x) is int] if isinstance(deger, list) else []


def zayif_nedenleri(metin: str, ham: Mapping[str, object]) -> list[str]:
    """Ceviri biriminde eslesmeyi elle inceletecek nedenler (bos: kesin)."""
    nedenler: list[str] = []
    if ham.get("bitis") != "isaret":
        nedenler.append("isaretsiz")
    uzunluk = ham.get("arapca_uzunluk")
    if type(uzunluk) is not int or uzunluk <= 0 or not ORAN_ALT <= len(metin) / uzunluk <= ORAN_UST:
        nedenler.append("uzunluk_orani")
    uyarilar = _metin_listesi(ham.get("uyarilar"))
    nedenler.extend(u for u in ZAYIF_UYARILARI if u in uyarilar)
    return nedenler


def son_attrs(
    kaynak: kayitlar.HadisKaynagi, metin: str, ham: Mapping[str, object]
) -> dict[str, object]:
    if kaynak.kutub_turkce:
        return _turkce_attrs(ham)
    yol = [x for x in (ham.get("kitap_adi"), ham.get("bab_adi")) if isinstance(x, str) and x]
    attrs: dict[str, object] = {"baslik_yolu": yol, "cilt": ham.get("cilt")}
    if buhari := _sayi_listesi(ham.get("buhari")):
        attrs["buhari"] = buhari
    if mutercimler := _metin_listesi(ham.get("mutercim_ortak")):
        attrs["mutercim_ortak"] = mutercimler
    if kaynak.ceviri is not None and (nedenler := zayif_nedenleri(metin, ham)):
        attrs["eslesme"] = "zayif"
        attrs["eslesme_nedenleri"] = nedenler
    return attrs


def _turkce_attrs(ham: Mapping[str, object]) -> dict[str, object]:
    """Kutub-i Sitte Turkce biriminin yuklenen `attrs` degeri."""
    attrs: dict[str, object] = {
        "baslik_yolu": _metin_listesi(ham.get("baslik_yolu")),
        "mutercim": ham.get("mutercim"),
        "kaynak": ham.get("kaynak"),
        "sinyaller": _metin_listesi(ham.get("sinyaller")),
    }
    if kapsar := _metin_listesi(ham.get("kapsar")):
        attrs["kapsar"] = kapsar
    if nedenler := _metin_listesi(ham.get("eslesme_nedenleri")):
        attrs["eslesme"] = "zayif"
        attrs["eslesme_nedenleri"] = nedenler
    if uyarilar := _metin_listesi(ham.get("kalite_uyarilari")):
        attrs["kalite_uyarilari"] = uyarilar
    return attrs


# --- capa kilidi ----------------------------------------------------------------------------


def kilit_oku(yol: Path | None = None) -> dict[str, dict[str, list[str]]]:
    """`{kaynak: {capa: [sistem, numara, content_hash]}}`; dosya yoksa bos."""
    hedef = yol or CAPA_KILIDI
    if not hedef.is_file():
        return {}
    try:
        veri = kati_json(hedef.read_bytes().decode("utf-8"))
        assert isinstance(veri, dict)
        return {
            str(slug): {str(c): [str(x) for x in v] for c, v in capalar.items()}
            for slug, capalar in veri["kaynaklar"].items()
        }
    except (OSError, UnicodeDecodeError, AssertionError, KeyError, TypeError, AttributeError):
        raise GirdiHatasi("hadis_capa.lock.json okunamadi ya da bicimi gecersiz") from None


def _kilit_sirasi(capa: str) -> tuple[str, int]:
    """Ayni onekli (koleksiyon) capalar numaraya gore; tek koleksiyonlu kaynakta numara sirasi."""
    onek, _, no = capa.rpartition(":")
    return onek, int(no)


def kilit_baytlari(kilit: Mapping[str, Mapping[str, Sequence[str]]]) -> bytes:
    """Kararli bicim: kaynak basina capa sirasinda, satir basina bir kayit."""
    bloklar: list[str] = []
    for slug in sorted(kilit):
        satirlar = ",\n".join(
            f"      {json.dumps(capa)}: {json.dumps(list(kilit[slug][capa]))}"
            for capa in sorted(kilit[slug], key=_kilit_sirasi)
        )
        bloklar.append(f"    {json.dumps(slug)}: {{\n{satirlar}\n    }}")
    govde = ",\n".join(bloklar)
    return f'{{\n  "surum": 1,\n  "kaynaklar": {{\n{govde}\n  }}\n}}\n'.encode()


def kilit_girdisi(
    kaynak: kayitlar.HadisKaynagi, satirlar: Sequence[Mapping[str, object]]
) -> dict[str, list[str]]:
    return {
        str(s["anchor"]): [
            _taban_sistemi(str(s["anchor"])),
            str(s["ord"]),
            str(s["content_hash"]),
        ]
        for s in satirlar
    }


def _taban_sistemi(capa: str) -> str:
    """Capanin koleksiyonundaki Arapca taban numaralama sistemi."""
    h, ht = h_coz(capa), ht_coz(capa)
    koleksiyon = h[0] if h is not None else (ht[1] if ht is not None else "")
    if not koleksiyon:
        raise GirdiHatasi("kilit: capa hadis capasi degil")
    return kayitlar.arapca_kaynak(koleksiyon).taban_sistemi(koleksiyon)


def kilit_karsilastir(
    kilitli: Mapping[str, Sequence[str]], simdiki: Mapping[str, Sequence[str]]
) -> dict[str, list[str]]:
    """`{kaybolan, kayan, degisen, yeni}` capa listeleri (hepsi bossa kilit tutuyor)."""
    nerede = {v[2]: capa for capa, v in kilitli.items()}
    sonuc: dict[str, list[str]] = {"kaybolan": [], "kayan": [], "degisen": [], "yeni": []}
    for capa, deger in kilitli.items():
        if capa not in simdiki:
            sonuc["kaybolan"].append(capa)
        elif list(simdiki[capa]) != list(deger):
            eski_yer = nerede.get(simdiki[capa][2])
            sonuc["kayan" if eski_yer not in (None, capa) else "degisen"].append(capa)
    sonuc["yeni"] = [c for c in simdiki if c not in kilitli]
    return sonuc


def _kilit_denetle(
    ctx: RunContext, slug: str, simdiki: dict[str, list[str]], olustur: bool
) -> None:
    kilit = kilit_oku()
    fark = kilit_karsilastir(kilit.get(slug, {}), simdiki)
    bozuk = {ad: liste for ad, liste in fark.items() if liste and ad != "yeni"}
    if bozuk:
        ozet = "; ".join(f"{ad} {len(x)} ({', '.join(x[:5])})" for ad, x in bozuk.items())
        raise GirdiHatasi(f"G-CAP: capa kilidi tutmuyor: {ozet}")
    if not fark["yeni"]:
        return
    if not olustur:
        raise GirdiHatasi(
            f"G-CAP: {len(fark['yeni'])} capa kilitte yok (ilk atama: anchor --kilit-olustur)"
        )
    ctx.sayi("kilide_eklenen", len(fark["yeni"]))
    if not ctx.dry_run:
        kilit[slug] = {**kilit.get(slug, {}), **{c: simdiki[c] for c in fark["yeni"]}}
        CAPA_KILIDI.write_bytes(kilit_baytlari(kilit))


# --- konum ve numara ------------------------------------------------------------------------


def konum_satirlari(satirlar: Sequence[Satir]) -> list[dict[str, object]]:
    return konum_satirlari_ham([(s.metin("anchor"), s.nesne("attrs")) for s in satirlar])


def konum_satirlari_ham(
    birimler: Sequence[tuple[str, Mapping[str, object]]],
) -> list[dict[str, object]]:
    """`hadith_location` satirlari: `(anchor, ingest attrs)` ciftlerinden."""
    return [
        {
            "anchor": capa,
            "book_no": ham.get("kitap_no"),
            "book_name": ham.get("kitap_adi"),
            "bab_no": ham.get("bab_no"),  # Tecrid basilida bab numarasi yok
            "bab_name": ham.get("bab_adi"),
            "ord": ham.get("no"),
        }
        for capa, ham in birimler
    ]


def numara_satirlari(
    kaynak: kayitlar.HadisKaynagi, satirlar: Sequence[Satir], tanik: Sequence[Satir]
) -> tuple[list[dict[str, object]], dict[str, object]]:
    """`hadith_number_map` satirlari ve eslesme ozeti (yalniz sayi ve numara)."""
    assert kaynak.tanik is not None and kaynak.numara_sistemi is not None
    tanik_sistemi = kayitlar.TANIKLAR[kaynak.tanik].numara_sistemi
    numaralar: dict[int, str] = {}
    buhari_kenar: list[tuple[int, int]] = []
    taban: list[tuple[int, str]] = []
    buhari_taban: dict[int, set[int]] = {}
    for s in satirlar:
        n = birim_numarasi(kaynak, s.metin("anchor"))
        assert n is not None
        numaralar[n] = s.metin("anchor")
        taban.append((n, s.metin("text")))
        buhari_taban[n] = set(_sayi_listesi(s.nesne("attrs").get("buhari")))
        buhari_kenar.extend((b, n) for b in buhari_taban[n])
    girdiler = []
    buhari_tanik: dict[int, set[int]] = {}
    for t in tanik:
        ek = t.veri.get("ek_no")
        girdiler.append(
            TanikGirdisi(t.sayi("no"), ek if type(ek) is int else None, t.metin("metin"))
        )
        buhari_tanik[t.sayi("no")] = set(_sayi_listesi(t.veri.get("buhari")))
        if type(ek) is int:
            buhari_tanik[ek] = buhari_tanik[t.sayi("no")]
    esleme: EslemeSonucu = esle(taban, girdiler)

    def satir(sistem: str, bag: Bag) -> dict[str, object]:
        return {
            "collection": kaynak.koleksiyon,
            "system": sistem,
            "number": str(bag.number),
            "anchor": h_capa(kaynak.koleksiyon, bag.n),
            "iliski": bag.iliski,
            "ord": bag.ord,
        }

    sonuc = [satir(kaynak.numara_sistemi, Bag(n, n, "tam", 0)) for n in sorted(numaralar)]
    sonuc += [satir(kayitlar.BUHARI_SISTEMI, b) for b in iliskilendir(buhari_kenar)]
    sonuc += [satir(tanik_sistemi, b) for b in esleme.baglar]
    iliski = {ad: sum(1 for b in esleme.baglar if b.iliski == ad) for ad in _ILISKILER}
    tam = [b for b in esleme.baglar if b.iliski == "tam"]
    karsilastirilan = [b for b in tam if buhari_taban[b.n] and buhari_tanik.get(b.number)]
    ozet: dict[str, object] = {
        "yontem": YONTEM,
        "yontem_surumu": YONTEM_SURUMU,
        "tanik_sistemi": tanik_sistemi,
        "tanik_kaydi": len(girdiler),
        "iliski": iliski,
        "tam_buhari_karsilastirilan": len(karsilastirilan),
        "tam_buhari_uyusan": sum(
            1 for b in karsilastirilan if buhari_taban[b.n] & buhari_tanik[b.number]
        ),
        "eslesmeyen_tanik_numaralari": esleme.eslesmeyen_numara,
        "eslesmeyen_hadisler": esleme.eslesmeyen_hadis,
        "buhari_numarasi_olmayan": sorted(n for n, b in buhari_taban.items() if not b),
    }
    return sonuc, ozet


_ILISKILER: Final = ("tam", "parca", "birlesik")


def kutub_numara_satirlari(
    kaynak: kayitlar.HadisKaynagi, birimler: Sequence[tuple[str, Mapping[str, object]]]
) -> list[dict[str, object]]:
    """Kutub-i Sitte `hadith_number_map` satirlari: ingest'in `(anchor, attrs)` ciftlerinden."""
    sonuc: list[dict[str, object]] = []
    for capa, attrs in birimler:
        h = h_coz(capa)
        liste = attrs.get("numaralar")
        if h is None or h[0] not in kaynak.koleksiyonlar or not isinstance(liste, list):
            raise GirdiHatasi(f"{capa}: numara satirlari okunamadi")
        for kayit in liste:
            if not (
                isinstance(kayit, list)
                and len(kayit) == 3
                and isinstance(kayit[0], str)
                and kayit[1] in _ILISKILER
                and type(kayit[2]) is int
            ):
                raise GirdiHatasi(f"{capa}: numara satiri gecersiz")
            sonuc.append(
                {
                    "collection": h[0],
                    "system": kaynak.taban_sistemi(h[0]),
                    "number": kayit[0],
                    "anchor": capa,
                    "iliski": kayit[1],
                    "ord": kayit[2],
                }
            )
    return sonuc


def turkce_numara_satirlari(
    kaynak: kayitlar.HadisKaynagi, birimler: Sequence[tuple[str, Mapping[str, object]]]
) -> list[dict[str, object]]:
    """Cevirinin kendi numaralari -> Arapca capa: `attrs.numaralar` satirlari."""
    sonuc: list[dict[str, object]] = []
    for capa, attrs in birimler:
        liste = attrs.get("numaralar")
        if birim_numarasi(kaynak, capa) is None or not isinstance(liste, list):
            raise GirdiHatasi(f"{capa}: numara satirlari okunamadi")
        for kayit in liste:
            if not (
                isinstance(kayit, list)
                and len(kayit) == 5
                and isinstance(kayit[0], str)
                and isinstance(kayit[1], str)
                and kayit[2] in _ILISKILER
                and type(kayit[3]) is int
                and isinstance(kayit[4], str)
                and (h := h_coz(kayit[4])) is not None
                and h[0] == kaynak.koleksiyon
            ):
                raise GirdiHatasi(f"{capa}: numara satiri gecersiz")
            sonuc.append(
                {
                    "collection": kaynak.koleksiyon,
                    "system": kayit[0],
                    "number": kayit[1],
                    "anchor": kayit[4],
                    "iliski": kayit[2],
                    "ord": kayit[3],
                }
            )
    return sonuc


# --- anchor ---------------------------------------------------------------------------------


def anchor_satirlari(
    kaynak: kayitlar.HadisKaynagi, satirlar: Sequence[Satir], surum: str
) -> list[dict[str, object]]:
    sonuc: list[dict[str, object]] = []
    for s in satirlar:
        yer = f"normalize {kaynak.slug} units.jsonl: satir {s.no}"
        if set(s.veri) != NORMALIZE_ALANLARI:
            raise GirdiHatasi(f"{yer}: alan kumesi normalize cikisi degil")
        if s.metin("source_id") not in kaynak.birim_kaynaklari:
            raise GirdiHatasi(f"{yer}: source_id {kaynak.slug} degil")
        n = birim_numarasi(kaynak, s.metin("anchor"))
        if n is None:
            raise GirdiHatasi(f"{yer}: capa bu kaynagin capa ailesine ait degil")
        metin = s.metin("text")
        ham = s.nesne("attrs")
        provenance = dict(s.nesne("provenance"))
        if not kaynak.kutub_turkce:
            provenance["cikarim"] = {
                "bitis": ham.get("bitis"),
                "uyarilar": ham.get("uyarilar"),
                "isaretler": ham.get("isaretler"),
                "yetim_dipnot": ham.get("yetim_dipnot"),
            }
        cikti = dict(s.veri)
        cikti.update(
            attrs=son_attrs(kaynak, metin, ham),
            provenance=provenance,
            kind=kayitlar.KIND_AR if kaynak.ceviri is None else kayitlar.KIND_TR,
            role=kayitlar.ROL,
            ord=n,
            ayah_lo=None,
            ayah_hi=None,
            content_hash=content_hash(metin),
            metin_durumu=kayitlar.METIN_DURUMU,
            data_version=f"{kaynak.slug}@{surum}",
        )
        sonuc.append(cikti)
    return sonuc


def run_anchor(ctx: RunContext, slug: str, *, kilit_olustur: bool = False) -> AnchorSonucu:
    kaynak = kaynak_denetle(slug)
    kayit = ctx.require_sources(slug)[slug]
    if kayit.surum is None:
        raise GirdiHatasi(f"kaynak {slug}: surum cozulemedi (TOML surum alani yok)")
    normalize = son_calisma(ctx, slug, NORMALIZE_ADIMI, ipucu=f"once: normalize --source {slug}")
    saglam_olmali(ctx, normalize)
    girdiler = [girdi_olarak(normalize)]
    tanik_calismasi: Calisma | None = None
    if kaynak.tanik is not None:
        ctx.require_sources(kaynak.tanik)
        tanik_calismasi = son_calisma(
            ctx,
            kaynak.tanik,
            INGEST_ADIMI,
            ipucu=f"once: ingest hadis --source {kaynak.tanik}",
        )
        saglam_olmali(ctx, tanik_calismasi)
        girdiler.append(girdi_olarak(tanik_calismasi, TANIK_ADI))
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(slug), ctx.adim)
    onceki_manifest = onceki[2] if onceki else None
    if girdileri_ayni(onceki_manifest, girdiler) and lineage.atlanabilir(
        onceki=onceki_manifest,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.sayi("atlandi", 1)
        return AnchorSonucu(
            run_id=ctx.run_id,
            atlandi=True,
            birim_sayisi=0,
            klasor=None,
            onceki_run_id=onceki[0] if onceki else None,
        )

    normal = units_oku(normalize, f"normalize {slug} units.jsonl")
    satirlar = anchor_satirlari(kaynak, normal, kayit.surum)
    _kilit_denetle(ctx, slug, kilit_girdisi(kaynak, satirlar), kilit_olustur)
    ciktilar = [units_yaz(ctx, slug, satirlar)]
    birim = ciktilar[0].satir or 0
    ayrinti: dict[str, object] = {
        "kaynak": slug,
        "data_version": f"{slug}@{kayit.surum}",
        "birim": birim,
        "zayif": sum(1 for s in satirlar if "eslesme" in _nesne(s["attrs"])),
    }
    if kaynak.numarali:
        ciftler = [(s.metin("anchor"), s.nesne("attrs")) for s in normal]
        if tanik_calismasi is not None:
            tanik = dosya_oku(tanik_calismasi, TANIK_ADI, f"tanik {tanik_calismasi.source_id}")
            numaralar, ozet = numara_satirlari(kaynak, normal, tanik)
            ayrinti["numara"] = ozet
        elif kaynak.kutub_turkce:
            numaralar = turkce_numara_satirlari(kaynak, ciftler)
        else:
            numaralar = kutub_numara_satirlari(kaynak, ciftler)
        if kaynak.konumlu:
            ciktilar.append(satirlari_yaz(ctx, slug, KONUM_ADI, konum_satirlari(normal)))
        ciktilar.append(
            dosya_yaz(ctx, slug, NUMARA_ADI, numaralar, anahtar=("system", "number", "anchor"))
        )
        ctx.sayi("numara_satiri", len(numaralar))
    ctx.sayi("birim", birim)
    ctx.sayi("zayif", int(str(ayrinti["zayif"])))
    if ctx.dry_run:
        return AnchorSonucu(run_id=ctx.run_id, atlandi=False, birim_sayisi=birim, klasor=None)
    klasor = ctx.staged_dizin(slug)
    ctx.manifest_yaz(
        klasor, girdiler=girdiler, ciktilar=ciktilar, parmak=parmak, ayrintilar=ayrinti
    )
    ctx.gunluk.yaz("INFO", "anchor_bitti", source_id=slug, sayilar={"birim": birim})
    return AnchorSonucu(run_id=ctx.run_id, atlandi=False, birim_sayisi=birim, klasor=klasor)


def _nesne(deger: object) -> Mapping[str, object]:
    return deger if isinstance(deger, dict) else {}


# --- komutlar -------------------------------------------------------------------------------


def komut_normalize(
    *, source: str, dry_run: bool, force: bool, config: Path | None, kok: Path | None
) -> int:
    def govde(ctx: RunContext) -> int:
        sonuc = run_normalize(ctx, source)
        if sonuc.atlandi:
            ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
        elif ctx.dry_run:
            ozet = f"{sonuc.birim_sayisi} birim (dry-run, hicbir sey yazilmadi)"
        else:
            ozet = f"{sonuc.birim_sayisi} birim, run {sonuc.run_id}"
        sys.stdout.write(f"normalize {source}: {ozet}\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=f"normalize --source {source}",
        adim=NORMALIZE_ADIMI,
        kaynaklar=[source],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"source": source},
    )


def komut_anchor(
    *,
    source: str,
    dry_run: bool,
    force: bool,
    config: Path | None,
    kok: Path | None,
    kilit_olustur: bool = False,
) -> int:
    def govde(ctx: RunContext) -> int:
        sonuc = run_anchor(ctx, source, kilit_olustur=kilit_olustur)
        if sonuc.atlandi:
            ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
        elif ctx.dry_run:
            ozet = f"{sonuc.birim_sayisi} birim (dry-run, hicbir sey yazilmadi)"
        else:
            ozet = f"{sonuc.birim_sayisi} birim, run {sonuc.run_id}"
        sys.stdout.write(f"anchor {source}: {ozet}\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=f"anchor --source {source}",
        adim=ANCHOR_ADIMI,
        kaynaklar=[source],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"source": source},
    )
