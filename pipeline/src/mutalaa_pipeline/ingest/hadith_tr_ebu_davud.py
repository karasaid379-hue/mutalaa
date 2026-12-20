# ruff: noqa: RUF001
"""Sunen-i Ebu Davud Tercume ve Serhi (Samil Yayinevi; taranmis metin): cikarim ve esleme.

Iki tarama vardir ve ikisi de ayni baskinin metnidir: ana dosya (`sunen-ebu-davud_djvu.txt`) ve
yedek (`yedek-ebu-davud_djvu.txt`). Hadis satirlari "123 . . . ." (numara ve nokta dizisi) ile
baslar; numaralar artan koşular olarak okunur, eksikler komsu numaralar arasinda aranir. Her
birim, tahric (kaynak gosterme) satirinda ya da izah basliginda kesilir. Iki taramadan fawazahmed0
Turkce taniginla daha cok ortusen alinir; her birim tek taramadan gelir ve `source_id` gercek
taramayi gosterir.

Mutercimler dosyada adlariyla belirtilmemistir ("Hazirlayanlar"); mutercim `belirsiz` yazilir.

Sinyaller (en az ikisi `kesin`): `numara`, `tanik` (fawazahmed0 benzerligi), `icerik` (ozel ad
iskeletleri), `okuma` (karar tablosunda elle dogrulanmis yonlendirme). Elle kararlar
`hadith_tr_kararlar.json` dosyasindadir: `yonlendirme` (kayit -> Turkce numara; numara ve tanik
birlikte yanilan siralar), `kesim` (satir araligi), `uyari`.
"""

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from itertools import pairwise
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Parca,
    karar_sozlugu,
    metin_listesi,
)
from mutalaa_pipeline.ingest.hadith_tr_ocr import (
    TanikBenzerligi,
    ocr_uyarilari,
    satirlar,
    satirlardan,
)
from mutalaa_pipeline.ingest.hadith_tr_tirmizi import AdSinyali

SLUG: Final = "ebu-davud-samil"
YEDEK_SLUG: Final = "ebu-davud-samil-yedek"
ANA_DOSYA: Final = "sunen-ebu-davud_djvu.txt"
YEDEK_DOSYA: Final = "yedek-ebu-davud_djvu.txt"
MUTERCIM: Final = "belirsiz"

_GUCLU: Final = re.compile(
    r"^[^0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]{0,4}([0-9]{1,4})(?:\s?[-–]\s?([0-9]{1,4}))?\s?[.,:]?\s?"
    r"(?:(?:[.·•,]\s?){2,}|…)"
)
_ZAYIF: Final = re.compile(
    r"^[^0-9A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]{0,4}([0-9]{1,4})(?:\s?[-–]\s?([0-9]{1,4}))?\s?"
    r"(?=[.,:;)\]!'\"*]|\s+[A-ZÇĞİÖŞÜ.(\"]|$)"
)
_BOZUK: Final = re.compile(
    r"^[^0-9A-Za-zÇĞİÖŞÜçğıöşü]{0,4}[0-9OoSsIlBZ]{3,4}\s?[.,]?\s?(?:(?:[.·•]\s?){2,}|…)"
)
_ACIKLAMA: Final = re.compile(
    r"^\W{0,3}((A[çc]|a[çc]|AÇ)[ıi]k[l1I](ama|AMA)(lar|LAR)?"
    r"|H[üu]k[üu]mler|HÜKÜMLER|Baz[ıi] H[üu]k[üu]mler)"
)
_TAHRIC: Final = re.compile(
    r"^[\[\(]?[0-9]{0,4}[\]\)]?\s*(Buh[aâ]r[iîı]|M[üu]slim|Tirmiz[iîı]|Nes[aâ][iîı]|[İI]bn M[aâ]c"
    r"|Ahmed b\. ?Hanbel|D[aâ]rim|Muvatta|M[aâ]lik,|Dârakutn|Beyhak|H[aâ]kim|Ebu Davud|Ebû Dâvûd)"
)
_TAHRIC_NOTU: Final = re.compile(
    r"^[\[\(]?[0-9]{0,4}[\]\)]?\s*(Ebu Davud|Ebû Dâvûd|Ebu Dâvûd|Ebû Davud)\W{0,3}\s*"
    r"(der|dedi|demiş|söyle|diyor|şöyle|ise|bu |ve |şu |ra)",
    re.I,
)
_BAB_NO: Final = re.compile(r"^\W{0,3}[0-9]{1,3}\s?\.\s+[A-ZÇĞİÖŞÜ][^\n]{3,140}$")
_SAYFA: Final = re.compile(r"^\W{0,3}[0-9]{1,4}\W{0,3}$")
_ALT_BASLIK: Final = re.compile(r"^\W{0,3}[0-9]{0,3}\s?[.\-]?\s?[^a-zçğıöşü]{4,80}$")
_BAB_SONU: Final = re.compile(r"(Bab[ıi]|BABI)\W*$")
_TIRE_SONU: Final = re.compile(r"(?<=[^\W0-9_])[-¬]\s*\n\s*(?=[a-zçğıöşü])")
_BAS_NUMARA: Final = re.compile(r"^\W{0,4}[0-9]{1,4}(\s?[-–]\s?[0-9]{1,4})?[\s.,:…·•]*")
_BAS_BOZUK_NUMARA: Final = re.compile(r"^\W{0,4}[0-9lIL|]{1,4}\s?(?:[.·•,]\s?){2,}")
_DIPNOT_NO: Final = re.compile(r"(?:£|\|\s?|(?<![^\W0-9_])[frT])[0-9]{2,4}[\]\)|]?(?![0-9])")
_KOSELI_NO: Final = re.compile(r"\[\s?[0-9]{1,4}\s?\]|\|\s?[0-9]{1,4}\s?[|)\]]")
_NOT_BASI: Final = re.compile(r"\bSind[iî]\s*:|\bZev[âa]id'de\s*(?:[:,]|şöyle\s+denil)")
_EN_AZ_KOSU: Final = 4
_KOSU_ATLAMA: Final = 25
_KOSU_SATIR: Final = 3000
_EN_COK_EKSIK: Final = 60
_PENCERE_SATIR: Final = 1200
_EN_COK_SATIR: Final = 120
_TARAMA_PENCERE: Final = 200


@dataclass(frozen=True)
class Birim:
    n: int
    satir: int  # 0 tabanli ilk satir
    bitis: int  # son satir + 1
    tur: str  # guclu | zayif | sirayla | kapsam
    sinir: str  # sonraki-hadis | aciklama | kesildi


@dataclass
class _Kosu:
    uyeler: list[tuple[int, int]]
    son: int


def _kosular_bul(adaylar: Sequence[tuple[int, int]]) -> dict[int, int]:
    """Artan numara kosularindan en az dort uyeli olanlar; numara -> satir."""
    kosular: list[_Kosu] = []
    for i, n in adaylar:
        for r in kosular[-6:][::-1]:
            if 0 < n - r.son <= _KOSU_ATLAMA and i - r.uyeler[-1][0] < _KOSU_SATIR:
                r.uyeler.append((i, n))
                r.son = n
                break
        else:
            kosular.append(_Kosu([(i, n)], n))
    kabul: dict[int, int] = {}
    for r in sorted(
        (r for r in kosular if len(r.uyeler) >= _EN_AZ_KOSU), key=lambda r: -len(r.uyeler)
    ):
        for i, n in r.uyeler:
            kabul.setdefault(n, i)
    return kabul


def birimleri(L: Sequence[str], n_max: int) -> dict[int, Birim]:
    """Numarali hadis birimleri (numara -> satir araligi); `L` kirpilmis satirlardir."""
    guclu = []
    for i, s in enumerate(L):
        m = _GUCLU.match(s)
        if m and 1 <= int(m.group(1)) <= n_max + 6:
            guclu.append((i, int(m.group(1))))
    kabul = _kosular_bul(guclu)
    tur = dict.fromkeys(kabul, "guclu")
    yer = dict(kabul)
    kapsar: dict[int, list[int]] = {}

    def aralik(n: int, i: int) -> None:
        m = _GUCLU.match(L[i])
        if m and m.group(2) and n < int(m.group(2)) <= n + 8:
            kapsar[n] = list(range(n + 1, int(m.group(2)) + 1))

    for n, i in kabul.items():
        aralik(n, i)
    kapsanan = {x for v in kapsar.values() for x in v}
    dolu = set(yer.values())
    nolar = [0, *sorted(kabul), n_max + 6]
    for n1, n2 in pairwise(nolar):
        eksik = [x for x in range(n1 + 1, min(n2, n_max + 1)) if x not in kapsanan]
        if not eksik or len(eksik) > _EN_COK_EKSIK:
            continue
        i1 = kabul.get(n1)
        i2 = kabul.get(n2)
        if i1 is not None and i2 is not None and 0 < i2 - i1 < 4000:
            alanlar = [(i1 + 1, i2)]
        else:
            alanlar = []
            if i1 is not None:
                alanlar.append((i1 + 1, min(len(L), i1 + _PENCERE_SATIR)))
            if i2 is not None:
                alanlar.append((max(0, i2 - _PENCERE_SATIR), i2))
        for lo, hi in alanlar:
            son = lo - 1
            for x in eksik:
                if x in yer:
                    continue
                for j in range(son + 1, hi):
                    m = _ZAYIF.match(L[j]) or _GUCLU.match(L[j])
                    if m and int(m.group(1)) == x and j not in dolu:
                        yer[x], tur[x] = j, "zayif"
                        dolu.add(j)
                        son = j
                        aralik(x, j)
                        break
        kalan = [x for x in eksik if x not in yer]
        if kalan and i1 is not None and i2 is not None and 0 < i2 - i1 < 4000:
            bozuk = [j for j in range(i1 + 1, i2) if j not in dolu and _BOZUK.match(L[j])]
            if len(bozuk) == len(kalan):
                for x, j in zip(kalan, bozuk, strict=True):
                    yer[x], tur[x] = j, "sirayla"
                    dolu.add(j)
    baslar = sorted((i, n) for n, i in yer.items())
    sonuc: dict[int, Birim] = {}
    for k, (i, n) in enumerate(baslar):
        son = baslar[k + 1][0] if k + 1 < len(baslar) else len(L)
        bitis, sinir = son, "sonraki-hadis"
        for j in range(i + 1, min(son, i + _TARAMA_PENCERE)):
            if _ACIKLAMA.match(L[j]):
                bitis, sinir = j, "aciklama"
                break
        if sinir == "sonraki-hadis" and son - i > _EN_COK_SATIR:
            bitis, sinir = i + _EN_COK_SATIR, "kesildi"
        sonuc[n] = Birim(n, i, bitis, tur[n], sinir)
    for n, ek in kapsar.items():
        for x in ek:
            if x not in sonuc and n in sonuc:
                b = sonuc[n]
                sonuc[x] = Birim(x, b.satir, b.bitis, "kapsam", b.sinir)
    return {n: b for n, b in sonuc.items() if 1 <= n <= n_max}


def temizle(parcalar: Sequence[str]) -> str:
    """Tahric satirindan once kesilen, alt basliklari ve dipnot numaralari atilmis cevirisi."""
    L = [x for x in parcalar if x]
    kes = len(L)
    for j in range(1, len(L)):
        if _TAHRIC.match(L[j]) and not _TAHRIC_NOTU.match(L[j]):
            kes = j
            break
    L = L[:kes]
    while len(L) > 1 and (
        _ALT_BASLIK.match(L[-1])
        or _BAB_SONU.search(L[-1])
        or _BAB_NO.match(L[-1])
        or _SAYFA.match(L[-1])
    ):
        L.pop()
    t = "\n".join(L)
    t = _TIRE_SONU.sub("", t)
    t = _BAS_NUMARA.sub("", t, count=1)
    t = _BAS_BOZUK_NUMARA.sub("", t, count=1)
    t = _DIPNOT_NO.sub("", t)
    t = _KOSELI_NO.sub("", t)
    return " ".join(t.split())


def birim_metni(L: Sequence[str], b: Birim) -> str:
    return _not_kes(temizle(L[b.satir : b.bitis]))


def _not_kes(metin: str) -> str:
    m = _NOT_BASI.search(metin, 20)
    return metin[: m.start()].strip() if m else metin


@dataclass(frozen=True)
class _Kesim:
    kaynak: str
    bas: int | None
    son: int | None


def _kesimler(deger: object, ad: str) -> _Kesim:
    if not isinstance(deger, dict) or deger.get("kaynak") not in ("A", "B"):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} kaynak A ya da B olmali")
    bas, son = deger.get("bas"), deger.get("son")
    if (bas is None) != (son is None) or not all(
        type(x) is int for x in (bas, son) if x is not None
    ):
        raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} bas ve son tam sayi olmali")
    return _Kesim(str(deger["kaynak"]), bas, son)


def esle(
    ocr_ana: str,
    satirlar_yedek: Mapping[int, str],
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
    la = [s.strip() for s in satirlar(ocr_ana)]
    lb = [s.strip() for s in satirlardan(satirlar_yedek)]
    ua, ub = birimleri(la, n_max), birimleri(lb, n_max)
    ad_sinyali = AdSinyali(arapca)
    tanik_no = {int(k): v for k, v in tanik.items() if k.isascii() and k.isdigit()}
    metin_a = {n: birim_metni(la, b) for n, b in ua.items()}
    metin_b = {n: birim_metni(lb, b) for n, b in ub.items()}
    benzerlik = TanikBenzerligi({**metin_b, **metin_a}, tanik_no)

    def numara_of(k: ArapcaKayit) -> int | None:
        if k.id_in_book in yonlendirme:
            n = yonlendirme[k.id_in_book]
            if type(n) is not int:
                raise GirdiHatasi(f"yonlendirme: idInBook {k.id_in_book} hedefi tam sayi degil")
            return n
        return k.basili_tam[0] if k.basili_tam else None

    grup: dict[int, list[ArapcaKayit]] = {}
    for k in arapca:
        hedef = numara_of(k)
        if hedef is not None:
            grup.setdefault(hedef, []).append(k)
    secim: dict[int, tuple[str, str, str]] = {}  # numara -> (kaynak, metin, yer)
    for n in grup:
        zorla = next((kesim[k.id_in_book] for k in grup[n] if k.id_in_book in kesim), None)
        if zorla is not None:
            liste = la if zorla.kaynak == "A" else lb
            if zorla.bas is None or zorla.son is None:
                raise GirdiHatasi("kesim: bas ve son gerekli")
            m = _not_kes(temizle([x for x in liste[zorla.bas : zorla.son]]))
            secim[n] = (zorla.kaynak, m, f"satir {zorla.bas + 1}-{zorla.son}")
            continue
        adaylar: list[tuple[float, bool, str, str, str]] = []
        for kaynak, metinler, birimler in (("A", metin_a, ua), ("B", metin_b, ub)):
            if metinler.get(n):
                b = birimler[n]
                adaylar.append(
                    (
                        round(benzerlik.puan(metinler[n], n), 2),
                        kaynak == "B",
                        kaynak,
                        metinler[n],
                        f"satir {b.satir + 1}-{b.bitis}",
                    )
                )
        if adaylar:
            en = max(adaylar, key=lambda a: (a[0], a[1]))
            secim[n] = (en[2], en[3], en[4])
    ad_onbellek: dict[int, set[str]] = {}
    baglantilar: list[Baglanti] = []
    for k in arapca:
        hedef = numara_of(k)
        s = secim.get(hedef) if hedef is not None else None
        if k.id_in_book in cevirisiz or s is None or hedef is None or not s[1]:
            baglantilar.append(Baglanti(k))
            continue
        kaynak, metin, yer = s
        if hedef not in ad_onbellek:
            ad_onbellek[hedef] = ad_sinyali.adlar(metin)
        sin: list[str] = []
        if hedef in k.basili_tam and k.id_in_book not in yonlendirme:
            sin.append("numara")
            if benzerlik.uyuyor(metin, hedef):
                sin.append("tanik")
        if ad_sinyali.uyuyor(ad_onbellek[hedef], k.id_in_book):
            sin.append("icerik")
        if k.id_in_book in yonlendirme:
            sin.append("okuma")
        yedek = kaynak == "B"
        parca = Parca(
            kimlik=f"{kaynak}:{hedef}",
            kaynak=YEDEK_SLUG if yedek else SLUG,
            mutercim=MUTERCIM,
            metin=metin,
            ham_dosya=YEDEK_SLUG + "/" + YEDEK_DOSYA if yedek else ANA_DOSYA,
            no=None if yedek else str(hedef),
            yer=yer,
        )
        uyarilar = [*ocr_uyarilari(metin), *metin_listesi(uyari.get(k.id_in_book))]
        if yedek:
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
        "yedek_eksik": sorted(set(range(1, n_max + 1)) - set(ub)),
        "yedek_tarama_birim": sum(1 for s in secim.values() if s[0] == "B"),
        "kesim_karari": sorted(kesim),
        "yonlendirme_karari": sorted(yonlendirme),
    }
    return baglantilar, sorted(cevirisiz), ayrinti
