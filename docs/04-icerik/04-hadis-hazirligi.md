# Hadis Hazırlığı
> **Sürüm:** 1.10 · **Tarih:** 20 Aralık 2026 · **Durum:** Taslak
> **Bağlı kararlar:** [K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) · [K-04](../00-ozet/02-karar-defteri.md#k-04--hadis-kaynakları) · [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-25](../00-ozet/02-karar-defteri.md#k-25--i̇lkeler) · [K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-27](../00-ozet/02-karar-defteri.md#k-27--tek-bağlantı-tablosu) · [K-38](../00-ozet/02-karar-defteri.md#k-38--kaynak-edinimi-dijital-öncelikli-kanıtla-yükseltme) · [K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi)

K-04 gereği Tecrîd-i Sarîh (Arapça metin ve Türkçesi: Babanzâde Ahmed Naim ile Kâmil Miras ciltleri, tam takım) ile Kütüb-i Sitte'nin altı kitabı Arapça ve Türkçe birlikte işlenir. Her Arapça hadis kendi Türkçesiyle eşlenir ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 3). Paketler `hadis-tecrid` ve `hadis-kutub-i-sitte` adını taşır. Çapalar `h:{koleksiyon}:{no}` (Arapça) ve `ht:{ceviri}:{koleksiyon}:{no}` (çeviri) biçimindedir; örnek `h:tecrid:15`, `ht:naim:tecrid:15`, `h:buhari:52`. Tecrîd'in Arapçası ve Türkçesi aynı kaynaktan, Diyanet 2019 ePUB'ından gelir (K-53 madde 5, 14 Aralık 2026).

## 1. Kaynak ilkesi

Kaynak; göreve uygunluk, eksiksizlik, baskı esasının belgelenmesi, biçim, sürümün sabitlenebilmesi ve doğrudan alınabilirlik ölçütleriyle seçilir ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 1). Başvuru, onay ya da API anahtarı isteyen kaynak seçilmez. Önce hazır dijital metin aranır; tarama ve OCR yedek yoldur (K-38). Dosyaları Claude Code indirir: her kaynak `data/gelen/<kaynak>/<YYYY-AA-GG>/` altında yeni bir klasöre iner ve klasörde `SHA256SUMS` bulunur. Adresler, sürümler ve sayımlar A19 `## Tedarik` bölümündedir.

- **Arapça metin.** Tecrîd'in Arapçası Diyanet 2019 ePUB'ındaki hadis bloğudur; Shamela dışa aktarımı ve OpenITI sürümü tanıktır, 1322 baskısının görüntüleri yalnız görüntü kaynağıdır (S-15). Kütüb-i Sitte'nin Arapçası iki JSON veri setinden alınır (bölüm 4). Bu metinler değişmezdir: kaynak kaydı `metin_degismez = true` taşır, birim metni kod çözümünden sonraki kod noktası dizisidir, NFC uygulanmaz ve metin düzeltilmez ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 1). ePUB Arapçasındaki özel yazı tipi kısaltma kodları (Latin harfle yazılıp gömülü yazı tipiyle saygı ifadesi olarak çizilen harfler) kod çözümünde, kaynağın yazı tipinin gösterdiği işarete eşlenir; bu, metin düzeltmesi değildir. İşaret tercümeyle ya da tanıkla uyuşmasa da düzeltilmez; kod tablosuna editör denetimi notu yazılır (K-53 madde 1; `pipeline/src/mutalaa_pipeline/ingest/tecrid_kodlar.json`). Sonuçta metin U+FD41, U+FD42, U+FD43, U+FD47 ve U+FDFA gibi tek kod noktalı saygı ifadeleri taşır; U+FD40–FD4F aralığı Amiri Quran yazı tipinde yoktur: editör panelinde Scheherazade New yedek yazı tipi çizer ([BÇ-91](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler) panel tarafı çözüldü; mobil A31'de açık). Arama metninde (`ar_norm`) U+FDFA, U+FDFB ve U+FD42 açık yazılışa açılır (`shared/data/arapca-saygi-acilimi.json`; [K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 7, BÇ-92 çözüldü); U+FD41, U+FD43 ve U+FD47 ölçüm eşiğini geçmediği için boşluğa çevrilmeye devam eder (BÇ-96). Metin ve `content_hash` değişmez.
- **Türkçe metin.** Tecrîd'in Türkçesi aynı ePUB'ta hadisin tercüme paragraflarıdır ve `{B…}` kaynak işaretini taşıyan paragrafta biter; 1–574 Ahmed Naim (İ-14 doğrular), sonrası Kâmil Miras (bölüm 3). 1975–1981 takımının `_djvu.txt` katmanı metin kaynağı değildir (numara yakalama cilt başına %25–71; eşik %99). Kütüb-i Sitte'nin Türkçesi kitap başına hazır metinden gelir (bölüm 4); mütercimi kaynak dosyadan kesinleşmeyen kayıt `mutercim = "belirsiz"` yazılır ve İ-14'te kapanır ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 6). Türkçe metin çıkarılmış metindir: ilk kayıtta NFC uygulanır ve düzeltilebilir. Yapay zekâ hadis çevirmez (K-25).
- **Baskı esası.** Hazır veri setlerinin baskı esası çoğu zaman belirsizdir; asıl sorun kaynak belgelerinin zayıflığıdır (rapor). Baskı esası belgelenmemiş set temel metin olmaz (K-38): metin `taslak` girer ve editör onayından geçer; numaralandırma ve baskı esası ölçümle belirlenir (bölüm 4 ve 5).
- **Metne alınmayanlar.** Baskılardaki sadeleştirme, editoryal ek, şerh, modern dipnot ve fihrist birim olmaz; 1975–1981 takımı (cilt 13 "Kılavuz" dahil) metin kaynağı değildir.
- **Görünürlük.** Onaylı hadis birimi her derlemeye girer. Onaysız birim `dev` ve `internal` derlemelerinde "doğrulanmamış" rozetiyle görünür, `public`'e girmez (K-42 madde 5; [Yayın süreci](../07-yayin/01-yayin-sureci.md) §3).

## 2. Kapsam ve kaynaklar

| Parça | Kayıt | Kaynak ve işleniş |
|---|---|---|
| Tecrîd Arapça metni | `tecrid-ar` (`metin_degismez`) | Diyanet 2019 ePUB'ı, hadis bloğu (archive.org `buhari_tecrid-i_sarih`, `Tecridi_Sarih_epub.zip`, 8 ePUB) |
| Ahmed Naim Türkçesi (1–574, 556 hariç; 573 birim) | `tecrid-naim` | Aynı ePUB, aynı hadisin tercüme paragrafları; 574 Naim'in başlayıp Miras'ın tamamladığı ortak metindir (`attrs.mutercim_ortak`) |
| Kâmil Miras Türkçesi (575–2189 ve 556; 1.616 birim) | `tecrid-miras` | Aynı ePUB, aynı hadisin tercüme paragrafları; 556'nın tercümesi Miras'ındır |
| Tecrîd Shamela tanığı | `tecrid-shamela` (yalnız tanık; birim yüklenmez) | Shamela `1145Htm.zip`; numaraları `risale-2009` olarak `hadith_number_map`'e yazılır |
| Öteki Tecrîd tanıkları ve görüntüler | — (OpenITI için ayrı kayıt: Açık soru, A19.2) | Shamela `1145Htm.zip` (Risâle 2009 numaraları; `risale-2009`), OpenITI `TajridSarih` (harekesiz), 1322 baskısının görüntüleri; 1975–1981 Diyanet takımı (metin kaynağı değil) |
| Kütüb-i Sitte Arapça metni (altı kitap) | `hadis-ahmedbaset` (`metin_degismez`; A19.2'de açılır), `hadis-fawaz-ar` | AhmedBaset/hadith-json `v1.2.0` metin kaynağı; fawazahmed0/hadith-api numara sistemleri ve atıf (metin kaynağı değil) |
| Kütüb-i Sitte bâb yapısı | `hadis-openiti` (A19.2'de açılır) | OpenITI Shamela sürümleri: kitap › bâb yapısı ve tanık (Kapı 3) |
| Kütüb-i Sitte Türkçesi (altı kitap) | `buhari-sofuoglu`, `muslim-davudoglu`, `ebu-davud-samil`, `tirmizi-parliyan`, `nesai-dizgi`, `ibn-mace-hatipoglu` ve yedek ya da tamamlayıcı kayıtlar (bölüm 4) | archive.org'daki hazır çeviriler; fawazahmed0 `tur-*` yalnız tamamlayıcı (`hadis-fawaz-tr`, `hadis-fawaz-tr-sunen`) |
| Sıhhat derecesi etiketleri | — | Yok; sonra (bölüm 8) |

Ölçümler (A19, 2 Kasım ve 14 Aralık 2026; yalnız sayım ve yapı): Diyanet 2019 ePUB'ında 2.189 hadis (1–2189), hepsinde Arapça; 1151–1155 ve 2091–2092 blokları iki kez geçer. Shamela dosyasında 2.253 numaralı hadis (numaralar 1…2.254); AhmedBaset altı kitapta 34.178 kayıt (boş Arapça kayıt 0); fawazahmed0 altı kitapta 34.532 kayıt (379'unun Arapça metni boş).

Tecrîd yükleme sonucu (A19.4–A19.6, 14 Aralık 2026; yalnız sayım): `tecrid-ar` 2.189, `tecrid-naim` 573, `tecrid-miras` 1.616 birim (hepsi `taslak`); her Arapça hadise tek Türkçe düşer, Arapçasız ve Türkçesiz hadis 0. Zayıf eşleme 12 (`naim` 4, `miras` 8). Çıkarıcı 2.182 hadiste Buhârî numarası okudu, 7'sinde yok (A19.1 ölçümü 2.188 saymıştı). Shamela'nın 2.253 kaydından 24'ü Diyanet'te karşılığı olmadığı için yüklenmedi; Diyanet'te `risale-2009` karşılığı olmayan hadis 7. `hadith_number_map` 6.699 satır (`tecrid-diyanet` 2.189, `buhari` 2.277, `risale-2009` 2.233), `hadith_location` 2.189 satır. Ayrıntı: [A19](../10-claude-code/asamalar/A19-hadis-hatlari.md) A19.4 ve A19.6.

Kütüb-i Sitte yükleme durumu (A19.7, 19 Aralık 2026; yerel veritabanı, yalnız sayım; hepsi `taslak`): Arapça `hadis-ahmedbaset` altı kitapta 34.178 birim. Türkçe `ht:` birimi: Buhârî 7.143 (`sofuoglu`), Tirmizî 3.955 (`parliyan`), İbn Mâce 4.341 (`hatipoglu`), Ebû Dâvûd 5.274 (`samil`), Müslim 7.399 (`davudoglu`), Nesâî 5.756 (`dizgi`). Dolgu birimi kitabın ana çeviri adıyla çapa alır; `source_id` sütunu gerçek kaynağı gösterir, gerçek kaynak (`attrs.kaynak`) ve mütercim (`attrs.mutercim`) `attrs`'ta da yazılıdır. Bu yüzden Buhârî'nin iki dolgu birimi (`ht:sofuoglu:buhari:204` ve `205`, Naim Tecrîd tercümesi) `source_id` olarak `tecrid-naim` altında sayılır (`tecrid-naim` satır sayısı 575, Tecrîd Naim birimi 573). "Çevirisi yok" listesi: Tirmizî 3604.02–3604.10 (9), Buhârî 3528 ve 6093, Müslim 60, Nesâî 12 hadis; bunların Arapçası yüklüdür (bölüm 4). Nesâî'nin `kesin` oranı Arapça toplamına göre %97,85'tir ve 112 çift `zayif` işaretlidir (bölüm 5.2). Kitap › bâb bağlaması (Kapı 3) ve Tecrîd → Buhârî eşlemesi ile atıf ayrıştırıcısı (A19.8) 19 Aralık 2026'da tamamlandı (bölüm 5.1, 6 ve 9). Yüklü birimlerin toplu durum onayı `GET` ve `POST /api/v1/hadis/sources/{source_id}` ucuyla yapılır; OCR metni, zayıf eşleşme ve uyarılı açık inceleme satırı olan birimler dışarıda kalır ([Backend API](../02-mimari/05-backend-api.md) §4.6, K-53 madde 8).

## 3. Naim ve Miras çevirileri (Doğrulanacak)

Diyanet takımının künye satırlarından okunan ön eşleme cilt 1–3 Ahmed Naim, cilt 4–12 Kâmil Miras, cilt 13 "Kılavuz"dur. Bu belgenin önceki sürümünde [Küre: Miras](https://kureansiklopedi.com/tr/detay/miras-kamil) maddesinden aktarılan "Miras III. cildin müsveddesini hazırladı" bilgisi A19 plan okumasında (13 Aralık 2026) yanlış aktarım çıktı ve kaldırıldı: III. cildi Naim hazırladı, Miras gözden geçirip yayımladı (aşağıdaki Hansu ve TDV İA anlatımı). Naim'in çevirisi 574 numaralı hadiste biter (A19 plan okuması; İ-14 künye ve önsözle doğrular). ePUB'ta çeviri ayrımı cilde göre değil hadis numarasına göre yapılır: `naim` 1–574, `miras` 575–2189 (K-53 madde 5).

Doğrulama listesi:
- [ ] Her cildin künye sayfasında mütercim adı ve baskı yılı. Diyanet ePUB'ının adındaki "2019" yılı dosyadan ve archive.org üst verisinden doğrulanamadı (ePUB tarihi Ocak 2022; öğe 4 Nisan 2022'de eklenmiş; basılı baskı yılı ve yeri okunamadı, `baski_bilgisi` boş).
- [ ] Önsöz ve sonsözlerde çevirinin kimden kime geçtiğine dair ifade.
- [ ] Kütüphane kayıtlarında cilt başına mütercim.
- [ ] Naim'in çevirisinin bittiği hadis numarası (ön bulgu: 574; İ-14 doğrular). Diyanet baskısının dipnotlarına göre 556'nın tercümesi Kâmil Miras'ındır, 574'ü Naim başlamış Miras tamamlamıştır (K-53 madde 5; `mutalaa.toml` `miras_ek` ve `ortak_mutercim`).
- [ ] Kütüb-i Sitte Türkçe kaynaklarının künyesi: mütercim, yayınevi, yıl (Buhârî DOCX ve Ebû Dâvûd'un mütercimi okunmadı; Nesâî kaynağında künye yok; bölüm 4). Dosyadan kesinleşmeyen mütercimler (Ebû Dâvûd, Müslim'in fawazahmed0 kısmı, Nesâî) `mutercim = "belirsiz"` yazılıdır; bu madde onları kapatır ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 6). Mütercim sonradan belirlenirse çapa yeniden numaralanmaz. Olası mütercim kanıtları (20 Aralık 2026; kesin değil): Ebû Dâvûd Şamil baskısı için Necati Yeniel ve Hüseyin Kayapınar (1987–2003; redaksiyon Mehmet Savaş ve İsmail Lütfi Çakan); Müslim'in fawazahmed0 kısmı büyük ölçüde Ahmed Davudoğlu çevirisi (Sönmez Neşriyat, 1973'ten); Nesâî için Abdullah Parlıyan (Konya Kitapçılık, 2005; kitapyurdu "derleyici" yazıyor); fawazahmed0'ın Tirmizî, Nesâî, Ebû Dâvûd ve İbn Mâce mütercimi kaynakta `Unknown`. Bu adlar veritabanına ve kaynak kayıtlarına yazılmadı, `belirsiz` kalır. Nesâî bâb numarasının basılı numaralamayla uyumu İ-14'te kalır.
- [ ] ~~Ciltlerde Arapça blokların görüntüden teyidi ve cilt başına sayfa sayısı.~~ Gerekmiyor (14 Aralık 2026): 1975–1981 takımı metin kaynağı değildir ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 5).
- [x] ~~Ciltlerdeki çeviri dışı açıklama, giriş ve fihrist bölümlerinin sınırları.~~ Çözüldü (14 Aralık 2026): ePUB'ta tercüme `{B…}` işaretli paragrafta biter; dipnot ve şerh alınmaz ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 5).
- [ ] Diyanet 2019 ePUB'ının künyesi (yayın yılı, ISBN, mütercim adları).

Kural: Her Türkçe birim `ceviri` alanı taşır: `naim` ya da `miras`. Çapalar buna göre `ht:naim:tecrid:{no}` ya da `ht:miras:tecrid:{no}` olur. Numara aralığı → çeviri eşlemesi `pipeline/mutalaa.toml` içinde `[hadis.tecrid]` bölümünde durur (`hadis_sayisi = 2189`, `naim_son = 574`, `miras_ek = [556]`, `ortak_mutercim = [574]`) ve ön eşlemeyle başlar. Çapalardaki `ceviri` değeri bu eşlemeden geldiği için editör doğrulaması (İ-14) ilk `internal` derlemeden önce tamamlanır.

**Kaynak bulguları (okuma 27 Ekim 2026, A19 tedarik ölçümü 2 Kasım 2026, A19 plan okuması 13 Aralık 2026).** Ayrıntı: [Kaynaklar](./01-kaynaklar.md) §3.4.
- **Naim ve Miras payı.** Hansu'ya göre ([Küre: et-Tecrîdü's-sarîh](https://kureansiklopedi.com/tr/detay/et-tecridus-sarih), 20.11.2024) Naim mukaddimeyle 477 hadisi iki cilt hâlinde yayımladı (İstanbul 1346/1928), III. cildi hazırladı ama yayımlanmadan 1934'te öldü; Kâmil Miras III. cildi gözden geçirip yayımladı. Aynı maddede Naim'in çevirdiği hadis sayısı 589, baskıda görünen 574 olarak geçiyor. [TDV İA Babanzâde maddesi](https://islamansiklopedisi.org.tr/babanzade-ahmed-naim) "ilk üç cilt"i Naim'e verir. Bu iki anlatım ön eşlemeyle (cilt 1–3 Naim) uyuşur; Naim'in payı 574 numaralı hadiste biter. 589 ile 574 arasındaki fark ve 477 ile ilişki açıktır; ciltlerin künye ve önsözleriyle sınanır (doğrulama listesinin ilk iki maddesi, İ-14).
- **Türkçe metin.** Seçilen kaynak Diyanet 2019 ePUB'ıdır (8 ePUB; archive.org `buhari_tecrid-i_sarih`, `Tecridi_Sarih_epub.zip`): sadeleştirilmemiş ama editoryal işlenmiş yeni dizgidir; Tecrîd sıra numarasını taşır ve hadis başına Buhârî numarası verir. Çözüldü (14 Aralık 2026): numara 1–2189 süreklidir, eksik yoktur; Buhârî göstergesi 2.188 hadistedir (1196'da yok; `data/reports/a19-tedarik-olcum.json`); çıkarıcı sonucu 2.182 hadiste var, 7'de yok (A19.4). Diyanet'in 13 ciltlik 1975–1981 takımının archive.org metin katmanında Arapça harf yoktur ve numara yakalama cilt 1–12'de %25–71'dir; metin kaynağı değildir. Naim'in bazı hadisleri birleştirdiği bilgisi doğrulanmadı (ön bulgu). Öteki 8 ciltlik kopya (`sahihi-buhari-muhtasari-tecridi-sarih-tercumesiveserhi-03`) kullanılmaz. İTÜ Dijital Koleksiyonlar kaydı (1926–1928, cilt 1–3, "Osmanlıca") yalnız üst veri gösterir ve seçilmedi.
- **Arapça tanık metinler.** Shamela dışa aktarımı (archive.org `0001Htm48_201901`, `1145Htm.zip`; windows-1256 kodlu tek `.htm`; hareke kod noktası 343.607; 2.253 numaralı hadis, numaralar 1…2.254) ve OpenITI `TajridSarih` sürümü (sabit commit `271ff65` ve `pre-clean` etiketi; harekesiz; `pre-clean`'de 91 kitap başlığı ve 88 zevâid notu) Risâle 2009 baskısına dayanır; her hadisten sonra Buhârî numarası verilir. Bâb düzeyi yoktur. Zevâid iki ayrı ektir: (a) Risâle editörünün el yazmasından eklediği birkaç hadis numaralı dizinin içindedir; (b) Dağıstânî'nin zevâid ekleri numarasızdır. Çözüldü (14 Aralık 2026): 105 sayısı doğrulanmadı; Shamela'da ölçülen zevâid madde satırı 88'dir. Diyanet'te karşılığı olmayan editör eklemeleri yüklenmez (K-53 madde 5). 1322 baskısının taraması (archive.org `AAlexandrina-103522`) yalnız görüntü kaynağıdır: hadisleri numarasızdır ve hazır OCR metni zayıftır (hareke harf başına 0,002).
- **Arapça metnin yazarı.** Tecrîd'in müellifi Zebîdî'dir ([TDV İA](https://islamansiklopedisi.org.tr/zebidi-ahmed-b-ahmed)).

## 4. Kütüb-i Sitte veri seti seçenekleri (Arapça ve Türkçe)

Kütüb-i Sitte için iki Arapça veri seti birlikte alınır: AhmedBaset'te boş Arapça kayıt yoktur ve kitap adları Arapçadır; fawazahmed0 numara sistemlerini ve harekesiz sürümü verir, ama 379 kaydın Arapça metni boştur. fawazahmed0'daki normalleştirilmiş benzersiz metinlerin %99,7–99,9'u AhmedBaset'te de bulunduğu için numara eşlemesi metinle yapılır. fawazahmed0 alanları: `hadithnumber` Sunnah.com numarası değildir; Buhârî ve dört Sünen'de Abdülbâkî ya da neşir numarası, Müslim'de Darussalam (2007) sıra numarasıdır. Sunnah.com "Reference" numarası `arabicnumber` alanındadır. İki JSON setinde bâb yoktur; bâb OpenITI sürümlerinden alınır (Kapı 3).

| Seçenek | Ne veriyor | Sorun | Hüküm |
|---|---|---|---|
| fawazahmed0/hadith-api | 20 Arapça ve 8 Türkçe koleksiyon ([editions.json](https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions.json)); altı kitapta 34.532 kayıt; `hadithnumber` ve `arabicnumber` numaraları; harekeli ve harekesiz sürüm | README metinlerin kaynağını belgelemiyor; 379 kaydın Arapça metni boş; Türkçe sürümlerde çevirmen "Unknown", metne şerh karışık, Nesâî'nin çoğu boş | Numara sistemleri ve atıf için `hadis-fawaz-ar` (metin kaynağı değil); `tur-*` sürümleri yalnız son yedek; İngilizce alınmaz |
| AhmedBaset/hadith-json | `v1.2.0` etiketi; `the_9_books` altında altı kitapta 34.178 hadis (boş Arapça kayıt 0), harekeli Arapça ve İngilizce, Arapça kitap adları; depo genelinde 50.884 hadis ve 17 kitap ([README](https://raw.githubusercontent.com/AhmedBaset/hadith-json/main/README.md)) | `idInBook` baskı numarası değil, sürümden sürüme değişebilen sayaçtır; `main` yalnız Tirmizî'de 2 kaydın Arapça metnini 5'er kod noktası değiştirir (ölçüm, 14 Aralık 2026); kayıtların çoğu NFC değil; Türkçe yok | Metin kaynağı `hadis-ahmedbaset` (`metin_degismez`; sürüm `v1.2.0`, K-53 madde 5); İngilizce sürüm alınmaz |
| Sunnah.com API | "You will need an API key"; "a portion of our data"; çevrimdışı döküm henüz yok ([Sunnah.com](https://sunnah.com/developers)) | API anahtarı ister; verinin yalnız bir bölümünü sunar | Seçilmedi |
| OpenITI Shamela sürümleri | Altı kitap, mARkdown, harekesiz, sayfa işaretli, baskı künyeli, kitap › bâb başlıkları | Harekesiz; hadis sayısı ve numaralama ölçülmedi | `hadis-openiti`: bâb yapısı ve tanık (A19.1'de indirilir ve ölçülür); iki veri setinin örtüşmesi bir kitapta düşük çıkarsa metin yedeği |
| Kendi sayısallaştırmamız | Basılı nüshalardan OCR | Harekeli Arapça OCR emek ister; baskı seçimi numaralandırma kararına bağlı | Son yol (S-15): hazır metinler baskı esasını belgeleyemezse |

**Kütüb-i Sitte Türkçesi (A19 tedarik taraması, 13 Aralık 2026).** Altı kitabın beşinde tam çevirinin hazır metin katmanı archive.org'da vardır. Buhârî ve Tirmizî için özgün DOCX vardır (OCR'sız, birincil); öteki `_djvu.txt` katmanları OCR kökenlidir ve Kapı 2 ölçütleri kitap başına onlara da uygulanır. Künyeler aşağıdaki gibidir; "okunmadı" denilenler İ-14'te doğrulanır.

| Kitap | Birincil (archive.org öğesi) | Biçim | Numara | Yedek |
|---|---|---|---|---|
| Buhârî | `SahihiBuhariAcklamala` · `Sahihi Buhari açıklamalı.docx` (mütercim tam okunmadı; "M. Sofuoğlu" notu) | DOCX 8.145.853 bayt | 1–7563, 98 kitap (Fethu'l-Bârî/Sunnah.com) | `MamBuhariSahihIBuhariHadisler` (Sofuoğlu, Ötüken 1987; numarasız) |
| Müslim | `sahih-muslim-turkce-tercumesi-cild-1-8` (Mehmed Sofuoğlu, İrfan 1982) | 8 `_djvu.txt`, yaklaşık 8,0 MB | Kitap içi sıra + Fuâd Abdülbâkî ("161 — (98)") | `sahihi-muslim-tercemesi-03` |
| Ebû Dâvûd | `hadis-kitaplar-turkce` · `SuneniEbuDavud…` (Şamil; mütercim okunmadı) | `_djvu.txt` 15.247.156 bayt | Muhyiddin Abdülhamid olası; ölçülecek | `EbuDavud_201812` |
| Tirmizî | `Sunen_i_Tirmizi` · `Süneni_Tirmizi.docx` (Abdullah Parlıyan, Konya 2004) | DOCX 1.558.232 bayt | 1–3956 | `hadis-kitaplar-turkce` · `Snen-Trmz-compressed` |
| Nesâî | `sunen-nesai` (künye yok) | `_djvu.txt` 2.634.870 bayt | 1–5662, 52 kitap; standarttan farklı | `Sunen-iNesai-Grundig`; standart numaralı tam aday yok |
| İbn Mâce | `SunenIIbnMace` (Haydar Hatipoğlu, Kahraman) | `_djvu.txt` 12.692.245 bayt | Fuâd Abdülbâkî olası; ölçülecek | fawazahmed0 `tur-ibnmajah` (künyesiz) |

Yukarıdaki tablo tedarik taramasının ön önerisidir; yüklemede kullanılan kayıtlar `pipeline/sources/` altındadır: `buhari-sofuoglu` (yedek `buhari-sofuoglu-ocr`), `muslim-davudoglu` (fawazahmed0 `tur-muslim`) ve `muslim-davudoglu-docx`, `ebu-davud-samil` (yedek `ebu-davud-samil-yedek`), `tirmizi-parliyan` (tamamlayıcı `hadis-fawaz-tr`), `nesai-dizgi` (ePUB dizgisi; tablodaki `sunen-nesai` taraması değil), `ibn-mace-hatipoglu` (ikinci tarama `ibn-mace-hatipoglu-ocr2`; tamamlayıcı `hadis-fawaz-tr-sunen`). Çeviri adları (çapadaki `ceviri`): `sofuoglu`, `davudoglu`, `samil`, `parliyan`, `dizgi`, `hatipoglu`. Nesâî'de Arapçaya bağlama numarayla değil kitap + kitap içi sırayla ve metin uzunluğu oranıyla yapılır; `kesin` eşleme oranı %98'in altında kalırsa durulur ve proje sahibine sorulur: oran %97,85 çıktı ve proje sahibi sapmayı kabul etti (bölüm 5.2). Çevirmeni ve baskısı belli, indirilebilir hazır metin bulunamayan hadiste yapay zekâ çevirisi seçenek değildir (K-25); o hadis "çevirisi yok" listesine yazılır.

**Karar (K-53 madde 6, 14–19 Aralık 2026).** Seçilen kaynakta çevirisi bulunmayan hadisler başka hazır kaynaklar araştırılarak tamamlanır; yapay zekâ ya da makine çevirisi kaynak olmaz (K-25). Müslim'de önce daha iyi bir hazır kaynak araştırılır ve varsa ondan ilerlenir. fawazahmed0 Türkçe metni, Arapçasıyla tam uyumlu olduğu doğrulanan hadislerde kalabilir. A19, altı kitabın hepsi Türkçesiyle tamamlanmadan bitmez. Kaynak araştırması 14 Aralık 2026'da bitti: daha iyi bir hazır Türkçe kaynak bulunamadı. Proje sahibinin aynı günkü kararı (K-53 madde 4 ve 6): OCR kökenli Kütüb-i Sitte Türkçesinde sözcük geçerlilik ve sınır ölçütleri yüklemeyi engellemez, birimler `taslak` yüklenir ve kusurlular editör inceleme satırı açar; Müslim'de boş, mütercimi belirsiz ya da sözcük kaybı olan kayıtlar Ahmed Davudoğlu çevirisinin OCR metninden alınır; Buhârî'de aynı mütercimin tekrar hadisteki tercümesi ve Tirmizî'de basılı 1294 ile 2392 için fawazahmed0 metni `zayif` eşlemeyle kullanılır. Hiçbir hazır kaynakta çevirisi bulunamayan hadisler gerekçeli "çevirisi yok" listesindedir ve proje sahibi bunları kabul etti (14–19 Aralık 2026): Tirmizî basılı 3604.02–3604.10 (9 hadis), Buhârî `h:buhari:3528` ve `h:buhari:6093`, Müslim 60 ve Nesâî 12 hadis. Arapçaları yüklenir; sonradan basılı bir çeviri bulunursa eklenir, çapa değişmez. Liste `hadith_tr_kararlar.json` içinde AhmedBaset `idInBook` anahtarıyla tutulur. Nesâî'nin `kesin` oranı Arapça toplamına göre %97,85'tir (çevirisizler paydadan çıkarılınca %98,05); proje sahibi sapmayı kabul edip kitabın yüklenmesini seçti (19 Aralık 2026). Mütercimi kaynak dosyadan kesinleşmeyen Türkçe (Ebû Dâvûd, Müslim'in fawazahmed0 kısmı, Nesâî) `mutercim = "belirsiz"` yazılır ve İ-14'te kapanır. Başka kaynaktan tamamlanan (dolgu) birim kitabın ana çeviri adı altında durur, gerçek `source_id` ve mütercimi `attrs`'ta taşır. Yukarıdaki tablodaki Müslim satırı bu kararla değişir.

**Önerilen yol.**
1. Tecrîd'in Arapçası ve Türkçesi Diyanet 2019 ePUB'ından birlikte çıkarılır. Shamela ile normalleştirilmiş karşılaştırma (A05 normalleştiricisi) Risâle numaralarını eşleme tablosuna yazar ve fark raporu üretir; metni değiştirmez. 1322 baskısının görüntüleri yalnız görüntü kaynağıdır (S-15).
2. Kütüb-i Sitte'nin Arapça metni AhmedBaset'ten alınır (eksiksiz, Arapça kitap adlarıyla). fawazahmed0 kayıtları normalleştirilmiş metinle eşleştirilir; eşleşenler için numara satırları `hadith_number_map`'e yazılır (sistem adlarının kesin listesi: Açık soru). Eşleşmeyen kayıtlar ve fawazahmed0'daki 379 boş kayıt rapora girer.
3. Kütüb-i Sitte'nin Türkçesi yukarıdaki tablodan kitap başına alınır ve her Türkçe kayıt Arapça hadise bağlanır (bölüm 5.2).
4. Bir kitapta iki Arapça veri setinin örtüşmesi düşük çıkarsa o kitap için baskı künyeli OpenITI Shamela sürümü devreye girer.
5. Hazır kaynakların hiçbiri baskı esasını belgeleyemezse numaralandırma kararında seçilen baskının nüshasından kendi sayısallaştırmamız yapılır (K-38; S-15).
6. Seçilen kaynak `source` kaydıyla izlenir; her birim ve bağlantı kaynak kimliğini taşıdığı için kalite sorunu çıkan bir veri seti yayından önce tek hamlede dışarıda bırakılabilir (K-27).
7. Metin değişmezliği ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 1): `metin_degismez` kaynakların (`tecrid-ar`, `hadis-ahmedbaset`) birim metni ham dosyanın kod çözümünden sonra sürümlü çıkarıcının ürettiği kod noktası dizisidir; NFC uygulanmaz, metin düzeltilmez. Korunan şey kod noktası dizisidir, dosya baytları değildir; bayt koruması ham dosyada ve `provenance` soy kaydındadır. Türkçe hadis kaynakları çıkarılmış metindir: ilk kayıtta NFC uygulanır ve düzeltilebilir ([K-38](../00-ozet/02-karar-defteri.md#k-38--kaynak-edinimi-dijital-öncelikli-kanıtla-yükseltme), madde 3; [Çapa şeması](../03-veri/01-capa-semasi.md#7-kanonik-metin-ve-content_hash) §7). **Sonda boşluk.** `tecrid-ar` kaynağında 76 birim (2.189'dan) sonda tek boşluk taşır (19 Aralık 2026 sayımı). K-53 madde 1 gereği bu boşluk korunur ve içerik özetine (`content_hash`) dahildir. Okuyucu, paket üretimi ve arama katmanı metni kırpmamalıdır: kırpma kod noktası dizisini, dolayısıyla özet ve ofset uyumunu bozar. **Türkçe çıkarıcı.** Kütüb-i Sitte Türkçe çıkarıcıları (`ingest/hadith_tr.py`, `CIKARICI_SURUMU = "1"`) NBSP'yi (U+00A0) boşluğa çevirir ve metnin başındaki ile sonundaki boşluğu `strip()` ile kırpar; bu davranış yüklü birimlerin `content_hash` değerlerini belirler. Metnin sonradan değişmesi (davranışı değiştirmek dahil) yeni çıkarıcı sürümü ve yeniden yükleme ister.

## 5. Numaralandırma kararı: `h:{koleksiyon}:{no}`

Çapalar hiçbir sürümde yeniden numaralanmaz (K-26). Notlar, yer imleri ve `xref` satırları hadis çapasına bağlanacağı için taban numaralama hiçbir hadis çapası üretilmeden önce seçilir (A19 Kapı 1). Kimlik ile baskı numarasının ayrımı karara bağlıdır (bölüm 5.1). Çözüldü (14 Aralık 2026): koleksiyon başına taban numaralama da seçildi ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 5).

Kaynak edinimi yolu (bölüm 4; K-38) bütün kitaplara uygulanır: baskı esası belgelenmemiş set temel metin olmaz ve numaralandırma baskı esasına göre seçilir.

**Koleksiyon kısa adları (K-53 madde 5).** `tecrid`, `buhari`, `muslim`, `ebu-davud`, `tirmizi`, `nesai`, `ibn-mace`. Liste [Çapa şeması](../03-veri/01-capa-semasi.md) dosyasında da tutulur. Aşağıdaki tablo değerlendirilen seçenekleri gösterir.

| Seçenek | Açıklama | Artı | Eksi |
|---|---|---|---|
| A. Kaynak baskı numarası | Her koleksiyonda adı belli bir baskının sürekli numarası (baskı seçimi Doğrulanacak); fawazahmed0 `hadithnumber` Buhârî ve dört Sünen'de bu türdendir (Abdülbâkî ya da neşir numarası) | Basılı atıflarla uyumlu; bir platforma bağlı değil | Dijital metnin bu baskıyla hizalı olması gerekir |
| B. Sunnah.com numarası | Platformun numaralandırması; fawazahmed0'da `arabicnumber` alanındadır ("Reference") | Çevrimiçi paralel bağlantı kolay | Platform bağımlılığı; numaralandırma değişebilir |
| C. Kendi sıra numaramız | 1'den başlayan iç numara | Tam denetim | Dışarıda anlamı yok; eşleme tablosu yine gerekir |
| D. Kitap-bâb-hadis bileşik numarası | ör. 2.12.3 | Okunur konum | Gramerdeki tek `{no}` alanına uymaz; gramer değişikliği ister |

**Karar (14 Aralık 2026).** `n`, Arapça taban metnin sırasıyla verilen proje numarasıdır. Tecrîd'de taban Diyanet 2019 ePUB'ının hadis sırasıdır (1–2189). Buhârî ve dört Sünen'de basılı neşir numarası, Müslim'de Darussalam tam sayısı esastır. Kesirli kayıtlar tabanın son numarasından sonra yeni numara alır; gramer değişmez. Diğer numara sistemleri eşleme tablosunda tutulur.

> **Uyarı.** Shamela ve OpenITI'deki Tecrîd Arapçası Risâle 2009 baskısına dayanır ve numaraları Diyanet numaralarından farklıdır. Ölçüm (14 Aralık 2026): Buhârî numarası köprüsünde 1.583 bire bir bileşenin yalnız 56'sında iki numara aynıdır. Bu yüzden Risâle numarası kimlik değildir; metin karşılaştırmasıyla `risale-2009` olarak eşleme tablosuna yazılır. 1322 baskısının görüntülerinde hadisler numarasızdır.

**Ölçüm (A19, 2 Kasım 2026).** fawazahmed0'daki normalleştirilmiş benzersiz metinlerin %99,7–99,9'u AhmedBaset'te de bulunur (AhmedBaset'te olup fawazahmed0'da bulunmayan benzersiz metin: Müslim 181, Tirmizî 144, Nesâî 99), ama aynı numarada aynı metin oranı düşüktür (fawazahmed0 `hadithnumber` ve AhmedBaset `idInBook` karşılaştırması: Buhârî 272/7.268, Müslim 0/7.269, Ebû Dâvûd 905/5.272, Tirmizî 744/3.889, Nesâî 156/5.672, İbn Mâce 0/4.336). İki numara sistemi farklıdır; eşleme metinle yapılır. `idInBook` baskı numarası değil, sürümden sürüme değişebilen bir sayaçtır. fawazahmed0'da kesirli alt numara sayısı Buhârî 26, Tirmizî 42, Nesâî 7, İbn Mâce 2'dir; alt numaralar (`2564a`) gramerde yoktur ([Çapa şeması](../03-veri/01-capa-semasi.md) ÇŞ-3). Çözüldü (14 Aralık 2026): kesirli kayıt tabanın sonundan yeni numara alır (K-53 madde 5).

### 5.1 Kalıcı kimlik ve baskı numaraları

[K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 2:
- `h:{koleksiyon}:{n}` ve `ht:{ceviri}:{koleksiyon}:{n}` hadisin kalıcı kimliğidir. Bir kez verilir; hiçbir baskı numarası değişince yeniden numaralanmaz. `n` ilk atamada taban numaralamaya eşit başlar, sonra baskıdan bağımsızdır.
- Tabanda numarası olmayan ya da kesirli kayıt var olan kimliği kaydırmaz. Kesirli kayıt tabanın son numarasından sonra yeni numara alır (K-53 madde 5). Numara eşlemesi kurulamayan kaydın kimliği Açık soru (ön öneri: aynı kural).
- Baskı numaraları yalnız `hadith_number_map`'te durur. Bir numara birden çok hadise (`birlesik`), bir hadis birden çok numaraya (Risâle 2009, Diyanet, Buhârî, Sunnah.com) bağlanabilir; bölünmüş hadis `parca` ve `ord` sırasıyla tutulur.
- Çapa kilidi: her hadis kaynağının kilit dosyası (`*.lock.json`, `--kilit-oner`) çapa → (sistem, numara, `content_hash`) listesini tutar. Yeniden alımda kilitteki çapa başka hadise gider ya da kaybolursa G-CAP kırmızıdır (çıkış 2); yeni kayıt yalnız yeni çapa alır.

Eşleme tablosu (editoryal adı `hadith_number_map`, kesin şema [Editoryal veritabanı](../03-veri/02-editoryal-veritabani.md) §11):

```sql
-- Türkçe adlarla özet; kesin şema Editoryal veritabanı dosyasında
CREATE TABLE hadis_numara_esleme (
  koleksiyon text NOT NULL,          -- 'buhari'
  sistem     text NOT NULL,          -- Tecrîd: 'tecrid-diyanet' (taban), 'buhari', 'risale-2009' (kesin); Kütüb-i Sitte: 'kaynak-baski' (Arapça taban numarası; Buhârî ve dört Sünen), 'darussalam' (Müslim), 'shamela' (Buhârî Türkçe baskı numarası) ve Türkçe baskı sistemleri 'parliyan', 'hatipoglu', 'samil', 'dizgi' (Çözüldü (19 Aralık 2026): yerel veritabanından okundu, `hadith_number_map` `system` değerleri; `sunnah-com` kullanılmadı)
  numara     text NOT NULL,          -- sistemdeki numara
  capa       text NOT NULL,          -- 'h:buhari:52'
  iliski     text NOT NULL,          -- 'tam', 'parca', 'birlesik'
  sira       int,                    -- bölünmüş ve birleşik kayıtta sıra (ord)
  PRIMARY KEY (koleksiyon, sistem, numara, capa)
);

CREATE TABLE hadis_konum (            -- akademik mod gezinmesi: kitap › bâb › hadis
  capa     text PRIMARY KEY,
  kitap_no int, kitap_ad text,
  bab_no   int, bab_ad   text,
  sira     int NOT NULL
);
```

Kitap › bâb › hadis gezinmesi hadis okuyucusunun akademik modunda kullanılır. Bâb verisi OpenITI'den gelir; bir kitapta kayıtların en az %98'i bir bâba bağlanırsa o kitapta bâb atıfı çözülür (K-53 madde 4, Kapı 3). Sonuç (19 Aralık 2026): Buhârî, Tirmizî, İbn Mâce ve Ebû Dâvûd eşiği geçti; Nesâî %97,88'de kaldı (5.768 kaydın 5.646'sı; eşik için 7 kayıt eksik). Çözüldü (20 Aralık 2026, [BÇ-94](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler)): bağlanamayan 122 kaydın çoğu kaynakta adsız bâb başlığıdır; sunnah.com türevi bir veri seti de aynı aralıklarda adsızdır ve en çok 2 kesin kayıt kurtarılabilir. Nesâî bâb atıfları kalıcı olarak kitap düzeyinde kalır (kaynak sınırı). OpenITI Nesâî dosyasındaki 39 boş bâb başlığı satırı `hadis_bab.py` tarafından ayrıca incelenmelidir (açık not). Taban numaralama kararı K-53 madde 5'tedir. Pakette ayrı bir `hadis_konum` tablosu yoktur (editoryal adı `hadith_location`, [Editoryal veritabanı](../03-veri/02-editoryal-veritabani.md) §11); kitap › bâb konumu paketteki `unit` tablosunun genel alanlarıyla taşınır: `parent_path` (içindekiler yolu), `label`, `ord` ve kitap ile bâb numarası ve adı için `attrs` ([İçerik paketleri](../03-veri/03-icerik-paketleri.md) §3.2; öneri).

### 5.2 Arapça ↔ Türkçe eşleme

[K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 3. Her Arapça hadis kendi Türkçesiyle eşlenir; bu, A19'un bitiş şartıdır.
- **Eşleme çapanın içindedir.** Türkçe birim eşlendiği Arapça hadisin numarasını taşır: `h:buhari:N` ile `ht:{ceviri}:buhari:N` aynı hadistir; Tecrîd'de de aynı kural geçerlidir. Türkçe baskının kendi numarası çapaya değil, yalnız `hadith_number_map`'e yazılır. Arapça ↔ Türkçe ilişki için yeni `xref_type` açılmaz.
- **Birleşik ve bölünmüş çift.** Birleşik Türkçe metin tek `ht:` birimidir ve kapsadığı ilk Arapça numarayı taşır; ötekiler `attrs.kapsar` ve `hadith_number_map` (`iliski = 'birlesik'`, `ord`) ile bağlanır. Tek Arapça hadise düşen birden çok Türkçe kayıt (bölünmüş) tek `ht:{ceviri}:{koleksiyon}:N` biriminde, baskıdaki sırayla birleşir; Türkçe baskı numaraları `hadith_number_map`'te `iliski = 'parca'` ve `ord` ile tutulur. Böylece her Arapça çapaya tek `ht:` birimi düşer.
- **Tecrîd.** Arapça ve Türkçe aynı ePUB bloğundan gelir; eşleme hesaplanmaz, numara ve yapı sinyali birlikte gelir (K-53 madde 5). `hadis-karsilik` yine çalışır ve Tecrîd'de geçti (2.189 Arapça, 2.189 Türkçe; Türkçesiz 0, Arapçasız 0, çift 0). Çıkarıcının sınırdan emin olmadığı 12 kayıt `attrs.eslesme = "zayif"` ile işaretlidir ve inceleme kuyruğunun başındadır (`kesin` oranı %99,45).
- **Sinyaller.** Her çift için en az iki bağımsız sinyal aranır: numara (aynı sistem ya da `hadith_number_map` köprüsü), yapı (kitap ve bâb içi sıra), Türkçe baskıdaki Arapça blokla bulanık karşılaştırma (`ar_norm`; OCR'lı blok saklanmaz), içerik (uzunluk oranı, özel adlar, sayılar, âyet atıfları). Aynı tercümenin başka bir sayısallaştırması (tanık; ör. fawazahmed0 Türkçe metni) numarayla birlikte ikinci sinyal sayılır (K-53 madde 3).
- **Durumlar.** `kesin`: iki ya da daha çok sinyal aynı Arapça hadisi gösterir. `zayif`: tek sinyal; çift kurulur, `attrs.eslesme = "zayif"` ile işaretlenir ve inceleme satırı açılır. `eslesmedi`: hiçbir sinyal yok.
- **Kabul (her kitap için ayrı).** Arapça birimlerin %100'ü bir Türkçe karşılığa bağlı; `eslesmedi` 0; `kesin` oranı en az %98. Tutmazsa o kitap yüklenmez ve sayılar çapa listesiyle proje sahibine sunulur. Kaynakta gerçekten çevirisi bulunmayan hadis gerekçeli listeye yazılır ve proje sahibinin kararı olmadan kabul edilmez. Onaylanan liste (K-53 madde 6): Tirmizî basılı 3604.02–3604.10 (9 hadis), Buhârî 3528 ve 6093, Müslim 60, Nesâî 12 hadis; bunların Arapçası yüklenir ve eksik sayılmaz. Tek onaylı sapma Nesâî'dedir: `kesin` oranı Arapça toplamına göre %97,85'tir (çevirisizler hariç %98,05) ve proje sahibi kitabın yüklenmesini kabul etti (19 Aralık 2026); kalan 112 `zayif` çift inceleme satırı açar. Nesâî'de aynı tercümeyi paylaşan 59 isnat varyantı ayrı `ht:` birimidir ve `attrs.varyant_paylasimli` taşır; her Arapça çapaya yine tek `ht:` birimi düşer.
- **Denetim.** `qa` denetimi `hadis-karsilik` iki yönü sayar (Arapçası olmayan Türkçe birim de hatadır). Sonuçlar `data/reports/a19-eslesme-<koleksiyon>.json` dosyasına yazılır. Kitap başına tabakalı 30 çiftlik örneklem listesi otomatik üretilir ve İ-11 hadis turuna girdi olur.

## 6. Tecrîd numaralarını Buhârî numaralarına eşleme

Amaç: Tecrîd hadisinden Buhârî'deki tam rivayete geçiş, Naim çevirisini Kütüb-i Sitte Arapçasına bağlama ve bağlantı panelinde "aynı hadis" gösterimi.

1. **Basılı gösterge.** Shamela metni her hadisten sonra Sahîh-i Buhârî numarasını verir. Çözüldü (14 Aralık 2026): biçim ölçüldü (tek 2.192, liste 15, aralık 16; 30 hadiste yok) ve numaraların tamamı fawazahmed0 Buhârî numaralarında bulunur. Tecrîd'in kaynağı olan Diyanet ePUB'ı da hadis başına Buhârî numarası verir (çıkarıcı sonucu: 2.182 hadiste var, 7'de yok); `{B…}` işareti başvuru olarak kullanılır ve `hadith_number_map`'te `buhari` sistemi olarak durur. Shamela göstergesiyle ePUB göstergesi, ikisinin de olduğu 2.105 `tam` bağın 1.988'inde aynı numarayı verir. Tecrîd ciltleri Buhârî'deki kitap ya da bâb bilgisini veriyorsa o da ayrıştırılır (Doğrulanacak).
2. **Metin hizalaması.** İki taraf (Tecrîd ve bölüm 4'te alınan Buhârî metni) iktibas tespitindeki normalizasyondan geçer: harekeler ve tatvil silinir; أ إ آ ٱ → ا, ى → ي, ة → ه ([İktibas tespiti](../05-capraz-referans/02-iktibas-tespiti.md)). Buhârî metninden 3–4 kelimelik n-gram ters indeksi oluşturulur; aday eşleşmeler Smith-Waterman hizalamasıyla genişletilir ve kapsama oranı kaydedilir.
3. **Sıra kısıtı.** Tecrîd'in Buhârî'nin kitap sırasını izlediği doğrulanırsa eşleme dinamik programlamayla sıralı tutulur; sıradan sapan eşleşmeler incelemeye düşer.
4. **Tekrarlar.** Buhârî bir hadisi birden fazla yerde verebilir. Birden fazla aday varsa Tecrîd başlığıyla aynı kitaptaki aday birincil, diğerleri ikincil bağlantı olur.
5. **İnsan onayı.** Her eşleme editör panelinde Arapça metinler yan yana gösterilerek onaylanır.

**Saklama.** Ara çözüm olarak `xref` satırı: `type = 'atif'`, `origin = 'hat'`, `status = 'aday'`, `evidence = {"iliski": "muhtasar-asli", "kapsama": 0.92, "yontem": "hizalama"}`; ek alanlar `guven`, `belirsiz`, `cakisma`. Bu ilişki için ayrı bir `xref.type` değeri (ör. `paralel`) eklenip eklenmeyeceği Açık soru ([Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md)); ön öneri eklenmemesidir (`evidence.iliski` yeter) ve A19 Kapı 3'te kesinleşir. `atif` insan onayı isteyen bir türdür: `aday` eşleme satırları yalnız `dev` ve `internal` derlemelerinde görünür, `public`'e yalnız onaylı satırlar girer (P-07).

**Güven ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 4).** `evidence.guven`: Shamela'daki Buhârî göstergesi, metin hizalaması ve Diyanet 2019 Buhârî numarası uyumluysa en az 0,95; ikisi uyumluysa 0,8; yalnız hizalama en çok 0,7. En iyi iki adayın puan farkı 0,05'ten küçükse ikisi de `belirsiz` işaretli aday kalır; göstergeyle hizalama çelişirse göstergeli aday yazılır, öteki `cakisma` ile. Bütün eşleme satırları `aday`dır.

**QA.** Elle eşlenmiş altın set kurulmaz; İ-13 ve [K-51](../00-ozet/02-karar-defteri.md#k-51--bağlantı-katmanı-ofsetli-tabloların-korunması-otomatik-türkçe--kök-onayı-değerlendirme-setleri-ve-yayın-kapısı) madde 10 kullanıcıdan etiket istemez. Başvuru hazır basılı veridir: Diyanet 2019 baskısının hadis başına Buhârî numarası. Ölçüm raporu hizalama sonucu, Shamela göstergesi ve Diyanet 2019 numarasının uyumunu verir.

## 7. OCR ihtiyacı (S-15'e ertelendi)

- **Tecrîd.** OCR gerekmez: Arapça ve Türkçe metin Diyanet 2019 ePUB'ındadır (K-53 madde 5). Tercüme katmanı A19 Kapı 2'de ePUB cildi başına denetlenir (K-53 madde 4): numara kapsamı en az %99 ve yinelenen numara 0; Türkçe sözcük geçerlilik oranı en az %97 (OCR'sız, dijital doğmuş metinde, yani ePUB'ta uygulanmaz; K-53 madde 4) ve bozuk karakter oranı en çok %0,1; tabakalı 30 hadislik örneklemde numara–metin sınırı hatası 0. Başka Tecrîd Türkçe kaynağı yoktur; eşik geçilemezse durulur. Osmanlıca harfli bir cilt kullanılırsa Elmalılı aktarım kılavuzu uygulanır ([Elmalılı hazırlığı](./03-elmalili-hazirligi.md)). OCR değerlendirmesi (altın metin, CER) A19'da yapılmaz, S-15'tedir.
- **Motor ve maliyet.** OCR yapılırsa (S-15) motor o aşamada seçilir; A09 ertelendi ve motor seçilmedi. Ücretli motor ya da görsel model kullanılırsa tam koşudan önce tahmini maliyet kullanıcıya gösterilir ([İçerik hattı](./02-icerik-hatti.md) §11). Yapay zekâ OCR'da yalnız görsel okuma yapar; hadis çevirmez.
- **Hadis birimlerine bölme.** Tecrîd ePUB'ında numara başlığı, Arapça hadis bloğu ve tercüme paragrafları yapıdan okunur; `h:tecrid:{no}`, `ht:naim:tecrid:{no}` ve `ht:miras:tecrid:{no}` birlikte üretilir (`ceviri` numara eşlemesinden gelir). 1151–1155 ve 2091–2092 blokları iki kez geçer; numara başına tek çift üretilir (ilk kopya alınır; yedi numaranın altısında kopyalar aynıdır, 1154'te farklıdır; çözüldü (20 Aralık 2026): fark ePUB kopyaları arasındaki fazladan bir boşluktur, çift kayıt değildir, veritabanındaki birim zaten boşluksuzdur ve yapılacak iş yoktur; A19.4). 1–574 içinde 556 `miras`'a gider. Sayfa eşlemesi (`page_map`, [Editoryal veritabanı](../03-veri/02-editoryal-veritabani.md#91-page_map-ayah_box-audio_timing) §9.1) ePUB'tan türetilemiyorsa S-15'e kalır (Doğrulanacak).
- **Kütüb-i Sitte.** Arapça metin hazır veri setlerinden gelir; OCR yalnız kendi sayısallaştırma yolu seçilirse gerekir (S-15). Türkçe katmanların çoğu OCR kökenli `_djvu.txt` dosyalarıdır: Kapı 2 ölçütleri kitap başına ölçülür ve raporlanır, içlerindeki bozuk Arapça bloklar ayıklanır ve saklanmaz. OCR kökenli katmanda sözcük geçerlilik ve sınır ölçütleri yüklemeyi engellemez: birimler `taslak` yüklenir, kusurlular inceleme satırı açar ve editör onayı olmadan `public`'e girmez (K-53 madde 4). Numara kapsamı, bozuk karakter ve eşleme ölçütleri aynen geçerlidir.
- **Editör turları.** Türkçe hadis metni (Naim, Miras ve Kütüb-i Sitte Türkçesi) `review` kuyruğuna düşer (`hedef_tablo = 'unit'`, `alan = 'metin'`); düzeltme turları ve onay editör emeğidir (İ-11 hadis turları; Elmalılı meal turları ayrıdır ve bu hattı bekletmez, K-49). Onaylanana kadar birimler `metin_durumu = 'taslak'` kalır. `metin_degismez` Arapça birim için metin taşıyan inceleme satırı açılmaz; durum onayı serbesttir (K-53 madde 1).

A19 komutları. Tecrîd komutları çalışır (14 Aralık 2026; [İçerik hattı](./02-icerik-hatti.md) tablosunda); Kütüb-i Sitte Arapçası `ingest hadis --source hadis-ahmedbaset` ile alınır (önce `hadis-fawaz-ar` ve `hadis-openiti`; 19 Aralık 2026: yüklendi); Türkçe kitap çıkarıcıları `pipeline/src/mutalaa_pipeline/ingest/hadith_tr*.py` modüllerindedir. `enrich` komutları sonraki adımlardadır. OCR komutları S-15'te tanımlanır.

```bash
uv run --directory pipeline mutalaa ingest hadis --source tecrid-shamela     # tanık; önce
uv run --directory pipeline mutalaa ingest hadis --source tecrid-ar
uv run --directory pipeline mutalaa ingest hadis --source tecrid-naim
uv run --directory pipeline mutalaa ingest hadis --source tecrid-miras
uv run --directory pipeline mutalaa normalize --source tecrid-ar            # her kaynak için; sonra anchor --source (çapa kilidi: --kilit-olustur)
uv run --directory pipeline mutalaa qa run --source tecrid-ar
uv run --directory pipeline mutalaa qa run --source tecrid-naim
uv run --directory pipeline mutalaa qa run --source tecrid-miras
uv run --directory pipeline mutalaa export pg --source tecrid-ar             # tecrid-naim, tecrid-miras
uv run --directory pipeline mutalaa qa run --source <kaynak> --gate hadis-karsilik   # Tecrîd ve altı kitabın her biri için ayrı
uv run --directory pipeline mutalaa enrich hadith-map  --from tecrid --to buhari --dry-run
uv run --directory pipeline mutalaa enrich hadith-refs --target elmalili-tefsir --dry-run   # koşu A37'de
```

## 8. Sıhhat derecesi etiketleri (sonra)

- v1'de derece etiketi gösterilmez.
- Etiket eklendiğinde her derece adı belli bir kaynağa dayanır: âlim ya da eser, baskı ve sayfa. Farklı görüşler yan yana gösterilir. Uygulama kendi derecesini üretmez; yapay zekâ derece atamaz. Bu kural fetva vermeme ve tarafsızlık ilkelerinden gelir (K-25).
- Derecelendirme sonraya bırakılır. Sünen koleksiyonlarının v1'de nasıl gösterileceği Açık soru: (a) "Derece bilgisi bu sürümde yok" notuyla göstermek, (b) önce yalnız Tecrîd, Buhârî ve Müslim'i açmak, (c) derece politikası belirlenene kadar Sünen koleksiyonlarını açmamak.

## 9. Risale ve tefsirde hadis atıflarının tespiti

İki tür atıf vardır: açık kaynak gösterimi ("Buhârî, Îmân 12") ve Arapça hadis metninin alıntılanması.

**Açık atıf ayrıştırıcısı.** Aşağıdaki sürüm Unicode ve Türkçe harf katlamasıyla çalışır ve konum ofsetlerini korur.

```python
import regex as re

def katla(s: str) -> str:
    """Türkçe küçük harf ve düzeltme işaretsiz biçim; NFC metinde uzunluğu korur."""
    s = s.replace("I", "ı").replace("İ", "i").lower()
    return s.translate(str.maketrans("âîû", "aiu"))

KOLEKSIYON = {
    "buhari": ["buhari"], "muslim": ["müslim"], "ebu-davud": ["ebu davud"],
    "tirmizi": ["tirmizi"], "nesai": ["nesai"], "ibn-mace": ["ibn mace", "ibni mace"],
}
ALIAS = {a: k for k, v in KOLEKSIYON.items() for a in v}
KOL = "|".join(sorted(map(re.escape, ALIAS), key=len, reverse=True))
ATIF = re.compile(rf"\b(?P<kol>{KOL})\s*,\s*(?P<kitap>\p{{L}}[\p{{L}}'’ -]{{1,40}}?)\s*,?\s*(?P<no>\d+)\b")

def adaylar(metin: str):
    for m in ATIF.finditer(katla(metin)):
        yield {
            "koleksiyon": ALIAS[m["kol"]],
            "kitap": m["kitap"].strip(),     # kitap adı eşleme tablosuyla çözülür
            "no": int(m["no"]),
            "yorumlar": ["bab", "hadis"],    # numaranın anlamı koleksiyona göre değişir
            "span": (m.start(), m.end()),    # özgün metinde aynı ofset
        }
```

- **Kitap adı.** Her koleksiyon için kitap adı eşleme tablosu tutulur (ör. "îmân", "iman", "kitâbü'l-îmân" → aynı kitap).
- **Numaranın anlamı.** Numaranın bâb mı hadis mi olduğu koleksiyona ve atıf geleneğine göre değişir (Doğrulanacak; A19 Kapı 3). Ön yorum: Buhârî ve dört Sünen'de kitap + bâb, Müslim'de kitap + kitap içi hadis no, Tefsîr bölümlerinde sûre no; yorum tablosu kaynağıyla veri dosyasında durur. Çözümleme `hadis_konum` tablosuyla yapılır; bâb verisi eşiği geçemeyen kitapta atıf kitap düzeyinde `unresolved = true` aday kalır; belirsiz kalanı insan seçer.
- **Arapça alıntılar.** İktibas tespitindeki n-gram ve hizalama yöntemi, indeks olarak hadis metinleriyle çalıştırılır.
- **Bağlantı türleri.** Açık atıf `atif`, metin alıntısı `iktibas`, metni verilmeyen anıştırma `ima` (yalnız küratörlü) olarak `xref` tablosuna girer. Bu türler insan onayı isteyen türlerdir: `aday` satırlar `dev` ve `internal` derlemelerinde görünür, `public`'e yalnız onaylı satırlar girer (P-07).
- **Kapsam.** Ayrıştırıcıyı A19 kurar ve sentetik örneklerle sınar; Elmalılı tefsiri üzerindeki koşu A37'de, Risale metni ([Risale hazırlığı](./05-risale-hazirligi.md)) üzerindeki koşu A20 sonrasında yapılır. Dipnotlardaki kaynak göstermeleri rol alanında ayrı tutulur (A20.2); yayıncı notları müellif metni sayılmaz.

## 10. Açık sorular

1. ~~Koleksiyon başına taban numaralama ve kesirli kayıt kuralı.~~ Çözüldü (14 Aralık 2026): [K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 5. Açık kalan: numara eşlemesi kurulamayan kaydın kimliği ve Kütüb-i Sitte için `hadith_number_map` sistem adları (Tecrîd'inkiler `tecrid-diyanet`, `buhari`, `risale-2009` olarak kesinleşti).
2. Naim'in son hadis numarası (ön bulgu 574; 556 Miras'ın, 574 ortak metin; baskı yılı "2019" dosyadan doğrulanamadı; İ-14); Kütüb-i Sitte Türkçe kaynaklarının künyeleri ve "belirsiz" yazılı mütercimler (Ebû Dâvûd, Müslim'in fawazahmed0 kısmı, Nesâî; İ-14). Kaynak kayıtları ve çeviri adları belli oldu (bölüm 4).
3. Tecrîd ↔ Buhârî ilişkisi için ayrı `xref.type` değeri (ön öneri: eklenmez; A19 Kapı 3).
4. Sünen koleksiyonlarının derecesiz gösterimi.
5. ~~Shamela metnindeki Buhârî numaralarının biçimi ve zevâid sayısı.~~ Çözüldü (14 Aralık 2026; A19.1 ölçümü, bölüm 3 ve 6). İki kez geçen blokların aynılığı ölçüldü (14 Aralık 2026): yedi numaranın altısında aynı, 1154'te farklı (ilk kopya alındı, A19.4). Çözüldü (20 Aralık 2026): 1154'teki fark kopyalar arasındaki fazladan bir boşluktur; veritabanındaki birim boşluksuzdur, yapılacak iş yok.

## İlgili dosyalar
- [Kaynaklar](./01-kaynaklar.md) · [İçerik hattı](./02-icerik-hatti.md) · [Elmalılı hazırlığı](./03-elmalili-hazirligi.md) · [Risale hazırlığı](./05-risale-hazirligi.md)
- [Çapa şeması](../03-veri/01-capa-semasi.md) · [Editoryal veritabanı](../03-veri/02-editoryal-veritabani.md) · [İçerik paketleri](../03-veri/03-icerik-paketleri.md)
- [Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md) · [İktibas tespiti](../05-capraz-referans/02-iktibas-tespiti.md)
- [Fazlar](../08-yol-haritasi/01-fazlar.md) · [Sonra yapılacaklar](../08-yol-haritasi/02-sonra-yapilacaklar.md)
