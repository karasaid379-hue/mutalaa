"""Mushaf A capa adimi (A26.2, K-59): satir basina `page_map` satiri ve satirin dogal genisligi.

`mutalaa anchor --source medine-604-duzen` iki ust calismayi zincirler: `ingest mushaf-a`
(`lines.jsonl`) ve `anchor --source tanzil-uthmani` (`units.jsonl`, `words.jsonl`; metin ve kelime
sirasi). Yazi tipi `data/gelen/digitalkhatt-old-madina-font/` altindadir; SHA-256'si `sekil.py`
icinde sabittir. Duzenin durma kosullari (`duzen.duzeni_denetle`) tutmazsa cikis 1, dosya yazilmaz.

Cikti `page_lines.jsonl`: `page`, `line`, `line_type`, `centered`, `start_anchor`, `end_anchor`,
`start_mark_ayah`, `width_milli`, `source_id`, `data_version`. Ayet satirinda iki capa ilk ve son
kelimedir (ikisi dahil). Baslik ve besmele satirinda ikisi de surenin ilk ayetidir; genislik bostur.
`centered` `mushaf_a/veri/ortali.json` kararlarindan gelir. Dosya metin tasimaz.
"""

import sys
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.medine_duzen import KAYNAK, SATIRLAR_ADI
from mutalaa_pipeline.ingest.tanzil import GELEN_KLASORU, tarih_gecerli
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.lineage import KELIMELER_ADI, UNITS_ADI
from mutalaa_pipeline.mushaf_a.duzen import DuzenHatasi, Satir, Tur, duzeni_denetle, satir_ogeleri
from mutalaa_pipeline.mushaf_a.metin import Metin, MetinHatasi, metni_kur
from mutalaa_pipeline.mushaf_a.olcu import olc
from mutalaa_pipeline.mushaf_a.sekil import FONT_ADI, FontHatasi, Sekillendirici, fontu_oku
from mutalaa_pipeline.mushaf_a.yollar import ORTALI, ortalananlar
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.staged import Satir as StagedSatir
from mutalaa_pipeline.staged import dosya_yaz
from mutalaa_pipeline.zincir import (
    ANCHOR_ADIMI,
    INGEST_ADIMI,
    Calisma,
    dosya_oku,
    girdi_olarak,
    girdileri_ayni,
    kelimeler_oku,
    saglam_olmali,
    son_calisma,
    units_oku,
)

KELIME_KAYNAGI: Final = "tanzil-uthmani"
FONT_KAYNAGI: Final = "digitalkhatt-old-madina-font"
CIKTI_ADI: Final = "page_lines.jsonl"
CIKTI_ANAHTARI: Final = ("page", "line")
_TURLER: Final[dict[str, Tur]] = {"ayet": "ayet", "sure_adi": "sure_adi", "besmele": "besmele"}


def satirlari_coz(satirlar: Sequence[StagedSatir]) -> list[Satir]:
    """`lines.jsonl` satirlari."""
    sonuc = []
    for s in satirlar:
        tur = _TURLER.get(s.metin("kind"))
        kelimeler = s.veri.get("words")
        if tur is None or not isinstance(kelimeler, list):
            raise GirdiHatasi(f"{s.etiket}: satir {s.no}: kind ya da words gecersiz")
        sonuc.append(
            Satir(
                page=s.sayi("page"),
                line=s.sayi("line"),
                kind=tur,
                sure=s.sayi("sure") if s.veri.get("sure") is not None else None,
                kelimeler=tuple(str(k) for k in kelimeler),
                start_mark_ayah=(
                    s.metin("start_mark_ayah")
                    if s.veri.get("start_mark_ayah") is not None
                    else None
                ),
            )
        )
    return sonuc


def metin_calismasindan(calisma: Calisma) -> Metin:
    """`tanzil-uthmani` anchor calismasinin ayetleri ve kelimeleri (metin degistirilmez)."""
    ayetler = {s.metin("anchor"): s.metin("text") for s in units_oku(calisma, "anchor units.jsonl")}
    kelimeler = [
        (
            k.sayi("ayah_index"),
            k.sayi("word"),
            k.metin("anchor"),
            k.sayi("char_start"),
            k.sayi("char_end"),
        )
        for k in kelimeler_oku(calisma, "anchor words.jsonl")
    ]
    kelimeler.sort()
    try:
        return metni_kur(ayetler, [(sira, capa, bas, son) for sira, _, capa, bas, son in kelimeler])
    except (MetinHatasi, KeyError) as hata:
        raise GirdiHatasi(f"{KELIME_KAYNAGI}: {type(hata).__name__}: metin kurulamadi") from None


def yazi_tipi(veri_kok: Path) -> tuple[Path, bytes]:
    """En yeni gelen klasorundeki yazi tipi; ozeti `sekil.FONT_SHA256` degilse `GirdiHatasi`."""
    kok = veri_kok / GELEN_KLASORU / FONT_KAYNAGI
    tarihler = (
        sorted(p.name for p in kok.iterdir() if tarih_gecerli(p.name)) if kok.is_dir() else []
    )
    if not tarihler:
        raise GirdiHatasi(f"{GELEN_KLASORU}/{FONT_KAYNAGI} altinda tarih klasoru yok")
    klasor = kok / tarihler[-1]
    try:
        return klasor / FONT_ADI, fontu_oku(klasor)
    except FontHatasi as hata:
        raise GirdiHatasi(f"{FONT_KAYNAGI}: {hata}") from None


def page_map_satirlari(
    satirlar: Sequence[Satir],
    metin: Metin,
    sek: Sekillendirici,
    ortali: set[tuple[int, int]],
    surum: str,
) -> list[dict[str, object]]:
    """Denetlenmis duzenden `page_map` satirlari; durma kosulu tutmazsa `QaKaldi`."""
    try:
        duzeni_denetle(list(satirlar), metin)
    except DuzenHatasi as hata:
        raise QaKaldi(f"satir duzeni: {hata}") from None
    if bilinmeyen := ortali - {(s.page, s.line) for s in satirlar if s.kind == "ayet"}:
        sayfa, satir = min(bilinmeyen)
        raise QaKaldi(f"ortalanan satir listesinde ayet satiri olmayan yer: {sayfa}/{satir}")
    genislik = {
        (s.page, s.line): olc(s, ogeler, metin, sek).width_milli
        for s, ogeler in satir_ogeleri(satirlar, metin)
    }
    return [
        {
            "page": s.page,
            "line": s.line,
            "line_type": s.kind,
            "centered": s.kind != "ayet" or (s.page, s.line) in ortali,
            "start_anchor": s.kelimeler[0] if s.kelimeler else f"q:{s.sure}:1",
            "end_anchor": s.kelimeler[-1] if s.kelimeler else f"q:{s.sure}:1",
            "start_mark_ayah": s.start_mark_ayah,
            "width_milli": genislik.get((s.page, s.line)),
            "source_id": KAYNAK,
            "data_version": f"{KAYNAK}@{surum}",
        }
        for s in satirlar
    ]


@dataclass(frozen=True)
class AnchorSonucu:
    run_id: str
    atlandi: bool
    satir: int
    onceki_run_id: str | None = None


def run_anchor(ctx: RunContext, ortali_yolu: Path = ORTALI) -> AnchorSonucu:
    """Kaynak kayitlari, iki ust calisma, yazi tipi, parmak izi, satirlar, manifest (en son)."""
    kayit = ctx.require_sources((KAYNAK, FONT_KAYNAGI))[KAYNAK]
    if kayit.surum is None:
        raise GirdiHatasi(f"kaynak {KAYNAK}: surum cozulemedi (TOML surum alani yok)")
    ingest = son_calisma(ctx, KAYNAK, INGEST_ADIMI, ipucu="once: ingest mushaf-a")
    kelime = son_calisma(
        ctx, KELIME_KAYNAGI, ANCHOR_ADIMI, ipucu="once: anchor --source tanzil-uthmani"
    )
    saglam_olmali(ctx, ingest)
    saglam_olmali(ctx, kelime)
    font_yolu, font = yazi_tipi(ctx.veri_kok)
    girdiler = [
        girdi_olarak(ingest, SATIRLAR_ADI),
        girdi_olarak(kelime, UNITS_ADI),
        girdi_olarak(kelime, KELIMELER_ADI),
        lineage.Girdi(lineage.goreli_yol(ctx.veri_kok, font_yolu), lineage.sha256_bayt(font)),
    ]
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(KAYNAK), ctx.adim)
    if girdileri_ayni(onceki[2] if onceki else None, girdiler) and lineage.atlanabilir(
        onceki=onceki[2] if onceki else None,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.sayi("atlandi", 1)
        return AnchorSonucu(ctx.run_id, True, 0, onceki[0] if onceki else None)
    satirlar = page_map_satirlari(
        satirlari_coz(dosya_oku(ingest, SATIRLAR_ADI, SATIRLAR_ADI)),
        metin_calismasindan(kelime),
        Sekillendirici(font),
        ortalananlar(ortali_yolu),
        kayit.surum,
    )
    cikti = dosya_yaz(ctx, KAYNAK, CIKTI_ADI, satirlar, CIKTI_ANAHTARI)
    ctx.sayi("satir", len(satirlar))
    if not ctx.dry_run:
        ctx.manifest_yaz(
            ctx.staged_dizin(KAYNAK),
            girdiler=girdiler,
            ciktilar=[cikti],
            parmak=parmak,
            ayrintilar={
                "data_version": f"{KAYNAK}@{kayit.surum}",
                "ingest_run": ingest.run_id,
                "kelime_run": kelime.run_id,
                "satir": len(satirlar),
            },
        )
    ctx.gunluk.yaz("INFO", "mushaf_a_anchor_bitti", source_id=KAYNAK)
    return AnchorSonucu(ctx.run_id, False, len(satirlar))


def komut_anchor_mushaf_a(
    *, dry_run: bool, force: bool, config: Path | None, kok: Path | None
) -> int:
    """`anchor --source medine-604-duzen` komutu; cikis kodunu dondurur."""

    def govde(ctx: RunContext) -> int:
        sonuc = run_anchor(ctx)
        if sonuc.atlandi:
            ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
        elif ctx.dry_run:
            ozet = f"{sonuc.satir} satir (dry-run, hicbir sey yazilmadi)"
        else:
            ozet = f"{sonuc.satir} satir, run {sonuc.run_id}"
        sys.stdout.write(f"anchor {KAYNAK}: {ozet}\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut=f"anchor --source {KAYNAK}",
        adim=ANCHOR_ADIMI,
        kaynaklar=[KAYNAK],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"source": KAYNAK},
    )
