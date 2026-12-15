"""Hadis kaynaklari kayit tablosu (A19; K-53). Yaprak modul: agir ice aktarma yok.

Her kaynak bir koleksiyona baglidir. Arapca kaynak (`ceviri is None`) `h:` birimlerini, konumu ve
numara eslemesini uretir; ceviri kaynagi `ht:{ceviri}:{koleksiyon}:{n}` birimlerini. Tanik kaynagi
birim yuklemez: yalniz numara eslemesinde okunur. Kutub-i Sitte'nin Arapca tabani TEK kaynaktir
(`hadis-ahmedbaset`) ve alti koleksiyonu birlikte alir (`kitaplar`); numara ve bab girdileri
(`hadis-fawaz-ar`, `hadis-openiti`) ayri ingest calismalaridir (`yardimcilar`).

Kutub-i Sitte Turkcesi (A19.7): kitap basina bir ceviri kaynagi (`KUTUB_TURKCE`). Girdileri kendi
ham dosyasi, yardimci kaynaklarin `tanik.jsonl` dosyalari ve baska kaynaklarin ingest birimleri
(`birim_girdileri`: Arapca taban, dolgu cevirisi). Dolgu birimi gercek kaynagin `source_id`
degerini tasir (`dolgu_kaynaklari`).
Turkce cevirilerin numara araligi burada degil `mutalaa.toml` `[hadis.*]` bolumundedir.
"""

from dataclasses import dataclass
from typing import Final

KIND_AR: Final = "hadis"
KIND_TR: Final = "hadis_ceviri"
ROL: Final = "govde"
METIN_DURUMU: Final = "taslak"

KARSILIK_KAPISI: Final = "hadis-karsilik"
HADIS_KAPILARI: Final = ("G-KAY", "G-BUT", "G-CAP", "G-NOR", KARSILIK_KAPISI)

TECRID_AR: Final = "tecrid-ar"
TECRID_NAIM: Final = "tecrid-naim"
TECRID_MIRAS: Final = "tecrid-miras"
TECRID_TANIK: Final = "tecrid-shamela"
HADIS_AHMEDBASET: Final = "hadis-ahmedbaset"
HADIS_FAWAZ: Final = "hadis-fawaz-ar"
HADIS_OPENITI: Final = "hadis-openiti"
HADIS_FAWAZ_EN: Final = "hadis-fawaz-en"  # yalniz numara tanigi (Muslim)
TIRMIZI_PARLIYAN: Final = "tirmizi-parliyan"
BUHARI_SOFUOGLU: Final = "buhari-sofuoglu"
BUHARI_OCR: Final = "buhari-sofuoglu-ocr"
HADIS_FAWAZ_TR: Final = "hadis-fawaz-tr"
HADIS_FAWAZ_TR_SUNEN: Final = "hadis-fawaz-tr-sunen"  # Ebu Davud ve Ibn Mace tanigi
IBN_MACE_HATIPOGLU: Final = "ibn-mace-hatipoglu"
IBN_MACE_OCR2: Final = "ibn-mace-hatipoglu-ocr2"
EBU_DAVUD_SAMIL: Final = "ebu-davud-samil"
EBU_DAVUD_YEDEK: Final = "ebu-davud-samil-yedek"
NESAI_DIZGI: Final = "nesai-dizgi"
MUSLIM_DAVUDOGLU: Final = "muslim-davudoglu"
MUSLIM_DOCX: Final = "muslim-davudoglu-docx"  # Davudoglu taramasinin DOCX donusumu (OCR)
KUTUB_TURKCE: Final = (
    TIRMIZI_PARLIYAN,
    BUHARI_SOFUOGLU,
    IBN_MACE_HATIPOGLU,
    EBU_DAVUD_SAMIL,
    MUSLIM_DAVUDOGLU,
    NESAI_DIZGI,
)
BIRLESIK_AD: Final = "cilt-birlesik"  # cok dosyali taramanin birlesik ham ozeti
KUTUB: Final = "kutub-i-sitte"  # koleksiyon ailesinin etiketi; capa uretmez

# K-53 madde 5: taban numaralama sistemleri (`hadith_number_map.system`).
BASKI_SISTEMI: Final = "kaynak-baski"  # Buhari ve dort Sunen: basili nesir numarasi
DARUSSALAM_SISTEMI: Final = "darussalam"  # Muslim


@dataclass(frozen=True)
class KutubKitabi:
    """Kutub-i Sitte'nin bir kitabi: koleksiyon, uc kaynaktaki dosya adlari, taban sistemi."""

    koleksiyon: str
    kisa: str  # AhmedBaset/fawaz/OpenITI dosya kisaltmasi
    sistem: str  # taban numaralama sistemi
    ab_dosya: str
    fawaz_dosya: str
    openiti_dosya: str
    ingilizce_dosya: str | None = None  # `hadis-fawaz-en` numara tanigi


@dataclass(frozen=True)
class HadisKaynagi:
    slug: str
    koleksiyon: str
    ceviri: str | None  # None: Arapca metin kaynagi
    gelen: str  # data/gelen/<gelen>/<tarih>/
    dosya: str
    tanik: str | None = None  # numara tanigi (yalniz Arapca kaynakta)
    numara_sistemi: str | None = None  # taban numaralama (yalniz Arapca kaynakta)
    kitaplar: tuple[KutubKitabi, ...] = ()  # bos degilse: birden cok koleksiyonlu taban
    yardimcilar: tuple[str, ...] = ()  # ayri ingest calismasi olan girdi kaynaklari
    birim_girdileri: tuple[str, ...] = ()  # ingest birimleri girdi olan kaynaklar
    dolgu_kaynaklari: tuple[str, ...] = ()  # birimlerin tasiyabilecegi oteki `source_id`ler

    @property
    def koleksiyonlar(self) -> tuple[str, ...]:
        return tuple(k.koleksiyon for k in self.kitaplar) or (self.koleksiyon,)

    def taban_sistemi(self, koleksiyon: str) -> str:
        """Koleksiyonun taban numaralama sistemi (`hadith_number_map.system`)."""
        for k in self.kitaplar:
            if k.koleksiyon == koleksiyon:
                return k.sistem
        return self.numara_sistemi or ""

    @property
    def girdi_kaynaklari(self) -> tuple[str, ...]:
        """Anchor/QA/export zincirinde ayrica okunan kaynaklar (tanik ve yardimcilar)."""
        tanik = (self.tanik,) if self.tanik is not None else ()
        return tanik + self.yardimcilar + self.birim_girdileri

    @property
    def ham_dosyalari(self) -> tuple[str, ...]:
        return tuple(k.ab_dosya for k in self.kitaplar) or (self.dosya,)

    @property
    def numarali(self) -> bool:
        """`numara.jsonl` uretir (Arapca kaynak ve Kutub-i Sitte Turkcesi)."""
        return self.ceviri is None or self.kutub_turkce

    @property
    def konumlu(self) -> bool:
        """`konum.jsonl` yalniz Arapca kaynakta."""
        return self.ceviri is None

    @property
    def kutub_turkce(self) -> bool:
        return self.slug in KUTUB_TURKCE

    @property
    def birim_kaynaklari(self) -> frozenset[str]:
        """Birim satirlarinda gecerli `source_id` degerleri."""
        return frozenset((self.slug, *self.dolgu_kaynaklari))


@dataclass(frozen=True)
class TanikKaynagi:
    slug: str
    koleksiyon: str
    gelen: str
    dosya: str
    numara_sistemi: str


_EPUB_GELEN: Final = "tecrid-diyanet-2019"
_EPUB: Final = "Tecridi_Sarih_epub.zip"

KAYNAKLAR: Final = {
    k.slug: k
    for k in (
        HadisKaynagi(
            TECRID_AR,
            "tecrid",
            None,
            _EPUB_GELEN,
            _EPUB,
            tanik=TECRID_TANIK,
            numara_sistemi="tecrid-diyanet",
        ),
        HadisKaynagi(TECRID_NAIM, "tecrid", "naim", _EPUB_GELEN, _EPUB),
        HadisKaynagi(TECRID_MIRAS, "tecrid", "miras", _EPUB_GELEN, _EPUB),
    )
}
_AB_KITAPLARI: Final = (
    ("buhari", "bukhari", BASKI_SISTEMI),
    ("muslim", "muslim", DARUSSALAM_SISTEMI),
    ("ebu-davud", "abudawud", BASKI_SISTEMI),
    ("tirmizi", "tirmidhi", BASKI_SISTEMI),
    ("nesai", "nasai", BASKI_SISTEMI),
    ("ibn-mace", "ibnmajah", BASKI_SISTEMI),
)
# OpenITI dosya adlari commit onekini tasir (kitap basina farkli depo ve commit).
_OPENITI_ONEKLERI: Final = {
    "bukhari": "44e1c36",
    "muslim": "44e1c36",
    "abudawud": "44e1c36",
    "ibnmajah": "44e1c36",
    "tirmidhi": "01a1544",
    "nasai": "089e665",
}
KUTUB_KITAPLARI: Final = tuple(
    KutubKitabi(
        koleksiyon,
        kisa,
        sistem,
        ab_dosya=f"{kisa}.json",
        fawaz_dosya=f"ara-{kisa}.json",
        openiti_dosya=f"{kisa}.{_OPENITI_ONEKLERI[kisa]}.mARkdown",
        ingilizce_dosya="eng-muslim.json" if koleksiyon == "muslim" else None,
    )
    for koleksiyon, kisa, sistem in _AB_KITAPLARI
)
KAYNAKLAR[HADIS_AHMEDBASET] = HadisKaynagi(
    HADIS_AHMEDBASET,
    KUTUB,
    None,
    HADIS_AHMEDBASET,
    "",
    kitaplar=KUTUB_KITAPLARI,
    yardimcilar=(HADIS_FAWAZ, HADIS_OPENITI, HADIS_FAWAZ_EN),
)
KAYNAKLAR[TIRMIZI_PARLIYAN] = HadisKaynagi(
    TIRMIZI_PARLIYAN,
    "tirmizi",
    "parliyan",
    "hadis-tr-tirmizi",
    "suneni-tirmizi.docx",
    numara_sistemi="parliyan",
    yardimcilar=(HADIS_FAWAZ_TR,),
    birim_girdileri=(HADIS_AHMEDBASET,),
    dolgu_kaynaklari=(HADIS_FAWAZ_TR,),
)
KAYNAKLAR[BUHARI_SOFUOGLU] = HadisKaynagi(
    BUHARI_SOFUOGLU,
    "buhari",
    "sofuoglu",
    "hadis-tr-buhari",
    "sahihi-buhari-aciklamali.docx",
    numara_sistemi="shamela",
    yardimcilar=(BUHARI_OCR,),
    birim_girdileri=(HADIS_AHMEDBASET, TECRID_NAIM),
    dolgu_kaynaklari=(BUHARI_OCR, TECRID_NAIM),
)
KAYNAKLAR[IBN_MACE_HATIPOGLU] = HadisKaynagi(
    IBN_MACE_HATIPOGLU,
    "ibn-mace",
    "hatipoglu",
    "hadis-tr-ibn-mace",
    "sunen-ibn-mace_djvu.txt",
    numara_sistemi="hatipoglu",
    yardimcilar=(HADIS_FAWAZ_TR_SUNEN, IBN_MACE_OCR2),
    birim_girdileri=(HADIS_AHMEDBASET,),
    dolgu_kaynaklari=(IBN_MACE_OCR2,),
)
KAYNAKLAR[EBU_DAVUD_SAMIL] = HadisKaynagi(
    EBU_DAVUD_SAMIL,
    "ebu-davud",
    "samil",
    "hadis-tr-ebu-davud",
    "sunen-ebu-davud_djvu.txt",
    numara_sistemi="samil",
    yardimcilar=(HADIS_FAWAZ_TR_SUNEN, EBU_DAVUD_YEDEK),
    birim_girdileri=(HADIS_AHMEDBASET,),
    dolgu_kaynaklari=(EBU_DAVUD_YEDEK,),
)
KAYNAKLAR[MUSLIM_DAVUDOGLU] = HadisKaynagi(
    MUSLIM_DAVUDOGLU,
    "muslim",
    "davudoglu",
    "hadis-fawaz-tr",
    "tur-muslim.json",
    numara_sistemi="darussalam",
    yardimcilar=(MUSLIM_DOCX,),
    birim_girdileri=(HADIS_AHMEDBASET,),
    dolgu_kaynaklari=(MUSLIM_DOCX,),
)
KAYNAKLAR[NESAI_DIZGI] = HadisKaynagi(
    NESAI_DIZGI,
    "nesai",
    "dizgi",
    "hadis-tr-nesai-epub-ia",
    "Sunen-i_Nesai_-_Imam_Nesai2.epub",
    numara_sistemi="dizgi",
    birim_girdileri=(HADIS_AHMEDBASET,),
)
# Girdi kaynaklari: kendi ingest'i vardir (ham kopya + `tanik.jsonl`), birim yuklemez.
YARDIMCI_KAYNAKLAR: Final = {
    HADIS_FAWAZ: tuple(k.fawaz_dosya for k in KUTUB_KITAPLARI),
    HADIS_OPENITI: tuple(k.openiti_dosya for k in KUTUB_KITAPLARI),
    HADIS_FAWAZ_EN: tuple(k.ingilizce_dosya for k in KUTUB_KITAPLARI if k.ingilizce_dosya),
    HADIS_FAWAZ_TR: ("tur-tirmidhi.json",),
    BUHARI_OCR: ("yedek-mam-buhari-hadisler_djvu.txt",),
    HADIS_FAWAZ_TR_SUNEN: ("tur-abudawud.json", "tur-ibnmajah.json"),
    IBN_MACE_OCR2: tuple(f"sunen-ibni-mace-{i:02d}-djvu.txt" for i in range(1, 11)),
    EBU_DAVUD_YEDEK: ("yedek-ebu-davud_djvu.txt",),
    MUSLIM_DOCX: tuple(f"davudoglu-cilt{i}.docx" for i in range(1, 10)),
}
# Gelen klasoru kaynak kimliginden farkli olan girdi kaynaklari.
YARDIMCI_GELEN: Final = {
    BUHARI_OCR: "hadis-tr-buhari",
    HADIS_FAWAZ_TR_SUNEN: HADIS_FAWAZ_TR,
    IBN_MACE_OCR2: "hadis-tr-ibn-mace-ia-sunen01",
    EBU_DAVUD_YEDEK: "hadis-tr-ebu-davud",
    MUSLIM_DOCX: "hadis-tr-muslim-davudoglu-docx-ia",
}
# Tanik zip'i Shamela indirme klasorundedir (eski `tecrid-ar` gelen klasoru).
TANIKLAR: Final = {
    TECRID_TANIK: TanikKaynagi(
        TECRID_TANIK, "tecrid", "tecrid-ar", "1145Htm.zip", numara_sistemi="risale-2009"
    )
}
# Tercumedeki kaynak isaretinden okunan Buhari numaralarinin sistem adi.
BUHARI_SISTEMI: Final = "buhari"


def hadis_mi(source_id: object) -> bool:
    """Birim ureten hadis kaynagi mi (tanik degil)."""
    return source_id in KAYNAKLAR


def tanik_mi(source_id: object) -> bool:
    return source_id in TANIKLAR


def yardimci_mi(source_id: object) -> bool:
    """Kutub-i Sitte girdi kaynagi (fawaz numaralari, OpenITI bab yapisi)."""
    return source_id in YARDIMCI_KAYNAKLAR


def kayitli_mi(source_id: object) -> bool:
    return hadis_mi(source_id) or tanik_mi(source_id) or yardimci_mi(source_id)


def kapilar(kaynak: "HadisKaynagi") -> tuple[str, ...]:
    """Kaynagin QA kapilari.

    Arapca kaynakta `hadis-karsilik` ancak butun koleksiyonlarinin Turkcesi kayitliysa calisir;
    o zamana kadar kapi her Turkce kaynagin kendi QA kosusunda (kendi koleksiyonu icin) calisir.
    """
    if kaynak.ceviri is None and not all(ceviri_kaynaklari(c) for c in kaynak.koleksiyonlar):
        return tuple(k for k in HADIS_KAPILARI if k != KARSILIK_KAPISI)
    return HADIS_KAPILARI


def arapca_kaynak(koleksiyon: str) -> HadisKaynagi:
    return next(k for k in KAYNAKLAR.values() if koleksiyon in k.koleksiyonlar and k.ceviri is None)


def ceviri_kaynaklari(koleksiyon: str) -> tuple[HadisKaynagi, ...]:
    return tuple(
        k for k in KAYNAKLAR.values() if koleksiyon in k.koleksiyonlar and k.ceviri is not None
    )
