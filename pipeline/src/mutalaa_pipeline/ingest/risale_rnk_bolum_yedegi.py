"""Evrad kitaplarinda basligi eslesmeyen icindekiler dugumunun bolum basi (A20, K-52 madde 6 ve 16).

RNK `json` icindekilerinin her dugumu `txt` icinde bir baslik satiriyla eslesmez: Cevsen'de ve
Mealli Cevsen'de ukde basliklari, Hizbu'l-Kur'an'da sure basliklari `txt`'de baslik satiri
(`<&€∑...>`) olarak yoktur. Bu modul yalniz evrad kitabi (`evr` rafi) icin, eslesmeyen dugume
bolumun basladigi birimi bulur (saf islevler; dosya, veritabani ve metin cikisi yok):

* **Eslesmeyen baslik satiri:** dugumun sayfasinda json basligiyla eslesmemis bir baslik satiri
  varsa (yazim farki), dugumler bu satirlara okuma sirasiyla verilir.
* **Sayfa basi:** dugumun `pageNo`'su gercek `#n` sayfa isaretidir; bolum o sayfanin ilk metnini
  tasiyan birimden acilir. Sayfa bir paragrafin ortasinda (ya da dipnotta) basliyorsa bolum,
  sayfa isaretinden sonra baslayan ilk ust birimden acilir (paragraf onceki bolumde baslamistir).
* **Sure basi (Hizbu'l-Kur'an):** ayni sayfayi birden cok sure paylasir ve sure cogu kez sayfa
  ortasinda baslar. Sure basi metindeki isaretlerden bulunur: sure basligi satiri (harekesiz
  hali `SURE_KELIMESI` ile baslayan, ayet numarasi tasimayan birim), numarasiz besmele ya da ayet
  numarasinin (U+FD3F rakamlar U+FD3E) geri donmesi. Sure basi adaylari dugumlerle sirali
  hizalanir (dinamik programlama): ayni sayfa ya da komsu sayfa, ve aday bolumundeki en buyuk
  ayet numarasi o surenin ayet sayisini asmaz. Hizalanamayan sure dugumu sayfa basindan acilir
  ve sayilir (`yedek_sure_belirsiz`).

Metin yorumlanmaz: yalniz harf siniflari (birlesen isaretler atilir) ve ayet numaralari okunur.
Sayaclar `istatistik`te durur; metin tasimaz.
"""

import re
import unicodedata
from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Final

from mutalaa_pipeline.anchor.ayet_sayilari import AYET_SAYILARI
from mutalaa_pipeline.ingest.risale_rnk import Birim, SayfaKaydi

# Ayet sonu isareti: U+FD3F (sus), rakamlar, U+FD3E. Rakamlar Arapca-Hint ya da genisletilmis.
AYET_ISARETI: Final = re.compile(r"\ufd3f(?P<n>[\u0660-\u0669\u06f0-\u06f9]+)\ufd3e")
SURE_KELIMESI: Final = "".join(map(chr, (0x0633, 0x0648, 0x0631, 0x0629)))  # sin vav re te-m.
BESMELE_ONEKI: Final = "".join(map(chr, (0x0628, 0x0633, 0x0645)))  # be, sin, mim
ATLAMA_BEDELI: Final = 2
_SONSUZ: Final = 1 << 30


@dataclass(frozen=True)
class YedekDugum:
    """Basligi eslesmeyen dugum: json sirasi, `pageNo` ve (sure dugumunde) sure numarasi."""

    sira: int
    sayfa: int
    sure: int | None = None


@dataclass(frozen=True)
class SureBasi:
    """Sure basi adayi: birim sirasi, sayfasi ve bolumundeki en buyuk ayet numarasi."""

    birim: int
    sayfa: int | None
    en_buyuk_ayet: int


@dataclass
class YedekSonucu:
    """`olaylar`: birim sirasi -> o birimde acilan dugumler (artan); `kural`: dugum -> kural."""

    olaylar: dict[int, list[int]] = field(default_factory=dict)
    kural: dict[int, str] = field(default_factory=dict)
    istatistik: Counter[str] = field(default_factory=Counter)


def ayet_numaralari(metin: str) -> list[int]:
    """Metindeki ayet sonu isaretlerinin numaralari (okuma sirasi)."""
    sonuc: list[int] = []
    for eslesme in AYET_ISARETI.finditer(metin):
        sonuc.append(int("".join(str(unicodedata.digit(ch)) for ch in eslesme.group("n"))))
    return sonuc


def _yalin(metin: str) -> str:
    """Birlesen isaretler (hareke) atilmis, bastaki bosluk kirpilmis metin (yalniz siniflama)."""
    return "".join(ch for ch in metin if unicodedata.category(ch) != "Mn").lstrip()


def sure_baslari(
    birimler: Sequence[Birim], sayfa_of: Callable[[int], int | None]
) -> list[SureBasi]:
    """Paragraf birimlerinden sure basi adaylari (okuma sirasi).

    Sure basligi ya da numarasiz besmele bir sonraki numarali birimle birlikte sure acar (ilk
    isaretli birimden); bunlar yoksa ayet numarasinin onceki numaradan buyuk olmamasi (geri donus)
    ya da kitaptaki ilk numarali birim sure acar.
    """
    adaylar: list[int] = []
    bekleyen: int | None = None
    son = 0
    numaralar: dict[int, list[int]] = {}
    for b in birimler:
        if b.tur != "paragraf":
            continue
        ayetler = ayet_numaralari(b.metin)
        numaralar[b.sira] = ayetler
        if not ayetler:
            yalin = _yalin(b.metin)
            if (yalin.startswith((SURE_KELIMESI, BESMELE_ONEKI))) and bekleyen is None:
                bekleyen = b.sira
            continue
        if bekleyen is not None:
            adaylar.append(bekleyen)
        elif son == 0 or ayetler[0] <= son:
            adaylar.append(b.sira)
        son = ayetler[-1]
        bekleyen = None
    sonuc: list[SureBasi] = []
    for i, bas in enumerate(adaylar):
        bit = adaylar[i + 1] if i + 1 < len(adaylar) else len(birimler)
        en_buyuk = max(
            (n for sira in range(bas, bit) for n in numaralar.get(sira, ())),
            default=0,
        )
        sonuc.append(SureBasi(bas, sayfa_of(birimler[bas].ilk_satir), en_buyuk))
    return sonuc


def _uygun(d: YedekDugum, s: SureBasi) -> int | None:
    """Esleme bedeli (sayfa farki) ya da uygun degilse `None`."""
    if s.sayfa is None or d.sure is None or abs(s.sayfa - d.sayfa) > 1:
        return None
    if s.en_buyuk_ayet > AYET_SAYILARI[d.sure - 1]:
        return None
    return abs(s.sayfa - d.sayfa)


def sure_hizala(dugumler: Sequence[YedekDugum], baslar: Sequence[SureBasi]) -> dict[int, int]:
    """Sure dugumleri ile sure basi adaylarini sirali hizalar: dugum indisi -> aday indisi.

    Bedel: esleme sayfa farki (0 ya da 1), atlanan dugum ya da aday `ATLAMA_BEDELI`. Esit bedelde
    esleme yegdir (sonra dugum atlama).
    """
    n, m = len(dugumler), len(baslar)
    d = [[_SONSUZ] * (m + 1) for _ in range(n + 1)]
    d[0][0] = 0
    for i in range(n + 1):
        for k in range(m + 1):
            mevcut = d[i][k]
            if mevcut >= _SONSUZ:
                continue
            if i < n and k < m:
                bedel = _uygun(dugumler[i], baslar[k])
                if bedel is not None and mevcut + bedel < d[i + 1][k + 1]:
                    d[i + 1][k + 1] = mevcut + bedel
            if i < n and mevcut + ATLAMA_BEDELI < d[i + 1][k]:
                d[i + 1][k] = mevcut + ATLAMA_BEDELI
            if k < m and mevcut + ATLAMA_BEDELI < d[i][k + 1]:
                d[i][k + 1] = mevcut + ATLAMA_BEDELI
    eslesme: dict[int, int] = {}
    i, k = n, m
    while i > 0 or k > 0:
        if i > 0 and k > 0:
            bedel = _uygun(dugumler[i - 1], baslar[k - 1])
            if bedel is not None and d[i][k] == d[i - 1][k - 1] + bedel:
                eslesme[i - 1] = k - 1
                i, k = i - 1, k - 1
                continue
        if i > 0 and d[i][k] == d[i - 1][k] + ATLAMA_BEDELI:
            i -= 1
            continue
        k -= 1
    return eslesme


def sayfa_basi_birimi(
    birimler: Sequence[Birim],
    sayfa: SayfaKaydi | None,
    istatistik: Counter[str],
    *,
    dugum: int = 0,
    baslik_dugumu: Mapping[int, int] | None = None,
) -> int | None:
    """Sayfanin `dugum` icin bolum acan birimi; sayfa ya da birimi yoksa `None` (sayilir).

    Sayfa bir paragrafin ortasinda ya da dipnotta basliyorsa sayfa isaretinden sonra baslayan ilk
    ust birim secilir. Secilen birim json'da daha onceki bir dugumle eslesmis baslik satiriysa
    (ornegin sayfa basindaki kitap basligi kok dugumdur) bolum ondan sonraki ust birimden acilir.
    """
    if sayfa is None or sayfa.birim is None:
        istatistik["yedek_sayfa_yok"] += 1
        return None
    secilen: int | None = sayfa.birim
    if sayfa.ofs != 0 or birimler[sayfa.birim].tur == "hasiye":
        istatistik["yedek_sayfa_ortasi"] += 1
        secilen = _sonraki_ust(birimler, sayfa.birim, sayfa.satir)
    eslesen = baslik_dugumu or {}
    if secilen is not None and secilen in eslesen and eslesen[secilen] < dugum:
        istatistik["yedek_onceki_baslik_atlandi"] += 1
        secilen = _sonraki_ust(birimler, secilen, birimler[secilen].ilk_satir)
    if secilen is None:
        istatistik["yedek_sayfa_yok"] += 1
    return secilen


def _sonraki_ust(birimler: Sequence[Birim], sira: int, satir: int) -> int | None:
    """`sira`dan sonra, `satir`dan sonraki satirda baslayan ilk ust (hasiye olmayan) birim."""
    for b in birimler[sira + 1 :]:
        if b.tur != "hasiye" and b.ilk_satir > satir:
            return b.sira
    return None


def yedek_olaylari(
    birimler: Sequence[Birim],
    sayfalar: Sequence[SayfaKaydi],
    dugumler: Sequence[YedekDugum],
    sayfa_of: Callable[[int], int | None],
    baslik_dugumu: Mapping[int, int] | None = None,
) -> YedekSonucu:
    """Eslesmeyen dugumlerin bolum acilis birimleri (`YedekSonucu`).

    `baslik_dugumu`: basligi json dugumuyle eslesen baslik birimi -> dugum sirasi.
    """
    sonuc = YedekSonucu()
    ist = sonuc.istatistik
    ilk_sayfa: dict[int, SayfaKaydi] = {}
    for s in sayfalar:
        ilk_sayfa.setdefault(s.n, s)
    sayfa_ilk_birimi = {s.n: s.birim for s in sayfalar if s.birim is not None}

    def ekle(birim: int, dugum: int, kural: str) -> None:
        sonuc.olaylar.setdefault(birim, []).append(dugum)
        sonuc.kural[dugum] = kural

    sureler = [d for d in dugumler if d.sure is not None]
    if sureler:
        baslar = sure_baslari(birimler, sayfa_of)
        hizali = sure_hizala(sureler, baslar)
        sayfa_sayaci = Counter(d.sayfa for d in sureler)
        ist["yedek_sure_dugum"] += len(sureler)
        ist["yedek_sure_basi_aday"] += len(baslar)
        ist["yedek_sure_fazla_aday"] += len(baslar) - len(hizali)
        for i, d in enumerate(sureler):
            ortak = sayfa_sayaci[d.sayfa] > 1
            if ortak:
                ist["yedek_sure_ortak_sayfa"] += 1
            k = hizali.get(i)
            if k is None:
                ist["yedek_sure_belirsiz"] += 1
                if ortak:
                    ist["yedek_sure_ortak_sayfa_belirsiz"] += 1
                birim = sayfa_basi_birimi(
                    birimler,
                    ilk_sayfa.get(d.sayfa),
                    ist,
                    dugum=d.sira,
                    baslik_dugumu=baslik_dugumu,
                )
                if birim is not None:
                    ekle(birim, d.sira, "sayfa-basi")
                continue
            bas = baslar[k]
            ist["yedek_sure_ayni_sayfa" if bas.sayfa == d.sayfa else "yedek_sure_komsu_sayfa"] += 1
            if bas.sayfa is not None and sayfa_ilk_birimi.get(bas.sayfa) != bas.birim:
                ist["yedek_sure_sayfa_ici"] += 1
                if ortak:
                    ist["yedek_sure_ortak_sayfa_bolundu"] += 1
            ekle(bas.birim, d.sira, "sure-basi")
    # Json dugumuyle eslesmeyen baslik satirlari (okuma sirasi): ayni sayfadaki eslesmeyen dugume
    # sirayla verilir (baslik metni json basligindan farkli yazilmis olabilir).
    eslesen = baslik_dugumu or {}
    bos_basliklar = [
        (b.sira, sayfa_of(b.ilk_satir))
        for b in birimler
        if b.tur == "baslik" and b.sira not in eslesen
    ]
    son_baslik = -1
    for d in dugumler:
        if d.sure is not None:
            continue
        ist["yedek_sayfa_basi_dugum"] += 1
        baslik = next(
            (s for s, p in bos_basliklar if p == d.sayfa and s > son_baslik),
            None,
        )
        if baslik is not None:
            son_baslik = baslik
            ist["yedek_eslesmeyen_baslik"] += 1
            ekle(baslik, d.sira, "baslik-satiri")
            continue
        birim = sayfa_basi_birimi(
            birimler, ilk_sayfa.get(d.sayfa), ist, dugum=d.sira, baslik_dugumu=baslik_dugumu
        )
        if birim is not None:
            ekle(birim, d.sira, "sayfa-basi")
    for liste in sonuc.olaylar.values():
        liste.sort()
    return sonuc


__all__ = [
    "AYET_ISARETI",
    "SureBasi",
    "YedekDugum",
    "YedekSonucu",
    "ayet_numaralari",
    "sayfa_basi_birimi",
    "sure_baslari",
    "sure_hizala",
    "yedek_olaylari",
]
