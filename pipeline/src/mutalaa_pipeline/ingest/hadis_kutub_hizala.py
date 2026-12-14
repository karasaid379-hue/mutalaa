"""Kutub-i Sitte taban numaralamasi ve bab baglama (A19.7; K-53 madde 2, 4 ve 5).

Girdi: AhmedBaset kitabi (metin ve sira), fawaz kayitlari (basili numara), OpenITI yapisi (bab ve
tanik). Cikti: her AhmedBaset kaydi icin proje numarasi `n`, basili numaralar ve bab. Hepsi
belirleyicidir (ayni girdi, ayni cikti; rastgelelik ve saat yok).

KURAL ZINCIRI (olculmus sabitler `YONTEM_SURUMU` ile birlikte degisir):

1. fawaz'da ardisik ayni `ar_norm` metni tek GRUP sayilir (birlesik numara adayi).
2. Hizalama: once kesin artan tam-metin esleme zinciri; zincir bosluklari DP ile 1-1, 1-k ve k-1
   (`ratio` esikleri); sira disi benzersiz yakin esleme; iki yandaki bosluk sayisi esitse
   yalniz sira; kalan kayit komsu grubun parcasiysa `parca`.
3. Numara: kayit, hizalandigi gruplarin KESIRSIZ numaralarindan en kucugunu alir; numara baska
   kayitta kullanilmissa (bolunmus) ya da gruplarda yalniz kesirli numara varsa (ya da hizalama
   yoksa) kayit KUYRUGA girer. fawaz'da bos metinli bir yuva numarasi (fawaz'in numara sirasinda
   var, metni yok), kuyruktaki karsiliksiz kayitla OpenITI'nin ayni numarali blogunun ortusmesi
   (en az 0,5), iki yandaki atanmis numaralar arasinda kalma ve numaranin kullanilmamis olmasi
   kosullariyla birlikte saglanirsa kayda o numarayi verir (Muslim'de OpenITI numarasi Darussalam
   degildir; kullanilmaz).
4. Kuyruktakiler `idInBook` sirasiyla tabanin son numarasindan (fawaz'daki en buyuk tam numara)
   sonra yeni numara alir; hicbir numara kaymaz.
5. Bab: OpenITI blogu ayni numaraliysa ve metin uyumluysa o blokun babi; degilse benzersiz metin
   ortusmesi (en az 0,4); iki yandaki kayit ayni babdaysa sira; komsu bloklar arasi metin. Bab,
   AhmedBaset bolumunun OpenITI kitabiyla uyusmuyorsa ya da hic bulunamiyorsa BOS kalir
   (uydurulmaz; esik gevsetilmez). `bab_no` bolum icindeki siradir.
"""

import bisect
import collections
import itertools
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Final

from rapidfuzz import fuzz

from mutalaa_pipeline.ingest.hadis_kutub_oku import (
    AbKitabi,
    FawazKayit,
    OpenitiBlok,
    OpenitiYapi,
)
from mutalaa_pipeline.normalize import normalize_ar

YONTEM_ADI: Final = "kutub-hizalama"
YONTEM_SURUMU: Final = "2"

YAKIN: Final = 90.0  # fuzz.ratio: ayni metin
KAPSAMA: Final = 95.0  # fuzz.partial_ratio: biri otekinin icinde
KAPSAMA_EN_KISA: Final = 40
PARCA_EN_KISA: Final = 20
DP_AYRIK_ESIK: Final = 60.0
DP_COKLU_ESIK: Final = 85.0
DP_EN_FAZLA_K: Final = 6
DP_EN_FAZLA_HUCRE: Final = 250_000
SIRA_DISI_FARK: Final = 3.0
OPENITI_NUMARA_ESIGI: Final = 0.5
OPENITI_BAB_ESIGI: Final = 0.4
OPENITI_ADAY_ESIGI: Final = 0.25
OPENITI_YAYGIN: Final = 25  # bu kadar blokta gecen 4'lu belirtec (isnad) oy saymaz
TANIK_KAPSAMA: Final = 85.0
ARA_PENCERE: Final = 5
KITAP_EN_AZ: Final = 3  # bolumde izinli sayilmak icin gereken en az baglanmis kayit

NEDEN_KARSILIKSIZ: Final = "karsiliksiz"
NEDEN_KESIRLI: Final = "yalniz_kesirli"
NEDEN_BOLUNMUS: Final = "numara_dolu_bolunmus"
# Hizalama numarayi bos fawaz yuvasina gosteriyor ama hicbir tanik metni dogrulamiyor.
NEDEN_KANITSIZ: Final = "kanitsiz_yuva"
EK_NEDENLER: Final = (NEDEN_KARSILIKSIZ, NEDEN_KESIRLI, NEDEN_BOLUNMUS, NEDEN_KANITSIZ)

GUCLU: Final = ("tam", "yakin", "kapsama")


@dataclass(frozen=True)
class Esleme:
    j: tuple[int, ...]  # fawaz grup indeksleri
    metin: str  # tam | yakin | kapsama | zayif | yok
    sira: bool
    yol: str  # capa | dp | birlesik | bolunmus | sira_disi | yalniz_sira | parca


@dataclass
class Grup:
    metin: str  # ortak `ar_norm`; "" = bos metinli yuva
    kayitlar: list[FawazKayit]


@dataclass
class Birim:
    """Bir AhmedBaset kaydinin numara ve bab sonucu (metin ayri tutulur)."""

    # Baski okuma sirasi: AhmedBaset dosyasi mukaddimeyi (chapterId 0) SONDA tasir; `ab_oku` basa
    # alir (basili numara 1'den mukaddimeyle baslar). `id_in_book` dosya sirasini korur.
    sira: int
    id: int
    id_in_book: int
    bolum: int | None
    n: int
    ek_neden: str | None = None
    basili: tuple[str, ...] = ()  # basili numaralar (sirali, metin)
    hizalama: str | None = None
    metin_sinyali: str | None = None
    numara_kaynagi: str = "fawaz"  # fawaz | fawaz+openiti | fawaz+ingilizce
    bab_kitap: int | None = None  # OpenITI kitap sirasi
    bab_no: int | None = None
    bab_adi: str | None = None
    bab_yontemi: str | None = None
    tanik: str | None = None  # OpenITI numara tanigi: uyumlu | uyumsuz | olculemedi | ...
    ingilizce_tanigi: str | None = None  # Muslim: uyumlu | uyumsuz | tanik_bos


@dataclass
class KitapSonucu:
    birimler: list[Birim]
    ozet: dict[str, object] = field(default_factory=dict)


# --- metin sinyali ----------------------------------------------------------------------------


def metin_sinyali(a: str, b: str) -> tuple[str, float]:
    """`(duzey, ratio)`: tam | yakin | kapsama | zayif | yok."""
    if not a or not b:
        return "yok", 0.0
    if a == b:
        return "tam", 100.0
    r = float(fuzz.ratio(a, b))
    if r >= YAKIN:
        return "yakin", r
    if min(len(a), len(b)) >= KAPSAMA_EN_KISA and fuzz.partial_ratio(a, b) >= KAPSAMA:
        return "kapsama", r
    return ("zayif" if r >= DP_AYRIK_ESIK else "yok"), r


def gruplari_kur(fawaz: Sequence[FawazKayit]) -> list[Grup]:
    """Ardisik ayni (bos olmayan) metin tek grup; bos metinli her kayit kendi yuvasi."""
    gruplar: list[Grup] = []
    for k in fawaz:
        if k.norm and gruplar and gruplar[-1].metin == k.norm:
            gruplar[-1].kayitlar.append(k)
        else:
            gruplar.append(Grup(k.norm, [k]))
    return gruplar


# --- hizalama ---------------------------------------------------------------------------------


def artan_zincir(ciftler: Sequence[tuple[int, int]]) -> list[tuple[int, int]]:
    """`(i, j)` ciftlerinde iki boyutta kesin artan en uzun zincir."""
    ciftler = sorted(ciftler, key=lambda p: (p[0], -p[1]))
    uc: list[int] = []
    uc_idx: list[int] = []
    onceki: list[int | None] = [None] * len(ciftler)
    for n, (_, j) in enumerate(ciftler):
        p = bisect.bisect_left(uc, j)
        onceki[n] = uc_idx[p - 1] if p else None
        if p == len(uc):
            uc.append(j)
            uc_idx.append(n)
        else:
            uc[p], uc_idx[p] = j, n
    sonuc: list[tuple[int, int]] = []
    n_: int | None = uc_idx[-1] if uc_idx else None
    while n_ is not None:
        sonuc.append(ciftler[n_])
        n_ = onceki[n_]
    return sonuc[::-1]


def bosluk_dp(at: Sequence[str], bt: Sequence[str]) -> list[tuple[list[int], list[int]]]:
    """Bosluk ici monoton hizalama; 1-1, 1-k (birlesik) ve k-1 (bolunmus)."""
    n, m = len(at), len(bt)
    if not n or not m or n * m > DP_EN_FAZLA_HUCRE:
        return []
    en = [[0.0] * (m + 1) for _ in range(n + 1)]
    iz: list[list[tuple[int, int] | None]] = [[None] * (m + 1) for _ in range(n + 1)]
    bellek: dict[tuple[int, int, int, int], float | None] = {}

    def puan(i: int, a: int, j: int, b: int) -> float | None:
        anahtar = (i, a, j, b)
        if anahtar not in bellek:
            x = " ".join(t for t in at[i - a : i] if t)
            y = " ".join(t for t in bt[j - b : j] if t)
            bellek[anahtar] = float(fuzz.ratio(x, y)) if x and y else None
        return bellek[anahtar]

    for i in range(n + 1):
        for j in range(m + 1):
            if i == 0 and j == 0:
                continue
            # (puan, adim, a, b); adim 0: AB atla, 1: fawaz atla, 2: esle. Esitlikte ilk aday.
            adaylar: list[tuple[float, int, int, int]] = []
            if i:
                adaylar.append((en[i - 1][j], 0, 0, 0))
            if j:
                adaylar.append((en[i][j - 1], 1, 0, 0))
            if i and j:
                r = puan(i, 1, j, 1)
                if r is not None and r >= DP_AYRIK_ESIK:
                    adaylar.append((en[i - 1][j - 1] + (r - 55), 2, 1, 1))
                for k in range(2, DP_EN_FAZLA_K + 1):
                    if j >= k:
                        r = puan(i, 1, j, k)
                        if r is not None and r >= DP_COKLU_ESIK:
                            adaylar.append((en[i - 1][j - k] + (r - 55), 2, 1, k))
                    if i >= k:
                        r = puan(i, k, j, 1)
                        if r is not None and r >= DP_COKLU_ESIK:
                            adaylar.append((en[i - k][j - 1] + (r - 55), 2, k, 1))
            en_iyi = adaylar[0]
            for aday in adaylar[1:]:
                if aday[0] > en_iyi[0]:
                    en_iyi = aday
            en[i][j] = en_iyi[0]
            iz[i][j] = (en_iyi[1], en_iyi[2] * 100 + en_iyi[3])
    i, j = n, m
    sonuc: list[tuple[list[int], list[int]]] = []
    while i or j:
        adim = iz[i][j]
        assert adim is not None
        if adim[0] == 0:
            i -= 1
        elif adim[0] == 1:
            j -= 1
        else:
            a, b = divmod(adim[1], 100)
            sonuc.append((list(range(i - a, i)), list(range(j - b, j))))
            i, j = i - a, j - b
    return sonuc[::-1]


def hizala(at: Sequence[str], gruplar: Sequence[Grup]) -> tuple[dict[int, Esleme], set[int]]:
    """AhmedBaset `ar_norm` listesini fawaz gruplarina hizalar; `(esleme, kullanilan grup)`."""
    bt = [g.metin for g in gruplar]
    dizin: dict[str, list[int]] = collections.defaultdict(list)
    for j, t in enumerate(bt):
        if t:
            dizin[t].append(j)
    capalar = artan_zincir([(i, j) for i, t in enumerate(at) if t for j in dizin.get(t, [])])
    sonuc: dict[int, Esleme] = {}
    kullanilan: set[int] = set()
    for i, j in capalar:
        sonuc[i] = Esleme((j,), "tam", True, "capa")
        kullanilan.add(j)
    sinirlar = [(-1, -1), *capalar, (len(at), len(bt))]
    for (i0, j0), (i1, j1) in itertools.pairwise(sinirlar):
        ai = list(range(i0 + 1, i1))
        bj = list(range(j0 + 1, j1))
        if not ai or not bj:
            continue
        for a, b in bosluk_dp([at[x] for x in ai], [bt[y] for y in bj]):
            metin_a = " ".join(at[ai[x]] for x in a)
            metin_b = " ".join(bt[bj[y]] for y in b if bt[bj[y]])
            duzey = metin_sinyali(metin_a, metin_b)[0]
            yol = (
                "dp" if len(a) == 1 and len(b) == 1 else ("birlesik" if len(b) > 1 else "bolunmus")
            )
            for x in a:
                sonuc[ai[x]] = Esleme(tuple(bj[y] for y in b), duzey, True, yol)
            kullanilan.update(bj[y] for y in b)
    # Sira disi: kalan AhmedBaset kaydi <-> kullanilmamis, metinli grup (benzersiz yakin).
    bos_j = [j for j in range(len(bt)) if j not in kullanilan and bt[j]]
    for i, t in enumerate(at):
        if i in sonuc or not t:
            continue
        puanlar = sorted(
            ((float(fuzz.ratio(t, bt[j])), j) for j in bos_j if j not in kullanilan), reverse=True
        )[:2]
        if (
            puanlar
            and puanlar[0][0] >= YAKIN
            and (len(puanlar) == 1 or puanlar[0][0] - puanlar[1][0] >= SIRA_DISI_FARK)
        ):
            j = puanlar[0][1]
            sonuc[i] = Esleme((j,), "tam" if t == bt[j] else "yakin", False, "sira_disi")
            kullanilan.add(j)
    # Yalniz sira: iki komsu eslesmenin arasindaki bosluk sayilari esitse.
    esli = sorted((i, v.j[0], v.j[-1]) for i, v in sonuc.items() if v.sira)
    for (i0, _, j0), (i1, j1, _) in zip(
        [(-1, -1, -1), *esli], [*esli, (len(at), len(bt), len(bt))], strict=False
    ):
        ai = [x for x in range(i0 + 1, i1) if x not in sonuc]
        bj = [y for y in range(j0 + 1, j1) if y not in kullanilan]
        if ai and len(ai) == len(bj) and len(ai) == i1 - i0 - 1:
            for x, y in zip(ai, bj, strict=True):
                sonuc[x] = Esleme((y,), metin_sinyali(at[x], bt[y])[0], True, "yalniz_sira")
                kullanilan.add(y)
    # Kalan: kullanilmis bir grubun parcasi mi (bolunmus ya da tekrar).
    for i, t in enumerate(at):
        if i in sonuc or not t:
            continue
        komsu = [sonuc[x].j for x in (i - 2, i - 1, i + 1, i + 2) if x in sonuc]
        for js in komsu:
            komsu_metin = " ".join(bt[j] for j in js if bt[j])
            if (
                komsu_metin
                and PARCA_EN_KISA <= len(t) <= len(komsu_metin) * 1.05
                and fuzz.partial_ratio(t, komsu_metin) >= KAPSAMA
            ):
                sonuc[i] = Esleme(tuple(js), "kapsama", True, "parca")
                break
    return sonuc, kullanilan


# --- OpenITI eslesmesi ------------------------------------------------------------------------


def _belirtecler(metin: str, n: int = 4) -> set[tuple[str, ...]]:
    s = metin.split()
    return {tuple(s[i : i + n]) for i in range(max(1, len(s) - n + 1))} if s else set()


def openiti_oylari(at: Sequence[str], bloklar: Sequence[OpenitiBlok]) -> list[dict[int, float]]:
    """Her AhmedBaset kaydi icin blok basina 4'lu belirtec ortusme orani."""
    dizin: dict[tuple[str, ...], list[int]] = collections.defaultdict(list)
    for bi, b in enumerate(bloklar):
        for sh in _belirtecler(b.norm):
            dizin[sh].append(bi)
    sonuc: list[dict[int, float]] = []
    for t in at:
        kume = _belirtecler(t)
        oy: collections.Counter[int] = collections.Counter()
        for belirtec in sorted(kume):
            liste = dizin.get(belirtec, [])
            if len(liste) <= OPENITI_YAYGIN:
                oy.update(liste)
        sonuc.append({bi: v / len(kume) for bi, v in oy.items()} if kume else {})
    return sonuc


# --- numara atamasi ---------------------------------------------------------------------------


def _numara_anahtari(numara: str) -> tuple[int, Decimal]:
    tam, _, kesir = numara.partition(".")
    return int(tam), Decimal("0." + kesir) if kesir else Decimal(0)


def _openiti_destekler(
    at_i: str,
    oy_i: Mapping[int, float],
    ayni: Sequence[int],
    bloklar: Sequence[OpenitiBlok],
) -> bool:
    """OpenITI'de ayni numarali blok(lar) kaydi destekliyor mu."""
    if not ayni:
        return False
    en_iyi = _en_iyi_blok(oy_i)
    return (
        max(oy_i.get(bi, 0.0) for bi in ayni) >= OPENITI_NUMARA_ESIGI
        or (en_iyi is not None and bool(set(ayni) & set(en_iyi[0])))
        or (bool(at_i) and max(_kapsama(at_i, bloklar[bi].norm) for bi in ayni) >= TANIK_KAPSAMA)
    )


def _ayni_metin(a: str, b: str, kapsama_esigi: float) -> bool:
    """Ayni metin (`YAKIN`) ya da biri otekinin icinde (`kapsama_esigi`)."""
    if not a or not b:
        return False
    if fuzz.ratio(a, b) >= YAKIN:
        return True
    return min(len(a), len(b)) >= KAPSAMA_EN_KISA and _kapsama(a, b) >= kapsama_esigi


def _yuvaya_uyan_dizi(
    adaylar: Sequence[int], bicimler: Sequence[Sequence[str]], metin: str
) -> list[int] | None:
    """Bos yuvanin tanik metniyle ayni olan en iyi kayit ya da kesintisiz kayit dizisi.

    Bir dizi: tanigin tek numarasi AhmedBaset'te birden cok kayda bolunmus. Yalniz tam benzerlik
    (`YAKIN`) sayilir; beraberlikte once gelen ve kisa dizi.
    """
    en_iyi: tuple[float, list[int]] | None = None
    for a in range(len(adaylar)):
        for b in range(a, min(a + DP_EN_FAZLA_K, len(adaylar))):
            dizi = list(adaylar[a : b + 1])
            if dizi[-1] - dizi[0] != b - a:
                break
            for s in range(len(bicimler[dizi[0]])):
                r = float(fuzz.ratio(" ".join(bicimler[i][s] for i in dizi), metin))
                if r >= YAKIN and (en_iyi is None or r > en_iyi[0]):
                    en_iyi = (r, dizi)
    return en_iyi[1] if en_iyi else None


def kitabi_isle(
    ab: AbKitabi,
    fawaz: Sequence[FawazKayit],
    openiti: OpenitiYapi,
    *,
    openiti_numara_guvenilir: bool,
    ingilizce: Sequence[FawazKayit] = (),
) -> KitapSonucu:
    """Bir kitabin numara, basili numara ve bab sonucu.

    `openiti_numara_guvenilir`: OpenITI blok numarasi basili numarayla ayni sistemdedir
    (Muslim'de degil: Darussalam degildir); o zaman numara tanigi `ingilizce` (fawaz eng,
    ayni numaralama) ile AhmedBaset `english` alaninin karsilastirilmasidir.

    Kural: metni bos fawaz yuvasindaki numara yalniz tanik metni dogrularsa atanir; sayiya ya da
    konuma dayanarak atanmaz. Kanitsiz kayit tabanin sonuna eklenir.
    """
    kayitlar = ab.kayitlar
    at = [normalize_ar(k.metin) for k in kayitlar]
    gruplar = gruplari_kur(fawaz)
    es, _ = hizala(at, gruplar)
    en_buyuk = max((_numara_anahtari(k.numara)[0] for k in fawaz), default=0)
    bos_yuvalar = {int(k.numara) for k in fawaz if k.tam and not k.norm}
    oy = openiti_oylari(at, openiti.bloklar)
    no_blok: dict[int, list[int]] = collections.defaultdict(list)
    for bi, b in enumerate(openiti.bloklar):
        no_blok[b.no].append(bi)
    en_metni = {int(k.numara): k.norm for k in ingilizce if k.tam and k.norm}

    # Numara taniginin metinleri ve kaydin onunla karsilastirilan bicimleri.
    tanik_metni: Mapping[int, str]
    bicimler: list[tuple[str, ...]]
    if openiti_numara_guvenilir:
        tanik_metni = {
            n: " ".join(openiti.bloklar[bi].norm for bi in liste) for n, liste in no_blok.items()
        }
        bicimler = [(t,) for t in at]
        etiket = "fawaz+openiti"
    else:
        tanik_metni = en_metni
        bicimler = [(k.en_tam, k.en_govde) for k in kayitlar]
        etiket = "fawaz+ingilizce"

    def kanitli(i: int, n: int) -> bool:
        if openiti_numara_guvenilir:
            return _openiti_destekler(at[i], oy[i], no_blok.get(n, []), openiti.bloklar)
        metin = en_metni.get(n, "")
        return any(_ayni_metin(m, metin, KAPSAMA) for m in bicimler[i])

    kullanilan: set[int] = set()
    atama: dict[int, int] = {}
    kuyruk: list[tuple[int, str]] = []
    for i in range(len(kayitlar)):
        v = es.get(i)
        adaylar = [int(k.numara) for j in v.j for k in gruplar[j].kayitlar if k.tam] if v else []
        uygun = [n for n in adaylar if n not in bos_yuvalar or kanitli(i, n)]
        secim = min(uygun) if uygun and min(uygun) not in kullanilan else None
        if secim is not None:
            kullanilan.add(secim)
            atama[i] = secim
        elif v is None:
            kuyruk.append((i, NEDEN_KARSILIKSIZ))
        elif not adaylar:
            kuyruk.append((i, NEDEN_KESIRLI))
        elif not uygun:
            kuyruk.append((i, NEDEN_KANITSIZ))
        else:
            kuyruk.append((i, NEDEN_BOLUNMUS))

    aranan = (NEDEN_KARSILIKSIZ, NEDEN_KANITSIZ)
    tanik_atanan: set[int] = set()
    parcalar: dict[int, int] = {}  # bolunmus numaranin sonraki kayitlari -> numara
    # Once tam benzerlik: komsu numaralarin arasindaki kayit ya da kayit dizisi bos yuvanin tanik
    # metniyle ayni (bolunmus kayitlar birlikte gorulur).
    for n in sorted(bos_yuvalar - kullanilan):
        if not tanik_metni.get(n):
            continue
        alt = max((x for x, a in atama.items() if a < n), key=atama.__getitem__, default=-1)
        ust = min(
            (x for x, a in atama.items() if a > n), key=atama.__getitem__, default=len(kayitlar)
        )
        adaylar = [i for i, neden in kuyruk if neden in aranan and alt < i < ust]
        dizi = _yuvaya_uyan_dizi(adaylar, bicimler, tanik_metni[n])
        if dizi is None:
            continue
        ilk, kalan = dizi[0], dizi[1:]
        atama[ilk] = n
        kullanilan.add(n)
        tanik_atanan.add(ilk)
        parcalar.update(dict.fromkeys(kalan, n))
        kuyruk = [(i, NEDEN_BOLUNMUS if i in kalan else neden) for i, neden in kuyruk if i != ilk]
    # Sonra OpenITI ortusmesi: kalan tek kayit, en iyi blogu bos yuva numarasinda.
    if openiti_numara_guvenilir:
        for i, neden in list(kuyruk):
            if neden not in aranan or not oy[i] or max(oy[i].values()) < OPENITI_NUMARA_ESIGI:
                continue
            blok = _en_cok_oy(oy[i])
            n = openiti.bloklar[blok].no
            once = next((atama[x] for x in range(i - 1, -1, -1) if x in atama), 0)
            sonra = next(
                (atama[x] for x in range(i + 1, len(kayitlar)) if x in atama), en_buyuk + 1
            )
            if once < n < sonra and n <= en_buyuk and n in bos_yuvalar and n not in kullanilan:
                atama[i] = n
                kullanilan.add(n)
                tanik_atanan.add(i)
                kuyruk.remove((i, neden))
    kuyruk.sort(key=lambda p: kayitlar[p[0]].id_in_book)
    ek = {i: en_buyuk + s for s, (i, _) in enumerate(kuyruk, start=1)}
    neden_of = dict(kuyruk)

    birimler: list[Birim] = []
    for i, k in enumerate(kayitlar):
        v = es.get(i)
        n = atama[i] if i in atama else ek[i]
        if i in tanik_atanan:
            tumu = [str(n)]
        elif i in parcalar:
            tumu = [str(parcalar[i])]
        elif v:
            tumu = sorted(
                {
                    kk.numara
                    for j in v.j
                    for kk in gruplar[j].kayitlar
                    if not (kk.tam and int(kk.numara) in bos_yuvalar) or kanitli(i, int(kk.numara))
                },
                key=_numara_anahtari,
            )
        else:
            tumu = []
        birimler.append(
            Birim(
                sira=i,
                id=k.id,
                id_in_book=k.id_in_book,
                bolum=k.bolum,
                n=n,
                ek_neden=neden_of.get(i),
                basili=tuple(tumu),
                hizalama=v.yol if v else None,
                metin_sinyali=v.metin if v else None,
                numara_kaynagi=etiket if i in tanik_atanan or i in parcalar else "fawaz",
            )
        )

    tanik = _tanik_uyumu(at, oy, openiti, no_blok, atama, tanik_atanan, openiti_numara_guvenilir)
    for i, s in tanik.items():
        birimler[i].tanik = s
    if not openiti_numara_guvenilir:
        for i in atama:
            birimler[i].ingilizce_tanigi = _ingilizce_uyumu(
                birimler[i].basili, bicimler[i], en_metni
            )
    bab_katman = _bab_bagla(birimler, at, oy, openiti, no_blok, atama, tanik)

    ozet = _ozet(
        birimler, ek, neden_of, es, gruplar, fawaz, tanik_atanan, bab_katman, atama, openiti
    )
    ozet["bos_yuva"] = _bos_yuva_ozeti(bos_yuvalar, birimler, tanik_metni)
    return KitapSonucu(birimler, ozet)


def _ingilizce_uyumu(
    basili: Sequence[str], bicimler: Sequence[str], en_metni: Mapping[int, str]
) -> str:
    """Muslim: basili numarali kaydin fawaz eng'deki ayni numarayla uyumu (tanik)."""
    metinler = [en_metni[int(x)] for x in basili if "." not in x and int(x) in en_metni]
    if not metinler:
        return "tanik_bos"
    adaylar = [*metinler, " ".join(metinler)]
    uyumlu = any(_ayni_metin(m, t, TANIK_KAPSAMA) for m in bicimler for t in adaylar)
    return "uyumlu" if uyumlu else "uyumsuz"


def _bos_yuva_ozeti(
    bos_yuvalar: set[int], birimler: Sequence[Birim], tanik_metni: Mapping[int, str]
) -> dict[str, int]:
    dolu = {int(x) for b in birimler for x in b.basili if "." not in x}
    kalan = bos_yuvalar - dolu
    metinsiz = sum(1 for n in kalan if not tanik_metni.get(n))
    return {
        "toplam": len(bos_yuvalar),
        "dolan": len(bos_yuvalar & dolu),
        "kalan_tanik_metni_yok": metinsiz,
        "kalan_eslesen_kayit_yok": len(kalan) - metinsiz,
    }


def _tanik_uyumu(
    at: Sequence[str],
    oy: Sequence[Mapping[int, float]],
    openiti: OpenitiYapi,
    no_blok: Mapping[int, Sequence[int]],
    atama: Mapping[int, int],
    tanik_atanan: set[int],
    guvenilir: bool,
) -> dict[int, str]:
    """Basili numarali kaydin OpenITI'deki ayni numarali blokla uyumu (yalniz tanik)."""
    if not guvenilir:
        return {}
    sonuc: dict[int, str] = {}
    for i, n in atama.items():
        if i in tanik_atanan:
            continue
        ayni = no_blok.get(n, [])
        en_iyi = _en_iyi_blok(oy[i])
        if not ayni:
            s = "numara_openitide_yok"
        elif _openiti_destekler(at[i], oy[i], ayni, openiti.bloklar):
            s = "uyumlu"
        elif en_iyi is not None and en_iyi[1] >= OPENITI_NUMARA_ESIGI:
            s = "uyumsuz"
        else:
            s = "olculemedi"
        sonuc[i] = s
    return sonuc


def _en_cok_oy(oy: Mapping[int, float], adaylar: Sequence[int] | None = None) -> int:
    """En yuksek ortusmeli blok; beraberlikte kucuk indeks."""
    return max(adaylar if adaylar is not None else oy, key=lambda bi: (oy.get(bi, 0.0), -bi))


def _kapsama(a: str, b: str) -> float:
    return float(fuzz.partial_ratio(a, b)) if a and b else 0.0


def _en_iyi_blok(p: Mapping[int, float]) -> tuple[list[int], float] | None:
    """En yuksek ortusmeli bloklar (beraberlikte hepsi, sirali); esik alti None."""
    if not p:
        return None
    m = max(p.values())
    if m < OPENITI_ADAY_ESIGI:
        return None
    return sorted(bi for bi, v in p.items() if v >= m - 1e-9), m


# --- bab --------------------------------------------------------------------------------------


def _bab_bagla(
    birimler: list[Birim],
    at: Sequence[str],
    oy: Sequence[Mapping[int, float]],
    openiti: OpenitiYapi,
    no_blok: Mapping[int, Sequence[int]],
    atama: Mapping[int, int],
    tanik: Mapping[int, str],
) -> collections.Counter[str]:
    bloklar = openiti.bloklar
    en_iyi = {i: e for i in range(len(birimler)) if (e := _en_iyi_blok(oy[i])) is not None}
    bag: dict[int, tuple[int, int | None, int]] = {}  # i -> (kitap, bab, blok)
    yontem: dict[int, str] = {}
    katman: collections.Counter[str] = collections.Counter()
    for i in range(len(birimler)):
        hedef: int | None = None
        yol = ""
        if i in atama and tanik.get(i) == "uyumlu":
            b = _en_cok_oy(oy[i], no_blok[atama[i]])
            hedef, yol = b, "numara+metin"
        elif i in en_iyi and en_iyi[i][1] >= OPENITI_BAB_ESIGI:
            adaylar = en_iyi[i][0]
            if len({(bloklar[bi].kitap, bloklar[bi].bab) for bi in adaylar}) == 1:
                hedef, yol = adaylar[0], "metin"
        if hedef is not None:
            bag[i] = (bloklar[hedef].kitap, bloklar[hedef].bab, hedef)
            yontem[i] = yol
    bagli = sorted(bag)
    for a, b in itertools.pairwise(bagli):
        if b - a > 1 and bag[a][:2] == bag[b][:2]:
            for x in range(a + 1, b):
                bag[x] = bag[a]
                yontem[x] = "sira_ara"
    for i in range(len(birimler)):
        if i in bag or i not in en_iyi:
            continue
        onceki = next(
            (bag[x][2] for x in range(i - 1, max(-1, i - ARA_PENCERE - 1), -1) if x in bag), None
        )
        sonraki = next(
            (bag[x][2] for x in range(i + 1, min(len(birimler), i + ARA_PENCERE + 1)) if x in bag),
            None,
        )
        if onceki is None or sonraki is None:
            continue
        uygun = [bi for bi in en_iyi[i][0] if onceki - 2 <= bi <= sonraki + 2]
        if uygun and len({(bloklar[bi].kitap, bloklar[bi].bab) for bi in uygun}) == 1:
            bag[i] = (bloklar[uygun[0]].kitap, bloklar[uygun[0]].bab, uygun[0])
            yontem[i] = "metin+sira"
    # AhmedBaset bolumu (kitap) birden cok OpenITI kitabini kapsayabilir (OpenITI bazi kitaplari
    # boler). Bolumde en az KITAP_EN_AZ kayitla gorulen OpenITI kitaplari izinlidir; `bab_no`
    # bolum icindeki sira verilir (onceki izinli kitaplarin bab sayisi + kitap ici sira).
    # Izinli olmayan kitaptan gelen baglama (nadir yanlis eslesme) uydurulmaz: bos kalir.
    kitap_say: dict[int | None, collections.Counter[int]] = collections.defaultdict(
        collections.Counter
    )
    for i, (kitap, _, _) in bag.items():
        kitap_say[birimler[i].bolum][kitap] += 1
    bab_sayisi: collections.Counter[int] = collections.Counter(k for k, _ in openiti.babler)
    kayma: dict[tuple[int | None, int], int] = {}
    for bolum, sayim in kitap_say.items():
        toplam = 0
        for kitap in sorted(k for k, c in sayim.items() if c >= KITAP_EN_AZ):
            kayma[(bolum, kitap)] = toplam
            toplam += bab_sayisi[kitap]
    for i, (kitap, bab, _) in sorted(bag.items()):
        bolum = birimler[i].bolum
        if (bolum, kitap) not in kayma:
            katman["kitap_uyumsuz"] += 1
            continue
        birimler[i].bab_kitap = kitap
        if bab is None:
            katman["yalniz_kitap"] += 1
            continue
        birimler[i].bab_no = kayma[(bolum, kitap)] + bab
        birimler[i].bab_adi = openiti.babler[(kitap, bab)]
        birimler[i].bab_yontemi = yontem[i]
        katman[yontem[i]] += 1
    return katman


# --- numara baglari ---------------------------------------------------------------------------


def numara_baglari(birimler: Sequence[Birim]) -> list[tuple[str, int, str, int]]:
    """`(basili numara, n, iliski, ord)`: `hadith_number_map` satirlari.

    * birden cok basili numarayi kapsayan kayit: `birlesik`, `ord` = numaranin kayittaki sirasi;
    * bir basili numarayi birden cok kayit paylasiyorsa (bolunmus): `parca`, `ord` = kayit sirasi;
    * aksi halde `tam`.
    """
    sahipler: dict[str, list[int]] = collections.defaultdict(list)
    for b in birimler:
        for numara in b.basili:
            sahipler[numara].append(b.n)
    sonuc: list[tuple[str, int, str, int]] = []
    for b in birimler:
        for sira, numara in enumerate(b.basili):
            kayit = sahipler[numara]
            if len(kayit) > 1:
                sonuc.append((numara, b.n, "parca", kayit.index(b.n)))
            elif len(b.basili) > 1:
                sonuc.append((numara, b.n, "birlesik", sira))
            else:
                sonuc.append((numara, b.n, "tam", 0))
    return sonuc


# --- ozet -------------------------------------------------------------------------------------


def _ozet(
    birimler: Sequence[Birim],
    ek: Mapping[int, int],
    neden_of: Mapping[int, str],
    es: Mapping[int, Esleme],
    gruplar: Sequence[Grup],
    fawaz: Sequence[FawazKayit],
    tanik_atanan: set[int],
    bab_katman: collections.Counter[str],
    atama: Mapping[int, int],
    openiti: OpenitiYapi,
) -> dict[str, object]:
    toplam = len(birimler)
    babli = sum(1 for b in birimler if b.bab_no is not None)
    nedenler = collections.Counter(neden_of.values())
    kullanilan_grup = {j for v in es.values() for j in v.j}
    return {
        "kayit": toplam,
        "basili_numara_alan": len(atama),
        "tanik_ile_atanan": len(tanik_atanan),
        "ek": len(ek),
        "ek_nedenleri": {ad: nedenler.get(ad, 0) for ad in EK_NEDENLER},
        "ek_numara_araligi": [min(ek.values()), max(ek.values())] if ek else None,
        "birlesik": sum(1 for b in birimler if len(b.basili) > 1),
        "fawaz_kayit": len(fawaz),
        "fawaz_bos_metin": sum(1 for k in fawaz if not k.norm),
        "fawaz_kesirli": sum(1 for k in fawaz if not k.tam),
        "fawaz_baglanmayan_metinli_grup": sum(
            1 for j, g in enumerate(gruplar) if g.metin and j not in kullanilan_grup
        ),
        "hizalama_yolu": dict(sorted(collections.Counter(v.yol for v in es.values()).items())),
        "numara_geri_adim": sum(
            1 for a, b in itertools.pairwise(sorted(atama)) if atama[b] <= atama[a]
        ),
        "tanik": dict(sorted(collections.Counter(b.tanik for b in birimler if b.tanik).items())),
        "ingilizce_tanigi": dict(
            sorted(
                collections.Counter(
                    b.ingilizce_tanigi for b in birimler if b.ingilizce_tanigi
                ).items()
            )
        ),
        "bab_baglanan": babli,
        "bab_orani": round(babli / toplam, 4) if toplam else None,
        "bab_katman": dict(sorted(bab_katman.items())),
        "bab_yok": toplam - babli,
        "openiti_blok": len(openiti.bloklar),
        "openiti_bab": len(openiti.babler),
    }
