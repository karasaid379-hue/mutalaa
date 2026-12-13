"""K-53 madde 1: `metin_degismez` kaynakta hat metin tasiyan inceleme satiri acmaz (SENTETIK).

Veritabani gerekmez. Bugun metin tasiyan inceleme satiri (`hedef_tablo = 'unit'`, `alan =
'metin'`, `onerilen.metin`) acan tek yukleyici `pg_meal`'dir; hadis yukleyicisi (A19.6-A19.7) ayni
ortak denetimi (`pg.metinli_inceleme_denetle`) kullanir. Kayitlar `test-` onekli ve sentetiktir.
"""

from dataclasses import dataclass, field
from typing import NoReturn

import pytest

from mutalaa_pipeline.enums import SourceKind
from mutalaa_pipeline.export import pg, pg_meal
from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.sources.kayit import Kaynak

SLUG = "test-degismez"


def kaynak(*, metin_degismez: bool) -> Kaynak:
    return Kaynak(
        slug=SLUG,
        tur=SourceKind.MEAL,
        baslik="Deneme kaynak",
        atif_metni="Deneme atif metni.",
        surum="1",
        metin_degismez=metin_degismez,
    )


class Dokunulmaz(BaseException):
    """Veritabanina ya da dosyaya ulasildi: koruma once calismaliydi.

    `BaseException`: `pytest.raises(GirdiHatasi)` bu istisnayi yutmaz, test hatayla biter.
    """


class SahteBaglanti:
    """Her yontem cagrisi `Dokunulmaz` verir."""

    def __getattr__(self, ad: str) -> NoReturn:
        raise Dokunulmaz(f"baglanti kullanildi: {ad}")


@dataclass
class SahteCtx:
    """`hazirla` icin yalniz kayit denetimini saglar; sonraki her adim `Dokunulmaz` verir."""

    kayit: Kaynak
    cagrilar: list[str] = field(default_factory=list)

    def require_sources(self, slugs: tuple[str, ...]) -> dict[str, Kaynak]:
        self.cagrilar.append("require_sources")
        return {slug: self.kayit for slug in slugs}

    def __getattr__(self, ad: str) -> NoReturn:
        raise Dokunulmaz(f"ctx kullanildi: {ad}")


def hazirlik(k: Kaynak) -> pg.Hazirlik:
    return pg.Hazirlik(
        source_id=k.slug,
        kaynak_idleri=(k.slug,),
        anchor_run_id="",
        units_yol="",
        units_sha256="",
        satirlar=[],
        zincir=[],
        ingest={},
        ham={k.slug: []},
        qa_rapor_id="",
        kaynaklar={k.slug: k},
        bildirimler={k.slug: None},
        parmak="",
        meal=True,
    )


def test_ortak_denetim_bayrakli_kaynakta_girdi_hatasi() -> None:
    with pytest.raises(GirdiHatasi) as hata:
        pg.metinli_inceleme_denetle(kaynak(metin_degismez=True))
    ileti = str(hata.value)
    assert SLUG in ileti and "metin_degismez" in ileti
    assert ileti.isascii()


def test_ortak_denetim_bayraksiz_kaynakta_gecer() -> None:
    pg.metinli_inceleme_denetle(kaynak(metin_degismez=False))


def test_meal_hazirligi_bayrakli_kaynakta_dosyaya_ulasmadan_durur() -> None:
    """Cikis 2 (`GirdiHatasi`) dosya onkosullarindan ONCE; `--dry-run` da ayni yoldan gecer."""
    ctx = SahteCtx(kaynak(metin_degismez=True))
    with pytest.raises(GirdiHatasi, match="metin_degismez"):
        pg_meal.hazirla(ctx, SLUG, None, ())  # type: ignore[arg-type]
    assert ctx.cagrilar == ["require_sources"]


def test_meal_yuklemesi_bayrakli_kaynakta_veritabanina_dokunmaz() -> None:
    """Hazirlik baska yoldan kurulsa bile inceleme satiri yazilmadan once durur."""
    h = hazirlik(kaynak(metin_degismez=True))
    with pytest.raises(GirdiHatasi, match="metin_degismez"):
        pg_meal.yukle(SahteBaglanti(), SahteCtx(h.kaynaklar[SLUG]), h)  # type: ignore[arg-type]


def test_meal_yuklemesi_bayraksiz_kaynakta_denetimden_gecer() -> None:
    """Bayraksiz kaynakta koruma engel olmaz: akis veritabanina kadar ilerler."""
    h = hazirlik(kaynak(metin_degismez=False))
    with pytest.raises(Dokunulmaz):
        pg_meal.yukle(SahteBaglanti(), SahteCtx(h.kaynaklar[SLUG]), h)  # type: ignore[arg-type]
