"""Mushaf A satir duzeni alimi (A26.2, K-59): 604 sayfa JSON'u -> `data/raw` -> `data/staged`.

`mutalaa ingest mushaf-a`:

1. `data/gelen/medine-604-duzen/<YYYY-AA-GG>/mushaf/QPC1/page-NNN.json` dosyalari
   `medine_duzen.lock.json` ile karsilastirilir: 604 dosyanin ozet listesinin SHA-256'si ve kaynak
   kaydindaki commit tutmali (cikis 2). Dosyalar yalniz VERI olarak okunur.
2. Ham kopya `data/raw/medine-604-duzen/<tarih>/` (604 dosya ve `fetch.json`); ayni baytlar zaten
   varsa yeni kopya acilmaz.
3. Staged cikti `lines.jsonl`: `page`, `line`, `kind`, `sure` (yalniz baslik ve besmele), `words`
   (kelime capalari) ve `start_mark_ayah`. Baskidan ayrilan iki satir siniri burada duzeltilmistir
   (`duzen.baskiya_uydur`). Kaynagin `word`, `text` ve `qpcV1` alanlari alinmaz.
"""

import json
import shutil
import sys
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis, lineage
from mutalaa_pipeline.export.ortak import GirdiHatasi, kati_json
from mutalaa_pipeline.ingest.tanzil import (
    FETCH_ADI,
    GELEN_KLASORU,
    INGEST_ADIMI,
    TARIH_DESENI,
    _klasoru_tasi,
    _yaz_esitle,
    tarih_gecerli,
)
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.logs import json_baytlari
from mutalaa_pipeline.mushaf_a.duzen import DuzenHatasi, Satir, duzeni_oku
from mutalaa_pipeline.runctx import RunContext
from mutalaa_pipeline.staged import dosya_yaz

KAYNAK: Final = "medine-604-duzen"
ALT_YOL: Final = ("mushaf", "QPC1")
SATIRLAR_ADI: Final = "lines.jsonl"
SATIR_ANAHTARI: Final = ("page", "line")
KILIT_YOLU: Final = Path(__file__).with_name("medine_duzen.lock.json")
EN_BUYUK_SAYFA_BAYT: Final = 1 << 20


@dataclass(frozen=True)
class DuzenKilidi:
    url: str
    commit: str
    alinma_tarihi: str
    dosya: int
    ozet: str  # "<sha256>  <ad>\\n" satirlarinin (ad sirasinda) SHA-256'si


@lru_cache(maxsize=1)
def kilidi_yukle(yol: Path = KILIT_YOLU) -> DuzenKilidi:
    veri = kati_json(yol.read_text(encoding="utf-8"))
    try:
        return DuzenKilidi(**veri)  # type: ignore[arg-type]
    except TypeError:
        raise GirdiHatasi(f"{yol.name}: alan kumesi beklenen degil") from None


def sayfa_dosyalari(klasor: Path, kilit: DuzenKilidi) -> dict[str, bytes]:
    """604 sayfa dosyasi; ozetleri kilitle tutmuyorsa `GirdiHatasi`."""
    dosyalar: dict[str, bytes] = {}
    for no in range(1, kilit.dosya + 1):
        ad = f"page-{no:03d}.json"
        yol = klasor / ad
        try:
            if yol.stat().st_size > EN_BUYUK_SAYFA_BAYT:
                raise GirdiHatasi(f"{KAYNAK}: {ad} cok buyuk")
            dosyalar[ad] = yol.read_bytes()
        except OSError:
            raise GirdiHatasi(f"{KAYNAK}: {ad} yok ya da okunamadi") from None
    ozet = lineage.sha256_bayt(
        "".join(f"{lineage.sha256_bayt(v)}  {ad}\n" for ad, v in dosyalar.items()).encode("utf-8")
    )
    if ozet != kilit.ozet:
        raise GirdiHatasi(
            f"{KAYNAK}: sayfa dosyalari kilitle tutmuyor (beklenen"
            f" {lineage.kisa_ozet(kilit.ozet)}, bulunan {lineage.kisa_ozet(ozet)})."
            " Yeni duzen kilit guncellenerek (/karar) alinir."
        )
    return dosyalar


def _gelen_tarihi(kok: Path, istenen: str | None) -> str:
    if istenen is not None:
        if not tarih_gecerli(istenen):
            raise GirdiHatasi("--gelen-tarih YYYY-AA-GG biciminde gecerli bir tarih olmali")
        return istenen
    tarihler = (
        sorted(p.name for p in kok.iterdir() if p.is_dir() and tarih_gecerli(p.name))
        if kok.is_dir()
        else []
    )
    if not tarihler:
        raise GirdiHatasi(f"{GELEN_KLASORU}/{KAYNAK} altinda tarih klasoru yok")
    return tarihler[-1]


def _ayni_ham(klasor: Path, dosyalar: dict[str, bytes]) -> bool:
    return all(
        (klasor / ad).is_file() and (klasor / ad).read_bytes() == veri
        for ad, veri in dosyalar.items()
    )


def _ham_klasor(
    ctx: RunContext, tarih: str, dosyalar: dict[str, bytes], kilit: DuzenKilidi, gelen: Path
) -> Path:
    """Ham kopyanin klasoru; yoksa `data/raw` altina yazar (`--dry-run`da yazmaz)."""
    kok = ctx.raw_dizin(KAYNAK)
    mevcut = sorted(p for p in kok.iterdir() if p.is_dir()) if kok.is_dir() else []
    for klasor in mevcut:
        if TARIH_DESENI.fullmatch(klasor.name) and _ayni_ham(klasor, dosyalar):
            return klasor
    hedef = kok / tarih
    if hedef.exists():
        raise GirdiHatasi(
            f"raw/{KAYNAK}/{tarih} zaten var ve baska dosyalar tasiyor (data/raw degismez);"
            " yeni bir gelen tarih klasoru kullanin"
        )
    if ctx.dry_run:
        return gelen
    kayit = {
        "kaynak": KAYNAK,
        "url": kilit.url,
        "surum": kilit.commit,
        "alinma_tarihi": tarih,
        "dosya": kilit.dosya,
        "ozet": kilit.ozet,
        "gelen_yol": "/".join((GELEN_KLASORU, KAYNAK, tarih, *ALT_YOL)),
    }
    gecici = kok / f".{tarih}.gecici-{ctx.run_id}"
    try:
        gecici.mkdir(parents=True)
        for ad, veri in dosyalar.items():
            (gecici / ad).write_bytes(veri)
        _yaz_esitle(gecici / FETCH_ADI, json_baytlari(kayit))
        _klasoru_tasi(gecici, hedef)
    except OSError:
        raise GirdiHatasi(f"raw/{KAYNAK}/{tarih} yazilamadi") from None
    finally:
        if gecici.exists():
            shutil.rmtree(gecici, ignore_errors=True)
    return hedef


def satir_nesnesi(s: Satir) -> dict[str, object]:
    return {
        "page": s.page,
        "line": s.line,
        "kind": s.kind,
        "sure": s.sure,
        "words": list(s.kelimeler),
        "start_mark_ayah": s.start_mark_ayah,
    }


def satirlari_uret(klasor: Path) -> list[Satir]:
    """Ham sayfa dosyalarindan satirlar; bicim hatasi `GirdiHatasi`."""
    try:
        return duzeni_oku(klasor)
    except (DuzenHatasi, KeyError, TypeError, json.JSONDecodeError, UnicodeDecodeError) as hata:
        neden = str(hata) if isinstance(hata, DuzenHatasi) else type(hata).__name__
        raise GirdiHatasi(f"{KAYNAK}: {neden}") from None


@dataclass(frozen=True)
class AlimSonucu:
    run_id: str
    atlandi: bool
    satir: int
    onceki_run_id: str | None = None


def run_ingest(
    ctx: RunContext, gelen_tarih: str | None = None, kilit: DuzenKilidi | None = None
) -> AlimSonucu:
    """Kaynak kaydi, kilit, ham kopya, parmak izi, satirlar, manifest (en son)."""
    kayit = ctx.require_sources(KAYNAK)[KAYNAK]
    kilit = kilit if kilit is not None else kilidi_yukle()
    if kayit.surum != kilit.commit:
        raise GirdiHatasi(f"kaynak {KAYNAK}: surum kilitteki commit degil")
    gelen_kok = ctx.veri_kok / GELEN_KLASORU / KAYNAK
    tarih = _gelen_tarihi(gelen_kok, gelen_tarih)
    gelen = gelen_kok.joinpath(tarih, *ALT_YOL)
    dosyalar = sayfa_dosyalari(gelen, kilit)
    ham = _ham_klasor(ctx, tarih, dosyalar, kilit, gelen)
    girdiler = [
        lineage.Girdi(yol=lineage.goreli_yol(ctx.veri_kok, ham / ad), sha256=lineage.sha256_bayt(v))
        for ad, v in dosyalar.items()
    ]
    parmak = ctx.parmak_izi(girdiler)
    onceki = lineage.son_basarili(ctx.staged_kaynak_dizini(KAYNAK), ctx.adim)
    if lineage.atlanabilir(
        onceki=onceki[2] if onceki else None,
        parmak=parmak,
        git_kirli=ctx.git().kirli,
        force=ctx.force,
        veri_kok=ctx.veri_kok,
    ):
        ctx.sayi("atlandi", 1)
        return AlimSonucu(ctx.run_id, True, 0, onceki[0] if onceki else None)
    satirlar = satirlari_uret(ham)
    cikti = dosya_yaz(
        ctx, KAYNAK, SATIRLAR_ADI, [satir_nesnesi(s) for s in satirlar], SATIR_ANAHTARI
    )
    ctx.sayi("satir", len(satirlar))
    if not ctx.dry_run:
        ctx.manifest_yaz(
            ctx.staged_dizin(KAYNAK),
            girdiler=girdiler,
            ciktilar=[cikti],
            parmak=parmak,
            ayrintilar={"surum": kilit.commit, "gelen_tarih": tarih, "ozet": kilit.ozet},
        )
    ctx.gunluk.yaz("INFO", "mushaf_a_ingest_bitti", source_id=KAYNAK)
    return AlimSonucu(ctx.run_id, False, len(satirlar))


def komut_ingest_mushaf_a(
    *, gelen_tarih: str | None, dry_run: bool, force: bool, config: Path | None, kok: Path | None
) -> int:
    """`ingest mushaf-a` komutu; cikis kodunu dondurur."""

    def govde(ctx: RunContext) -> int:
        sonuc = run_ingest(ctx, gelen_tarih)
        if sonuc.atlandi:
            ozet = f"atlandi (parmak izi onceki calistirmayla ayni, run {sonuc.onceki_run_id})"
        elif ctx.dry_run:
            ozet = f"{sonuc.satir} satir (dry-run, hicbir sey yazilmadi)"
        else:
            ozet = f"{sonuc.satir} satir, run {sonuc.run_id}"
        sys.stdout.write(f"ingest {KAYNAK}: {ozet}\n")
        return cikis.BASARILI

    return komutu_yurut(
        komut="ingest mushaf-a",
        adim=INGEST_ADIMI,
        kaynaklar=[KAYNAK],
        config=config,
        kok=kok,
        govde=govde,
        force=force,
        dry_run=dry_run,
        parametreler={"source": KAYNAK},
    )
