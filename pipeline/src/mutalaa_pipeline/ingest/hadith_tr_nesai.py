# ruff: noqa: RUF001
"""Sunen-i Nesai, Turkce ePUB (dizgi; OCR yok): cikarim ve Arapca ile esleme (A19.7; K-53).

Kaynak tek bir ePUB'dur (archive.org `sunen-nesai`; ayni metnin alti surumu vardir, biri alinir).
Mutercim dosyada yoktur; archive.org ustverisindeki ad kesin olmadigindan `belirsiz` yazilir.

Cikarim: spine sirasindaki paragraflar; `N- metin` ile baslayan satirlarin en uzun artan numara
zinciri hadis birimlerini baslatir (zincir disi numarali paragraflar onceki birime eklenir; basili
numarasi bozuk alti paragraf `_NUMARA_ONARIMI` ile duzeltilir). Birimin sonundaki tahric
parantezleri (kaynak gosterme) metinden ayrilir. Metin duzeltilmez.

Arapca ile esleme elle denetlenmis bir hizalama tablosudur (`hadith_tr_kararlar.json`,
`nesai-dizgi` bolumu, `idInBook` anahtarli): `hizalama` (Arapca kayit -> basili Turkce numara),
`zayif` (kayit -> nedenler), `varyant` (kayit -> ayni tercumeyi paylasan ana kayit), `uyari`.
Tabloda karsiligi olmayan kayit `eslesmedi` sayilir; hat bunlari `cevirisiz` listesine kendisi
eklemez (karar sahibindedir). Paylasilan tercume (varyant) ayri birim olarak ayni metni tasir.
"""

import collections
import html
import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Final

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.arsiv_guvenli import GuvenliZip, ZipSiniri, epub_okuma_sirasi
from mutalaa_pipeline.ingest.hadith_tr import (
    ArapcaKayit,
    Baglanti,
    Parca,
    karar_sozlugu,
    metin_listesi,
)

SLUG: Final = "nesai-dizgi"
MUTERCIM: Final = "belirsiz"
HAM_DOSYA: Final = "Sunen-i_Nesai_-_Imam_Nesai2.epub"

_NUMARA: Final = re.compile(r"^\s*([0-9]{1,4})\s*[-—–;:.,]\s*(\S.*)$")
_KITAP: Final = re.compile(r"\(Bölümleri\)|^[0-9]+- [^a-z]*KİTABI")
# Basili numarasi bozuk paragraflar: basili -> dogru numara (zincirde bos kalan yere alinir).
_NUMARA_ONARIMI: Final = {1442: 1542, 4448: 4548, 4458: 4558, 4459: 4559, 4462: 4662, 5544: 5644}
_REF: Final = (
    r"(?:Buh[aâ]r|M[üu]sl[iî]m|Tirmiz|Ebu D|Ebû D|İbn Mâce|İbn Mace|Dârim|Darim|Müsned|Muvatta"
    r"|Ahmed|Nes[aâ])"
)
_TAHRIC: Final = re.compile(
    r"\s*\((?:[^()]|\([^()]*\))*(?:"
    + _REF
    + r"(?:[^()]|\([^()]*\))*(?::\s*[0-9]|rivayet|rivâyet)|:\s*[0-9]+\s*(?=\)))"
    r"(?:[^()]|\([^()]*\))*\)\s*\.?\s*$"
)
_ZINCIR_ADIMI: Final = 30
# Tahric parantezinden sonra gelen ara baslik ("6- ... TEFSIRI") ve ona bagli aciklama.
_ARA_BASLIK: Final = re.compile(r"(?<=\))\.?\s+[0-9]{1,3}\s*[-–—]\s+\S")


def paragraflar(ham: bytes) -> list[str]:
    """ePUB'un spine sirasindaki bos olmayan paragraflari (sozcukler tek bosluklu)."""
    z = GuvenliZip(ham, ZipSiniri())
    sonuc: list[str] = []
    for ad in epub_okuma_sirasi(z):
        try:
            s = z.oku(ad).decode("utf-8")
        except UnicodeDecodeError:
            raise GirdiHatasi(
                f"epub: uye UTF-8 degil ({ad.encode('ascii', 'replace').decode()})"
            ) from None
        s = re.sub(r"(?is)^.*?<body[^>]*>|</body>.*$", "", s)
        s = re.sub(r"(?i)</(p|div|h[1-6])>|<br[^>]*>", "\n", s)
        for satir in html.unescape(re.sub(r"<[^>]+>", "", s)).split("\n"):
            t = " ".join(satir.split())
            if t:
                sonuc.append(t)
    return sonuc


def _baslik_mi(t: str) -> bool:
    harf = [c for c in t if c.isalpha()]
    return len(harf) >= 3 and sum(c.isupper() for c in harf) / len(harf) > 0.75


def _kitap_mi(t: str) -> bool:
    return len(t) < 90 and _KITAP.search(t) is not None


def _zincir(aday: Sequence[tuple[int, int]]) -> list[tuple[int, int]]:
    """Artan numara zinciri (adim <= 30): en uzun, esitlikte soldaki."""
    en = [1] * len(aday)
    onceki = [-1] * len(aday)
    sonuncu: dict[int, list[int]] = collections.defaultdict(list)
    for i, (_, n) in enumerate(aday):
        for m in range(n - 1, max(0, n - _ZINCIR_ADIMI) - 1, -1):
            if sonuncu.get(m):
                j = sonuncu[m][-1]
                if en[j] + 1 > en[i] or (en[j] + 1 == en[i] and onceki[i] >= 0 and j > onceki[i]):
                    en[i], onceki[i] = en[j] + 1, j
        kova = sonuncu[n]
        if not kova or en[i] > en[kova[-1]]:
            kova.append(i)
    if not aday:
        return []
    i = max(range(len(aday)), key=lambda k: (en[k], -k))
    yol: list[tuple[int, int]] = []
    while i >= 0:
        yol.append(aday[i])
        i = onceki[i]
    return yol[::-1]


def tahric_ayir(metin: str) -> tuple[str, str]:
    """Sondaki tahric parantezlerini ayirir: `(govde, tahric)`."""
    ref: list[str] = []
    for ara in _ARA_BASLIK.finditer(metin):
        if _TAHRIC.search(metin[: ara.start()]):  # baslik, tahric parantezinden sonra gelmis
            metin = metin[: ara.start()]
            break
    while True:
        m = _TAHRIC.search(metin)
        if m is None:
            return metin, " ".join(ref)
        ref.insert(0, m.group(0).strip())
        metin = metin[: m.start()]


@dataclass(frozen=True)
class Birim:
    n: int  # basili numara (onarimdan sonra)
    paragraf: int  # ilk paragraf dizini
    metin: str  # tahricsiz govde
    tahric: str
    onarildi: bool


def birimleri(p: Sequence[str]) -> dict[int, Birim]:
    """Numarali hadis birimleri (basili numara -> birim)."""
    aday = []
    for i, t in enumerate(p):
        m = _NUMARA.match(t)
        if m and not _baslik_mi(m.group(2)) and not _kitap_mi(t):
            aday.append((i, int(m.group(1))))
    baslar = dict(_zincir(aday))
    zincirde = set(baslar.values())
    onarim: dict[int, int] = {}
    for i, t in enumerate(p):
        m = _NUMARA.match(t)
        if i in baslar or m is None or _baslik_mi(m.group(2)):
            continue
        yeni = _NUMARA_ONARIMI.get(int(m.group(1)))
        if yeni is None or yeni in zincirde or len(onarim) >= len(_NUMARA_ONARIMI):
            continue
        onceki = [x for x, n in baslar.items() if n == yeni - 1 and x < i]
        if onceki:
            onarim[i] = yeni
            zincirde.add(yeni)
    baslar = {**baslar, **onarim}
    ham: dict[int, list[str]] = {}
    ilk: dict[int, int] = {}
    cur: int | None = None
    for i, t in enumerate(p):
        if i in baslar:
            cur = baslar[i]
            m = _NUMARA.match(t)
            assert m is not None
            ham[cur], ilk[cur] = [m.group(2)], i
            continue
        if _baslik_mi(t) or _kitap_mi(t):
            cur = None
            continue
        if cur is not None:
            ham[cur].append(t)
    sonuc: dict[int, Birim] = {}
    for n, parcalar in ham.items():
        govde, tahric = tahric_ayir(" ".join(parcalar))
        sonuc[n] = Birim(n, ilk[n], govde, tahric, any(baslar[i] == n for i in onarim))
    return sonuc


def _tamsayi_sozlugu(kararlar: dict[str, object], ad: str) -> dict[int, int]:
    sonuc: dict[int, int] = {}
    for k, v in karar_sozlugu(kararlar, ad).items():
        if type(v) is not int:
            raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} {k} degeri tam sayi olmali")
        sonuc[k] = v
    return sonuc


def esle(
    ham: bytes, arapca: Sequence[ArapcaKayit], kararlar: dict[str, object]
) -> tuple[list[Baglanti], list[int], dict[str, object]]:
    """Her Arapca kayda baglanti, cevirisiz listesi ve ayrinti."""
    cevirisiz = karar_sozlugu(kararlar, "cevirisiz")
    hizalama = _tamsayi_sozlugu(kararlar, "hizalama")
    varyant = _tamsayi_sozlugu(kararlar, "varyant")
    zayif = {k: metin_listesi(v) for k, v in karar_sozlugu(kararlar, "zayif").items()}
    uyari = {k: metin_listesi(v) for k, v in karar_sozlugu(kararlar, "uyari").items()}
    onay = karar_sozlugu(kararlar, "onay")  # iki bagimsiz taramanin hizalamasi ayni numarada
    bilinen = {k.id_in_book for k in arapca}
    for ad, sozluk in (
        ("cevirisiz", cevirisiz),
        ("hizalama", hizalama),
        ("varyant", varyant),
        ("zayif", zayif),
        ("uyari", uyari),
        ("onay", onay),
    ):
        if not set(sozluk) <= bilinen:
            raise GirdiHatasi(f"hadith_tr_kararlar.json: {ad} bilinmeyen idInBook iceriyor")
    birim = birimleri(paragraflar(ham))
    eksik_hedef = sorted({n for n in hizalama.values() if n not in birim})
    if eksik_hedef:
        raise GirdiHatasi(
            f"hadith_tr_kararlar.json: hizalama olmayan Turkce numara ({eksik_hedef[0]})"
        )
    baglantilar: list[Baglanti] = []
    for k in arapca:
        n = hizalama.get(k.id_in_book)
        if n is None:
            baglantilar.append(Baglanti(k))
            continue
        b = birim[n]
        onayli = k.id_in_book in onay
        # Iki bagimsiz taramanin (OCR) hizalamasi ayni numarayi gosteriyorsa zayiflik nedenleri
        # kalkar; ortak tercume yine isaretli kalir (uyari).
        nedenler = [] if onayli else list(zayif.get(k.id_in_book, ()))
        uyarilar = list(uyari.get(k.id_in_book, ()))
        if k.id_in_book in varyant:
            (uyarilar if onayli else nedenler).append("varyant_paylasimli")
        if b.onarildi:
            uyarilar.append("numara_onarildi")
        if k.id_in_book in uyari:
            nedenler.append("elle_isaretli")
        # Varyantlar ayni tercumeyi paylasir ama ayri birimdir: parca kimligi kayda ozgudur.
        parca = Parca(
            kimlik=f"{n}@{k.id_in_book}",
            kaynak=SLUG,
            mutercim=MUTERCIM,
            metin=b.metin,
            ham_dosya=HAM_DOSYA,
            no=str(n),
            yer=f"p{b.paragraf + 1}",
        )
        baglantilar.append(
            Baglanti(
                k,
                (parca,),
                ("hizalama", "ocr_onay") if onayli else ("hizalama",),
                nedenler=tuple(dict.fromkeys(nedenler)),
                uyarilar=tuple(dict.fromkeys(uyarilar)),
            )
        )
    ayrinti: dict[str, object] = {
        "ceviri_birimi": len(birim),
        "tahricli_birim": sum(1 for b in birim.values() if b.tahric),
        "numara_onarilan": sorted(n for n, b in birim.items() if b.onarildi),
        "kullanilmayan_turkce_numara": sorted(set(birim) - set(hizalama.values())),
        "varyant": len(varyant),
    }
    return baglantilar, sorted(cevirisiz), ayrinti
