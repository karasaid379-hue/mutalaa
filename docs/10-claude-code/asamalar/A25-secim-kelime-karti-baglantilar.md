# A25 · Seçim, kelime kartı, Bağlantılar paneli, geri dönüş

> **Sürüm:** 2.1 · **Tarih:** 30 Aralık 2026 · **Durum:** Onaylı · **Bağlı kararlar:** [K-58](../../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-47](../../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) · [K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-26](../../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-27](../../00-ozet/02-karar-defteri.md#k-27--tek-bağlantı-tablosu) · [K-19](../../00-ozet/02-karar-defteri.md#k-19--kuran-kelime-anlamları) · [K-29](../../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-25](../../00-ozet/02-karar-defteri.md#k-25--i̇lkeler) · [K-50](../../00-ozet/02-karar-defteri.md#k-50--yapay-zekâ-işlerinin-proje-sonuna-ertelenmesi-hazır-anlam-adayları-qac-sözlüğü-ve-kelime-anlamı-görünürlüğü)
> **Faz:** 2 · Mobil v1 (iç test) · **Önkoşul:** [A24](./A24-okuyucu-mushaf-c.md) · [İ-34](../06-insan-adimlari.md) (tamam, 28 Aralık 2026) · **İnsan adımı:** İ-35 (meal seçimi denemesi), İ-36 (A25 cihaz kabulü); ikisi de tamam, 29 Aralık 2026
> **Ajanlar:** `mobil-gelistirici` · `web-gelistirici` · `test-yazari` · `metin-denetcisi` · `arayuz-denetcisi` · `inceleyici` · **Beceriler:** `mobil-ekran` · `capa-gramer` · `metin-butunlugu` · **Tahmini oturum:** 3–4
> **Başlat:** `/asama A25`

## Amaç
Okur bir kelimeye ya da aralığa dokunup anlamını, kökünü ve bağlantılarını görür, bir bağlantıya atlar ve tek dokunuşla okuduğu yere döner. Seçim her zaman çapaya çevrilir. Bağlantılar cihazda hesaplanmaz; paketteki satırlardan ve çapadan türeyen yapısal bağlardan okunur, yalnız ifade seçiminde cihazdaki arama tablosu sorulur. Kur'an derin bağlantıları aynı atlama kuralıyla açılır.

Davranış kuralları [K-58](../../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25)'dedir. Bu dosya ne yapılacağını ve nasıl kanıtlanacağını yazar.

## Okunacak belgeler
- [Karar defteri](../../00-ozet/02-karar-defteri.md): K-58, K-57
- [Okuma deneyimi](../../01-urun/02-okuma-deneyimi.md): §3 Seçim, §7 Kelime kartı, §8 Bağlantılar paneli, §9 Atla ve dön
- [Bağlantı modeli](../../05-capraz-referans/01-baglanti-modeli.md): §6, §8–§13
- [Mobil ekranlar](../../01-urun/03-mobil-ekranlar.md): §4, §7, §8
- [Mobil mimari](../../06-mobil/01-mobil-mimari.md): §4, §5, §7
- [Çapa şeması](../../03-veri/01-capa-semasi.md): §2–§4, §6, §8, §11
- [İçerik paketleri](../../03-veri/03-icerik-paketleri.md): §3.2, §3.3, §4
- [Test stratejisi](../../07-yayin/03-test-stratejisi.md): §8, §9

## Kapsam
**Yapılır**
- Seçim modeli, "Seç" kipi (Kur'an ve meal), eylem çubuğu: Bağlantılar, Kopyala, Paylaş, Tefsir, Kelime kartı (tek kelimede), Vazgeç.
- Meal yerel seçimi için prototip ekranı (yalnız geliştirici derlemesi) ve İ-35.
- Kelime kartı ve Bağlantılar paneli.
- Atlama zinciri, kırıntı izi, "Okuduğun yere dön" ve "Burada kal", tek geri tuşu dinleyicisi, konumun yazım kuralları.
- `src/app/[...capa].tsx`: Kur'an derin bağlantıları (`q`, `qa`), "Paylaş"ta derin bağlantı.
- Başarım testi ve cihaz ölçüm ekranı.

**Yapılmaz**
- Vurgula, Not ve Yer imi eylemleri ([A30](./A30-defterim-ve-ilerleme.md)); "Kaynak kopyala" (OD-8); Dinle (A27); Mod A seçimi (A26); Mod B (A40).
- "Tam ifadeyi ara" bağlantısı ([A28](./A28-arama-ekrani.md)).
- Öteki çapa türlerinin derin bağlantısı (`tf`, `rn`, `h`, `ht`, `meal`; hedef ekranın aşaması) ve `sayfa/[no]`.
- Risale lügat, ibare ve haşiye kartları (A31); bağlantı oyu ve "Önerilen" listesi (v1.x).
- iOS cihaz kabulü ([A33](./A33-uctan-uca-test-ve-ic-dagitim.md)).

## Tedarik
Bu aşama içerik metni almaz: `data/gelen/` altına dosya, `pipeline/sources/` altına kayıt yoktur. Yeni kitaplık kurulmaz. Testler "Deneme" diye başlayan sentetik fikstürle çalışır.

Sürümler 28 Aralık 2026'da `pnpm-lock.yaml` ve `expo` 58.1.5 içindeki `bundledNativeModules.json` ile doğrulandı.

| Gerekli yapı | Paket | SDK önerisi | Kurulu |
|---|---|---|---|
| Alt sayfa (`SheetHost`) | `@lodev09/react-native-true-sheet` ([K-29](../../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları)) | listede yok | 4.2.3 |
| Pano | `expo-clipboard` (`Clipboard.setStringAsync`) | ~58.0.4 | 58.0.4 |
| Paylaş | React Native `Share.share({ message })` (çekirdek) | 0.88.2 | 0.88.2 |
| Derin bağlantı | `expo-router`, `expo-linking` | ~58.1.2, ~58.0.18 | 58.1.2, 58.0.18 |
| Animasyon ve jest | `react-native-reanimated`, `react-native-worklets`, `react-native-gesture-handler`, `react-native-screens` | 4.7.1, 0.13.3, ~3.3.0, ~4.31.0 | 4.7.1, 0.13.3, 3.3.0, 4.31.0 |
| Bileşen testleri | `jest-expo`, `@testing-library/react-native` | ~58.0.18, listede yok | 58.0.18, 14.1.1 |

Kurulu paket kaynağından doğrulananlar:
- **TrueSheet 4.2.3:** `dimmed={false}` arkadaki içeriğe dokunmaya izin verir. `onBackPress` `false` döndürürse sayfa kapanırken geri olayı da yayılır; bu yüzden verilmez. Geri dinleyicisi sayfa göründükten sonra kurulur.
- **`Share`:** Android'de söz her zaman `sharedAction` ile çözülür; iptal yalnız iOS'ta anlaşılır.
- **Metin seçimi:** React Native `Text` seçim aralığı bildirmez; `TextInput` bildirir (`onSelectionChange`). `TextInput` satır ölçümü (`onTextLayout`) vermez. Android'de `editable={false}` görünümü devre dışı bırakır (`ReactTextInputManager.kt` `setEditable`), seçim olayı ise yalnız odaklı görünümden gelir (`ReactEditText.kt` `onSelectionChanged`); salt okunur alanda olay gelmeyebilir.

Hazır seçim kitaplığı seçilmedi (2 Kasım 2026 araştırması): incelenen Fabric bileşenleri ofset vermez; ofset veren `react-native-wiser-selectable-text` 0.1.1 ViewManager tabanlıdır ve deposu bulunamadı.

Kendimiz yazacaklarımız: seçim modeli, sözcük sınırı, paylaşım metni, atlama zinciri, kelime kartı sorguları, bağlantı çözümleyicisi, bunların ekranları ve derin bağlantı rotası.

## Adımlar
Kapısı ("Bitti sayılır") geçmeyen adımdan sonrakine geçilmez. Düşen test, yeniden üretme adımı ve düzelmiş sonucuyla raporlanır.

### A25.0 · Karar, belgeler, tedarik
- K-58; BÇ-24 ve OD-1 kapanır; bu dosya ve bağlı belgeler eşitlenir.
- **Bitti sayılır:** belgeler K-58 ile tutarlı, açık karar yok, bağlantı denetimi temiz.

### A25.1 · Meal seçimi prototipi
- Geliştirici menüsünde "Meal seçimi" ekranı (`features/dev-tools`, rota `ayarlar/gelistirici/meal-secimi`; `public` paketine girmez).
- İki varyant yan yana denenir: (1) `editable={false}`; (2) `editable`, `showSoftInputOnFocus={false}` ve sabit `value`. İkisi de çok satırlıdır. `contextMenuHidden` kullanılmaz (Android'de seçim menüsünü ve seçimi kapatır).
- Ekran ham `start`/`end` (UTF-16), kod noktası karşılığı, sözcüğe genişletilmiş aralığı, `TextInput` ile görünmez `Text` ikizinin yüksekliklerini gösterir.
- İkiz `Text`, `TextInput`'un vermediği satır ölçümünü sağlar. Metin sentetik "Deneme" metnidir.
- Yeni derleme ve ücret gerekmez.
- **Bitti sayılır:** ekranın testi yeşil. **İ-35** yalnız yerel seçimin açılmasını bekletir; öteki adımlar sürer.

### A25.2 · Saf mantık (`packages/reader-core/src/`)
- `selection.ts` (seçim modeli, 50 âyet sınırı, kopya metni), `turkish-words.ts` (sözcük sınırı; kod noktası ofseti), `share.ts` (mesaj ve bağlantılar), `backstack.ts` (zincir ve "aynı yer"), `word-card.ts` (kart sorguları), `links/` (sorgu, birleştirme, sıra, etiket).
- Yeniden kullanılır: `segmentAyah`, `loadAyahs`, `resolveAnchor`, `offsetRatio`, `positionFromRatio` (reader-core); `ayahIndex`, `toUnitSpan`, `coveredAyahs`, `toRoute`, `fromRoute`, `createOffsetMap` (anchors); `buildFtsQuery` (search).
- Ofsetler kod noktasıdır. `snapSpan` sözcük sınırına değil harekeye hizalar; sözcük sınırı ayrı işlevdir. `tr_root_index` aralığı seçimle eşitlikle değil örtüşmeyle eşleştirilir.
- **Bitti sayılır:** her modülün birim testi, tip denetimi ve lint yeşil.

### A25.3 · Seçim ve eylem çubuğu
- `useReader` seçim durumu; `ReaderTopBar` "Seç"; `AyahFlow` ve `MealEntry` vurgusu (zemin ve alt çizgi); `ReaderPage.pressWord` dokunma kuralları (K-58 madde 2); âyet sonu işareti âyeti seçer; `SelectionToolbar`. Mealde "Seç" kipi.
- Mushaf biçiminde âyet seçilince çubuğun üstünde mealin ilk satırları görünür (Okuma deneyimi §4).
- **Bitti sayılır:** seçim, sınır, Unicode, kopyalama, paylaşım ve erişilebilirlik testleri yeşil.

### A25.4 · Kelime kartı ve Bağlantılar paneli
- Yeni `src/features/crossref/`: `WordCard`, `LinkPanel`, `LinkResult`, `ReasonChip`, `ConfidenceBadge`, `Breadcrumb`, `ChipSlot`, `BackChip`. `SheetHost`'a `kelime` türü (`[0.4, 0.9]`). Okuyucu, kelime kartın üstünde kalacak biçimde kayar.
- `crossref`, `reader`'ı içe aktarmaz; sure adlarını ve `onJump`'ı özellik olarak alır.
- `kelime-kok` `content.use` ile bağlanır. Sorgular parametrelidir.
- Çözümleyici [Bağlantı modeli §9](../../05-capraz-referans/01-baglanti-modeli.md#9-seçim-çözümleme-akışları) tablosunu uygular. Bu aşamanın girişleri: Kur'an kelimesi, Kur'an ifadesi, meal içindeki Türkçe kelime ve ifade. Türkçe kelimenin kökü `tr_root_index`'ten, yoksa `tr_form`'dan gelir. İfadeler cihazdaki arama tablosunda sorulur ve "aynı ifade" gerekçesi taşır; arama sütunları ekrana çıkmaz. Risale ve tefsirdeki Arapça ibare A31'dedir.
- İlk grup verisi için dokunuştan veriye ve dokunuştan görünmeye süreler geliştirici günlüğüne yazılır; 150 ms'yi aşan satırlarda iskelet görünür. Geliştirici ekranı 100 soğuk ve 100 sıcak ölçüm alır.
- `testID`: `kelime-karti`, `baglanti-{satır anahtarı}`.
- **Bitti sayılır:** paketli ve paketsiz kart, birleştirme, "+N", sayfalama, derleme türü görünürlüğü ve başarım testleri yeşil.

### A25.5 · Atlama zinciri, çip, derin bağlantı
- `reading-position.ts`: `boolean` dönüş, kopya eşitleme ve onarım. `ReaderScreen.goTo`: bekleyen konumu yaz, karşılaştır, zincire ekle. `NoPageMap` aynı yazım yolunu kullanır. `Jump` atlama ve geçiş ayrımını taşır; `FihristScreen` geçiş verir. Tek `BackHandler`.
- `src/app/[...capa].tsx`: `?panel=` önce ayrılır, yol `fromRoute` ile çözülür, sonuç `resolveAnchor` ile aranır:

  | Sonuç | Davranış |
  |---|---|
  | `etkin` | Hedef açılır |
  | `yonlendirildi` | Bütün hedefler sırayla, durumlarıyla gösterilir |
  | `paket_yok` | İndirme önerisi |
  | `gorunur_degil` | "Bu içerik bu sürümde yok" |
  | `bulunamadi`, `bozuk` | "Bağlantı geçersiz"; `bozuk` nedeni geliştirici günlüğüne |

  A25'in açtığı adresler Kur'an'ındır ve hepsi `core`'dadır: `yonlendirildi`, `paket_yok` ve `gorunur_degil` bu adreslerde oluşmaz. Bu satırlar hedefi başka pakette olan türlerle (A31) birlikte yazılır; o zamana kadar öteki türler "Bu içerik bu sürümde yok" der.

- İç yığınlarda `anchor` yoktur; alt ekrana giden bağlantılar buna göre kurulur.
- `WordCard`, `LinkResult` ve `ChipSlot` Tasarım vitrinine eklenir. `testID`: `geri-don-cipi`.
- **Bitti sayılır:** aşağıdaki tablonun testleri yeşil.

### A25.6 · Kapanış
- Yerel seçim İ-35'te geçmedi; "Seç" kipi kalır (K-58 madde 3).
- `inceleyici`, `metin-denetcisi`, `arayuz-denetcisi`; `/belge-esitle`; `/commit`; dal itilir, PR'ı kullanıcı birleştirir.
- **Bitti sayılır:** inceleme temiz; İ-35 ve İ-36 bitmeden aşama `engelli` kalır (K-58 madde 11).

## Konum, zincir ve açılış testleri
Gerçek rotalar ve gerçek `user.db` ile. "Yeniden aç" adımlarında `user.db` ve MMKV birlikte denetlenir.

| Senaryo | Beklenen |
|---|---|
| Kayıt Fâtiha, bağlantı 2:255 | 2:255 açılır, çip Fâtiha'ya döner |
| Kayıt yok, bağlantı; hemen kapat, yeniden aç | Çip yok; hedef açılır |
| Sayfa haritası geciktirilir | Atlama bekler, başlangıç doğru |
| Zincir açık: 1 sn'den çok bekle, sayfa çevir, kaydır, arka plana al; yeniden aç | İki kayıt da değişmemiş; başlangıç açılır |
| 1 sn dolmadan atlama | Bekleyen konum önce yazılır |
| Bekleyen eski konum varken yeni hedef yazılır, sonra süre dolar | Yeni hedef kalır |
| Zincir yokken Fihristten başka sure; hemen kapat, yeniden aç | O sure açılır, çip yok |
| Zincir açıkken Fihristten başka sure | Çip başlangıca döner; kapatılınca yeni yer kaydedilmemiştir |
| Sonra "Burada kal" (yazım başarılı, başarısız) | Kaydedilir ve zincir silinir; başarısızsa çip kalır |
| Zincir açıkken Fihristten başlangıç yeri | Zincir kapanır |
| Çip; geri tuşuyla başlangıca varma | Zincir kapanır, normal kayıt yeniden işler |
| Aynı yer; aynı kelimeye iki bağlantı | Yeni kayıt yok |
| Aynı âyette başka kelime, oran ya da görünüm | Yeni kayıt var |
| Yazı boyutu ve genişlik değişir | Aynı yer sonucu değişmez |
| MMKV yazımı hata verir | Kayıt başarılı; kopya sonraki okumada düzelir |
| `user.db` okunamaz, kopya var | Kopyadaki yer açılır; satır yoksa yazılır, varsa ezilmez |
| A24'ün yazdığı kayıt; geçersiz çapa, oran, görünüm | Kayıt okunur; geçersizde K-58 madde 7 |

**Derin bağlantı matrisi:** soğuk ve sıcak açılış; kelime, kelime aralığı, âyet aralığı; geçersiz sure, âyet ve kelime (yuvarlama yok); `?panel=baglantilar`; paket yok; görünür değil; art arda iki bağlantı; Android geri tuşu; çapa öneki olmayan yolda "Bulunamadı".

**Öteki testler**
- **Kopyala ve Paylaş:** tek ve çok kelime, çok âyet, sure sınırı, durak işareti, âyet sonu süsü, besmele, bölünmez boşluk, okunur adres, iptal, pano ve paylaşım hatası.
- **Seçim ve metin:** ters yön, aynı kelime, 50 âyet, UTF-16 → kod noktası (BMP dışı karakterle); `text_uthmani` tutmazsa kelime gösterilmez.
- **Kart ve panel:** `kelime-kok` var ve yok, üç derleme türü, %40 → %90 → %40, sıra, "+N", birleşen satıra dokununca doğru rota.
- **Zincir:** 5 adım, 12 kayıt sınırı, başarısız atlama, iki geri basışı.

TrueSheet test maketi `resize`, `onDetentChange` ve geri tuşunu destekleyecek biçimde genişler.

## Başarım
P95 en yakın sıra yöntemiyle hesaplanır (sıralı 100 ölçümün 95.'si).
- Bilgisayarda: 2.851 geçişlik sentetik kökte ilk sayfanın P95'i 100 ms'yi aşarsa test düşer (`test:basarim`, öteki testlerle aynı anda koşmaz). Dizin kullanımı `EXPLAIN QUERY PLAN` ile normal testlerde denetlenir.
- Cihazda: 100 soğuk ve 100 sıcak ölçüm; sorgu ve görünme süresi ayrı. Hedef sıcak sorguda 100 ms'dir. `kelime-kok` cihazda olmadığı için yalnız `core` bağlantıları ölçülür; kök ölçümü A29'dadır.

## Kabul ölçütleri
- [x] **Seçim ve metin bütünlüğü:** kartın, kopyanın ve paylaşımın Arapça metni `unit.text` diliminin aynısıdır; seçim çapaları gramere uyar (`q:S:A:i`, `q:S:A:i-j`, `meal:elmalili:S:A@a-b`), ofsetler kod noktasıdır (test).
- [x] **Alt sayfa ve geri:** tek alt sayfa; arka plan etkileşimli; geri tuşu sırası alt sayfa → seçim → zincir → yönlendirici; tek basış iki iş yapmaz (test).
- [x] **Paylaşım ve derin bağlantılar:** paylaşılan her bağlantı açılır ve aynı yeri gösterir; geçersiz adres yuvarlanmaz (test).
- [x] **Kart ve Bağlantılar:** paketsiz kart çalışır; aynı hedef tek satırdır; onaysız anlam `public`'te görünmez (test).
- [x] **Konum ve zincir:** yukarıdaki tablonun hepsi yeşil.
- [x] **Başarım:** bilgisayar eşiği yeşil; cihaz ölçümü İ-36'da bildirildi.
- [x] `inceleyici`, `metin-denetcisi` ve `arayuz-denetcisi` engelleyici bulgu bildirmedi.
- [x] İ-35 ve İ-36 `tamam`.

## Doğrulama
```bash
pnpm --filter @mutalaa/anchors test
pnpm --filter @mutalaa/search test
pnpm --filter @mutalaa/content-schema test
pnpm --filter @mutalaa/reader-core test
pnpm --filter @mutalaa/mobile test
pnpm --filter @mutalaa/mobile run verify
pnpm lint
pnpm typecheck
pnpm --filter @mutalaa/reader-core run test:basarim
```

## Cihaz denemeleri (kullanıcı)
Claude Code uygulamayı çalıştırmaz ve görüntü almaz (CLAUDE.md, çalışma düzeni 3).

**İ-35 (Android, yerel meal seçimi):** iki varyantta uzun basış ve tutamaçlar, seçim olayının gelmesi, sistem "Kopyala"sı, klavyenin açılmaması, metnin değişmemesi, kaydırma, iki panelde kısa dokunuş, %200, satırların ikizle aynı kırılması, TalkBack. Hepsi geçen varyant yoksa "Seç" kipi kalır. İkinci varyant düzenlenebilir olduğu için sistem menüsünde "Kes" ve "Yapıştır" da görünebilir (metin değişmez); yalnız o varyant geçerse menüde kalmalarının kabulüne siz karar verirsiniz.

**İ-36 (Android, A25 kabulü):** arka plana dokunma, geri tuşu sırası, %40 ↔ %90, soğuk ve sıcak bağlantı, çip ve "Burada kal", Fihrist, başka uygulamaya yapıştırılan Arapça metnin sırası, 100'lük ölçüm, TalkBack (âyet sonu işaretinin okunup âyeti seçebilmesi dahil), %200 yazıda eylem çubuğunun kaydırılması, mushaf biçiminde panelde meal satırının yerinde açılması.

Bağlantı komutları (görüntüler `.tmp/a25/` altına, git dışı):
```bash
adb shell am start -W -a android.intent.action.VIEW -d "mutalaa-dev://q/2/255"
adb shell am start -W -a android.intent.action.VIEW -d "mutalaa-dev://q/2/255/3-7"
adb shell am start -W -a android.intent.action.VIEW -d "mutalaa-dev://q/2/300"
adb shell "am start -W -a android.intent.action.VIEW -d 'mutalaa-dev://q/2/255?panel=baglantilar'"
```

iOS listesi A33'tedir; yürütülmeden iOS desteği ilan edilmez (K-58 madde 11).

## Dikkat
- Çapa ayrıştırma ve biçimleme yalnız `packages/anchors` ile yapılır; elle dizgi birleştirilmez.
- Kopyaya `search_text`, glif kodu ya da çizim metni (`drawnText`) girmez.
- Kelime düğümleri normalde sayfa durduktan 700 ms sonra kurulur ve ekran okuyucuda kurulmaz; "Seç" kipi ikisini de beklemez.
- Panel sonuç parçaları paketteki kanonik metinden gelir; testlerde sentetik metin "Deneme" diye başlar.
- Alt sayfalar üst üste açılmaz; her sayfada görünür "Kapat" vardır; her jestin düğme karşılığı vardır.
- Derin bağlantı şeması `src/lib/env.ts`'den okunur, elle yazılmaz.
- Commit kapsamları `mobile` ve `reader-core`.

## İnsan adımları
- İ-34 tamam (28 Aralık 2026). İ-35 ve İ-36 tamam (29 Aralık 2026); sonuçlar [İnsan adımları](../06-insan-adimlari.md).

## Çıktılar
- `packages/reader-core/src/`: `selection.ts`, `turkish-words.ts`, `share.ts`, `backstack.ts`, `word-card.ts`, `links/`, testler ve `test:basarim`
- `apps/mobile/src/features/reader/`, `src/features/crossref/`, `src/features/dev-tools/` (meal prototipi ve ölçüm), `src/app/[...capa].tsx`
- İ-35 ve İ-36 sonuçları

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A25-secim-kelime-karti-baglantilar.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · Önceki: [A24](./A24-okuyucu-mushaf-c.md) · Sonraki: [A26](./A26-mushaf-a.md)
