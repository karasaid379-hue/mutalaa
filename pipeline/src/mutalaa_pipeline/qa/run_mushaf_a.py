"""`mutalaa qa run --source medine-604-duzen`: Mushaf A satir duzeninin uc kapisi (A26.2, K-59).

* G-KAY: duzen ve yazi tipi kaynak kaydi gecerli; kaydin surumu, kilitteki commit ve
  `shared/data/mushaf-a-duzen.json` (Yayinlayici ve uygulama bunu okur) ayni commit'i, yazi tipi
  ozetini ve olcum profilini tasir.
* G-BUT: `data/raw` dosyalari kilitle tutar; `lines.jsonl` ve `page_lines.jsonl` girdilerinden
  yeniden uretilince ayni satirlari verir.
* G-CAP: YALNIZ `page_lines.jsonl` satirlarindan, `quran_word` sirasina karsi: araliklar kelimelere
  acilir ve A26.2'nin durma kosullari (`duzen.duzeni_denetle`) yeniden kosulur; satir, kelime ve
  isaret sayilari paylasilan dosyadakilerle aynidir.

G-NOR yoktur: satirlar metin tasimaz. Rapor alanlari `run_ust_veri` ile aynidir (`units_sha256` =
`page_lines.jsonl` ozeti). Cikis kodlari: 0 uc kapi gecti, 1 bir kapi kaldi, 2 girdi ya da zincir.
"""

import json
import sys
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Final

from mutalaa_pipeline import cikis
from mutalaa_pipeline.adimlar.anchor_mushaf_a import (
    CIKTI_ADI,
    FONT_KAYNAGI,
    KELIME_KAYNAGI,
    metin_calismasindan,
    page_map_satirlari,
    yazi_tipi,
)
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.medine_duzen import (
    KAYNAK,
    SATIRLAR_ADI,
    DuzenKilidi,
    kilidi_yukle,
    satir_nesnesi,
    satirlari_uret,
    sayfa_dosyalari,
)
from mutalaa_pipeline.komut_ortak import komutu_yurut
from mutalaa_pipeline.mushaf_a.duzen import (
    DuzenHatasi,
    Satir,
    duzeni_denetle,
    satir_ogeleri,
)
from mutalaa_pipeline.mushaf_a.metin import Metin
from mutalaa_pipeline.mushaf_a.sekil import FONT_SHA256, PROFIL, Sekillendirici
from mutalaa_pipeline.mushaf_a.yollar import ORTALI, ortalananlar
from mutalaa_pipeline.qa import GECTI, KALDI, QA_KOMUTU, YAPI_KAPILARI
from mutalaa_pipeline.qa.checks.tanzil import KapiSonucu
from mutalaa_pipeline.qa.run_ust_veri import EN_COK_BULGU, QA_ADIMI, kapilari_sec
from mutalaa_pipeline.runctx import QaKaldi, RunContext
from mutalaa_pipeline.sources.kayit import Kaynak
from mutalaa_pipeline.zincir import (
    ANCHOR_ADIMI,
    INGEST_ADIMI,
    Calisma,
    calisma_bul,
    dosya_oku,
    ham_dosyalari,
    saglam_olmali,
    son_calisma,
    ust_calismalar,
)

PAYLASILAN: Final = "shared/data/mushaf-a-duzen.json"


@dataclass(frozen=True)
class MushafAGirdisi:
    kayit: Kaynak
    kilit: DuzenKilidi
    paylasilan: Mapping[str, object]
    ham_klasor: Path
    duzen_satirlari: Sequence[Mapping[str, object]]  # lines.jsonl
    satirlar: Sequence[Mapping[str, object]]  # page_lines.jsonl
    metin: Metin
    font: bytes
    ortali_yolu: Path = ORTALI


def paylasilan_oku(kok: Path) -> dict[str, object]:
    try:
        veri = json.loads((kok / PAYLASILAN).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        raise GirdiHatasi(f"{PAYLASILAN} okunamadi") from None
    if not isinstance(veri, dict):
        raise GirdiHatasi(f"{PAYLASILAN}: nesne degil")
    return veri


def g_kay(g: MushafAGirdisi) -> KapiSonucu:
    beklenen: dict[str, object] = {
        "source": KAYNAK,
        "source_commit": g.kilit.commit,
        "font_sha256": FONT_SHA256,
        "font_wght": PROFIL["wght"],
        "harfbuzz": PROFIL["harfbuzz"],
        "direction": PROFIL["yon"],
        "script": PROFIL["script"],
        "language": PROFIL["dil"],
        "features": PROFIL["ozellikler"],
        "word_separator": PROFIL["ayirici"],
        "text_rule": "verbatim",
    }
    bulgular = [
        f"{PAYLASILAN}: {alan} hattaki degerle ayni degil"
        for alan, deger in beklenen.items()
        if g.paylasilan.get(alan) != deger
    ]
    if g.kayit.surum != g.kilit.commit:
        bulgular.append("kaynak kaydinin surumu kilitteki commit degil")
    return KapiSonucu("G-KAY", tuple(bulgular), {"alan": len(beklenen)})


def _ilk_fark(ad: str, a: Sequence[object], b: Sequence[object]) -> list[str]:
    if len(a) != len(b):
        return [f"{ad}: {len(a)} satir, yeniden uretilen {len(b)}"]
    farkli = [i for i, (x, y) in enumerate(zip(a, b, strict=True), start=1) if x != y]
    if not farkli:
        return []
    return [f"{ad}: {len(farkli)} satir yeniden uretilenden farkli (ilk {farkli[0]})"]


def g_but(g: MushafAGirdisi) -> KapiSonucu:
    bulgular: list[str] = []
    try:
        sayfa_dosyalari(g.ham_klasor, g.kilit)
    except GirdiHatasi as hata:
        bulgular.append(f"ham dosyalar: {hata}")
        return KapiSonucu("G-BUT", tuple(bulgular), {"satir": len(g.satirlar)})
    duzen = satirlari_uret(g.ham_klasor)
    bulgular += _ilk_fark(SATIRLAR_ADI, g.duzen_satirlari, [satir_nesnesi(s) for s in duzen])
    try:
        yeniden = page_map_satirlari(
            duzen,
            g.metin,
            Sekillendirici(g.font),
            ortalananlar(g.ortali_yolu),
            str(g.kayit.surum),
        )
    except QaKaldi as hata:
        bulgular.append(str(hata))
    else:
        bulgular += _ilk_fark(CIKTI_ADI, g.satirlar, yeniden)
    return KapiSonucu("G-BUT", tuple(bulgular), {"satir": len(g.satirlar)})


def satirlardan_duzen(satirlar: Sequence[Mapping[str, object]], metin: Metin) -> list[Satir]:
    """`page_map` satirlarindan duzen: kelime araligi okuma sirasina gore acilir."""
    sirali = list(metin.kelimeler)
    sira = {capa: i for i, capa in enumerate(sirali)}
    sonuc: list[Satir] = []
    for s in satirlar:
        sayfa, satir, tur = int(str(s["page"])), int(str(s["line"])), s["line_type"]
        bas, son = str(s["start_anchor"]), str(s["end_anchor"])
        yer = f"sayfa {sayfa} satir {satir}"
        if tur == "ayet":
            i, j = sira.get(bas), sira.get(son)
            if i is None or j is None or j < i:
                raise DuzenHatasi(f"{yer}: kelime araligi gecersiz ({bas}, {son})")
            isaret = s["start_mark_ayah"]
            kelimeler = tuple(sirali[i : j + 1])
            sonuc.append(
                Satir(
                    sayfa, satir, "ayet", None, kelimeler, None if isaret is None else str(isaret)
                )
            )
            continue
        parca = bas.split(":")
        if tur not in ("sure_adi", "besmele") or bas != son or len(parca) != 3 or parca[2] != "1":
            raise DuzenHatasi(f"{yer}: baslik ya da besmele surenin ilk ayetini gostermiyor")
        if s["start_mark_ayah"] is not None or s["width_milli"] is not None:
            raise DuzenHatasi(f"{yer}: baslik ya da besmele satiri isaret ya da genislik tasiyor")
        sonuc.append(
            Satir(sayfa, satir, "besmele" if tur == "besmele" else "sure_adi", int(parca[1]))
        )
    return sonuc


def g_cap(g: MushafAGirdisi) -> KapiSonucu:
    sayilar = {"satir": len(g.satirlar)}
    try:
        duzen = satirlardan_duzen(g.satirlar, g.metin)
        duzeni_denetle(duzen, g.metin)
    except DuzenHatasi as hata:
        return KapiSonucu("G-CAP", (str(hata),), sayilar)
    isaretler = [o.capa for _, og in satir_ogeleri(duzen, g.metin) for o in og if o.tur == "isaret"]
    sayilar = {
        "pages": len({s.page for s in duzen}),
        "lines": len(duzen),
        "ayah_lines": sum(s.kind == "ayet" for s in duzen),
        "surah_headers": sum(s.kind == "sure_adi" for s in duzen),
        "basmala_lines": sum(s.kind == "besmele" for s in duzen),
        "words": sum(len(s.kelimeler) for s in duzen),
        "ayah_marks": len(isaretler),
        "marks_at_line_start": sum(s.start_mark_ayah is not None for s in duzen),
    }
    bulgular = []
    if sorted(isaretler) != sorted(g.metin.son_kelime):
        bulgular.append("ayet sonu isaretleri her ayette tam bir kez degil")
    beklenen = g.paylasilan.get("counts")
    for ad, deger in sayilar.items():
        istenen = beklenen.get(ad) if isinstance(beklenen, dict) else None
        if istenen != deger:
            bulgular.append(f"{ad}: {deger}, beklenen {istenen}")
    return KapiSonucu("G-CAP", tuple(bulgular), sayilar)


KAPI_ISLEVLERI: Final[dict[str, Callable[[MushafAGirdisi], KapiSonucu]]] = {
    "G-KAY": g_kay,
    "G-BUT": g_but,
    "G-CAP": g_cap,
}


def yukle(
    ctx: RunContext, kayitlar: Mapping[str, Kaynak], *, run: str | None
) -> tuple[MushafAGirdisi, Calisma, Calisma, Calisma]:
    """Zinciri ve dosyalari yukler: `(girdi, anchor, ingest, kelime)`; bozuk zincir cikis 2."""
    anchor = (
        calisma_bul(ctx, KAYNAK, run, ANCHOR_ADIMI)
        if run is not None
        else son_calisma(ctx, KAYNAK, ANCHOR_ADIMI, ipucu=f"once: anchor --source {KAYNAK}")
    )
    ctx.rapor_ek["anchor_run_id"] = anchor.run_id
    if (ozet := anchor.cikti_ozeti(CIKTI_ADI)) is not None:
        ctx.rapor_ek["units_sha256"] = ozet
    saglam_olmali(ctx, anchor)
    ustler = {(u.adim, u.source_id): u for u in ust_calismalar(ctx, anchor)}
    beklenen = {(INGEST_ADIMI, KAYNAK), (ANCHOR_ADIMI, KELIME_KAYNAGI)}
    if set(ustler) != beklenen:
        raise GirdiHatasi(
            f"zincir bozuk: anchor {KAYNAK} calistirmasi ingest mushaf-a ve anchor"
            f" {KELIME_KAYNAGI} calistirmalarina bagli olmali"
        )
    for ust in ustler.values():
        saglam_olmali(ctx, ust)
    ingest, kelime = ustler[(INGEST_ADIMI, KAYNAK)], ustler[(ANCHOR_ADIMI, KELIME_KAYNAGI)]
    yollar = {(ctx.veri_kok / yol).parent for yol, _, _ in ham_dosyalari(ctx, ingest).values()}
    if len(yollar) != 1:
        raise GirdiHatasi("ingest calismasinin ham dosyalari tek klasorde degil")
    girdi = MushafAGirdisi(
        kayit=kayitlar[KAYNAK],
        kilit=kilidi_yukle(),
        paylasilan=paylasilan_oku(ctx.depo_kok),
        ham_klasor=yollar.pop(),
        duzen_satirlari=[s.veri for s in dosya_oku(ingest, SATIRLAR_ADI, SATIRLAR_ADI)],
        satirlar=[s.veri for s in dosya_oku(anchor, CIKTI_ADI, CIKTI_ADI)],
        metin=metin_calismasindan(kelime),
        font=yazi_tipi(ctx.veri_kok)[1],
    )
    return girdi, anchor, ingest, kelime


def run_qa(
    ctx: RunContext, *, run: str | None = None, kapilar: Sequence[str] = YAPI_KAPILARI
) -> dict[str, KapiSonucu]:
    """Kapilari kosar ve `ctx.rapor_ek` alanlarini doldurur."""
    ctx.rapor_ek["kaynak"] = KAYNAK
    kayitlar = ctx.require_sources((KAYNAK, FONT_KAYNAGI))
    girdi, anchor, ingest, kelime = yukle(ctx, kayitlar, run=run)
    ctx.rapor_ek["zincir"] = {
        "anchor": anchor.run_id,
        "ingest": ingest.run_id,
        "kelime_anchor": kelime.run_id,
    }
    sonuclar = {kapi: KAPI_ISLEVLERI[kapi](girdi) for kapi in kapilar}
    ctx.rapor_ek["kapilar"] = {k: GECTI if s.gecti else KALDI for k, s in sonuclar.items()}
    ctx.rapor_ek["kapi_bulgulari"] = {
        k: list(s.bulgular[:EN_COK_BULGU]) for k, s in sonuclar.items()
    }
    ctx.rapor_ek["kapi_sayilari"] = {k: s.sayilar for k, s in sonuclar.items()}
    for kapi, sonuc in sonuclar.items():
        ctx.sayi(f"bulgu_{kapi}", len(sonuc.bulgular))
        ctx.gunluk.yaz(
            "INFO" if sonuc.gecti else "ERROR",
            "qa_kapi",
            source_id=KAYNAK,
            sayilar={"bulgu": len(sonuc.bulgular)},
            kapi=kapi,
        )
    return sonuclar


def komut_qa_run_mushaf_a(
    *, run: str | None, gate: Sequence[str] | None, config: Path | None, kok: Path | None
) -> int:
    """`qa run --source medine-604-duzen` komutu; cikis kodunu dondurur."""

    def govde(ctx: RunContext) -> int:
        sonuclar = run_qa(ctx, run=run, kapilar=kapilari_sec(gate))
        durumlar = ", ".join(f"{k} {GECTI if s.gecti else KALDI}" for k, s in sonuclar.items())
        sys.stdout.write(
            f"qa run {KAYNAK}: {durumlar} (anchor run {ctx.rapor_ek['anchor_run_id']})\n"
        )
        for kapi, s in sonuclar.items():
            for bulgu in s.bulgular[:EN_COK_BULGU]:
                sys.stdout.write(f"  {kapi} kaldi: {bulgu}\n")
        if kalanlar := [k for k, s in sonuclar.items() if not s.gecti]:
            raise QaKaldi("QA kapisi kaldi: " + ", ".join(kalanlar))
        return cikis.BASARILI

    parametreler: dict[str, object] = {"source": KAYNAK}
    if run is not None:
        parametreler["run"] = run
    if gate:
        parametreler["gate"] = list(gate)
    return komutu_yurut(
        komut=QA_KOMUTU,
        adim=QA_ADIMI,
        kaynaklar=[KAYNAK, FONT_KAYNAGI],
        config=config,
        kok=kok,
        govde=govde,
        parametreler=parametreler,
    )
