# A26 · Mushaf A (Medine düzeni)

> **Sürüm:** 2.1 · **Tarih:** 1 Ocak 2027 · **Durum:** Taslak · **Bağlı kararlar:** [K-59](../../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-58](../../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-47](../../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-26](../../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-07](../../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek)
> **Faz:** 2 · Mobil v1 (iç test) · **Önkoşul:** [A24](./A24-okuyucu-mushaf-c.md) · **İnsan adımı:** İ-37 (A26.2 ve sonrasını bekletir), İ-38 (`tamam` durumunu ve Android `public` görünürlüğünü bekletir)
> **Ajanlar:** `belge-bekcisi` · `hat-gelistirici` · `sunucu-gelistirici` · `mobil-gelistirici` · `test-yazari` · `arayuz-denetcisi` · `inceleyici` · **Beceriler:** `mobil-ekran` · `metin-butunlugu` · `icerik-hatti` · `paket-yayini` · `ef-goc` · `capa-gramer` · **Tahmini oturum:** 5
> **Başlat:** `/asama A26`

## Amaç
Mod A, basılı Medine mushafının (1405 baskısı) 604 sayfasını aynı satır bölünmesiyle gösterir. Metin Tanzil'den gelir, yazı tipi DigitalKhatt Old Madina'dır, satır düzeni `core` paketindedir. Harf biçimleri ve kelime aralıkları baskıyla birebir değildir. Ayrı paket indirilmez.

## Okunacak belgeler
- [Karar defteri](../../00-ozet/02-karar-defteri.md): K-59, K-58 (madde 2, 4, 12), K-57 (madde 1, 9, 13), K-54 (madde 3, 7), K-42 (madde 9)
- [Mobil mimari](../../06-mobil/01-mobil-mimari.md): §7, §7.1, §9, §10, §13
- [İçerik paketleri](../../03-veri/03-icerik-paketleri.md): §1, §3.2, §7, §8
- [Editoryal veritabanı](../../03-veri/02-editoryal-veritabani.md): §9.1 (`page_map`)
- [Kaynaklar](../../04-icerik/01-kaynaklar.md): §2, §3.1
- [Okuma deneyimi](../../01-urun/02-okuma-deneyimi.md): §3
- [A11](./A11-kuran-yapisi-ve-sayfa-eslemesi.md) (`medine-604-duzen` kaydı) ve [A24](./A24-okuyucu-mushaf-c.md) (Android 15 çizimi)

## Ölçülen gerçekler
Ölçümler 30 Aralık 2026 tarihlidir; `core` 2026.12.3 (şema 2) ile yapıldı.

- 604 sayfa: 602'si 15 satırlı, 1. ve 2. sayfa sekiz satırlı. 8.820 âyet satırı, 114 sure başlığı, 112 besmele; toplam 9.046 satır.
- 77.429 kelimenin tamamı `quran_word`'dedir; satırlar boyunca kelime sırasında kopukluk yoktur.
- 6.236 âyet sonu işareti: 5.670'i son kelimesiyle aynı satırda, 566'sı sonraki satırın başındadır.
- En az 20 sure başlığı sayfanın son satırındadır; besmelesi sonraki sayfadadır.
- 4.359 durak ve 15 secde işareti yalnız `unit.text`'tedir, `quran_word`'de yoktur. Ölçüm ve çizim bu yüzden `unit.text` parçalarıyla yapılır.
- Bizim metinde CGJ (U+034F) yoktur; yazı tipi yazarının kendi metninde 29.883 tanedir.
- **Metin kapısı ölçümü:** 77.429 kelimenin 70.009'u yazarın metniyle aynı çizilir. Kalanın başlıca nedeni tenvin kodlamasıdır.
- **Bozuk çizilen kelimeler:** Tanzil metni olduğu gibi verilince 350 kelime bozuk çizilir. 339'unda küçük mim (U+06E2, U+06ED) tenvinin üstüne biner. 6'sında başka işaretler çakışır. 2'sindeki işaret (U+06EA, U+06EB) yazı tipinde yoktur. Sekteli 3'ünde sükûn işaretin üstüne çıkar.
- Yazı tipinin sürüm kaydında `wght=400` için 637 çizgi ayrışması bulgusu vardır. Bu sayı benzersiz kelime ya da glif sayısı değildir.
- Bilinen yazım farkı ikidir: `q:80:25:1` (düzen verisinde hemze yok: Tanzil `0623`, düzen `0627` ile başlar) ve `q:11:13:3`: Tanzil `0671 0641 0652 062A 064E 0631 064E 0649 0670 0647 064F`, düzen verisi `0627 0641 0652 062A 064E 0631 064E 0627 0647 064F` ve durak işareti.
- `core.db` 28.717.056 bayttır.

## Kapsam
**Yapılır**
- Yazı tipi, lisans ve baskı taraması tedariki; satır düzeninin iki bağımsız kaynakla ve taramayla doğrulanması.
- `core` içinde `page_line` ve `page_layout`; editoryal `page_map`'e iki sütun; `mushaf-a-cuz-NN` paket türünün kaldırılması.
- Mod A çizimi, isabet testi, jestler, yakınlaştırma, erişilebilirlik katmanı, "Mushaf çizimi" ayarı ve platforma göre bayrak.
- Ölçüm ekranı ve ölçüm betiği.

**Yapılmaz**
- QPC yazı tipleri (V1, V2, V4, `QPC1BSML.ttf`, `Surahs.ttf`): dağıtım izni belirsizdir. Depoya, EAS arşivine ve `expo export` çıktısına girmez.
- Tecvid renkleri: v1'de yoktur, `tecvidRenkleri` kapalı kalır.
- Mod B ([A40](./A40-mushaf-b.md)); Mod C'nin görünümünü değiştirmek.
- Saklanan Kur'an metnini değiştirmek ya da metne CGJ yazmak (K-26).
- Düzen verisindeki `word`, `text` ve `qpcV1` alanlarını içeri almak.
- Baskıyla birebir harf biçimi ya da kelime aralığı iddiası.

## Tedarik
Dosyalar 30 Aralık 2026'da indirildi; satır düzeni 8 Kasım 2026'dan beri eldedir. Her klasörde `SHA256SUMS` bulunur.

| Gerekli yapı | Seçilen kaynak | Yer | Kanıt | Yedek aday |
|---|---|---|---|---|
| Yazı tipi | `digitalkhatt-old-madina-font`: [`DigitalKhattOldMadina-VF.ttf`](https://github.com/DigitalKhatt/typesetting/releases/download/fonts-v0.1.0/DigitalKhattOldMadina-VF.ttf), sürüm `fonts-v0.1.0`; kaynak depo `DigitalKhatt/oldmadinafont` commit `04d33f799965b50c10d5518a9c6bcddf508bea98` | `data/gelen/digitalkhatt-old-madina-font/2026-12-30/` | 903.040 bayt, SHA-256 `3d9e680655a5412816abb4f75fc3df9bd8f42ab69c0af686a3478f2aa526ba37` | Aynı düzenle Amiri Quran; yalnız proje sahibinin kararıyla |
| Satır düzeni (1405 baskısı, QPC V1 düzeni) | `medine-604-duzen`: `zonetecde/mushaf-layout` commit `421e9eaa991897ecd50d7abb79160651a45976d3`, `mushaf/QPC1/` | `data/gelen/medine-604-duzen/2026-11-08/` | 604 sayfa, 9.046 satır | QUL 1405 düzeni |
| İkinci bağımsız düzen (yalnız karşılaştırma; uygulamaya girmez) | `DigitalKhatt/digitalkhatt-js` commit `37d0f140511ba87a4a8a05995c5b9d8abd582f3d`, `apps/site-angular/src/app/services/oldmadina/` (`corpus.json`, `v1.json`; MIT) | `data/gelen/digitalkhatt-old-madina-metin/2026-12-30/` | `corpus.json` 1.661.670 bayt, `910b85976ddbc21a2b755bd571c8059ce42220f63e90b2ce0703ea7fd2141e2f`; `v1.json` 127.422 bayt, `f522d60d0604b3b7b548fc2ed427dde97fdbb5a11b99eca1309eb59ba456b55d` | — |
| Baskı taraması (yalnız yerel kıyas; uygulamaya girmez) | Internet Archive [`mushaf_madinah_tercetak`](https://archive.org/details/mushaf_madinah_tercetak), 01 (627 görüntü) | `data/gelen/medine-1405-tarama/2026-12-30/` | `medine-1405-1984_jp2.zip`, 212.698.127 bayt, SHA-256 `f950d1ba3e4ab11ca77f2ec5bb997c044fa4a0dd60fcaf8ffc8794fe7c18f72d` | archive.org `20200604_20200604_0932` |

**İki düzenin karşılaştırması:** 9.046 satırın türü tamamen aynıdır. Bölünme 4 satırda (iki sınırda) farklıdır: 177. sayfa satır 11/12 (`q:8:6`) ve 443. sayfa satır 12/13 (`q:36:52`). **Çözüldü (30 Aralık 2026, baskı taraması):** iki yerde de ikinci düzen baskıyla aynıdır. `q:8:6:10` 177. sayfanın 12., `q:36:52:11` 443. sayfanın 13. satırının başındadır. İndirilen dosya değişmez; hat okurken düzeltir (`duzen.py`, `SATIR_DUZELTMESI`).

### Yazı tipi lisans incelemesi (K-42 madde 9)

| Dosya | Lisans | Sonuç |
|---|---|---|
| `DigitalKhattOldMadina-VF.ttf` | SIL OFL 1.1; `Copyright © 2023-2026 DigitalKhatt contributors`. [Lisans metni](https://raw.githubusercontent.com/DigitalKhatt/oldmadinafont/04d33f799965b50c10d5518a9c6bcddf508bea98/LICENSE) 4.352 bayt, SHA-256 `58e6ca87b7fb4cc354370ad91e0e8bc473172f9435bf1b910efe3de21811a5aa`. Ayrılmış yazı tipi adı (Reserved Font Name) yok. Dosyanın `name` tablosu aynı telifi ve OFL 1.1'i yazar | **Uygun** |
| QPC V1 sayfa yazı tipleri (V2 ve V4 de) | Dağıtım izni bulunamadı | **Belirsiz**, kullanılmaz |
| `QPC1BSML.ttf` (besmele) | Dağıtım izni bulunamadı | **Belirsiz**, kullanılmaz |
| `Surahs.ttf` (sure başlığı) | Dağıtım izni bulunamadı | **Belirsiz**, kullanılmaz |

- Lisans metni yukarıdaki commit'ten alınır. Kaynak deponun `main` ucundaki metin başka bir telif satırı taşır; bizim dosyanın lisansı o değildir.
- Dosya değiştirilmez ve varsayılan örneği (`wght=400`) kullanılır. K-54'teki "statik TTF" kuralına istisnadır.
- Lisans metni elle yazılmaz; bayt bayt hem kaynak kaydında hem uygulamadaki lisanslarda durur. Test iki özeti ve telif satırını denetler.
- Yazı tipi uygulamayla gelir ve çalışma anında yüklenir. Yeni yerel derleme gerekmez.

Kendimiz yapacağımız işler: satır düzeninin `page_map`'e yüklenmesi, `centered` ve `width_milli` üretimi, `core` tabloları, çizim eşlemesi, geometri, isabet testi, jestler, ölçüm ekranı ve betiği.

## Tasarım

### Çizim metni
Saklanan metin, kopyalama, arama, çapa, ofset ve ekran okuyucu metni her zaman Tanzil'dir. Aşağıdaki kurallar yalnız ekrandaki çizimi etkiler.

1. **Durak ve sekte işaretleri** (U+06D6–U+06DC) kelimeye boşluksuz bitişik çizilir. Boşlukla çizilince işaret son harfin üstüne biner. **Secde işareti** (U+06E9) normal boşlukla ayrı kalır. Yazı tipinde U+00A0 yoktur, bu yüzden Mod A'da kullanılmaz.
2. **Kapalı çizim listesi.** 350 kelime, yazı tipi yazarının yazımıyla çizilir:
   - 339 kelimede küçük mimden önceki tenvin tek hareke olur (U+064B → U+064E, U+064C → U+064F, U+064D → U+0650);
   - 11 kelimede yazarın kod noktaları kullanılır: `q:2:72:4`, `q:2:125:11`, `q:11:41:6`, `q:11:65:11`, `q:12:11:6`, `q:17:7:12`, `q:36:58:4`, `q:43:58:2`; sekteli üç kelime `q:69:28:4`, `q:75:27:2`, `q:83:14:2`. CGJ yalnız bu listede geçer.
3. **Karşılığı:** Bu kelimelerde ekrandaki işaret Tanzil'dekinden farklıdır (ör. iki hareke yerine tek hareke).
4. Liste testle sabitlenir. Listeye kelime eklemek yeni karar ister.
5. **Bilinen farklar:**
   - Cezim baskıdaki gibi ح başı biçimindedir (`q:2:20:8`, tarama ile karşılaştırıldı); Mod C halka çizer. Yuvarlak cezim istenirse Akan metin kullanılır (31 Aralık 2026 kararı).
   - Basılı mushaf açık ve üst üste tenvini ayırır. Tanzil'de tek kodlama vardır; Mod A da Mod C gibi tek biçim çizer.
   - Baskıda hizb çeyreği işareti (۞) satırın içindedir; `core` metninde yoktur, bu yüzden Mod A çizmez.
   - `q:38:24:32` kelimesinin secde işareti baskıda sonraki satırın (454. sayfa, 12. satır) başındadır. Mod A onu kelimesiyle birlikte 11. satırda çizer; böyle tek yer vardır.

### Veri sözleşmesi
Asıl kaynak editoryal `page_map`'tir; `start_mark_ayah`, `width_milli` ve `centered` orada durur. `core` tabloları ondan üretilir, elle değiştirilmez.

**`page_line`** (kurallar `CHECK` ile yazılır)

| Sütun | Kural |
|---|---|
| `page`, `line` | Anahtar; sayfa 1–604, satır 1–15, boşluksuz |
| `kind` | `ayet`, `sure_adi`, `besmele` |
| `sure` | Yalnız başlık ve besmelede dolu |
| `first_word`, `last_word` | İkisi de dahildir; yalnız `ayet` satırında dolu |
| `start_mark_ayah` | Satır başındaki işaretin âyeti (ör. `q:2:30`); yoksa boş |
| `centered` | 0 ya da 1 |
| `width_milli` | Satırın doğal genişliği, em'in binde biri |

`width_milli` satırda çizilen her şeyi kapsar: çizim metniyle kelimeler, durak ve secde işaretleri, normal boşluklar ve bütün âyet sonu işaretleri (satır başındaki dahil). Dağıtılan ek boşluk girmez.

**`page_layout`** tek satırdır (`CHECK (id = 1)`). Düzen kimliğini, kaynağını ve commit'ini; yazı tipinin tam özetini; `wght`, HarfBuzz sürümü, yön, script, dil, OpenType özellikleri ve kelime ayırıcısını taşır. "Normalizasyon yok, saklanan metne CGJ eklenmez" kaydı da buradadır. Satırın var olduğunu Yayınlayıcı ayrıca denetler.

Elle verilen `centered` kararları gerekçesiyle depodaki bir dosyada tutulur; hat her çalışmada uygular.

### Âyet sonu işareti
1. Kelimenin, âyetinin son kelimesi olup olmadığı `quran_word`'den bulunur.
2. O âyet sonraki satırın `start_mark_ayah` değeriyse işaret orada, ilk kelimeden önce çizilir.
3. Değilse işaret son kelimenin hemen ardından çizilir.
4. İşaret iki durumda da kendi âyetinin numarasını ve çapasını taşır.

### Eski ve yeni `core`

| `core` durumu | Yayınlayıcı (yeni üretim) | Uygulama |
|---|---|---|
| İki tablo da yok | Reddeder | Paket geçerli; Mod A kapalı |
| İki tablo da tam ve doğru | Yayımlar | Mod A açılabilir |
| Biri eksik; `page_layout` tek satır değil; düzen kimliği ya da yazı tipi özeti yanlış; satır sayısı tutmuyor | Reddeder | Mod A kapalı, Mod C çalışır |

Tablosuz `core` yalnız daha önce yayımlanmış paket doğrulanırken, terfide ve geri almada kabul edilir.

Uygulama tablosuz `core`'da sessizce Akan metni çizer. Bozuk tabloda da Akan metin çizilir ve `satir_duzeni` hatası raporlanır. İki durumda da okurun kayıtlı seçimi değişmez; tablolar gelince Medine düzeni geri döner. Karar tek yerdedir: `mushaf-a/drawing.ts` (bayrak, tablolar, ayar).

### Geometri
- **Temel yazı boyutu** bütün sayfalarda ortaktır: sütun genişliği **17,2 em**'dir.
- Sığmayan satırda önce öğeler arasındaki boşluk 0,2 em'den **0,15 em**'e daralır, sonra yalnız o satırın yazısı küçülür. Harfler yatay ölçeklenmez.
- Dar satırda öbekler arasına eşit boşluk eklenir ve satır sütunu doldurur: `(sütun − doğal genişlik) / (k − 1)`; `k` öbek sayısıdır. Âyet sonu işareti önündeki kelimeyle tek öbektir; satır başındaki işaret kendi başına öbektir. `centered` satıra boşluk eklenmez.
- Kapı sınırları ölçülen uçların hemen üstündedir: küçülme en çok **%16** (ölçülen %15,6; 163 satır %5'i, 34 satır %10'u aşar), eklenen boşluk en çok **2,4 em** (ölçülen 2,32; 1.201 satır 0,6 em'i aşar). Aşan satır olursa kapı geçmez.
- Kural `rowLayout` (`packages/reader-core/src/mushaf-a/row-layout.ts`) ve hattaki `yerlestir` işlevidir; ortak vektörü `shared/test-vectors/mushaf-a/yerlesim.jsonl` dosyasıdır.
- Sayfanın üstünde 0,2 em, altında 0,33 em pay vardır: ilk ve son satırın işaretleri kutusundan en çok 0,192 ve 0,323 em taşar (604 sayfanın ölçümü), pay olmadan bölme onları kırpar. Satır yüksekliği bu paylar düşüldükten sonra kalan kullanılabilir yüksekliğin 1/15'idir; harekelerin sığacağı alt sınırın altına inmez, o zaman sayfa dikey kayar. Sekiz satırlı iki sayfa aynı satır yüksekliğini kullanır ve dikey ortalanır; sayfaları, kendi satırları daha çok yer istemedikçe bölmeden yüksek değildir (küçük ekranda boş satırlar kaydırılmaz). Kullanılabilir yükseklik kalıcı alandır (`useReader` `areaHeight`): odak kipi, seçim çubuğu ve uyarı geçici sayılır, satırların boyu onlarla değişmez.
- **Yön.** Öğeler okuma sırasıyla verilir. Satır kapsayıcısı `direction: 'ltr'` ve `flexDirection: 'row-reverse'`, her metin `writingDirection: 'rtl'` taşır. `I18nManager` kullanılmaz; sıra başka yerde çevrilmez.
- Sure başlığı, besmele ve âyet sonu işareti de DigitalKhatt Old Madina ile çizilir. Sure başlığının Mod A'da tek satırlık yalın biçimi vardır.

### Koordinat ve isabet
- Her kelime ve işaret ayrı `Text`'tir. Yeri, parmak değince yalnız o satır için ekrandaki yerleşimden okunur (`measureLayout`) ve yakınlaştırılmamış sayfa koordinatındadır. Kelime başına `onLayout` istenmez: her sayfada yaklaşık 130 olay demektir. Jest dinleyicisi dönüşümsüz dış görünümdedir; dönüşüm tek saf işlevdedir.
- Yerler saklanmaz, bu yüzden eski boyutun yeri kullanılmaz. Satır yeni boyutuyla henüz yerleşmediyse dokunma yok sayılır.

1. Satır, y'nin düştüğü banttır. Sayfanın üstü, altı, başlık ve besmele kelime seçmez.
2. Kelimenin ve işaretin alanı en az 48 dp genişliktedir. İşaret ayrı hedeftir.
3. Nokta hiçbir alana girmiyorsa seçim yapılmaz; boş yere dokunma sayılır.
4. Birden çok alana giriyorsa merkeze uzaklığı kendi yarı genişliğine oranla en küçük olan kazanır; eşitlikte okuma sırasında önce gelen.

48 dp **yükseklik** normal görünümde sağlanmaz (360 × 640 dp telefonda satır yaklaşık 36 dp). K-59 bunu açık istisna sayar; karşılığı yakınlaştırmadır.

### Dokunma ve jestler

| Hareket | Sonuç |
|---|---|
| Kelimeye kısa dokunma | K-58 madde 2 |
| İşarete kısa dokunma | Yalnız o âyeti seçer ve eylem çubuğunu açar. "Seç" kipinde başlangıç varsa âyetin son kelimesi bitiş olur; yoksa âyetin tamamı seçilir |
| 350 ms dolmadan kayma | Sayfa çevirme ya da kaydırma |
| 350 ms basılı tutma | Seçim başlar, sayfa çevirme iptal olur; bırakınca kısa dokunma çalışmaz |
| Seçerken sürükleme | Seçim genişler |
| İkinci parmak | Seçim iptal olur, yakınlaştırma başlar |

Yakınlaştırma 1–3 kattır. "Büyüt" ve "Küçült" düğmeleri büyüteç simgelidir, sayfa numarasının iki yanındadır ve yarım kat adımla çalışır; dar ekranda sayfa düğmeleri iki satıra geçer. Büyükken sürükleme sayfayı taşır ve çevirmez; yeni sayfa normal boyutta açılır. Yazı boyutu ayarı Mod A'da kapalıdır ve Akan metne yönlendirir.

Basılı tutarken eylem çubuğu açılmaz, parmak kalkınca açılır. Seçili ve etkin kelimelerin zemini ayrı katmandadır ve bütün satırların altında çizilir; yoksa üst satırdan sarkan harfleri örter.

### Yazı tipi yükleme
Yükleme beklenirken yer tutucu görünür; yanlış yazı tipiyle sayfa gösterilmez. Tek istek paylaşılır. Eski sayfanın sonucu yeni sayfayı etkilemez. Hatada Mod C ve kısa bir açıklama gelir, konum korunur.

Yüklemeden önce cihazdaki dosyanın boyutu denetlenir (903.040 bayt); boş ya da yarım dosya hata sayılır, çünkü Android onun yerine başka yazı tipi çizer. Ayarlarda Medine düzenini yeniden seçmek yazı tipini yeniden dener.

### Erişilebilirlik
Çizim katmanı ekran okuyucudan gizlidir; ekran okuyucu açıkken jestler kapalıdır. Kardeş katmanda âyet başına bir öğe vardır.

| | Android | iOS |
|---|---|---|
| Âyet öğesi | Türkçe adres ve "Arapça metin bu sürümde seslendirilmiyor". Arapça metin erişilebilirlik ağacına konmaz | Türkçe adres ve `accessibilityLanguage="ar"` ile Tanzil metni |
| "Seç" kipinde kelime | Türkçe adres ve kelime sırası | Aynısı, Arapça kelimeyle |

Android'de Arapça, K-57 madde 13'teki yerel ek gelince eklenir.

- Âyet öğesine basmak âyeti seçer, öğe yerinde kalır ve "… seçildi" duyurulur. Kelime öğeleri yalnız "Seç" düğmesine basılınca kurulur.
- Ekran okuyucu açıkken sayfa kaydırılır, "Büyüt" ve "Küçült" görünmez.

### Görünürlük

| Derleme | Android | iOS |
|---|---|---|
| `dev` | açık | açık (deneme için) |
| `internal` | açık | İ-39 geçince |
| `public` | İ-38 geçince | İ-39 geçince |

## Adımlar
Kapı geçmeden sonraki adım başlamaz.

### A26.0 · Tedarik ve kararlar (`belge-bekcisi`, `hat-gelistirici`)
- Dal `feat/a26-mushaf-a`. Kararlar ve belgeler yazılır.
- Yazı tipi, lisans, ikinci düzen kaynağı ve tarama indirilir ve kaydedilir. Yazı tipi envanteri dört yazı tipini sonuçlarıyla yazar.
- **Tarama eşleme tablosu:** 604 sayfanın her biri için görüntü adı, SHA-256, döndürme, kırpma ve eğim açısı. Kalan 23 görüntü kapak, ek vb. diye işaretlenir. Taramanın künyesi denetlenir.
- **Kapı:** özetler tutar; düzen klasöründe `git rev-parse HEAD` doğru commit'i verir; 604 sayfa tam bir görüntüye bağlıdır; `mutalaa sources check` geçer.

### A26.1 · Teknik kanıt (`hat-gelistirici`, `mobil-gelistirici`)
1. **Metin kapısı** (30 Aralık 2026: geçti; `kapi.py`). 6.236 âyetin parçaları (77.429 kelime, 4.359 durak, 15 secde işareti), 6.236 âyet sonu işareti ve 114 sure adı çizim metniyle şekillendirilir. Eksik glif 0, noktalı daire 0. Hareke ve hemze yeri, durak işaretinin yeri ve karakter sırası ayrı raporlanır. Kapalı liste `core`'dan yeniden üretilir ve kayıtlı listeyle karşılaştırılır.
2. **Çizgi ayrışmaları** (bilgisayar kısmı 30 Aralık 2026: geçti; 165.799 birleşme, kopma 0, en büyük basamak 26 birim; bakılan 46 biçim telefonda da gösterilir). Aynı tür denetim bizim metinle yapılır; benzersiz biçimler ve kullanım sayıları ayrı raporlanır. Her benzersiz biçim telefonda normal boyutta incelenir. Okumayı bozan ya da açıklanamayan biri kalırsa kapı geçmez.
3. **Kelime ve satır kıyası.** Her satır bütün olarak ve kelime kelime şekillendirilir; açıklanamayan glif farkı 0. Bilinen farklar istisna kaydındadır; ilk kaydı `q:11:13:3`'tür (iki kaynağın kod noktaları; çizim, dokunma ve kopyalama Tanzil metniyle). Kayıt metin düzeltmesi değildir. Kayıtta olmayan fark hatadır.
4. **Yerleşim.** Her satırın küçülmesi ve eklenen boşluğu geometri sınırlarıyla, komşu öğelerin son boşlukla birbirine binmemesi ortak alanla denetlenir. 8 yerdeki kılcal temas gözle bakılıp kabul edildi (`kapi.py`, `KOMSU_TEMAS`).
5. **Üçlü ölçüm.** Geliştirici ekranı 8.820 satırı telefonda ölçer ve HarfBuzz değerleriyle karşılaştırır. Birim dp'dir; `PixelRatio` rapora yazılır. Ekran satırdaki sırayı da denetler (sonraki öğe öncekinin solunda) ve telefon dili Arapçayken bir kez daha çalıştırılır.

   | Fark | İzin verilen |
   |---|---|
   | Kelime genişliği | en çok 0,75 dp |
   | Satırın doğal genişliği | en çok sütunun %1'i |
   | Kelimenin yatay yeri | en çok sütunun %1'i |

   **İlk ölçüm (31 Aralık 2026; Samsung SM-S938B, Android 17, telefon dili Türkçe):** satır genişliği, yatay yer ve sıra 8.820 satırda sınırın içindedir. Kelime genişliğinde 83.665 öğeden yalnız `q:27:26:8` aştı (+3,20 dp). Neden: yazı tipi son harf ile secde işaretinden önceki boşluğu 150 birim yaklaştırır, Android ise bunu uygulamaz (fark tam 150 birimdir). Beklenen değer telefona göre düzeltildi (`olcu.py`, `oge_genisligi`).

   **İkinci ölçüm (aynı gün, telefon dili Arapça, arayüz sağdan sola): geçti.** Aşan 0. En büyük farklar: kelime genişliği 0,01 dp, satırın doğal genişliği 0,05 dp, yatay yer 0,76 dp; sırası bozuk öğe yok.

6. **Tarama ve `centered`** (30 Aralık 2026: geçti; `tarama.py`, `veri/tarama.json`, `veri/ortali.json`). Sayfa p, görüntü p + 4'tür; 602 sayfanın basılı numarası gözle okundu. Başlık yerleri ve satır başına işaret sayısı 604 sayfada tutar. 20 satır ortalıdır, ikinci düzenin listesiyle aynıdır; kuralın karar veremediği 299 satıra gözle bakıldı. Önce taramanın aynı düzen olduğu kanıtlanır: 604 sayfada satır sayısı ve başlık yerleri tutar, 20 sayfada satır başı ve sonu gözle karşılaştırılır. 177. ve 443. sayfadaki bölünme farkı burada çözülür. Sonra satırların mürekkep sınırları bulunur: orta kayması %1,5'ten az ve iki yan boşluk %3'ten fazlaysa ortalanmış; iki yan boşluk %1'den azsa tam satır; kalanlar elle karara bağlanır.
7. **Bilgisayarda 604 sayfa çizimi** taramayla kıyaslanır (30 Aralık 2026: geçti). 3–604. sayfalardaki 6.224 âyet işaretinin satırdaki yeri baskıdan ortalama %2, P95 %6,4, en çok %17,8 ayrılır; neden baskının harfi uzatmasıdır. En ayrık 28 satır, %10'dan çok küçülen 34 satır, 1,2 em'den çok açılan 84 satır ve ortalı 7 satır tek tek bakıldı: kelimeler hepsinde aynı satırda ve aynı sıradadır. Plandaki tanım: 26 kısa ve 123 geniş satır ile küçülen, ortalanan ya da sınıra yaklaşan bütün satırlar tek tek incelenir.
8. **Başarım ön ölçümü** telefonda, [Mobil mimari §9](../../06-mobil/01-mobil-mimari.md#9-performans-bütçeleri) sınırlarıyla yapılır. Sayfa süresi istekle başlar, bütün öğelerin yeri belli olduktan iki kare sonra biter (yerleşim bildirimi görünümler oluşmadan gelir). Sûre adları `core`'daki `sure` tablosu boşken (İ-23) yazıyla "N. sûre" görünür; başlık çiziminin denemesi İ-38'e kalır.

   **Sürüm derlemesi (31 Aralık 2026; Samsung SM-S938B, Android 17, 1440 × 3120; `core` 2026.12.4):**

   | Ölçüt | Sonuç | Sınır |
   |---|---|---|
   | İlk sayfa, yazı tipi dahil (20 soğuk açılış) | ortalama 51 ms, P95 60 ms | geçti (P95 500 ms) |
   | Sayfanın çizilmesi, 604 sayfa × 2 | ortalama 66 ve 66 ms, P95 85 ve 83 ms | geçti (P95 100 ms) |
   | Bellek (TOTAL PSS, 57 örnek) | ortalama 277, P95 289, tepe 293 MB | **kaldı** (ortalama 200, P95 250); tepe geçti (300) |
   | Bellek artışı | iki dolaşımın sonu da yaklaşık 280 MB | geçti (%5) |

   Yinelenen ölçümde bellek ortalama 256, P95 265, tepe 267 MB'tır. Karşılaştırma, aynı derleme ve telefon: Mod C 96 çevirmede ortalama 256 MB, ana ekran boşta 264 MB, "bulunamadı" ekranı 204 MB.

   Belleği düşürme denemesi (aynı gün, proje sahibinin isteğiyle):
   - Pencere arabelleği 70 MB'tır (dört tam ekran arabellek). Android ayırır, ekran çözünürlüğüne bağlıdır.
   - Dolaşımda tutulan yerel belleğin (29 MB, `heapprofd`) yaklaşık 16 MB'ı React'in metin düğümleri, 7 MB'ı çizim listeleridir.
   - Satır başına tek `Text` denendi. Aralıklar ayarlıyken kazanç yok (ortalama 252'ye karşı 250 MB; çizim P95 91 ms). Aralıksız düz metin 233 MB'ta kalır ve kullanılamaz. Çizim yöntemi bu yüzden değişmedi.

   **Karar (proje sahibi, 31 Aralık 2026):** bellek sınırları aynı kalır; kesin sonuç İ-38'de düşük donanımlı telefonda alınır. A26.3 beklemeden başlar. Sınır orada da tutmazsa konu yeniden proje sahibine götürülür.

   **Orta sınıf telefon, sürüm derlemesi (31 Aralık 2026; Xiaomi 22101316UP, Android 13, 12 GB, 1080 × 2400):**

   | Ölçüt | Sonuç | Sınır |
   |---|---|---|
   | İlk sayfa, yazı tipi dahil (20 soğuk açılış) | ortalama 96 ms, P95 119 ms | geçti (P95 500 ms) |
   | Sayfanın çizilmesi, 604 sayfa × 2 | ortalama 125 ve 128 ms, P95 164 ve 163 ms | **kaldı** (P95 100 ms) |
   | Bellek (TOTAL PSS, 92 örnek) | ortalama 167, P95 176, tepe 179 MB | geçti; aşağıdaki kayıtla |

   - Bu telefonda `dumpsys` pencere arabelleğini saymaz (`EGL mtrack` 0). En az üç arabellek (30 MB) eklenince ortalama yaklaşık 200 MB'tır. Mod C aynı telefonda ortalama 176 MB'tır.
   - Pil %2–5 iken ve ölçüm sırasında bellek sorgulanırken çizim P95 290–424 ms çıktı; geçersiz sayıldı. Süre, pil doluyken ve araya sorgu koymadan ölçülür.
   - 200 sayfalık denemede bugünkü çizim P95 145 ms, sarmalayıcısız `Text` 127 ms, satır başına düz metin 73 ms'dir. Kelime kelime çizim bu telefonda tek başına 100 ms'ye inmiyor.
   - A26.3'e aktarılan çözüm: komşu sayfalar okur dururken, çevirmeden önce çizilir. Süre çevirmenin sonundan itibaren gerçek okuyucuda yeniden ölçülür (İ-38). Bu telefonda ölçüldü: [A26.5](#a265--kapanış).

   **Ön eleme (31 Aralık 2026; Samsung SM-S938B; JS üretim kipinde, yerel kod geliştirme derlemesinde):**

   | Ölçüt | Sonuç | Sınır |
   |---|---|---|
   | İlk sayfa, yazı tipi dahil (tek açılış) | 169 ms | geçti (500 ms) |
   | Sayfanın çizilmesi, 604 sayfa × 2 | ortalama 106 ve 107 ms, P95 139 ve 137 ms | **aşıyor** (P95 100 ms) |
   | Bellek (PSS) | 1. dolaşım sonu yaklaşık 730 MB, 2. dolaşım sonu yaklaşık 800 MB | **aşıyor** (ortalama 200 MB, artış %5) |

   Bellekteki artışın iki nedeni bulundu:
   - `react-native-css-interop` 0.2.7, `className` taşıyan bir bileşenin eski çizimlerini bellekte tutuyordu. Bütün uygulamayı etkiler. `patches/react-native-css-interop@0.2.7.patch` düzeltir; `test/node/css-interop-patch.test.mjs` yamanın kurulu olduğunu denetler. Yamadan sonra JS yığınında biriken nesne kalmadı.
   - React Native'in `LeakChecker` sınıfı her öğe için bir kayıt tutar. Çöp toplamadan sonra kalan 30,9 MB'nin 22 MB'si bu kayıtlardır (`heapprofd`). Yalnız geliştirme derlemesinde vardır (`REACT_NATIVE_DEBUG`).

   Örnek 18 sayfaya ve 46 harf biçimine telefon görüntüsünde bakıldı: taşma, kırpılma, kopuk birleşim ve yanlış yerde işaret yok. 565, 577 ve 597. sayfalarda satırlar sıkışık ama okunur.
- **Kapı:** 1–8 geçer ve İ-37 tamamdır. Bilgisayar çizimi telefon çiziminin yerine geçmez. 31 Aralık 2026: bellek dışındaki maddeler geçti; bellek proje sahibinin kararıyla İ-38'e bırakıldı.

### A26.2 · Veri ve `core` (`hat-gelistirici`, `sunucu-gelistirici`)
- EF göçü `page_map`'e `start_mark_ayah` ve `width_milli` ekler; `centered` sütunu zaten vardır.
- Yayınlayıcı iki tabloyu yazar (`32-page-line.sql`). `60-mushaf-a.sql` ve `mushaf-a-cuz` türü kaldırılır.
- Hat ve Yayınlayıcı şu durumlarda durur, her birini ayrı raporlar:
  - eksik, yinelenen, sırası bozuk ya da başka kelimeye bağlı çapa;
  - âyet satırının ilk kelimesi, önceki âyet satırının son kelimesinden hemen sonraki kelime değil (aradaki başlık ve besmele atlanır, sayfa sınırı aşılır);
  - başlık, suresinin ilk âyet satırından önce değil ya da 114 sureden birinde eksik veya fazla; besmele, başlığından hemen sonraki satır değil (sonraki sayfada olabilir);
  - satır aralıklarının birleşimi 77.429 kelimenin tamamı değil ya da bir kelime iki satırda;
  - 1. ve 2. sayfada tam 8, öteki 602 sayfanın her birinde tam 15 satır yok; numaralar 1'den başlamıyor ya da boşluklu;
  - işaret kuralı 5.670 ve 566 sonucunu vermiyor ya da bir işaret yanlış âyete bağlı;
  - Fâtiha ya da Tevbe'de ayrı besmele satırı var; `page_layout` tek satır değil.
- Ölçülür: `core.db` en çok 1 MB büyür; sayfa sorgusu P95 en çok 10 ms (bilgisayarda; `apps/mobile/scripts/check-core.mjs`).
- **Kapı:** `dev` yayını ve `public --dry-run` geçer; yeni `core` uygulamadadır.
- **Sonuç (31 Aralık 2026):** kapı geçti. Editoryal `page_map`'te 9.046 satır var. `dev` 2026.12.4 yalnız `core` ile yayımlandı (Risale paketleri A20.5b'ye aittir); `verify` ve `public --dry-run` 0 ile bitti. `core.db` 28.717.056 bayttan 29.089.792 bayta çıktı (372.736 bayt). Sayfa sorgusu ortalama 0,25 ms, P95 0,31 ms (1.812 okuma).
- A26.2'ye, İ-37'nin yalnız başarım ölçümü (sürüm derlemesi) kalmışken başlandı: veri yolu o ölçüme bağlı değildir.

### A26.3 · Çizim ve etkileşim (`mobil-gelistirici`, `test-yazari`)
- Satır modeli, geometri, koordinat dönüşümü, `hitTest` ve jest geçişleri `packages/reader-core`'a; ekran `apps/mobile/src/features/reader/mushaf-a/` altına yazılır.
- **Kapı:** `hitTest` testlerinde yanlış seçim 0; işaret testi tam; tip denetimi ve lint geçer.
- **Sonuç (1 Ocak 2027):** kapı geçti.
  - `packages/reader-core/src/mushaf-a/`: çizilen sayfa (`drawn-page.ts`), satır öğeleri, geometri, koordinat dönüşümü, `hitTest` ve jest geçişleri (`press.ts`).
  - `apps/mobile/src/features/reader/mushaf-a/`: sayfa bölmesi, satır ve başlık çizimi, jest, ekran okuyucu katmanı, yazı tipi kancası.
  - **Önceden çizim** (`draw-queue.ts`): açık sayfa hemen, sonraki ve önceki sayfa okur dururken 300 ms arayla çizilir. Parmak, kayma ya da çevirme sürerken çizim başlamaz. Dururken en çok üç çizili sayfa tutulur.
  - **Cihaz kaydı** (`trace.ts`): dokunulan yer, bulunan çapa ve sayfanın bekleme süresi. Yalnız `gelistiriciMenusu` bayrağı açıkken ve yalnız telefonun kaydına yazılır; metin yazılmaz.
  - OFL metni "Kaynak" alt sayfasındadır. Yazı tipi ve lisans metni üç derlemede de pakettedir.

### A26.4 · Ayar, bayrak ve Mod C'ye dönüş (`mobil-gelistirici`)
- "Mushaf çizimi: Akan metin / Medine düzeni" ayarı (varsayılan Akan metin), platforma göre `mushafA` bayrağı, ölçüm ekranı.
- **Kapı:** eski ve yeni `core` tablosunun her satırı ve bozuk yazı tipi testleri geçer.
- **Sonuç (1 Ocak 2027):** kapı geçti (`reader-medine-setting.test.tsx`, `mushaf-a-font.test.ts`). Ayar "Aa" alt sayfasındadır. "Âyet âyet" biçiminde ve Medine düzeni çizilemediğinde (bayrak kapalı, tablo yok ya da bozuk) görünmez. Medine seçiliyken Arapça boyut yerine açıklama durur. Yazı tipi açılamadıysa sayfa Akan metindir ve boyut ayarı görünür.

### A26.5 · Kapanış
- `/inceleme`, `/belge-esitle`, `/commit`, PR. `core` büyümesi ve sorgu süresi rapora yazılır.
- İlerleme `engelli` olur: "teknik tamam; İ-38 bekleniyor". İ-38 geçmeden `tamam` olmaz; kalan madde düzeltilir ve yeniden denenir.
- **`core` (A26.2):** +372.736 bayt (sınır 1 MB); sayfa sorgusu P95 0,31 ms (sınır 10 ms).
- **Denetimler (1 Ocak 2027):** reader-core 880 test; mobil Jest 54 dosya; hat pytest 5.705 geçti, 4 atlandı; .NET 5.489 geçti, 1 atlandı; `sources check` 70 kayıt, 0 hata.

**Gerçek okuyucuda ölçüm** (1 Ocak 2027; Xiaomi 22101316UP, Android 13, 1080 × 2400, 120 Hz; sürüm derlemesi). İ-38'in 2. telefonudur.

| Ölçüt | Sonuç | Sınır |
|---|---|---|
| Çevirdikten sonra sayfanın çizilmesi (1,8 ve 0,7 sn arayla 24 çevirme) | sayfa her seferinde önceden çizilmişti, bekleme 0 | geçti (P95 100 ms) |
| Dört sayfa birden atlayınca, çizilmemiş sayfada bekleme (15 örnek) | 82–154 ms, P95 154 ms | **aşıyor** (P95 100 ms); yalnız bu durumda |
| Düşen kare, çevirme başına (100 çevirme; 8,3 ms kare) | ortalama 1,37, P95 2, tepe 3 | geçti (P95 2) |
| Soğuk açılış, son sayfa Medine düzeninde görünür (20 açılış) | ortalama 1.054, P95 1.091 ms | P95 2,5 sn sınırının içinde; sınır 1. telefonda aranır |
| Dokunma | 1 katta 44, 1,5 katta 23 dokunma; yanlış 0 | geçti (en az 40, yanlış 0) |

- **Düşen kare.** Alan yüksekliği düzeltilmeden önceki derlemede P95 3'tü (160 çevirme). Akan metin aynı telefonda: ileri-geri P95 4, yalnız ileri P95 13 (60'ar çevirme).
- **Dokunma.** Sayfalar: 2, 42, 76, 177, 223, 565, 597, 604. Beklenen yerler HarfBuzz genişliklerinden hesaplandı. En dar hedef 9,6 dp'dir. 597. sayfada dört işaretin her biri kendi âyetini seçti. Basılı tutup sürükleme seçim yaptı.
- **TalkBack (İ-38).** 1–2 Ocak ölçümlerinde açık kalmıştı; aşağıdaki son denemede geçti.

**Kararlar ve son deneme** (1–2 Ocak 2027). Bellek sınırı 300 / 350 / 400 MB'a çıkarıldı, uzağa atlama beklemesi kabul edildi, büyütme yeni sayfada korunur ve secde âyeti ekran okuyucuda söylenir (K-59 madde 8, 9, 11). Aşağıdaki tablodaki sınır sütunu ölçüm günündeki sınırlardır; yeni sınırlarla bellek geçer. Medine düzeni Android `public` derlemesinde açıldı (`flags.ts`). Xiaomi 22101316UP'de (sürüm derlemesi) iki parmakla büyütme, büyükken taşıma, sonraki sayfada büyütmenin korunması ve 7:206 etiketindeki "Secde âyeti" denendi. Mobil testler: 54 dosya, 1.129 geçti.

**TalkBack, gerçek telefonda** (2 Ocak 2027; Xiaomi 22101316UP, sürüm derlemesi; dokunuşlar `adb shell uinput` ile sanal dokunmatik ekrandan gönderildi, çünkü `input` ve enjeksiyon TalkBack'i atlar).

- **Bulunan hata.** Parmakla gezinme sayfanın içindeki hiçbir öğeyi odaklamıyordu (Medine düzeni, Akan metin ve Meal). Neden yatay sayfalayıcıydı; düzeltme [Mobil mimari §8](../../06-mobil/01-mobil-mimari.md#8-sağdan-sola-sayfalayıcı) içindedir.
- **Düzeltmeden sonra geçti:** parmakla gezinme âyeti ve sûre başlığını odaklıyor; çift dokunuş âyeti seçiyor; sayfa çevrilince yeni sayfada da çalışıyor; TalkBack kapatılınca kaydırma iki yönde çalışıyor; "Seç" akışında başlangıç ve bitiş kelimesi seçiliyor. Konuşulan ses dinlenmedi; etiketler erişilebilirlik ağacından okundu. TalkBack açılıp kapanınca konumun korunması testtedir (`reader-screen.test.tsx`).
- **Aynı satırdaki âyetler.** 597. sayfanın üç âyetli satırında her âyete ulaşıldı. Âyetler satırın yüksekliğini paylaşır; her şerit burada yaklaşık 13 dp'dir. Parmakla bulmak bu yüzden incedir, sırayla gezinme etkilenmez.
- Mobil testler: 54 dosya, 1.133 geçti.

**1. telefonda ölçüm** (1 Ocak 2027; Redmi 12, Helio G88, 8 GB, 1080 × 2460, 90 Hz, Android 14; sürüm derlemesi). Küçük ekran koşulu, proje sahibinin isteğiyle sanal telefonda (Android Studio, 320 × 568 ve 360 × 640) denendi.

| Ölçüt | Sonuç | Sınır |
|---|---|---|
| Bellek, 604 sayfa ileri (ort / P95 / tepe) | 291 / 328 / 338 MB | 200 / 250 / 300 MB: **aşıyor** |
| Aynı dolaşım, Akan metin | 259 / 325 / 343 MB | Akan metin de aşıyor |
| İkinci dolaşım (geri) | sonu 319 MB, birincinin sonu 327 MB | en çok %5 artış: geçti |
| Düşen kare, çevirme başına (100 çevirme) | ortalama 0,45, P95 2, tepe 4 | P95 2: geçti |
| Çevirme sonrası hazır sayfa (1,8 / 0,7 / 0,25 sn arayla 12 çevirme) | 12 / 11 / 2 | |
| Dört sayfa atlayınca bekleme | 290–611 ms | P95 100 ms: **aşıyor** |
| Soğuk açılış, son sayfa Medine düzeninde (30 açılış, `speed-profile` ile derlenmiş) | ortalama 2229, P95 2497, tepe 2520 ms | P95 2,5 sn: geçti, sınırda |
| Dokunma | 1 katta 100, 1,5 katta 31; yanlış 0 (en dar hedef 9,5 dp) | en az 40, yanlış 0: geçti |

- **Bellek düzeltmesi.** İlk ölçüm ortalama 406, P95 527, tepe 566 MB idi. Neden: Reanimated, animasyon stili bağlanan görünümü bağlandığı andaki alt ağacıyla birlikte, görünüm atıldıktan çok sonra da tutar. Sayfa görünümü artık boşken bağlanır ve sayfa hemen ardından içine konur (`MushafAPane`, `FingerPane`). Kalan aşım Akan metinde de vardır ve okuyucunun bütününe aittir; ikinci dolaşım belleğin sınırlı kaldığını gösterir.
- **Soğuk açılış sınırdadır.** Aynı telefonda yeni kurulumdan hemen sonra (profil derlemesi yok, 20 açılış) P95 2782 ms ölçüldü. Bellek düzeltmesinden önceki kodla, profilli ölçüm P95 2532 ms idi.
- **Cihazda bulunup düzeltilenler:** ilk ve son satırın işaretlerinin kırpılması, sekme çubuğu üstünde iki kez boşluk, açılışta ve "bulunamadı" ekranından dönüşte iki okuyucu, küçük ekranda sekiz satırlı sayfaların aşağı itilmesi.
- **Dokunma.** Sayfalar: 2, 42, 76, 177, 223, 565, 575, 585, 597, 604. 585/6, 575/10 ve 585/10'un dört işaretinin her biri kendi âyetini seçti. Basılı tutup sürükleme seçim yaptı.
- **Örnek sayfalar** (1, 2, 27, 42, 45, 76, 77, 145, 177, 187, 223, 254, 443, 451, 565, 577, 597, 604; en dar satır 604/15, en geniş 577/10): eksik harf, taşma ve üst üste binme görülmedi.
- **Sanal telefonda:** üç tema; 11:13:3'ün kopyalanan metni Tanzil kod noktalarıyla aynı; uçak kipinde sayfa çiziliyor; yazı tipi açılamayınca (beklenen boyutu bozulmuş derleme) açıklama ve Akan metin geliyor, konum korunuyor.
- **TalkBack (sanal telefon).** Sırayla gezinme sûre başlığına, besmeleye ve her âyete okuma sırasıyla ulaşır; erişilebilirlik ağacında Arapça metin yoktur. Parmakla gezinmede sayfa alanı Medine düzeninde de Akan metinde de odak almadı. Bunun sanal telefona mı uygulamaya mı ait olduğu gerçek telefonda bakılacak; çift dokunuşla seçme de orada denenecek.

## Kabul ölçütleri
- [x] Yazı tipi ve lisans özetleri ile telif satırı testte denetleniyor (`fonts.test.mjs`); uygulamada OFL metni var ("Kaynak" alt sayfası; `bundle.test.mjs` üç derlemede telif satırını arar).
- [x] Depoda ve `expo export` çıktısında QPC yazı tipi yok: `bundle.test.mjs` depodaki ve üç paketteki her yazı tipini (WOFF ve WOFF2 dahil) `SHA256SUMS` listesiyle karşılaştırır; listede olmayan yazı tipi testi düşürür.
- [x] 604 sayfa tarama eşleme tablosunda; 177. ve 443. sayfadaki fark baskıya göre çözüldü.
- [x] Metin kapısı: eksik glif 0, noktalı daire 0; kapalı çizim listesi testle sabit.
- [x] Hiçbir satır %16 küçülmeyi ve 2,4 em ek boşluğu aşmıyor; komşu kelimelerde kabul listesi dışında temas yok.
- [x] İ-37 tamam: satır ve ilk sayfa ölçümleri sınırların içinde, ayrışan biçimler incelendi. Sayfa çizimi SM-S938B'de geçti, orta sınıf telefonda kaldı; bellek SM-S938B'de kaldı. İkisinin kesin sonucu İ-38'dedir.
- [x] 6.236 işaretin her biri tam bir kez, doğru yerde ve doğru âyetle çiziliyor (5.670 ve 566): `line-layout.test.ts` ve `row-items.test.ts`, gerçek `core` ile.
- [x] A26.2'nin her durma koşulu için bir bozuk örnek testi var; `dev` yayını ve `public --dry-run` 0 ile bitiyor.
- [x] `mushaf-a-cuz` paket türü kod ve şemada yok.
- [x] Tablosuz, tam ve bozuk `core` için testler yeşil: Yayınlayıcıda `MushafLayoutCheckTests` ve `MushafCorePackTests`, uygulamada `line-layout.test.ts` ve `reader-medine-setting.test.tsx`.
- [x] Kopyalama, arama ve çapa Tanzil metnini kullanıyor: `row-items.test.ts` 6.236 âyette kopyalanan metni `unit.text` ile karşılaştırır, çizimde değişen kelimeler tam olarak 350 kelimelik listedir; `reader-mushaf-a.test.tsx` böyle bir kelimeyi kopyalar. Arama çizim metnini hiç görmez: çizim metni yalnız ekranda üretilir, `core`'a yazılmaz.
- [x] İsabet ve jest testleri yakınlaştırma, kaydırma, taşıma ve alan değişiminden sonra da yeşil: `hit-test.test.ts`, `reader-mushaf-a.test.tsx` ("what a finger hits").
- [x] Android erişilebilirlik ağacında Arapça metin yok (`reader-mushaf-a.test.tsx`, ekran okuyucu açıkken ve kapalıyken); Android açıkken iOS kapalı kalabiliyor (`flags.test.ts`).
- [x] İ-38 tamam (2 Ocak 2027). Ölçümler, kararlar ve TalkBack denemesi A26.5'tedir.

## Doğrulama
```bash
uv --directory pipeline run mutalaa sources check
uv --directory pipeline run pytest
uv --directory pipeline run ruff check .
git -C data/gelen/medine-604-duzen/2026-11-08 rev-parse HEAD
dotnet test --solution server/Mutalaa.slnx
dotnet format server/Mutalaa.slnx --verify-no-changes
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @mutalaa/mobile test
dotnet run --project server/Mutalaa.Publisher -- publish --flavor dev
dotnet run --project server/Mutalaa.Publisher -- publish --flavor public --dry-run
```

Ek testler:
- **Veri:** adıyla `q:2:181`, `q:8:6`, `q:13:37`, `q:37:130` ve `q:11:13:3`; bir sayfada eksik, başka sayfada fazla satır olup toplamı yine 9.046 kalan bozuk örnek.
- **İsabet:** kelimenin üst ve alt sınırı, hareke bölgesi, ortak sınır, çok dar kelime, iki dar komşu, satır uçları, satır dışı, boş alan, kelime ile işaret çakışması; sekiz satırlı sayfa dahil.
- **Yazı tipi:** yok, 0 bayt, yanlış özet, eş zamanlı iki istek, yükleme sürerken sayfa değişimi, hızlı çevirme.
- **Manifest:** JSON ayrıştıran betik HTTP hatasında düşer; `core` sürümünü, boyutunu, SHA-256 özetini ve satır sayılarını denetler.

## İnsan adımları
- **İ-37 · Telefonda ön ölçüm:** ölçüm ekranını çalıştırmak, örnek sayfalara ve ayrışan harflere bakmak. A26.2 ve sonrasını bekletir. Geliştirme derlemesinde yapılır, ön elemedir.
- **İ-38 · Android kabulü:** iki gerçek telefonda; liste [İnsan adımları](../06-insan-adimlari.md) dosyasındadır. Kesin başarım sonucu sürüm derlemesiyle alınır; ücretli EAS derlemesi gerekirse önce maliyeti söylenir ve onay alınır.
- **İ-39 · iOS listesi:** [A33](./A33-uctan-uca-test-ve-ic-dagitim.md)'te yürütülür; iOS görünürlüğünü bekletir, A26'yı bekletmez.

**Örnek sayfalar:** 1, 2, 27, 42, 45, 76–77, 145, 177, 187, 223 (`q:11:13:3`), 254, 443, 451, 565, 577, 597, 604; ayrıca en kısa ve en geniş satırlar.

## Dikkat
- Çizim metni ile saklanan metin karıştırılmaz. Kopyalama ve arama testleri kapalı listedeki kelimelerle de yapılır.
- `width_milli` çizim metniyle hesaplanır; hat ve uygulama aynı kapalı listeyi kullanır.
- Kur'an metni elle yazılmaz; `core`'dan okunur.
- Tarama eşikleri ve başarım sınırları veri görülmeden seçildi. Değişmesi gerekirse ölçümle birlikte proje sahibine götürülür. Geometri sınırları 30 Aralık 2026'da ölçümle yenilendi (K-59 madde 7).
- Sayfada yaklaşık 130 kelime ayrı çizilir. Mod C'de kelime parçaları telefonda 100 ms'yi aşmıştı; başarım A26.1'de ölçülür.
- Commit kapsamları `mobile`, `content-schema`, `pipeline`, `publisher`, `docs`.

## Çıktılar
- `data/gelen/` altındaki dört kaynak klasörü (git dışı) ve kaynak kayıtları
- `packages/content-schema/sql/32-page-line.sql`; `page_map` göçü; hat ve Yayınlayıcı ekleri
- `packages/reader-core` satır modeli, geometri ve isabet testi; `apps/mobile/src/features/reader/mushaf-a/`
- Kapalı çizim listesi, `centered` kararları, tarama eşleme tablosu, istisna kaydı
- Ölçüm ekranı ve `scripts/` altındaki ölçüm betiği; ham ölçümler `.tmp/a26/` (git dışı)

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A26-mushaf-a.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · [İnsan adımları](../06-insan-adimlari.md) · Önceki: [A25](./A25-secim-kelime-karti-baglantilar.md) · Sonraki: [A27](./A27-ses-sistemi.md)
