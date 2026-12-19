"""Hadis komutu (A19): `ingest hadis`; `cli.py` `kaydet` der. `normalize`, `anchor`, `qa run` ve
`export pg` kaynak kimligine gore `cli.py` ve ilgili modullerde dagitilir."""

from pathlib import Path
from typing import Annotated

import typer

from mutalaa_pipeline import cikis

KokSecenegi = Annotated[
    Path | None,
    typer.Option("--kok", help="Depo koku (testler icin); verilmezse pnpm-workspace.yaml aranir."),
]


def kaydet(ingest_app: typer.Typer) -> None:
    """`ingest hadis` komutunu uygulamaya ekler."""

    @ingest_app.command("hadis")
    def ingest_hadis(
        source: Annotated[
            str,
            typer.Option(
                "--source",
                help=(
                    "Hadis kaynagi: tecrid-ar, tecrid-naim, tecrid-miras, tecrid-shamela,"
                    " hadis-fawaz-ar, hadis-openiti ya da hadis-ahmedbaset (once ikisi)."
                ),
            ),
        ],
        gelen_tarih: Annotated[
            str | None,
            typer.Option("--gelen-tarih", help="Gelen tarih klasoru (YYYY-AA-GG); yoksa en yeni."),
        ] = None,
        dry_run: Annotated[
            bool, typer.Option("--dry-run", help="raw ve staged'e yazmaz; kilit yine denetlenir.")
        ] = False,
        force: Annotated[
            bool, typer.Option("--force", help="Parmak izi ayni olsa da calistirir.")
        ] = False,
        config: Annotated[
            Path | None, typer.Option("--config", help="Baska bir mutalaa.toml.")
        ] = None,
        kok: KokSecenegi = None,
    ) -> None:
        """Gelen hadis dosyasini kilitle karsilastirir, raw'a alir, staged uretir (cikis 0, 2)."""
        from mutalaa_pipeline.ingest.hadis import komut_ingest_hadis

        kod = komut_ingest_hadis(
            source=source,
            gelen_tarih=gelen_tarih,
            dry_run=dry_run,
            force=force,
            config=config,
            kok=kok,
        )
        if kod != cikis.BASARILI:
            raise typer.Exit(code=kod)


def kaydet_qa(qa_app: typer.Typer) -> None:
    """`qa hadis-bab` komutunu `qa` grubuna ekler (A19 Kapi 3); Tecrid komutlari da eklenir."""
    kaydet_qa_tecrid(qa_app)

    @qa_app.command("hadis-bab")
    def hadis_bab(
        dry_run: Annotated[
            bool, typer.Option("--dry-run", help="Raporu yazmaz; yalniz ozet satirlarini basar.")
        ] = False,
        config: Annotated[
            Path | None, typer.Option("--config", help="Baska bir mutalaa.toml.")
        ] = None,
        kok: KokSecenegi = None,
    ) -> None:
        """Kitap basina bab baglanma orani ve esik karari: data/reports/a19-bab-<kitap>.json."""
        from mutalaa_pipeline.ingest.hadis_bab import komut_hadis_bab

        kod = komut_hadis_bab(dry_run=dry_run, config=config, kok=kok)
        if kod != cikis.BASARILI:
            raise typer.Exit(code=kod)


def kaydet_qa_tecrid(qa_app: typer.Typer) -> None:
    """`qa hadis-ornek` ve `qa hadis-shamela` komutlarini ekler (A19.5; yalniz Tecrid)."""

    @qa_app.command("hadis-ornek")
    def hadis_ornek(
        tohum: Annotated[
            int, typer.Option("--seed", help="Kitap ornegi icin sabit tohum.")
        ] = 20261219,
        dry_run: Annotated[
            bool, typer.Option("--dry-run", help="Raporlari yazmaz; yalniz ozet satirlarini basar.")
        ] = False,
        config: Annotated[
            Path | None, typer.Option("--config", help="Baska bir mutalaa.toml.")
        ] = None,
        kok: KokSecenegi = None,
    ) -> None:
        """Tecrid cilt basina 30 hadislik ornek ve 30 ciftlik kitap ornegi (cikis 0 ya da 2)."""
        from mutalaa_pipeline.qa.hadis_tecrid import komut_hadis_ornek

        kod = komut_hadis_ornek(tohum=tohum, dry_run=dry_run, config=config, kok=kok)
        if kod != cikis.BASARILI:
            raise typer.Exit(code=kod)

    @qa_app.command("hadis-shamela")
    def hadis_shamela(
        dry_run: Annotated[
            bool, typer.Option("--dry-run", help="Raporu yazmaz; yalniz ozet satirini basar.")
        ] = False,
        config: Annotated[
            Path | None, typer.Option("--config", help="Baska bir mutalaa.toml.")
        ] = None,
        kok: KokSecenegi = None,
    ) -> None:
        """ePUB Arapcasi ile Shamela taniginin temel harf ve hareke karsilastirmasi (0 ya da 2)."""
        from mutalaa_pipeline.qa.hadis_tecrid import komut_hadis_shamela

        kod = komut_hadis_shamela(dry_run=dry_run, config=config, kok=kok)
        if kod != cikis.BASARILI:
            raise typer.Exit(code=kod)


def kaydet_enrich(enrich_app: typer.Typer) -> None:
    """`enrich hadith-map` komutunu `enrich` grubuna ekler (A19.8; `cli_qac.kaydet` cagirir)."""

    @enrich_app.command("hadith-map")
    def enrich_hadith_map(
        kaynak: Annotated[
            str, typer.Option("--from", help="Muhtasar kaynak koleksiyonu (yalniz tecrid).")
        ],
        hedef: Annotated[
            str, typer.Option("--to", help="Asil kaynak koleksiyonu (yalniz buhari).")
        ],
        dry_run: Annotated[
            bool, typer.Option("--dry-run", help="Hicbir sey yazmaz; adaylari hesaplar.")
        ] = False,
        force: Annotated[
            bool, typer.Option("--force", help="Parmak izi ayni olsa da calistirir.")
        ] = False,
        config: Annotated[
            Path | None, typer.Option("--config", help="Baska bir mutalaa.toml.")
        ] = None,
        kok: KokSecenegi = None,
    ) -> None:
        """Tecrid-i Sarih hadislerini Buhari hadislerine eslestirir (xref aday; cikis 0 ya da 2)."""
        from mutalaa_pipeline.adimlar import enrich_hadith_map as adim

        kod = adim.komut_enrich_hadith_map(
            kaynak=kaynak, hedef=hedef, dry_run=dry_run, force=force, config=config, kok=kok
        )
        if kod != cikis.BASARILI:
            raise typer.Exit(code=kod)

    @enrich_app.command("hadith-refs")
    def enrich_hadith_refs(
        target: Annotated[
            str | None,
            typer.Option(
                "--target",
                help="Taranacak metin kaynagi (staged anchor calismasi; ornegin elmalili-meal).",
            ),
        ] = None,
        ad_tablosu_uret: Annotated[
            bool,
            typer.Option(
                "--ad-tablosu-uret",
                help="Atif taramak yerine shared/data/hadis-kitap-adlari.json tablosunu uretir.",
            ),
        ] = False,
        dry_run: Annotated[
            bool, typer.Option("--dry-run", help="Hicbir sey yazmaz; adaylari hesaplar.")
        ] = False,
        force: Annotated[
            bool, typer.Option("--force", help="Parmak izi ayni olsa da calistirir.")
        ] = False,
        config: Annotated[
            Path | None, typer.Option("--config", help="Baska bir mutalaa.toml.")
        ] = None,
        kok: KokSecenegi = None,
    ) -> None:
        """Metinlerdeki hadis atiflarini hadis capalarina baglar (xref aday; cikis 0 ya da 2)."""
        from mutalaa_pipeline.adimlar import enrich_hadith_refs as adim

        kod = adim.komut_enrich_hadith_refs(
            hedef=target,
            tablo_uret=ad_tablosu_uret,
            dry_run=dry_run,
            force=force,
            config=config,
            kok=kok,
        )
        if kod != cikis.BASARILI:
            raise typer.Exit(code=kod)
