"""Arsivlerin bellekte guvenli okunmasi (A20.1, A19.1; SENTETIK, diske hicbir sey acilmaz)."""

import io
import stat
import zipfile
from pathlib import Path

import pytest

from mutalaa_pipeline.export.ortak import GirdiHatasi
from mutalaa_pipeline.ingest.arsiv_guvenli import (
    VARSAYILAN_SINIR,
    GuvenliZip,
    ZipSiniri,
    docx_paragraflari,
    epub_okuma_sirasi,
    uye_adi_guvenli_mi,
    xml_kok,
)


def _zip(uyeler: dict[str, bytes], sikistir: int = zipfile.ZIP_DEFLATED) -> bytes:
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", sikistir) as z:
        for ad, veri in uyeler.items():
            z.writestr(ad, veri)
    return tampon.getvalue()


def test_gecerli_zip_bellekte_okunur() -> None:
    z = GuvenliZip(_zip({"kok/a.txt": b"Deneme paragrafi 1", "kok/alt/b.txt": b"x"}))
    assert len(z) == 2
    assert z.adlar() == ["kok/a.txt", "kok/alt/b.txt"]
    assert z.oku("kok/a.txt") == b"Deneme paragrafi 1"
    assert z.var_mi("kok/a.txt") and not z.var_mi("kok/yok.txt")
    assert z.boyut("kok/alt/b.txt") == 1


@pytest.mark.parametrize(
    "ad",
    [
        "../disari.txt",
        "kok/../../disari.txt",
        "kok/..",
        "/mutlak.txt",
        "C:/surucu.txt",
        "C:\\surucu.txt",
        "kok\\ters.txt",
        "kok/a:b.txt",
        "kok/nul\x00.txt",
        "",
    ],
)
def test_guvensiz_uye_adi_islevi_reddeder(ad: str) -> None:
    assert not uye_adi_guvenli_mi(ad)


@pytest.mark.parametrize("ad", ["../disari.txt", "kok/../../disari.txt", "/mutlak.txt", "C:/s.txt"])
def test_guvensiz_ad_tasiyan_zip_acilmaz(ad: str) -> None:
    # `zipfile` bu adlari yazarken korur; Windows'ta bile `/` ayiricilidir.
    with pytest.raises(GirdiHatasi, match="guvensiz uye adi"):
        GuvenliZip(_zip({ad: b"x"}))


def test_guvenli_adlar_kabul_edilir() -> None:
    assert uye_adi_guvenli_mi("Risale-i-Nur-Diyanet-0123/txt/01 Deneme/Deneme-01-Birinci.txt")
    assert uye_adi_guvenli_mi("kok/.github/FUNDING.yml")
    assert uye_adi_guvenli_mi("kok/")  # dizin girdisi


def test_sembolik_baglanti_reddedilir() -> None:
    tampon = io.BytesIO()
    bilgi = zipfile.ZipInfo("kok/baglanti")
    bilgi.external_attr = (stat.S_IFLNK | 0o777) << 16
    with zipfile.ZipFile(tampon, "w") as z:
        z.writestr(bilgi, b"hedef.txt")
    with pytest.raises(GirdiHatasi, match="sembolik baglanti"):
        GuvenliZip(tampon.getvalue())


def test_yinelenen_uye_adi_reddedilir() -> None:
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w") as z:
        z.writestr("kok/a.txt", b"1")
        with pytest.warns(UserWarning):  # zipfile yinelenen adi uyarir
            z.writestr("kok/a.txt", b"2")
    with pytest.raises(GirdiHatasi, match="yinelenen uye adi"):
        GuvenliZip(tampon.getvalue())


def test_sifreli_uye_reddedilir() -> None:
    veri = bytearray(_zip({"kok/a.txt": b"x"}, zipfile.ZIP_STORED))
    dizin = veri.rfind(b"PK\x01\x02")  # merkezi dizin: genel amacli bit bayragi ofset 8
    veri[dizin + 8] |= 0x1
    with pytest.raises(GirdiHatasi, match="sifreli uye"):
        GuvenliZip(bytes(veri))


def test_desteklenmeyen_sikistirma_reddedilir() -> None:
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", zipfile.ZIP_BZIP2) as z:
        z.writestr("kok/a.txt", b"Deneme paragrafi 1")
    with pytest.raises(GirdiHatasi, match="desteklenmeyen sikistirma"):
        GuvenliZip(tampon.getvalue())


def test_uye_sayisi_siniri() -> None:
    veri = _zip({f"kok/{i}.txt": b"x" for i in range(5)})
    GuvenliZip(veri, ZipSiniri(en_cok_uye=5))
    with pytest.raises(GirdiHatasi, match="uye sayisi"):
        GuvenliZip(veri, ZipSiniri(en_cok_uye=4))


def test_uye_boyut_ve_toplam_siniri() -> None:
    veri = _zip({"kok/a.txt": b"x" * 100, "kok/b.txt": b"y" * 100})
    with pytest.raises(GirdiHatasi, match="uye cok buyuk"):
        GuvenliZip(veri, ZipSiniri(en_cok_uye_bayt=99))
    with pytest.raises(GirdiHatasi, match="toplam acik boyut"):
        GuvenliZip(veri, ZipSiniri(en_cok_toplam_bayt=199))
    with pytest.raises(GirdiHatasi, match="zip: cok buyuk"):
        GuvenliZip(veri, ZipSiniri(en_cok_zip_bayt=10))


def test_sikistirma_orani_siniri_zip_bombasini_reddeder() -> None:
    veri = _zip({"kok/bomba.txt": b"\x00" * 1_000_000})
    with pytest.raises(GirdiHatasi, match="sikistirma orani"):
        GuvenliZip(veri, ZipSiniri(en_cok_oran=100))
    GuvenliZip(veri, ZipSiniri(en_cok_oran=100_000))  # sinir gevsekse acilir


def test_gecerli_zip_degil_cikis_hatasi() -> None:
    with pytest.raises(GirdiHatasi, match="gecerli bir zip degil"):
        GuvenliZip(b"zip hic degil")


def test_bozuk_veri_okumada_hata_verir() -> None:
    veri = bytearray(_zip({"kok/a.txt": b"Deneme paragrafi 1"}, zipfile.ZIP_STORED))
    konum = veri.find(b"Deneme paragrafi 1")
    veri[konum] ^= 0xFF  # veri bozulur, CRC ayni kalir
    z = GuvenliZip(bytes(veri))
    with pytest.raises(GirdiHatasi, match="uye okunamadi"):
        z.oku("kok/a.txt")


def test_olmayan_uye_hata_verir() -> None:
    z = GuvenliZip(_zip({"kok/a.txt": b"x"}))
    with pytest.raises(GirdiHatasi, match="uye yok"):
        z.oku("kok/b.txt")


def test_zip_diske_acilmaz(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.chdir(tmp_path)
    z = GuvenliZip(_zip({"kok/a.txt": b"x"}))
    z.oku("kok/a.txt")
    assert list(tmp_path.iterdir()) == []


# --- A19.1 ekleri: varsayilan sinirlar, ic ice arsiv, XML, DOCX ve EPUB -------------------------


def test_varsayilan_oran_siniri_100() -> None:
    assert VARSAYILAN_SINIR.en_cok_oran == 100
    with pytest.raises(GirdiHatasi, match="sikistirma orani"):
        GuvenliZip(_zip({"kok/bomba.txt": b"\x00" * 2_000_000}))


def test_varsayilan_uye_sayisi_siniri_cok_uyeyi_reddeder() -> None:
    veri = _zip({f"k/{i}": b"" for i in range(VARSAYILAN_SINIR.en_cok_uye + 1)}, zipfile.ZIP_STORED)
    with pytest.raises(GirdiHatasi, match="uye sayisi"):
        GuvenliZip(veri)


def test_ic_zip_bellekte_acilir_ve_denetlenir() -> None:
    ic = _zip({"OEBPS/a.xhtml": b"Deneme paragrafi 1"})
    dis = GuvenliZip(_zip({"cilt1.epub": ic}, zipfile.ZIP_STORED))
    assert dis.ic_zip("cilt1.epub").oku("OEBPS/a.xhtml") == b"Deneme paragrafi 1"


def test_ic_zipteki_bomba_ve_yol_gecisi_reddedilir() -> None:
    bomba = _zip({"bomba.txt": b"\x00" * 2_000_000})
    with pytest.raises(GirdiHatasi, match="sikistirma orani"):
        GuvenliZip(_zip({"ic.zip": bomba}, zipfile.ZIP_STORED)).ic_zip("ic.zip")
    gecis = _zip({"../../disari.txt": b"x"})
    with pytest.raises(GirdiHatasi, match="guvensiz uye adi"):
        GuvenliZip(_zip({"ic.zip": gecis}, zipfile.ZIP_STORED)).ic_zip("ic.zip")


def test_ic_zipteki_sifreli_uye_reddedilir() -> None:
    ic = bytearray(_zip({"a.txt": b"x"}, zipfile.ZIP_STORED))
    ic[ic.rfind(b"PK\x01\x02") + 8] |= 0x1
    with pytest.raises(GirdiHatasi, match="sifreli uye"):
        GuvenliZip(_zip({"ic.epub": bytes(ic)}, zipfile.ZIP_STORED)).ic_zip("ic.epub")


@pytest.mark.parametrize(
    "veri",
    [
        b'<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>',
        b"<!DOCTYPE a [<!ELEMENT a ANY>]><a/>",
        b'<!DOCTYPE a SYSTEM "file:///etc/passwd"><!entity x SYSTEM "z"><a/>',
        # UTF-16/32: ASCII desenleri ham baytlarda gorunmez; kodlama reddedilir
        '<?xml version="1.0" encoding="UTF-16"?><!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'.encode(
            "utf-16"
        ),
        '<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'.encode("utf-16-le"),  # BOM'suz
        '<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'.encode("utf-16-be"),  # BOM'suz
        '<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'.encode("utf-32"),
        b"\xfe\xff\x00<\x00a\x00/\x00>",
        b"\xff\xfe<\x00a\x00/\x00>\x00",
    ],
)
def test_xml_varlik_bildirimi_reddedilir(veri: bytes) -> None:
    with pytest.raises(GirdiHatasi, match="varlik bildirimi"):
        xml_kok(veri)


def test_xml_ic_altkumesiz_doctype_ve_bozuk_xml() -> None:
    assert xml_kok(b"<!DOCTYPE html><html><p>Deneme</p></html>").tag == "html"
    with pytest.raises(GirdiHatasi, match="okunamadi"):
        xml_kok(b"<a><b></a>")


_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def _docx(govde: str) -> bytes:
    xml = (
        f'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="{_W}">'
        f"<w:body>{govde}</w:body></w:document>"
    )
    return _zip({"[Content_Types].xml": b"<Types/>", "word/document.xml": xml.encode("utf-8")})


def test_docx_paragraflari_belge_sirasinda() -> None:
    govde = (
        "<w:p><w:r><w:t>Deneme </w:t></w:r><w:r><w:t>paragrafi 1</w:t></w:r></w:p>"
        "<w:p><w:r><w:t>Deneme</w:t><w:tab/><w:t>2</w:t><w:br/><w:t>son</w:t></w:r></w:p>"
        "<w:p/>"
    )
    paragraflar = docx_paragraflari(GuvenliZip(_docx(govde)))
    assert paragraflar == ["Deneme paragrafi 1", "Deneme\t2\nson", ""]


def test_docx_govdesiz_ya_da_varlikli_reddedilir() -> None:
    with pytest.raises(GirdiHatasi, match=r"document\.xml yok"):
        docx_paragraflari(GuvenliZip(_zip({"a.txt": b"x"})))
    kotu = b'<!DOCTYPE w [<!ENTITY a "b">]><w:document xmlns:w="x"/>'
    with pytest.raises(GirdiHatasi, match="varlik bildirimi"):
        docx_paragraflari(GuvenliZip(_zip({"word/document.xml": kotu})))


def _epub(opf_href: str = "b2.xhtml", ek: dict[str, bytes] | None = None) -> bytes:
    container = (
        b'<?xml version="1.0"?><container version="1.0" '
        b'xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
        b'<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>'
        b"</rootfiles></container>"
    )
    opf = (
        '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0">'
        '<manifest><item id="b1" href="Text/b1.xhtml" media-type="application/xhtml+xml"/>'
        f'<item id="b2" href="{opf_href}" media-type="application/xhtml+xml"/></manifest>'
        '<spine><itemref idref="b2"/><itemref idref="b1"/></spine></package>'
    ).encode()
    uyeler = {
        "mimetype": b"application/epub+zip",
        "META-INF/container.xml": container,
        "OEBPS/content.opf": opf,
        "OEBPS/Text/b1.xhtml": b"<html><p>Deneme paragrafi 1</p></html>",
        "OEBPS/b2.xhtml": b"<html><p>Deneme paragrafi 2</p></html>",
    }
    uyeler.update(ek or {})
    return _zip(uyeler)


def test_epub_okuma_sirasi_spine_izler() -> None:
    assert epub_okuma_sirasi(GuvenliZip(_epub())) == ["OEBPS/b2.xhtml", "OEBPS/Text/b1.xhtml"]


def test_epub_href_yol_gecisi_reddedilir() -> None:
    with pytest.raises(GirdiHatasi, match="guvensiz href"):
        epub_okuma_sirasi(GuvenliZip(_epub("../../disari.xhtml")))


def test_epub_eksik_spine_uyesi_reddedilir() -> None:
    with pytest.raises(GirdiHatasi, match="spine uyesi yok"):
        epub_okuma_sirasi(GuvenliZip(_epub("yok.xhtml")))


def test_bas_bolu_varsayilan_olarak_reddedilir_secimle_kirpilir() -> None:
    veri = _zip({"/kok/": b"", "/kok/a.epub": b"Deneme paragrafi 1"})
    with pytest.raises(GirdiHatasi, match="guvensiz uye adi"):
        GuvenliZip(veri)
    z = GuvenliZip(veri, ZipSiniri(bas_bolu_kirp=True))
    assert z.adlar() == ["kok/a.epub"]
    assert z.oku("kok/a.epub") == b"Deneme paragrafi 1"


@pytest.mark.parametrize("ad", ["//sunucu/a.txt", "/../disari.txt", "/C:/a.txt"])
def test_bas_bolu_kirpma_obur_denetimleri_gevsetmez(ad: str) -> None:
    with pytest.raises(GirdiHatasi, match="guvensiz uye adi"):
        GuvenliZip(_zip({ad: b"x"}), ZipSiniri(bas_bolu_kirp=True))


def test_bas_bolu_kirpma_cakismasi_yinelenen_ad_sayilir() -> None:
    with pytest.raises(GirdiHatasi, match="yinelenen uye adi"):
        GuvenliZip(_zip({"/kok/a.txt": b"1", "kok/a.txt": b"2"}), ZipSiniri(bas_bolu_kirp=True))
