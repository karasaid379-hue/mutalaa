# ruff: noqa: RUF001
"""Sahih-i Muslim Turkcesi (Ahmed Davudoglu): fawazahmed0 metni ve Davudoglu taramasi (A19.7; K-53).

Ana metin fawazahmed0/hadith-api `tur-muslim.json` dosyasidir (buyuk olcude Davudoglu'nun Sahih-i
Muslim Tercume ve Serhi'dir; mutercim dosyada yazili degildir: `belirsiz`). Dosyadaki Fuad numarasi
(`arabicnumber`) Davudoglu taramasindaki "(F)" numarasiyla ayni sayidir. Fawaz metni bos, yer
tutucu, ya da baska bicemde (Tuhfetu'l-Esraf "tahdis" uslubu) ise ve eslenmesi guvenilirse
Davudoglu taramasinin (OCR kokenli DOCX donusumu; mutercim "Ahmed Davudoglu") metni alinir.
Her birim tek kaynaktan gelir (`source_id` gercek kaynagi gosterir).

Eslemenin sinyalleri: `numara` (taban numarasi = fawaz yuvasi), `ad` (ozel ad iskeletleri),
`ravi` (isnadin ilk raviler), `tanik` (Davudoglu F grubuyla ucluk ortusmesi), `uzunluk` (sozcuk
orani bandi), `kayma` (yakin yuvadan kurtarma), `mukaddime` (sirali eslestirme).
`kesin` = numara + (ad | tanik | ravi) ve uzunluk bandinda ya da ravi tam. Metin duzeltilmez.
Elle kararlar `hadith_tr_kararlar.json` dosyasindadir (`yonlendirme`: kayit -> fawaz yuvalari).
"""

import json
import math
import re
import statistics
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.hadis_esleme import anahtar
from mutalaa_pipeline.ingest.hadis_kaynaklari import BIRLESIK_AD
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Parca,
    karar_sozlugu,
    metin_listesi,
)
from mutalaa_pipeline.ingest.hadith_tr_ocr import ocr_uyarilari

SLUG: Final = "muslim-davudoglu"
DOCX_SLUG: Final = "muslim-davudoglu-docx"
HAM_DOSYA: Final = "tur-muslim.json"
MUTERCIM_FAWAZ: Final = "belirsiz"
MUTERCIM_DOCX: Final = "Ahmed Davudoğlu"
EN_COK_FUAD: Final = 3033

# Fawaz metnine yapisik serh, kaynak gosterme ve editor notlari: ilk eslesmede kesilir.
_KES: Final = re.compile(
    r"Diğer tahric|AHMED DAVUDOĞLU|DAVUDOĞLU|NEVEVİ|Yalnız Müslim rivayet|TERCÜMESİ ŞİMDİLİK"
    r"|DİKKAT İZAH|SADECE BU SAYFA"
    r"|[İi]zah\s+(?:[0-9]|için)|İZAH\s+[0-9]|[İi]zah[’'](?:ı|I|T?AN)|İZAH[’']TAN|izah için"
    r"|[İIi]zah:\s|[0-9]+[’'](?:in|ın|un|ün|nin)\s+izah"
)
_BASTAKI_IM: Final = re.compile(
    r"^\{(?:…\.?|[mMvV]-[0-9]+(?:-[0-9]+)?|[mM]?[0-9]+)\}\s*|^[mM]-[0-9]+\s+"
)
_YER_TUTUCU: Final = re.compile(r"BU SAYFA AHMED DAVUDOĞLU ŞERHLİ.*ŞİMDİLİK YOK")
_FARKLI_BICEM: Final = re.compile(r"tahdis|Tuhfetu'l-Eşraf|Diğer tahric")
_KELIME: Final = re.compile(r"[^\W0-9_]+")
_BUYUK_KELIME: Final = re.compile(r"[A-ZÇĞİÖŞÜÂÎÛ][a-zçğıöşüâîû]{2,}")

_AD_ESIGI: Final = 0.15
_PENCERE: Final = 40
_TANIK_ESIGI: Final = 0.1
_GLOBAL_AD_ESIGI: Final = 0.25  # Fuad numarasiz (genel) Davudoglu aramasi
_BANT: Final = (1.087, 2.393)  # Turkce sozcuk / Arapca sozcuk orani (kurtarma ve doldurma)
_KAYMA: Final = 8
_AR_HARF: Final = {
    "ب": "b", "ت": "t", "ة": "", "ث": "s", "ج": "c", "ح": "h", "خ": "h", "د": "d", "ذ": "z",
    "ر": "r", "ز": "z", "س": "s", "ش": "s", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "غ": "g",
    "ف": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m", "ن": "n",
}  # fmt: skip
_TR_HARF: Final = {
    "b": "b", "p": "b", "c": "c", "ç": "c", "d": "d", "f": "f", "g": "g", "ğ": "g", "h": "h",
    "j": "c", "k": "k", "q": "k", "l": "l", "m": "m", "n": "n", "r": "r", "s": "s", "ş": "s",
    "t": "t", "z": "z",
}  # fmt: skip
_ATLA: Final = frozenset(
    anahtar(
        "حدثنا وحدثنا حدثني وحدثني اخبرنا واخبرنا اخبرني واخبرني وحدثناه حدثناه عن بن ابن قال قالا "
        "وقال ح يعني وهو قالوا انا ثنا سمعت ان انه بهذا الاسناد كلاهما جميعا ابي ابو ابا وابو"
    ).split()
)
_RAVI_ATLA: Final = frozenset(
    [
        "Bize",
        "Bana",
        "Dedi",
        "Dediki",
        "Demiş",
        "Demişki",
        "Dedilerki",
        "Resûlullah",
        "Resulullah",
        "Peygamber",
        "Nebi",
        "Sallallahu",
        "Aleyhi",
        "Sellem",
        "Yine",
        "Hem",
        "Her",
        "Bu",
    ]
)
# Davudoglu birimi: "N- (F) metin" ya da yalniz "(F) metin"; OCR toleransli.
_DV_BASLANGIC: Final = re.compile(
    r"^\s*(?:(?P<n>[0-9OlI]{1,4})\s*[-–—−]+\s*)?[\(\[\{]\s*(?P<f>[0-9OlI]{1,4}|[.…·,:\-_ ]{0,8})"
    r"\s*[\)\]\}]\s*(?P<r>\S.*)?$"
)
_DV_ILK_SOZ: Final = re.compile(
    r"^(?:Bize|Bana|Haddes|Hadd|Ebû|Ebu|Yahya|Züheyr|Muhammed|Zuheyr|Abdullah|Ahmed|Kuteybe"
    r"|Hârûn|Harun|İbn|Ibn|Ş)"
)
_DV_BAB: Final = re.compile(r"^\s*[0-9]{1,3}\s*[-–—−.]\s*\S.*\s(?:Bab|Babı|Bâb)\b")
# Davudoglu birimi icinde tercumenin bittigi, serhin basladigi paragraflar.
_DV_SERH: Final = re.compile(
    r"^\W{0,3}(?:Bu\s+had[iî]s[i]?\b.{0,80}?(?:tahr[iî]c|rivayet\s+etmi)|Had[iî]s-i\s+[şs]er[iî]f"
    r"|Bu\s+had[iî]s-i|[ŞS]erh|İzah|Nevev|Ulem[aâ]|Bu\s+had[iî]ste|Bu\s+had[iî]sde)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Yuva:
    """Fawaz dosyasinin bir hadis yuvasi."""

    metin: str  # serh kesilmis; yer tutucu ise bos
    fuad: int | None  # Fuad numarasinin tam kismi
    ham_bos: bool  # dosyada bos ya da yer tutucu mu


@dataclass(frozen=True)
class DvBirim:
    cilt: int
    paragraf: int  # cilt icindeki ilk paragraf sirasi (bos paragraflar dahil degil: satir sirasi)
    fuad: int | None  # birimin kendi (F) numarasi
    grup: int | None  # yoruma gore (F) numarasi: F'siz birimler son F'yi devralir
    paragraflar: tuple[str, ...]

    @property
    def metin(self) -> str:
        """Tercume kismi: serh paragrafindan onceki paragraflar."""
        son = len(self.paragraflar)
        for i, p in enumerate(self.paragraflar):
            if i and _DV_SERH.match(p):
                son = i
                break
        govde = " ".join(" ".join(p.split()) for p in self.paragraflar[:son])
        m = _KES.search(govde)
        return (govde[: m.start()] if m and m.start() > 20 else govde).strip()


def kes(metin: str) -> str:
    """Serh, kaynak gosterme ve editor notu yapisikligini keser; bastaki editor imini atar."""
    metin = _BASTAKI_IM.sub("", metin.lstrip())
    m = _KES.search(metin)
    return metin[: m.start()].strip() if m and m.start() > 20 else metin.strip()


def fawaz_yuvalari(ham: bytes) -> dict[int, Yuva]:
    """`tur-muslim.json` yuvalari (`hadithnumber` -> yuva)."""
    try:
        veri = json.loads(ham.decode("utf-8"), parse_float=str)
        assert isinstance(veri, dict)
        sonuc: dict[int, Yuva] = {}
        for h in veri["hadiths"]:
            sayi, metin = h["hadithnumber"], h["text"]
            assert isinstance(metin, str)
            f = h.get("arabicnumber")
            fuad = None if f in (None, 0, "0") else int(str(f).split(".")[0])
            ham_bos = not metin.strip() or _YER_TUTUCU.search(metin) is not None
            sonuc[int(sayi)] = Yuva("" if ham_bos else kes(metin), fuad, ham_bos)
    except (UnicodeDecodeError, AssertionError, KeyError, TypeError, ValueError):
        raise GirdiHatasi(f"{HAM_DOSYA}: beklenen bicimde degil") from None
    return sonuc


def davudoglu_birimleri(paragraflar: Sequence[tuple[int, str]]) -> list[DvBirim]:
    """Davudoglu taramasinin hadis birimleri; `paragraflar` = (cilt, paragraf) sirali cifler."""
    birimler: list[DvBirim] = []
    cur: tuple[int, int, int | None, list[str]] | None = None
    onceki_cilt: int | None = None
    sira = 0
    for cilt, p in paragraflar:
        if cilt != onceki_cilt:
            if cur:
                birimler.append(_dv(cur))
            cur, onceki_cilt, sira = None, cilt, 0
        sira += 1
        m = _DV_BASLANGIC.match(p)
        govde = (m.group("r") or "").strip() if m else ""
        if m and (
            (govde[:4] != "" and _DV_ILK_SOZ.match(govde))
            or (
                m.group("n")
                and (sade := m.group("f").strip(" .…·,:-_")).isascii()
                and sade.isdigit()
            )
        ):
            if cur:
                birimler.append(_dv(cur))
            f = m.group("f").strip().translate(str.maketrans("OlI", "011"))
            fuad = int(f) if f.isascii() and f.isdigit() and 1 <= int(f) <= EN_COK_FUAD else None
            cur = (cilt, sira, fuad, [m.group("r") or ""])
            continue
        if cur is not None and p.strip():
            if _DV_BAB.match(p) or len(cur[3]) > 60:
                birimler.append(_dv(cur))
                cur = None
                continue
            cur[3].append(p)
    if cur:
        birimler.append(_dv(cur))
    grup: int | None = None
    sonuc: list[DvBirim] = []
    for b in birimler:
        if b.fuad is not None:
            grup = b.fuad
        sonuc.append(DvBirim(b.cilt, b.paragraf, b.fuad, grup, b.paragraflar))
    return sonuc


def _dv(cur: tuple[int, int, int | None, list[str]]) -> DvBirim:
    return DvBirim(cur[0], cur[1], cur[2], None, tuple(cur[3]))


# --- sinyaller --------------------------------------------------------------------------------


def _sik(s: str) -> str:
    return re.sub(r"(.)\1+", r"\1", s)


def ar_iskeleti(anahtar_metin: str) -> set[str]:
    sonuc: set[str] = set()
    for w in anahtar_metin.split():
        for v in (w, w[1:] if w[:1] in "وفبل" else w):
            if v.startswith("ال"):
                v = v[2:]
            s = _sik("".join(_AR_HARF.get(ch, "") for ch in v))
            if len(s) >= 2:
                sonuc.add(s)
    return sonuc


def tr_iskeleti(metin: str) -> set[str]:
    sonuc: set[str] = set()
    for w in _BUYUK_KELIME.findall(metin):
        w = w.replace("İ", "i").replace("I", "ı").lower().translate(str.maketrans("âîû", "aiu"))
        s = _sik("".join(_TR_HARF.get(ch, "") for ch in w))
        if len(s) >= 2:
            sonuc.add(s)
    return sonuc


def _ucluk(metin: str) -> set[tuple[str, ...]]:
    # NOT: `str.lower()` kasitli degil ama davranis kilitli: yuklu birimlerin `attrs.sinyaller`
    # degeri bu olcume bagli. `tr_kucuk` ile degisim `ht:davudoglu:muslim:422` icin `tanik`
    # sinyalini ekler (metin ve content_hash ayni); karar bekliyor (bkz. rapor).
    w = [x.lower() for x in _KELIME.findall(metin)]
    return {tuple(w[i : i + 3]) for i in range(len(w) - 2)}


class _Olcu:
    """Arapca kayitlara karsi ad ve ravi olcumleri (idf, pencere)."""

    def __init__(self, arapca: Sequence[ArapcaKayit], mukaddime: Sequence[bool]) -> None:
        self.abk = [anahtar(k.metin) for k in arapca]
        self.sar = [ar_iskeleti(a) for a in self.abk]
        self.govde = [i for i, m in enumerate(mukaddime) if not m]
        df: Counter[str] = Counter(s for i in self.govde for s in self.sar[i])
        self.idf = {s: math.log(len(self.govde) / n) for s, n in df.items()}
        self.sira = {i: p for p, i in enumerate(self.govde)}
        self.ar_ilk = [self._ar_ilk(a) for a in self.abk]

    @staticmethod
    def _ar_ilk(a: str, k: int = 5) -> set[str]:
        sec: list[str] = []
        for w in a.split():
            if w in _ATLA or (w.startswith("و") and w[1:] in _ATLA):
                continue
            sec.append(w)
            if len(sec) >= k:
                break
        return ar_iskeleti(" ".join(sec))

    def puan(self, adlar: set[str], i: int) -> float:
        bilinen = [s for s in adlar if s in self.idf]
        toplam = sum(self.idf[s] for s in bilinen)
        return sum(self.idf[s] for s in bilinen if s in self.sar[i]) / toplam if toplam else 0.0

    def ad_uyuyor(self, adlar: set[str], i: int) -> bool:
        """Ad puani esikte ve +-40 govde kaydi icinde en yuksek mi."""
        sc = self.puan(adlar, i)
        p = self.sira.get(i)
        if p is None:
            return False
        dis = [
            self.puan(adlar, self.govde[q])
            for q in range(max(0, p - _PENCERE), min(len(self.govde), p + _PENCERE + 1))
            if self.govde[q] != i
        ]
        return sc >= _AD_ESIGI and sc >= max(dis, default=0.0)

    def ravi(self, i: int, metin: str) -> int | None:
        t = re.sub(r"\{[^}]*\}", " ", metin)[:260]
        sec = [w for w in _BUYUK_KELIME.findall(t) if w not in _RAVI_ATLA][:8]
        b = tr_iskeleti(" ".join(sec))
        if not self.ar_ilk[i] or not b:
            return None
        return len(self.ar_ilk[i] & b)


def _sozcuk(metin: str) -> int:
    return len(_KELIME.findall(metin))


def _bantta(metin: str, arapca_sozcuk: int) -> bool:
    return _BANT[0] <= _sozcuk(metin) / max(1, arapca_sozcuk) <= _BANT[1]


@dataclass
class _Karar:
    durum: str = "eslesmedi"  # kesin | zayif | eslesmedi
    yuvalar: tuple[int, ...] = ()
    dv: int | None = None  # Davudoglu birim dizini (doldurma)
    sinyaller: tuple[str, ...] = ()
    nedenler: tuple[str, ...] = ()
    uyarilar: tuple[str, ...] = ()


def _int_listesi(deger: object, ad: str, k: int) -> tuple[int, ...]:
    if type(deger) is int:
        return (deger,)
    if isinstance(deger, list) and deger and all(type(x) is int for x in deger):
        return tuple(x for x in deger if type(x) is int)
    raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} {k} degeri tam sayi ya da liste olmali")


def esle(
    ham: bytes,
    docx_paragraflari: Sequence[tuple[int, str]],
    arapca: Sequence[ArapcaKayit],
    kararlar: dict[str, object],
) -> tuple[list[Baglanti], list[int], dict[str, object]]:
    """Her Arapca kayda baglanti, cevirisiz listesi ve ayrinti."""
    cevirisiz = karar_sozlugu(kararlar, "cevirisiz")
    yonlendirme = {
        k: _int_listesi(v, "yonlendirme", k)
        for k, v in karar_sozlugu(kararlar, "yonlendirme").items()
    }
    uyari = {k: metin_listesi(v) for k, v in karar_sozlugu(kararlar, "uyari").items()}
    dv_atla = karar_sozlugu(kararlar, "dv_atla")  # Davudoglu dolgusu denenmeyecek kayitlar
    bilinen = {k.id_in_book for k in arapca}
    for ad, sozluk in (
        ("cevirisiz", cevirisiz),
        ("yonlendirme", yonlendirme),
        ("uyari", uyari),
        ("dv_atla", dv_atla),
    ):
        if not set(sozluk) <= bilinen:
            raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} bilinmeyen idInBook iceriyor")
    yuvalar = fawaz_yuvalari(ham)
    dvler = davudoglu_birimleri(docx_paragraflari)
    ka = list(arapca)
    mukaddime = [k.kitap_no == 0 for k in ka]
    olcu = _Olcu(ka, mukaddime)
    aw = [len(a.split()) for a in olcu.abk]

    # Kayit -> yuva listesi (taban numarasi ya da karar)
    atama: list[tuple[int, ...]] = []
    for k in ka:
        if k.id_in_book in yonlendirme:
            liste = yonlendirme[k.id_in_book]
        else:
            liste = tuple(
                int(x.split(".")[0])
                for x in k.basili
                if x.split(".")[0].isascii() and x.split(".")[0].isdigit()
            )
        for h in liste:
            if h not in yuvalar:
                raise GirdiHatasi(f"{k.capa}: fawaz yuvasi {h} dosyada yok")
        atama.append(tuple(dict.fromkeys(liste)))

    def kayit_metni(h_list: Sequence[int]) -> str:
        parca = [yuvalar[h].metin for h in sorted(h_list) if yuvalar[h].metin]
        return " ".join(dict.fromkeys(parca))

    metin = [kayit_metni(a) for a in atama]
    # --- ad iskeletleri (kayit basina, cok kayitta gecen adlar atilir)
    ad0 = {i: tr_iskeleti(m) for i, m in enumerate(metin) if m}
    dft: Counter[str] = Counter(x for v in ad0.values() for x in v)
    adlar = {i: {x for x in v if dft[x] < 0.2 * len(ad0)} for i, v in ad0.items()}
    # --- Davudoglu F gruplari (tanik) ve ad iskeletleri
    dvg: dict[int, set[tuple[str, ...]]] = defaultdict(set)
    dv_metin = [d.metin for d in dvler]
    for d, t in zip(dvler, dv_metin, strict=True):
        if d.grup:
            dvg[d.grup] |= _ucluk(t)
    dn0 = [tr_iskeleti(t[:500]) for t in dv_metin]
    dfd: Counter[str] = Counter(x for v in dn0 for x in v)
    dn = [{x for x in v if dfd[x] < 0.2 * len(dvler)} for v in dn0]
    by_f: dict[int, list[int]] = defaultdict(list)
    for j, d in enumerate(dvler):
        if d.grup:
            by_f[d.grup].append(j)

    def fuadlar(i: int) -> set[int]:
        return {f for h in atama[i] if (f := yuvalar[h].fuad) is not None}

    def tanik(i: int) -> float | None:
        a = _ucluk(metin[i])
        fs = [f for f in fuadlar(i) if f in dvg]
        if not a or not fs:
            return None
        return max(len(a & dvg[f]) / len(a) for f in fs)

    # --- uzunluk bandi (log oran, medyan +- 3,5 MAD)
    oran = {i: _sozcuk(metin[i]) / aw[i] for i in ad0 if aw[i] >= 5 and _sozcuk(metin[i]) > 0}
    lr = {i: math.log(v) for i, v in oran.items()}
    med = statistics.median(lr.values())
    mad = statistics.median(abs(x - med) for x in lr.values()) * 1.4826

    karar = [_Karar() for _ in ka]
    for i, m in enumerate(metin):
        if not m:
            continue
        sin = ["numara"]
        ad_ok = (not mukaddime[i]) and olcu.ad_uyuyor(adlar[i], i)
        tk = tanik(i)
        tk_ok = tk is not None and tk >= _TANIK_ESIGI
        r = olcu.ravi(i, m)
        r3 = r is not None and r >= 3
        uz = None if i not in lr else abs(lr[i] - med) <= 3.5 * mad
        if ad_ok:
            sin.append("ad")
        if tk_ok:
            sin.append("tanik")
        if r3:
            sin.append("ravi")
        if uz is not False:
            sin.append("uzunluk")
        icerik = ad_ok or tk_ok or r3
        kesin = icerik and (uz is not False or r3 or (ad_ok and tk_ok))
        neden: list[str] = []
        if not icerik:
            neden.append("ikinci_sinyal_yok")
        if not kesin and icerik:
            neden.append("uzunluk_disi")
        karar[i] = _Karar("kesin" if kesin else "zayif", atama[i], None, tuple(sin), tuple(neden))

    # --- yakin yuvadan kurtarma (kayma)
    kullanilan = {h for i, c in enumerate(karar) if c.durum == "kesin" for h in c.yuvalar}
    tn0 = {h: tr_iskeleti(y.metin[:600]) for h, y in yuvalar.items() if y.metin}
    dfh: Counter[str] = Counter(x for v in tn0.values() for x in v)
    tn = {h: {x for x in v if dfh[x] < 0.2 * len(tn0)} for h, v in tn0.items()}
    son_yuva = 1
    h0_list: list[int] = []
    for i in range(len(ka)):
        h0_list.append(atama[i][0] if atama[i] else son_yuva)
        if atama[i]:
            son_yuva = atama[i][-1]
    for i, c in enumerate(karar):
        if c.durum == "kesin" or mukaddime[i]:
            continue
        h0 = h0_list[i]
        en: tuple[int, float] | None = None
        for h in sorted(range(h0 - _KAYMA, h0 + _KAYMA + 1), key=lambda x: abs(x - h0)):
            if h not in tn or h in kullanilan:
                continue
            r = olcu.ravi(i, yuvalar[h].metin)
            sc = olcu.puan(tn[h], i)
            if r is None or r < 3 or sc < _AD_ESIGI or not _bantta(yuvalar[h].metin, aw[i]):
                continue
            if en is None or sc > en[1]:
                en = (h, sc)
        if en:
            kullanilan.add(en[0])
            karar[i] = _Karar("kesin", (en[0],), None, ("ad", "ravi", "uzunluk", "kayma"), ())

    # --- mukaddime: sirayi koruyan eslestirme
    mi = [i for i in range(len(ka)) if mukaddime[i]]
    hs = [h for h in sorted(tn) if h <= 92]

    def mpuan(i: int, h: int) -> float:
        r = olcu.ravi(i, yuvalar[h].metin) or 0
        sc = olcu.puan(tn[h], i)
        return (min(r, 3) + 3 * sc) if ((r >= 1 and sc >= 0.05) or r >= 2 or sc >= 0.15) else 0.0

    P = {(a, b): mpuan(mi[a], hs[b]) for a in range(len(mi)) for b in range(len(hs))}
    W = [[0.0] * (len(hs) + 1) for _ in range(len(mi) + 1)]
    for a in range(1, len(mi) + 1):
        for b in range(1, len(hs) + 1):
            kose = W[a - 1][b - 1] + P[a - 1, b - 1] if P[a - 1, b - 1] else 0.0
            W[a][b] = max(W[a - 1][b], W[a][b - 1], kose)
    a, b = len(mi), len(hs)
    muk: dict[int, int] = {}
    while a and b:
        if P[a - 1, b - 1] and abs(W[a][b] - (W[a - 1][b - 1] + P[a - 1, b - 1])) < 1e-9:
            muk[mi[a - 1]] = hs[b - 1]
            a, b = a - 1, b - 1
        elif W[a][b] == W[a - 1][b]:
            a -= 1
        else:
            b -= 1
    for i in mi:
        if i in muk:
            h = muk[i]
            r = olcu.ravi(i, yuvalar[h].metin) or 0
            sc = olcu.puan(tn[h], i)
            if r >= 3 and sc >= _AD_ESIGI:
                karar[i] = _Karar("kesin", (h,), None, ("ad", "ravi", "mukaddime"), ())
            else:
                karar[i] = _Karar("zayif", (h,), None, ("mukaddime",), ("ikinci_sinyal_yok",))
        else:
            karar[i] = _Karar()

    # --- Davudoglu taramasindan doldurma ve degistirme
    dv_kullanilan: set[int] = set()
    sayac: Counter[str] = Counter()

    def dv_aday(i: int) -> tuple[int, str, tuple[str, ...]] | None:
        """(Davudoglu birimi, kesin|zayif, sinyaller) ya da None."""
        fs = fuadlar(i)
        aday = [j for f in sorted(fs) for j in by_f.get(f, [])]
        best: tuple[int, float, int] | None = None
        for j in aday:
            if j in dv_kullanilan:
                continue
            sc = olcu.puan(dn[j], i)
            r = olcu.ravi(i, dv_metin[j]) or 0
            if best is None or (sc, r) > (best[1], best[2]):
                best = (j, sc, r)
        if best is not None:
            j, sc, r = best
            ad_ok = sc >= _AD_ESIGI and olcu.ad_uyuyor(dn[j], i)
            if ad_ok or r >= 3:
                sin = ("fuad", *(("ad",) if ad_ok else ()), *(("ravi",) if r >= 3 else ()))
                return j, "kesin", sin
            if sc >= 0.1 or r >= 2:
                return j, "zayif", ("fuad",)
            return None
        if fs:
            return None
        # Fuad numarasi yok: tum Davudoglu birimlerinde iki sinyal birlikte aranir
        en: tuple[int, float] | None = None
        for j in range(len(dvler)):
            if j in dv_kullanilan:
                continue
            sc = olcu.puan(dn[j], i)
            if (
                sc >= (_AD_ESIGI if mukaddime[i] else _GLOBAL_AD_ESIGI)
                and (olcu.ravi(i, dv_metin[j]) or 0) >= 3
                and (mukaddime[i] or _bantta(dv_metin[j], aw[i]))
                and (en is None or sc > en[1])
            ):
                en = (j, sc)
        return (en[0], "kesin", ("ad", "ravi")) if en else None

    for i, c in enumerate(karar):
        farkli = c.durum != "eslesmedi" and _FARKLI_BICEM.search(metin[i]) is not None
        zayif = c.durum in ("zayif", "eslesmedi")
        if not (zayif or farkli):
            continue
        yuva_bos = bool(atama[i]) and all(yuvalar[h].ham_bos for h in atama[i])
        if c.durum != "eslesmedi" and not farkli and not yuva_bos and "kayma" in c.sinyaller:
            continue
        bul = None if ka[i].id_in_book in dv_atla else dv_aday(i)
        if bul is None:
            if farkli:
                karar[i].uyarilar = (*karar[i].uyarilar, "farkli_bicem")
            continue
        j, drm, dsin = bul
        if c.durum != "eslesmedi" and drm == "zayif":
            continue  # var olan fawaz eslesmesi zayif Davudoglu adayiyla degistirilmez
        dv_kullanilan.add(j)
        neden_ = "farkli_bicem" if farkli else ("bos" if yuva_bos or not metin[i] else "zayif")
        sayac[f"dv_{neden_}_{drm}"] += 1
        karar[i] = _Karar(
            drm, (), j, dsin, () if drm == "kesin" else ("ikinci_sinyal_yok",), ("davudoglu_dolgu",)
        )

    baglantilar: list[Baglanti] = []
    for i, k in enumerate(ka):
        c = karar[i]
        ek = tuple(uyari.get(k.id_in_book, ()))
        if c.durum == "eslesmedi":
            baglantilar.append(Baglanti(k))
            continue
        if c.dv is not None:
            d = dvler[c.dv]
            metni = dv_metin[c.dv]
            parcalar: tuple[Parca, ...] = (
                Parca(
                    kimlik=f"dv:{c.dv}",
                    kaynak=DOCX_SLUG,
                    mutercim=MUTERCIM_DOCX,
                    metin=metni,
                    ham_dosya=f"{DOCX_SLUG}/{BIRLESIK_AD}",
                    no=None,
                    yer=f"cilt{d.cilt}/p{d.paragraf}",
                ),
            )
            uyarilar = (*ocr_uyarilari(metni), *c.uyarilar, *ek)
        else:
            parcalar = tuple(
                Parca(
                    kimlik=f"f:{h}",
                    kaynak=SLUG,
                    mutercim=MUTERCIM_FAWAZ,
                    metin=yuvalar[h].metin,
                    ham_dosya=HAM_DOSYA,
                    no=str(h),
                    yer=f"yuva{h}",
                )
                for h in sorted(c.yuvalar)
                if yuvalar[h].metin
            )
            uyarilar = (*c.uyarilar, *ek)
        if not parcalar:
            baglantilar.append(Baglanti(k))
            continue
        nedenler = c.nedenler if not ek else (*c.nedenler, "elle_isaretli")
        baglantilar.append(
            Baglanti(
                k,
                parcalar,
                c.sinyaller,
                nedenler=tuple(dict.fromkeys(nedenler)),
                uyarilar=tuple(dict.fromkeys(uyarilar)),
            )
        )
    ayrinti: dict[str, object] = {
        "fawaz_yuva": len(yuvalar),
        "fawaz_bos_ya_da_yer_tutucu": sum(1 for y in yuvalar.values() if y.ham_bos),
        "davudoglu_birim": len(dvler),
        "davudoglu_f_olan_birim": sum(1 for d in dvler if d.fuad is not None),
        "davudoglu_fuad_sayisi": len({d.fuad for d in dvler if d.fuad is not None}),
        "doldurma": dict(sorted(sayac.items())),
        "kullanilmayan_dolu_yuva": sum(
            1 for h, y in yuvalar.items() if y.metin and h not in kullanilan
        ),
    }
    return baglantilar, sorted(cevirisiz), ayrinti
