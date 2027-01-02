"""QA kapilari ve olcumler (Icerik hatti §9): `mutalaa qa run`.

Kapilar `qa/checks/` altindadir; `qa/run.py` zinciri okur, kapilari calistirir ve
`data/reports/{run_id}.json` raporunu yazar. `export pg` bu raporu `komut`, `kaynak`,
`anchor_run_id`, `units_sha256` ve `kapilar` alanlariyla arar (`qa/rapor.py`, export/pg.py
`_qa_denetle`); G-CAP tabani da ayni kabul kararini kullanir.
"""

from typing import Final

from mutalaa_pipeline.ingest.hadis_kaynaklari import KAYNAKLAR as HADIS_KAYNAKLARI
from mutalaa_pipeline.ingest.hadis_kaynaklari import hadis_mi, kapilar
from mutalaa_pipeline.ingest.meal_kaynaklari import MEAL_KAPILARI, meal_mi
from mutalaa_pipeline.ingest.risale_kaynaklari import (
    BASKI_KAPILARI,
    KAYNAK_BASKI,
    KAYNAK_RNK,
    RNK_KAPILARI,
)

KAPILAR: Final = ("G-KAY", "G-BUT", "G-CAP", "G-NOR")
# Ust veri (yapi) kaynaginda normalizasyon yoktur: ar_norm/search_text uretilmez, G-NOR uygulanmaz.
UST_VERI_KAYNAGI: Final = "tanzil-ust-veri"
YAPI_KAPILARI: Final = ("G-KAY", "G-BUT", "G-CAP")
# Mushaf A satir duzeni (A26.2, K-59): ayni uc kapi; satirlar metin tasimaz, G-NOR yok.
MUSHAF_A_KAYNAGI: Final = "medine-604-duzen"
# Sure adi adaylari (A11.3): capa uretilmez (G-CAP yok), arama metni uretilmez (G-NOR yok).
SURE_ADI_KAYNAGI: Final = "sure-adlari-vikipedi"
SURE_ADI_KAPILARI: Final = ("G-KAY", "G-BUT")
# QAC morfolojisi (A17.3): kelime/lemma/kok satirlari; arama metni yok (G-NOR yok).
QAC_KAYNAGI: Final = "qac-morfoloji"
# QuranWBW Turkce kelime anlami (A17.6): ayni uc kapi; G-NOR yok.
QURANWBW_KAYNAGI: Final = "quranwbw-tr"
# Risale lugat adaylari (A20.6; Kelime-Frekans baslik soz listesi): dort kapi. G-CAP "uygulanmaz"
# olarak gecer (lugat maddesinin capasi yoktur), ama kaynak kapisi sayilir.
LUGAT_KAYNAGI: Final = "risale-kelime-frekans"
LUGAT_KAPILARI: Final = ("G-KAY", "G-BUT", "G-CAP", "G-NOR")
# Lugat kaynaklari (A20.6b): RNK lugati ve rganeyev/Sozluk; ayni dort kapi (G-CAP uygulanmaz).
LUGAT_KAYNAK_KIMLIKLERI: Final = ("lugat-rnk", "lugat-sozluk-rganeyev")
# Risale ayet atif dizini (A20.7b; K-52 madde 13): `enrich risale-citations` ciktisi, dort kapi.
# G-NOR "uygulanmaz" olarak gecer (satirlar metin tasimaz), ama kaynak kapisi sayilir.
ATIF_KAYNAGI: Final = "risale-atif-dizini"
ATIF_KAPILARI: Final = ("G-KAY", "G-BUT", "G-CAP", "G-NOR")
# Turkce kelime -> Arapca kok eslemesi (A18.2): ayni uc kapi; G-NOR yok.
TR_ROOTS_KAYNAGI: Final = "kaikki-tr"
# Kur'an ici baglantilar (A18.3): kok, lemma, benzer_ayet; ayni uc kapi, G-NOR yok.
XREF_KAYNAGI: Final = "xref-baglantilar"
# Acik atif ve iktibas (A18.4): atif, iktibas; ayni uc kapi, G-NOR yok.
XREF_ATIF_KAYNAGI: Final = "xref-atif-iktibas"
# Hadis eslemesi ve atiflari (A19.8): Tecrid -> Buhari muhtasar-asli eslemesi ve metin atiflari;
# ayni uc kapi, G-NOR yok. Staged adlari birer icerik kaynagi degildir.
XREF_HADIS_ESLEME_KAYNAGI: Final = "xref-hadis-esleme"
XREF_HADIS_ATIF_KAYNAGI: Final = "xref-hadis-atif"
GECTI: Final = "gecti"
KALDI: Final = "kaldi"
QA_KOMUTU: Final = "qa run"


def kaynak_kapilari(source_id: object) -> tuple[str, ...]:
    """Bir kaynagin `export pg` icin gecmesi gereken kapilar (varsayilan dort kapi).

    Meal kaynaklarinda bes kapi: G-HIZ sert kapidir (K-49 madde 12); G-MET uygulanmaz. Hadis
    kaynaklarinda bes kapi: G-KAY, G-BUT, G-CAP, G-NOR, hadis-karsilik (K-53 madde 3); Turkce
    karsiligi henuz olmayan Arapca kaynakta (Kutub-i Sitte tabani) hadis-karsilik yok.
    RNK Risale metninde (`risale-rnk-metin`) dort kapi: G-KAY, G-BUT, G-CAP, G-NOR. Diyanet
    karsilastirma verisi (`risale-asil-nusha`) `export pg` ile yuklenmez; varsayilan dort kapi ona
    uygulanmaz.
    """
    if meal_mi(source_id):
        return MEAL_KAPILARI
    if hadis_mi(source_id):  # A19: dort kapi ve hadis-karsilik
        return kapilar(HADIS_KAYNAKLARI[str(source_id)])
    if source_id in (
        UST_VERI_KAYNAGI,
        MUSHAF_A_KAYNAGI,
        QAC_KAYNAGI,
        QURANWBW_KAYNAGI,
        TR_ROOTS_KAYNAGI,
        XREF_KAYNAGI,
        XREF_ATIF_KAYNAGI,
        XREF_HADIS_ESLEME_KAYNAGI,
        XREF_HADIS_ATIF_KAYNAGI,
    ):
        return YAPI_KAPILARI
    if source_id == SURE_ADI_KAYNAGI:
        return SURE_ADI_KAPILARI
    if source_id == KAYNAK_RNK:  # A20.2b: G-CAP dahil dort kapi
        return RNK_KAPILARI
    if source_id == LUGAT_KAYNAGI or source_id in LUGAT_KAYNAK_KIMLIKLERI:  # A20.6, A20.6b
        return LUGAT_KAPILARI
    if source_id == ATIF_KAYNAGI:  # A20.7b: ayet atif dizini, dort kapi
        return ATIF_KAPILARI
    if source_id == KAYNAK_BASKI:  # A20.3: baski sayfa esleme, G-NOR "uygulanmaz" olarak gecer
        return BASKI_KAPILARI
    return KAPILAR
