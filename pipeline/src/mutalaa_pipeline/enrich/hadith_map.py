"""Tecrid -> Buhari eslemesi (A19.8; K-53 madde 4): saf hesap, dosya ve veritabani yok.

Tecrid-i Sarih, Buhari'nin muhtasaridir: her Tecrid hadisi bir (ya da birkac) Buhari hadisinin
kisaltilmis metnidir. Her Tecrid hadisi icin uc bagimsiz sinyal aranir:

* `gosterge`: Shamela (Risale 2009) basiminin Tecrid hadisine yazdigi Buhari numarasi (birincil
  aday); Shamela numarasi -> Diyanet hadisi `risale-2009` numara bagiyla alinir;
* `diyanet`: Diyanet 2019 ePUB'unun hadise yazdigi Buhari numarasi (`hadith_number_map`
  `tecrid|buhari`);
* `hizalama`: Tecrid metninin Buhari metniyle yerel hizalamasi (`enrich/citations/hizala.py`
  `tohumlari_bul` ve `smith_waterman`; dizin `KuranIndeksi` ile Buhari belirteclerinden).
  Muhtasar metin, adayin icinde bir alt dizi olarak aranir; hizalanan Tecrid belirteci orani
  `kapsama`dir (binde).

Guven (K-53 madde 4; staged JSON ondalik tasimaz: binde tam sayi, `evidence.guven_binde`):

* uc sinyal ayni adayi gosterirse en az 950 (950 + kapsama/20);
* iki sinyal ayni adayi gosterirse 800;
* yalniz hizalama: en cok 700 (700 x kapsama, `UYUM_KAPSAMA` ustu);
* tek gosterge (Shamela ya da Diyanet) ve hizalama dogrulamiyor: 500 (karar belgesinde yazili
  degil; bu modulun varsayimidir ve olcum raporunda ayri sayilir).

Belirsizlik: en iyi iki adayin guven farki 50'den (0,05) kucukse ikisi de `belirsiz`. Ayni
sinyalin listesindeki birden cok numara (cogul numara) birbirinin rakibi degil, es hedeftir.
Cakisma: gosterge adaylarinin hicbirini hizalama dogrulamiyor ve hizalamanin en iyisi baska bir
hadisse, gosterge adayi yazilir, hizalama adayi gosterge adayinin guveninin 50 altina kirpilarak
`cakisma` ile yazilir. Sira kisiti yumusaktir: Buhari numarasi komsu eslemelere gore 250'den fazla
sapan eslemeler `sira_sapmasi` ile isaretlenir (guveni degistirmez). Bu degerler olcumden sonra
gevsetilmez.

Bu modul metni yazmaz, kaydetmez ve gunluge basmaz.
"""

from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Final

from mutalaa_pipeline import lineage
from mutalaa_pipeline.anchor.hadith import h_capa, h_coz
from mutalaa_pipeline.enrich.citations.hizala import HATALI, smith_waterman, tohumlari_bul
from mutalaa_pipeline.enrich.quran_index import KuranIndeksi
from mutalaa_pipeline.enrich.risale_atif import xrefs_baytlari
from mutalaa_pipeline.runctx import RunContext

KAYNAK: Final = "xref-hadis-esleme"
DOSYA: Final = "xref_hadith_map.jsonl"
YONTEM: Final = "tecrid-buhari-esleme"
YONTEM_SURUMU: Final = "1"
ILISKI: Final = "muhtasar-asli"
ORIGIN: Final = "hat"
STATUS: Final = "aday"
TUR: Final = "atif"
HEDEF_KAYNAK: Final = "hadis-ahmedbaset"

UYUM_KAPSAMA: Final = 600  # binde: hizalama bir adayi dogrulamis sayilir
ALT_KAPSAMA: Final = 250  # binde: altindaki hizalama aday bile sayilmaz
TOHUM_ADAYI: Final = 4  # tohum isabetiyle en cok bu kadar aday hadis hizalanir
BELIRSIZ_FARK: Final = 50  # binde
SIRA_SAPMASI: Final = 250  # Buhari numarasi
UCLU_TABAN: Final = 950
IKILI: Final = 800
HIZALAMA_TAVAN: Final = 700
TEK_GOSTERGE: Final = 500
BINDE: Final = 1000

SINYAL_GOSTERGE: Final = "gosterge"
SINYAL_DIYANET: Final = "diyanet"
SINYAL_HIZALAMA: Final = "hizalama"


@dataclass(frozen=True)
class TecridHadis:
    """Bir Tecrid hadisi: `kelimeler` `ar_norm` belirteclerdir; numaralar Buhari numarasidir."""

    n: int
    kelimeler: tuple[str, ...]
    diyanet: tuple[int, ...] = ()
    shamela: tuple[int, ...] = ()
    ozet: str = ""  # content_hash (ilk 16 hane evidence.src_hash olur)


@dataclass(frozen=True)
class BuhariHadis:
    anchor: str
    kelimeler: tuple[str, ...]
    ozet: str = ""


class BuhariKitabi:
    """Buhari hadisleri, basili numara -> hadis tablosu ve belirtec dizini."""

    def __init__(
        self, hadisler: Sequence[BuhariHadis], numaralar: Mapping[int, Sequence[str]]
    ) -> None:
        self.hadisler = tuple(hadisler)
        self._sira = {h.anchor: i for i, h in enumerate(self.hadisler)}
        self.numara: dict[int, tuple[int, ...]] = {}
        for no, capalar in numaralar.items():
            idx = tuple(dict.fromkeys(self._sira[c] for c in capalar if c in self._sira))
            if idx:
                self.numara[no] = idx
        self.indeks = KuranIndeksi([h.kelimeler for h in self.hadisler])


@dataclass
class Aday:
    tecrid_n: int
    hedef: int  # BuhariKitabi.hadisler indeksi
    sinyaller: tuple[str, ...]
    kapsama: int  # binde
    guven: int  # binde
    belirsiz: bool = False
    cakisma: bool = False
    cakisma_hedef: int | None = None
    sira_sapmasi: bool = False
    es_hedef: int = 1  # ayni sinyal listesindeki hedef sayisi


@dataclass
class EslemeSonucu:
    adaylar: list[Aday] = field(default_factory=list)
    eslesmeyen: list[int] = field(default_factory=list)  # aday uretilemeyen Tecrid numaralari


def kapsama(
    kelimeler: Sequence[str], hedef: Sequence[str], onbellek: dict[tuple[str, str], int]
) -> int:
    """Tecrid belirteclerinin hedef icinde yerel hizalanan orani (binde)."""
    if not kelimeler or not hedef:
        return 0
    hiza = smith_waterman(kelimeler, hedef, onbellek=onbellek)
    if hiza is None:
        return 0
    eslesen = sum(1 for _, _, tur in hiza.ciftler if tur != HATALI)
    return eslesen * BINDE // len(kelimeler)


def _tohum_adaylari(kelimeler: Sequence[str], buhari: BuhariKitabi) -> list[int]:
    """Tohum isabeti en cok olan Buhari hadisleri (isabet azalan, indeks artan)."""
    if len(kelimeler) < 3:
        return []
    puan: dict[int, int] = defaultdict(int)
    for tohum in tohumlari_bul(kelimeler, buhari.indeks).tohumlar:
        konum = tohum.kose + tohum.ilk
        if 0 <= konum < len(buhari.indeks.ayet_of):
            puan[buhari.indeks.ayet_of[konum]] += tohum.isabet
    sirali = sorted(puan, key=lambda i: (-puan[i], i))
    return sirali[:TOHUM_ADAYI]


def _numaralari_coz(numaralar: Sequence[int], buhari: BuhariKitabi) -> list[int]:
    sonuc: list[int] = []
    for no in numaralar:
        for i in buhari.numara.get(no, ()):
            if i not in sonuc:
                sonuc.append(i)
    return sonuc


def guven_hesapla(sinyal_sayisi: int, hizalama_var: bool, kapsama_binde: int) -> int:
    """Guven (binde): uc sinyal >= 950, iki sinyal 800, yalniz hizalama <= 700, tek gosterge 500."""
    if sinyal_sayisi >= 3:
        return UCLU_TABAN + kapsama_binde * (BINDE - UCLU_TABAN) // BINDE
    if sinyal_sayisi == 2:
        return IKILI
    if hizalama_var:
        return min(HIZALAMA_TAVAN, HIZALAMA_TAVAN * kapsama_binde // BINDE)
    return TEK_GOSTERGE


def _bir_hadis(
    t: TecridHadis, buhari: BuhariKitabi, onbellek: dict[tuple[str, str], int]
) -> list[Aday]:
    g_idx = _numaralari_coz(t.shamela, buhari)
    d_idx = _numaralari_coz(t.diyanet, buhari)
    tum = list(dict.fromkeys([*g_idx, *d_idx, *_tohum_adaylari(t.kelimeler, buhari)]))
    k = {i: kapsama(t.kelimeler, buhari.hadisler[i].kelimeler, onbellek) for i in tum}
    uyumlu = {i for i, v in k.items() if v >= UYUM_KAPSAMA}
    en_yuksek = max((k[i] for i in uyumlu), default=0)
    h_en_iyi = [i for i in uyumlu if k[i] >= en_yuksek - BELIRSIZ_FARK]
    g_set, d_set = set(g_idx), set(d_idx)
    yazilacak = list(dict.fromkeys([*g_idx, *d_idx, *sorted(h_en_iyi)]))
    gosterge_var = bool(g_set | d_set)
    cakisma = gosterge_var and bool(h_en_iyi) and not (uyumlu & (g_set | d_set))

    adaylar: list[Aday] = []
    for i in yazilacak:
        sinyaller = tuple(
            ad
            for ad, var in (
                (SINYAL_GOSTERGE, i in g_set),
                (SINYAL_DIYANET, i in d_set),
                (SINYAL_HIZALAMA, i in uyumlu),
            )
            if var
        )
        guven = guven_hesapla(len(sinyaller), SINYAL_HIZALAMA in sinyaller, k[i])
        es = max(
            len(g_idx) if i in g_set else 0,
            len(d_idx) if i in d_set else 0,
            1,
        )
        adaylar.append(Aday(t.n, i, sinyaller, k[i], guven, es_hedef=es))

    if cakisma:
        gosterge_guven = [
            a.guven for a in adaylar if a.sinyaller and SINYAL_HIZALAMA not in a.sinyaller
        ]
        tavan = max(0, min(gosterge_guven) - BELIRSIZ_FARK) if gosterge_guven else 0
        ilk_gosterge = next(a.hedef for a in adaylar if SINYAL_HIZALAMA not in a.sinyaller)
        ilk_hizalama = next(a.hedef for a in adaylar if a.sinyaller == (SINYAL_HIZALAMA,))
        for a in adaylar:
            a.cakisma = True
            if a.sinyaller == (SINYAL_HIZALAMA,):
                a.guven = min(a.guven, tavan)
                a.cakisma_hedef = ilk_gosterge
            else:
                a.cakisma_hedef = ilk_hizalama
    adaylar.sort(key=lambda a: (-a.guven, -a.kapsama, a.hedef))
    if adaylar:
        ilk = adaylar[0]

        def es_hedef(a: Aday, b: Aday) -> bool:
            return (a.hedef in g_set and b.hedef in g_set) or (
                a.hedef in d_set and b.hedef in d_set
            )

        rakipler = [a for a in adaylar[1:] if not es_hedef(ilk, a)]
        if rakipler and ilk.guven - rakipler[0].guven < BELIRSIZ_FARK:
            ilk.belirsiz = True
            for a in rakipler:
                if ilk.guven - a.guven < BELIRSIZ_FARK:
                    a.belirsiz = True
    return adaylar


def _sira_sapmasi(sonuc: EslemeSonucu, buhari: BuhariKitabi) -> None:
    """Birincil adayin Buhari numarasi komsu araligindan 250'den fazla saparsa isaretler."""
    birincil: dict[int, Aday] = {}
    for a in sonuc.adaylar:
        if a.tecrid_n not in birincil:
            birincil[a.tecrid_n] = a
    sirali = sorted(birincil)
    sayilar = {}
    for n in sirali:
        h = h_coz(buhari.hadisler[birincil[n].hedef].anchor)
        if h is not None:
            sayilar[n] = h[1]
    dizi = [n for n in sirali if n in sayilar]
    sapanlar: set[int] = set()
    for sira in range(1, len(dizi) - 1):
        onceki, bu, sonraki = (
            sayilar[dizi[sira - 1]],
            sayilar[dizi[sira]],
            sayilar[dizi[sira + 1]],
        )
        if not min(onceki, sonraki) - SIRA_SAPMASI <= bu <= max(onceki, sonraki) + SIRA_SAPMASI:
            sapanlar.add(dizi[sira])
    for a in sonuc.adaylar:
        a.sira_sapmasi = a.tecrid_n in sapanlar


def esle(tecrid: Sequence[TecridHadis], buhari: BuhariKitabi) -> EslemeSonucu:
    """Butun Tecrid hadisleri icin adaylar (Tecrid numarasi artan; hadis icinde guven azalan)."""
    sonuc = EslemeSonucu()
    onbellek: dict[tuple[str, str], int] = {}
    for t in sorted(tecrid, key=lambda x: x.n):
        adaylar = _bir_hadis(t, buhari, onbellek)
        if adaylar:
            sonuc.adaylar.extend(adaylar)
        else:
            sonuc.eslesmeyen.append(t.n)
    _sira_sapmasi(sonuc, buhari)
    return sonuc


# --- staged satiri ------------------------------------------------------------------------


def xref_satiri(
    a: Aday, buhari: BuhariKitabi, tecrid: Mapping[int, TecridHadis], surum: str
) -> dict[str, object]:
    """`xref` aday satiri (staged `xref_hadith_map.jsonl`; sayilar binde tam sayidir)."""
    hedef = buhari.hadisler[a.hedef]
    evidence: dict[str, object] = {
        "iliski": ILISKI,
        "kapsama": a.kapsama,
        "yontem": "+".join(a.sinyaller) if a.sinyaller else "yok",
        "guven_binde": a.guven,
        "belirsiz": a.belirsiz,
        "cakisma": a.cakisma,
        "sira_sapmasi": a.sira_sapmasi,
        "hedef_sayisi": a.es_hedef,
        "source_id": HEDEF_KAYNAK,
        "src_hash": tecrid[a.tecrid_n].ozet[:16],
        "dst_hash": hedef.ozet[:16],
    }
    if a.cakisma_hedef is not None:
        evidence["cakisma_hedef"] = buhari.hadisler[a.cakisma_hedef].anchor
    return {
        "src_anchor": h_capa("tecrid", a.tecrid_n),
        "src_span": None,
        "dst_anchor": hedef.anchor,
        "dst_span": None,
        "type": TUR,
        "score_binde": a.kapsama,
        "confidence_binde": a.guven,
        "evidence": evidence,
        "origin": ORIGIN,
        "status": STATUS,
        "data_version": surum,
    }


# --- olcum raporu (metin yok) -------------------------------------------------------------


def _birincil(sonuc: EslemeSonucu) -> dict[int, Aday]:
    birincil: dict[int, Aday] = {}
    for a in sonuc.adaylar:
        birincil.setdefault(a.tecrid_n, a)
    return birincil


def olcum_raporu(
    tecrid: Sequence[TecridHadis], buhari: BuhariKitabi, sonuc: EslemeSonucu
) -> dict[str, object]:
    """Hizalama <-> Shamela gostergesi <-> Diyanet numarasi uyumu: yalniz sayi ve capa."""
    birincil = _birincil(sonuc)
    satirlar: dict[int, list[Aday]] = defaultdict(list)
    for a in sonuc.adaylar:
        satirlar[a.tecrid_n].append(a)
    g_var = d_var = ikisi = uyum_gd = 0
    gh = dh = gdh = 0
    for t in tecrid:
        g = {i for no in t.shamela for i in buhari.numara.get(no, ())}
        d = {i for no in t.diyanet for i in buhari.numara.get(no, ())}
        h = {a.hedef for a in satirlar.get(t.n, []) if SINYAL_HIZALAMA in a.sinyaller}
        g_var += bool(g)
        d_var += bool(d)
        ikisi += bool(g and d)
        uyum_gd += bool(g and d and g & d)
        gh += bool(g and h and g & h)
        dh += bool(d and h and d & h)
        gdh += bool(g and d and h and g & d & h)
    bantlar = {"950+": 0, "800-949": 0, "501-799": 0, "500": 0, "0-499": 0}
    for a in birincil.values():
        if a.guven >= UCLU_TABAN:
            bantlar["950+"] += 1
        elif a.guven >= IKILI:
            bantlar["800-949"] += 1
        elif a.guven > TEK_GOSTERGE:
            bantlar["501-799"] += 1
        elif a.guven == TEK_GOSTERGE:
            bantlar["500"] += 1
        else:
            bantlar["0-499"] += 1
    kapsama_bandi: dict[str, int] = defaultdict(int)
    for a in birincil.values():
        kapsama_bandi[str(a.kapsama // 100 * 100)] += 1
    belirsiz = sorted({a.tecrid_n for a in sonuc.adaylar if a.belirsiz})
    cakisma = sorted({a.tecrid_n for a in sonuc.adaylar if a.cakisma})
    sapan = sorted({a.tecrid_n for a in sonuc.adaylar if a.sira_sapmasi})
    return {
        "yontem": YONTEM,
        "yontem_surumu": YONTEM_SURUMU,
        "esikler": {
            "uyum_kapsama_binde": UYUM_KAPSAMA,
            "belirsiz_fark_binde": BELIRSIZ_FARK,
            "sira_sapmasi": SIRA_SAPMASI,
            "uclu_taban_binde": UCLU_TABAN,
            "ikili_binde": IKILI,
            "yalniz_hizalama_tavan_binde": HIZALAMA_TAVAN,
            "tek_gosterge_binde": TEK_GOSTERGE,
        },
        "tecrid_hadis": len(tecrid),
        "buhari_hadis": len(buhari.hadisler),
        "eslemesi_olan": len(birincil),
        "eslesmeyen": {
            "sayi": len(sonuc.eslesmeyen),
            "capalar": [h_capa("tecrid", n) for n in sonuc.eslesmeyen],
        },
        "satir": len(sonuc.adaylar),
        "sinyal_varligi": {
            "gosterge": g_var,
            "diyanet": d_var,
            "ikisi_birlikte": ikisi,
        },
        "uyum": {
            "gosterge_diyanet_ayni_hadis": uyum_gd,
            "gosterge_hizalama_ayni_hadis": gh,
            "diyanet_hizalama_ayni_hadis": dh,
            "uc_sinyal_ayni_hadis": gdh,
        },
        "birincil_guven_bandi": bantlar,
        "birincil_kapsama_bandi_binde": dict(
            sorted(kapsama_bandi.items(), key=lambda kv: int(kv[0]))
        ),
        "belirsiz": {"sayi": len(belirsiz), "capalar": [h_capa("tecrid", n) for n in belirsiz]},
        "cakisma": {"sayi": len(cakisma), "capalar": [h_capa("tecrid", n) for n in cakisma]},
        "sira_sapmasi": {"sayi": len(sapan), "capalar": [h_capa("tecrid", n) for n in sapan]},
    }


def xrefleri_yaz(
    ctx: RunContext, kaynak: str, ad: str, satirlar: list[dict[str, object]]
) -> lineage.Cikti:
    """`staged/{kaynak}/{run_id}/{ad}`: kanonik, capaya gore sirali (`--dry-run`'da yazmaz)."""
    veri, sayi = xrefs_baytlari(satirlar)
    hedef = ctx.staged_dizin(kaynak) / ad
    if not ctx.dry_run:
        hedef.parent.mkdir(parents=True, exist_ok=True)
        hedef.write_bytes(veri)
    return lineage.Cikti(
        yol=lineage.goreli_yol(ctx.veri_kok, hedef), sha256=lineage.sha256_bayt(veri), satir=sayi
    )
