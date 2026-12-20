# ruff: noqa: RUF001
"""Sunen-i Ibn Mace, Haydar Hatipoglu cevirisi (taranmis metin): cikarim ve Arapca ile esleme.

Iki tarama vardir ve ikisi de ayni cevirinin (Kahraman Yayinlari) metnidir: ana dosya
(`sunen-ibn-mace_djvu.txt`, tek parca) ve yedek (`sunen-ibni-mace-01..10`, on cilt). Numarali
hadis satirlari, artan numara zinciri olarak bulunur; zincirde olmayan numaralar bulanik
rakam eslemesi ve ravi giris satiri sayimiyla doldurulur. Hadis tercumesi izah, not ya da bab
basligina kadar surer. Ana taramada hadis yoksa ya da tarama bozuksa yedek tarama kullanilir;
her birim tek taramadan gelir ve `source_id` gercek taramayi gosterir.

Sinyaller (en az ikisi `kesin`): `numara` (Turkce numara = Arapca kaydin basili numarasi),
`tanik` (fawazahmed0 Turkce metni birimde kapsaniyor), `icerik` (ozel ad iskeletleri),
`yapi` (bab dizisi hizasi), `okuma` (karar tablosunda elle dogrulanmis yonlendirme).

Metin duzeltilmez. Elle karar verilen durumlar `hadith_tr_kararlar.json` dosyasindadir:
`yonlendirme` (kayit -> numara), `kesim` (satir araligi), `uyari`.
"""

import bisect
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Final

from rapidfuzz.distance import Levenshtein

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.hadis_kaynaklari import BIRLESIK_AD
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Parca,
    karar_sozlugu,
    metin_listesi,
)
from mutalaa_pipeline.ingest.hadith_tr_ocr import (
    TanikBenzerligi,
    aksan_orani,
    arapca_harf_orani,
    bab_hizala,
    ocr_uyarilari,
    satirlar,
    satirlardan,
)
from mutalaa_pipeline.ingest.hadith_tr_tirmizi import AdSinyali

SLUG: Final = "ibn-mace-hatipoglu"
OCR2_SLUG: Final = "ibn-mace-hatipoglu-ocr2"
OCR_DOSYA: Final = "sunen-ibn-mace_djvu.txt"
OCR2_BIRLESIK: Final = BIRLESIK_AD
FAWAZ_SLUG: Final = "hadis-fawaz-tr-sunen"
MUTERCIM: Final = "Haydar Hatipoğlu"

_HARF: Final = str.maketrans(
    {
        "O": "0",
        "o": "0",
        "I": "1",
        "l": "1",
        "ı": "1",
        "İ": "1",
        "|": "1",
        "S": "5",
        "B": "8",
        "Z": "2",
    }
)
_AD: Final = re.compile(
    r"^[\s«»\"'*.,•\-\^]{0,4}([0-9OoIlı|SBZ](?:[0-9OoIlı|SBZ]| (?=[0-9])){0,4})"
    r"\s*(?:[\)\}]|\](?=\s)|\s\))\s*(.*)$"
)
_GEVSEK: Final = re.compile(
    r"^\s*[^0-9A-Za-z]{0,3}([0-9OoIlSBZ][^\s\)\}\]]{0,7}?)\s*"
    r"(?:[\)\}]|\s(?=[A-ZÂÇĞİÖŞÜ'(«\"]))"
)
_RAVI: Final = re.compile(r"\(\s*Rad")
_IZAH: Final = re.compile(
    r"^\s*[^A-Za-z]{0,4}(?:[İIlı1]\s?z\s?a\s?h|A\s?Ç\s?I\s?K\s?L\s?A|Açıklama)", re.I
)
_NOT: Final = re.compile(r"^\s*(?:Not\b|NOT\b|Zevâ?id|Zevaid)", re.I)
_BU_BAB: Final = re.compile(r"^\s*Bu\s+(?:Bâ?b|hadis)", re.I)
_BAB_NO: Final = re.compile(r"^\s*([0-9OIl]{1,3})\s*[-—–=]+\s*(.*)$")
_BAB_SOZU: Final = re.compile(r"B\s?[aâ]\s?b\s?[ıiIl1]")
_BASLIK: Final = re.compile(
    r"^\s*(?:B[âa]b\s*:?\s*[0-9]+.*|.*K[İI]T[ÂA]B[ÜU].*[0-9]+\s*|[0-9]+\.?\s*S[ÜU]NEN.?[İI].*"
    r"|S[ÜU]NEN.?[İI].*|\W*[0-9]*\W*)$"
)
_TOPLU: Final = re.compile(
    r"(?:\b(?:(?:[İI]ki|[ÜU]ç|D[öo]rt|Beş|Alt[ıi]|Bu\s+[Bb]a?[âa]?bda\s+Ge[çc]en)\s+)?"
    r"Had[iîİ]s(?:-i [ŞS]erif)?(?:in|lerin|[İI]N|LER[İI]N)\s+"
    r"(?:[İI]z[aâ]h[ıi]?|[İI]ZAHI|A[çc][ıi]klamas[ıi])\b)|(?:\s[İI]ZAHI?\s)"
)
# Mutercimin notu ya da bir sonraki kitabin basligi tercumenin icine girmis.
_NOT_BASI: Final = re.compile(
    r"\bZev[âa]id'de\s*(?:[:,]|şöyle\s+denil)|\bSind[iî]\s*:"
    r"|\b[A-ZÇĞİÖŞÜÂ]{3,}(?: [A-ZÇĞİÖŞÜÂ]+)* K[İI]T[ÂA]BI\b"
)
_SON_BASLIK: Final = re.compile(
    r"\s+(?:TERCEMES[İI]|HAD[İI]SLER[İI]N.*|HAD[İI]S[İI]N TERCEMES[İI].*)\s*$"
)
_ISARET: Final = re.compile(r"^\s*[^0-9A-Za-z]{0,4}[0-9OoIlSBZ ]{1,5}\s*[\)\}]\s*")
_BOSLUK: Final = re.compile(r"\s+")
_ZINCIR_PENCERESI: Final = 40
_ASIRI_UZUN: Final = 1500
_ASIRI_UZUN_ORAN: Final = 4
_AKSAN_ALT: Final = 0.01
_AKSAN_UST: Final = 0.02


@dataclass(frozen=True)
class Birim:
    n: int
    satir: int  # 0 tabanli ilk satir
    bitis: int  # son satir + 1
    bas: int  # ilk satirda numara isaretinden sonraki konum
    yol: str  # zincir | gevsek | ravi
    neden: str  # sinirin nedeni


def _adaylar(satir_listesi: Sequence[str], n_max: int) -> list[tuple[int, int, int, bool]]:
    sonuc: list[tuple[int, int, int, bool]] = []
    for i, s in enumerate(satir_listesi):
        m = _AD.match(s)
        if m is None:
            continue
        ham = m.group(1).replace(" ", "")
        if not any(c.isdigit() for c in ham):
            continue
        t = ham.translate(_HARF)
        if t.isascii() and t.isdigit() and 1 <= int(t) <= n_max:
            sonuc.append((i, int(t), m.start(2), ham != t))
    return sonuc


def _zincir(adaylar: Sequence[tuple[int, int, int, bool]]) -> list[tuple[int, int, int, bool]]:
    """Kesin artan, numara farki sinirli, en yuksek puanli alt dizi (numarali satir zinciri)."""
    en: dict[int, tuple[float, int]] = {}
    geri: list[int | None] = [None] * len(adaylar)
    puan = [0.0] * len(adaylar)
    for k, (i, n, _, bozuk) in enumerate(adaylar):
        best: tuple[float, int | None] = (0.0, None)
        for m in range(max(1, n - _ZINCIR_PENCERESI), n):
            if m in en:
                j = en[m][1]
                p = en[m][0] - 0.02 * (n - m - 1) - min((i - adaylar[j][0]) / 5000.0, 0.5)
                if p > best[0]:
                    best = (p, j)
        puan[k] = best[0] + (0.9 if bozuk else 1.0)
        geri[k] = best[1]
        if n not in en or puan[k] > en[n][0]:
            en[n] = (puan[k], k)
    if not adaylar:
        return []
    k0: int | None = max(range(len(adaylar)), key=lambda x: puan[x])
    yol: list[tuple[int, int, int, bool]] = []
    while k0 is not None:
        yol.append(adaylar[k0])
        k0 = geri[k0]
    return yol[::-1]


def _bab_mi(L: Sequence[str], i: int) -> bool:
    if _BAB_NO.match(L[i]) is None:
        return False
    bas = " ".join(x for x in L[i : i + 6] if x.strip())[:300]
    return _BAB_SOZU.search(bas) is not None


def _giris(L: Sequence[str], i: int) -> bool:
    s = L[i]
    if not s.strip() or (i and L[i - 1].strip()):
        return False
    bas = " ".join(L[i : i + 3])
    return bool(_RAVI.search(s[:90])) and (
        "rivayet" in bas or re.search(r"['’]?(den|dan)\b\s*[:;]?", bas[:160]) is not None
    )


def birimleri(L: Sequence[str], n_max: int) -> dict[int, Birim]:
    """Numarali hadis birimleri (numara -> satir araligi)."""
    zincir = _zincir(_adaylar(L, n_max))
    yer: dict[int, tuple[int, int, str]] = {n: (i, b2, "zincir") for i, n, b2, _ in zincir}

    def bosluklar() -> list[list[int]]:
        k: list[list[int]] = []
        for n in range(1, n_max + 1):
            if n in yer:
                continue
            if k and n == k[-1][-1] + 1:
                k[-1].append(n)
            else:
                k.append([n])
        return k

    def komsu(n: int) -> tuple[int, int]:
        a = max([yer[m][0] for m in yer if m < n] or [0])
        b = min([yer[m][0] for m in yer if m > n] or [len(L)])
        return a, b

    for ks in bosluklar():  # gevsek rakam eslemesi
        a, b = komsu(ks[0])
        son = a
        for n in ks:
            en: tuple[int, int, int] | None = None
            for i in range(son + 1, b):
                m = _GEVSEK.match(L[i])
                if m is None or len(L[i]) < 12:
                    continue
                t = re.sub(r"[^0-9]", "", m.group(1).translate(_HARF))
                if not t:
                    continue
                d = Levenshtein.distance(t, str(n))
                if d > (1 if len(str(n)) < 4 else 2) or (d and len(str(n)) < 3):
                    continue
                if en is None or d < en[0]:
                    en = (d, i, m.end())
            if en:
                yer[n] = (en[1], en[2], "gevsek")
                son = en[1]
    for ks in bosluklar():  # ravi giris satiri sayisi tam tutarsa
        a, b = komsu(ks[0])
        aday = [i for i in range(a + 2, b) if _giris(L, i) and _AD.match(L[i]) is None]
        if len(aday) == len(ks):
            for n, i in zip(ks, aday, strict=True):
                yer[n] = (i, 0, "ravi")
    sira = sorted(yer.items(), key=lambda kv: kv[1][0])
    sonuc: dict[int, Birim] = {}
    for idx, (n, (i, bas, yol)) in enumerate(sira):
        sonraki = sira[idx + 1][1][0] if idx + 1 < len(sira) else len(L)
        j, neden = i + 1, "sonraki-numara"
        while j < sonraki:
            s = L[j]
            if _IZAH.match(s):
                neden = "izah"
            elif _NOT.match(s):
                neden = "not"
            elif _bab_mi(L, j):
                neden = "bab"
            elif _BU_BAB.match(s):
                neden = "bu-bab"
            else:
                j += 1
                continue
            break
        sonuc[n] = Birim(n, i, j, bas, yol, neden)
    return sonuc


def temiz(parcalar: Sequence[str]) -> str:
    """Sayfa ustbilgisi, bab basligi ve Arapca baskin satirlari atilir; bosluklar sikilir."""
    cikti: list[str] = []
    for s in parcalar:
        t = s.replace("‏", "").strip()
        if not t or _BASLIK.match(t) or arapca_harf_orani(t) > 0.3:
            continue
        cikti.append(t)
    return _BOSLUK.sub(" ", " ".join(cikti))


def _kes(L: Sequence[str], bas: int, son: int) -> list[str]:
    j = bas + 1
    while j < son:
        if _IZAH.match(L[j]) or _NOT.match(L[j]) or "Hâl Tercemeleri" in L[j]:
            break
        j += 1
    return list(L[bas:j])


def birim_metni(L: Sequence[str], b: Birim) -> str:
    return temiz([L[b.satir][b.bas :], *L[b.satir + 1 : b.bitis]])


def _toplu_kes(metin: str) -> str:
    kesim = len(metin)
    for desen in (_TOPLU, _NOT_BASI):
        m = desen.search(metin, 20)
        if m:
            kesim = min(kesim, m.start())
    return metin[:kesim].strip()


def _son_temizlik(metin: str) -> str:
    return _SON_BASLIK.sub("", _toplu_kes(metin))


@dataclass(frozen=True)
class _Kesim:
    kaynak: str
    bas: int | None
    son: int | None
    kes: bool


def _kesimler(deger: object, ad: str) -> _Kesim:
    if not isinstance(deger, dict) or deger.get("kaynak") not in ("A", "B"):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} kaynak A ya da B olmali")
    bas, son = deger.get("bas"), deger.get("son")
    if (bas is None) != (son is None) or not all(
        type(x) is int for x in (bas, son) if x is not None
    ):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} bas ve son tam sayi olmali")
    return _Kesim(str(deger["kaynak"]), bas, son, deger.get("kes") is True)


@dataclass(frozen=True)
class _Secim:
    kaynak: str  # A | B
    metin: str
    yer: str
    kesim: bool = False


def esle(
    ocr_a: str,
    satirlar_b: Mapping[int, str],
    arapca: Sequence[ArapcaKayit],
    tanik: Mapping[str, str],
    kararlar: dict[str, object],
) -> tuple[list[Baglanti], list[int], dict[str, object]]:
    """Her Arapca kayda baglanti, cevirisiz listesi ve ayrinti."""
    cevirisiz = karar_sozlugu(kararlar, "cevirisiz")
    yonlendirme = karar_sozlugu(kararlar, "yonlendirme")
    uyari = karar_sozlugu(kararlar, "uyari")
    kesim = {k: _kesimler(v, f"kesim {k}") for k, v in karar_sozlugu(kararlar, "kesim").items()}
    bilinen = {k.id_in_book for k in arapca}
    for ad, sozluk in (("cevirisiz", cevirisiz), ("yonlendirme", yonlendirme), ("kesim", kesim)):
        if not set(sozluk) <= bilinen:
            raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} bilinmeyen idInBook iceriyor")
    n_max = max(n for k in arapca for n in k.basili_tam)
    la, lb = satirlar(ocr_a), satirlardan(satirlar_b)
    ua, ub = birimleri(la, n_max), birimleri(lb, n_max)
    ad_sinyali = AdSinyali(arapca)
    tanik_no = {int(k): v for k, v in tanik.items() if k.isascii() and k.isdigit()}
    benzerlik = TanikBenzerligi({n: birim_metni(la, b) for n, b in ua.items()}, tanik_no)
    # Turkce bab gruplari (ana taramada bab basligi satirlari)
    bab_satirlari = [i for i in range(len(la)) if _bab_mi(la, i)]
    gruplar: list[list[int]] = []
    onceki_bab: int | None = None
    for n, b in sorted(ua.items(), key=lambda kv: kv[1].satir):
        s = bisect.bisect_right(bab_satirlari, b.satir) - 1
        if s != onceki_bab or not gruplar:
            gruplar.append([])
            onceki_bab = s
        gruplar[-1].append(n)
    yapi = bab_hizala(gruplar, arapca)

    def numara_of(k: ArapcaKayit) -> int | None:
        if k.id_in_book in yonlendirme:
            n = yonlendirme[k.id_in_book]
            if type(n) is not int:
                raise GirdiHatasi(f"yonlendirme: idInBook {k.id_in_book} hedefi tam sayi degil")
            return n
        return k.basili_tam[0] if k.basili_tam else None

    def metin_al(kaynak: str, n: int) -> tuple[str, str] | None:
        liste, birimler = (la, ua) if kaynak == "A" else (lb, ub)
        b = birimler.get(n)
        if b is None:
            return None
        return birim_metni(liste, b), f"satir {b.satir + 1}-{b.bitis}"

    def kesimli(kaynak: str, ilk: _Kesim) -> tuple[str, str]:
        liste = la if kaynak == "A" else lb
        if ilk.bas is None or ilk.son is None:
            raise GirdiHatasi("kesim: bas ve son gerekli")
        satir_listesi = _kes(liste, ilk.bas, ilk.son) if ilk.kes else list(liste[ilk.bas : ilk.son])
        return _ISARET.sub("", temiz(satir_listesi), count=1), f"satir {ilk.bas + 1}-{ilk.son}"

    grup: dict[int, list[ArapcaKayit]] = {}
    for k in arapca:
        hedef = numara_of(k)
        if hedef is not None:
            grup.setdefault(hedef, []).append(k)
    arapca_uzunluk = {n: sum(len(k.metin) for k in ks) for n, ks in grup.items()}
    tr_ad: dict[tuple[str, int], set[str]] = {}

    def sinyaller(k: ArapcaKayit, n: int, kaynak: str, metin: str) -> list[str]:
        anahtar = (kaynak, n)
        if anahtar not in tr_ad:
            tr_ad[anahtar] = ad_sinyali.adlar(metin)
        s: list[str] = []
        if n in k.basili_tam and k.id_in_book not in yonlendirme:
            s.append("numara")
            if benzerlik.uyuyor(metin, n):
                s.append("tanik")
        if kaynak == "A" and yapi.get(n) == k.id_in_book:
            s.append("yapi")
        if ad_sinyali.uyuyor(tr_ad[anahtar], k.id_in_book):
            s.append("icerik")
        return s

    secim: dict[int, _Secim] = {}
    for n, ks in grup.items():
        zorla = next((kesim[k.id_in_book] for k in ks if k.id_in_book in kesim), None)
        if zorla is not None:
            if zorla.bas is None:
                al = metin_al(zorla.kaynak, n)
                if al is None:
                    raise GirdiHatasi(f"kesim: {zorla.kaynak} taramasinda {n} numarali birim yok")
                secim[n] = _Secim(zorla.kaynak, _ISARET.sub("", al[0], count=1), al[1], True)
            else:
                m, yer = kesimli(zorla.kaynak, zorla)
                secim[n] = _Secim(zorla.kaynak, m, yer, True)
            continue
        adaylar = [(x, metin_al(x, n)) for x in ("A", "B")]
        mevcut = [(x, a) for x, a in adaylar if a is not None]
        if not mevcut:
            continue
        secilen = mevcut[0]
        for x, a in mevcut:
            if set(sinyaller(ks[0], n, x, a[0])) - {"numara"}:
                secilen = (x, a)
                break
        secim[n] = _Secim(secilen[0], secilen[1][0], secilen[1][1])
    # asiri uzun ya da aksani dusmus ana tarama metni yerine yedek tarama
    degisen_uzun: list[int] = []
    degisen_aksan: list[int] = []
    for no, sc in list(secim.items()):
        if sc.kaynak != "A" or sc.kesim or no not in ub:
            continue
        yedek = metin_al("B", no)
        if yedek is None:
            continue
        t = _toplu_kes(yedek[0])
        uzun = len(_son_temizlik(sc.metin))
        if (
            uzun > _ASIRI_UZUN
            and uzun > _ASIRI_UZUN_ORAN * max(120, arapca_uzunluk.get(no, 1))
            and 60 < len(t) < uzun / 2
        ):
            secim[no] = _Secim("B", yedek[0], yedek[1])
            degisen_uzun.append(no)
        elif (
            len(sc.metin) > 100
            and aksan_orani(sc.metin) < _AKSAN_ALT
            and aksan_orani(t) > _AKSAN_UST
            and 0.6 * len(sc.metin) < len(t) < 1.6 * len(sc.metin)
        ):
            secim[no] = _Secim("B", yedek[0], yedek[1])
            degisen_aksan.append(no)
    baglantilar: list[Baglanti] = []
    for k in arapca:
        hedef = numara_of(k)
        kay = secim.get(hedef) if hedef is not None else None
        if k.id_in_book in cevirisiz or kay is None or hedef is None:
            baglantilar.append(Baglanti(k))
            continue
        metin = _son_temizlik(kay.metin)
        if not metin:
            baglantilar.append(Baglanti(k))
            continue
        sin = sinyaller(k, hedef, kay.kaynak, kay.metin)
        if k.id_in_book in yonlendirme:
            sin.append("okuma")
        ikinci = kay.kaynak == "B"
        parca = Parca(
            kimlik=f"{kay.kaynak}:{hedef}",
            kaynak=OCR2_SLUG if ikinci else SLUG,
            mutercim=MUTERCIM,
            metin=metin,
            ham_dosya=f"{OCR2_SLUG}/{OCR2_BIRLESIK}" if ikinci else OCR_DOSYA,
            no=None if ikinci else str(hedef),
            yer=kay.yer,
        )
        uyarilar = [*ocr_uyarilari(metin), *metin_listesi(uyari.get(k.id_in_book))]
        if ikinci:
            uyarilar.append("yedek_tarama")
        baglantilar.append(
            Baglanti(
                k,
                (parca,),
                tuple(sin),
                ("tek_sinyal",) if len(sin) < 2 else (),
                tuple(dict.fromkeys(uyarilar)),
            )
        )
    ayrinti: dict[str, object] = {
        "ana_birim": len(ua),
        "yedek_birim": len(ub),
        "ana_eksik": sorted(set(range(1, n_max + 1)) - set(ua)),
        "yedek_tarama_birim": sum(1 for s in secim.values() if s.kaynak == "B"),
        "asiri_uzun_yerine_yedek": degisen_uzun,
        "aksan_yerine_yedek": degisen_aksan,
        "kesim_karari": sorted(kesim),
    }
    return baglantilar, sorted(cevirisiz), ayrinti
