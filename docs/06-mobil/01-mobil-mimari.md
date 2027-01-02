# Mobil mimari

> **Sürüm:** 2.5 · **Tarih:** 1 Ocak 2027 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) · [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek) · [K-09](../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji) · [K-15](../00-ozet/02-karar-defteri.md#k-15--hesap-ve-senkron-v1xte) · [K-17](../00-ozet/02-karar-defteri.md#k-17--arama-sqlite-fts5) · [K-21](../00-ozet/02-karar-defteri.md#k-21--i̇çerik-dağıtımı) · [K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları) · [K-28](../00-ozet/02-karar-defteri.md#k-28--ses) · [K-29](../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) · [K-30](../00-ozet/02-karar-defteri.md#k-30--eski-plandan-çıkarılanlar) · [K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme) · [K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi) · [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-55](../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22)

Bu dosya Expo uygulamasının iç yapısını tanımlar: klasörler, rotalar, durum yönetimi, veri erişimi, üç mushaf modunun çizimi, sağdan sola sayfalayıcı, performans bütçeleri, derleme türleri, hata yönetimi, hata izleme, erişilebilirlik ve dil. Ses ayrıntısı [Ses sistemi](./02-ses-sistemi.md), paket indirme ve silme ayrıntısı [Depolama yöneticisi](./03-depolama-yoneticisi.md) dosyasındadır. Ekranların görünüşü [Mobil ekranlar](../01-urun/03-mobil-ekranlar.md), okuma akışı [Okuma deneyimi](../01-urun/02-okuma-deneyimi.md) dosyasında anlatılır.

Kod örnekleri yön gösterir. Kitaplık API adları ilgili belgelerden alındı; belgede okunmayan imzalar "Doğrulanacak" diye işaretlidir.

---

## 1. Temel ilkeler

1. **Çevrimdışı önce.** Uygulama ilk açılıştan itibaren gömülü `core` paketiyle internetsiz çalışır. Ağ yalnız manifest, paket ve ses için kullanılır.
2. **İçerik salt okunur, kullanıcı verisi ayrı.** İçerik paketleri değişmeyen dosyalardır. Kullanıcının yazdığı her şey ayrı veritabanında durur ve içeriğe yalnız çapa ile bağlanır ([K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması)).
3. **Görünürlük istemcide de denetlenir.** Yayınlayıcı her derleme türü için ayrı paket ve ayrı, imzalı manifest üretir; kalite kapısını paket üretilmeden önce uygular. Uygulama kalite kapısını yinelemez; paketin derleme türünü ve kaynaklarını denetler ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 5, bölüm 10).
4. **Tek oynatıcı.** Ses tek bir durum makinesinden yönetilir ([K-28](../00-ozet/02-karar-defteri.md#k-28--ses)).
5. **Kişisel veri ve okuma içeriği telemetriye girmez** (bölüm 12).
6. **Mod değişse de veri kopmaz.** Üç mushaf modu aynı çapaları kullanır; vurgu ve notlar her modda görünür ([K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek)).

## 2. Platform ve sürümler

| Konu | Değer | Kaynak |
|---|---|---|
| SDK | Expo SDK 58 (`expo` 58.1.5; React Native 0.88.2, React 19.3.0). Alt sınır `expo` ≥ 58.1.4; SDK 59 betası kullanılmaz | [K-09](../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji), [Expo SDK 58](https://expo.dev/changelog/sdk-58) |
| Mimari | Yalnız Yeni Mimari (React Native 0.82'den beri) | [RN 0.82](https://reactnative.dev/blog/2025/10/08/react-native-0.82) |
| JS motoru | Hermes V1 (SDK 56'dan beri varsayılan) | [Expo SDK 56](https://expo.dev/changelog/sdk-56) |
| Asgari iOS | 16.4; iPhone 7, 6s ve ilk SE desteklenmez | [Expo SDK 56](https://expo.dev/changelog/sdk-56) |
| Asgari Android | Android 7 (minSdk 24). Çözüldü (21 Aralık 2026): `expo-build-properties` ile ayarlanır | [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 3 |
| Çalıştırma | Geliştirme derlemesi (dev client); Expo Go kullanılmaz | [K-09](../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji) |

Arayüz kitaplıkları [K-29](../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) ile sabittir: NativeWind v4 (v5 hâlâ ön sürüm ve "üretim için değil", [NativeWind v5](https://www.nativewind.dev/v5/getting-started/installation)), React Native Reusables (elle kurulur; alt sayfa bileşeni yok, [RN Reusables](https://github.com/founded-labs/react-native-reusables)), Reanimated 4, Gesture Handler. Alt sayfa kitaplığı TrueSheet'tir (`@lodev09/react-native-true-sheet` 4.2.3, yerel; [İ-33](../10-claude-code/06-insan-adimlari.md) denemesiyle seçildi). Eski plandaki expo-av, WatermelonDB, react-native-track-player ve react-native-fs kullanılmaz ([K-30](../00-ozet/02-karar-defteri.md#k-30--eski-plandan-çıkarılanlar)).

### 2.1 SDK 58 geçişinde bizi etkileyen değişiklikler

Kaynak: [Expo SDK 58 beta](https://expo.dev/changelog/sdk-58-beta).

| Değişiklik | Etkisi | Yapılacak |
|---|---|---|
| expo-audio kilit ekranında oynatma listesi (SDK 58.0.0) | `PlaylistEngine` varsayılan motor; kilit ekranında sonraki/önceki sure | [Ses sistemi](./02-ses-sistemi.md), bölüm 2 ve 4 ([K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme)) |
| expo-sqlite libSQL desteği kaldırıldı | Kullanmıyoruz | — |
| expo-sqlite `NativeArrayBuffer` yerine `ArrayBuffer` | Etkisi yok: Mushaf A yazı tipini paketten okumaz | — |
| Expo Router yerel sekmeler kararlı | Mini oynatıcı yuvasına uymaz; `expo-router/js-tabs` kullanılır | Çözüldü (22 Aralık 2026, bölüm 4) |
| Geliştirme araçları Node.js 22.13+, 24.3+ ya da 26+ ister (kararlı sürüm 15 Ekim 2026; [SDK 58](https://expo.dev/changelog/sdk-58)) | Geliştirme ortamı | [Yerel geliştirme](../02-mimari/04-yerel-gelistirme.md) |
| expo-sqlite için ajan becerisi (`npx @expo/agent-cli skills:sync`) | Yapay zekâ destekli geliştirmede kullanılır | İsteğe bağlı |

## 3. Klasör yapısı

Uygulama tek depodaki `apps/mobile` klasöründedir ([Proje yapısı](../02-mimari/03-proje-yapisi.md)).

```
apps/mobile/
├─ app.config.ts            derleme türüne göre ad, kimlik, eklentiler (bölüm 10)
├─ eas.json                 derleme ve güncelleme profilleri
├─ metro.config.js          Sentry, NativeWind, `.db`, `.sql` ve `.txt` uzantıları, `public`'te geliştirici kodunu ve vitrini çıkaran çözücü, gömülü `core` denetimi
├─ drizzle.*.config.ts      `user.db` ve `device.db` göç üretimi (`db:generate`)
├─ eslint.config.mjs        katman kuralları (aşağıda)
├─ assets/
│  ├─ db/core.db, core.json gömülü çekirdek paket ve künyesi (git dışı; `scripts/fetch-core.mjs` imzalı manifestten indirir)
│  ├─ fonts/                altı aile, 23 statik TTF (dosya adı PostScript adı), `loaded/` (çalışma anında yüklenen Mod A yazı tipi), `SHA256SUMS` ve `notices/` bildirimleri
│  └─ images/
├─ scripts/                 `fetch-core.mjs`, `verify.mjs`, `with-flavor.mjs`, üreteçler, prebuild ve EAS arşivi denetimleri (bölüm 3.1)
├─ test/                    Jest testleri, `test/node/` Node testleri ve `test/fixtures/` (göç, manifest, yer tutucu `core`)
└─ src/
   ├─ app/                  Expo Router rotaları; yalnız ekran ve yönlendirme
   ├─ features/
   │  ├─ reader/            Oku: Mushaf A/B/C, sayfalayıcı, seçim, kelime kartı, takip
   │  ├─ crossref/          kelime kartı, Bağlantılar paneli, geri dönüş çipi ve kırıntı izi (A25)
   │  ├─ audio/             expo-audio motoru, mini oynatıcı, Dinleme sayfası
   │  ├─ search/            Ara sekmesi
   │  ├─ library/           Kütüphane; `tafsir/` tefsir ekranı iskeleti (A24). Hadis ve Risale gezinmesi sonra
   │  ├─ notebook/          Defterim: yer imi, vurgu, not, hatim
   │  ├─ settings/          Ayarlar ekranları ve tercih deposu
   │  ├─ storage/           Depolama ekranı, indirme kuyruğu
   │  ├─ onboarding/        İlk açılış
   │  ├─ errors/            bulunamadı ve hata sınırı ekranları
   │  ├─ startup/           açılış sırası: MMKV, ayarlar, telemetri
   │  ├─ dev-tools/         Geliştirici ve Veri katmanı ekranları (`public` paketine girmez)
   │  └─ vitrin/            Tasarım vitrini (A22; `public` paketine girmez)
   ├─ db/                   `DbGate`, açılış sırası, bağlantılar, ATTACH yöneticisi, yazma yardımcısı, uzlaştırma, device.db Drizzle şeması, göçler (user.db şeması packages/content-schema'da)
   ├─ packs/                manifest istemcisi ve doğrulaması, açık anahtarlar, görünürlük kuralı, paket doğrulaması (indirme ve kurulum A29'da)
   └─ lib/                  `env`, `flags`, `fonts`, `errors`, `network`, `mutex`, `kv`, `query`, `i18n/`, `telemetry/`, `theme/`, `ui/` (`ui/reusables/` dahil)
```

Özellik klasörleri aynı kalıbı izler: `index.ts` dışa açık API'dir, içerik işe göre klasörlenir. Okuyucu A24 sonunda böyledir:

```
src/features/reader/
├─ index.ts             dışa açık API; diğer özellikler yalnız buradan alır
├─ components/          ReaderScreen, ReaderPage, PageView, AyahList, MealList, ReaderTopBar, PageNavButtons, ChipSlot …
├─ mushaf-a/            Medine düzeni (A26): çizim seçimi, MushafAPane, PageDrawing, PageLayer, jest, çizim sırası, cihaz kaydı
├─ mushaf-c/            Unicode metin: QuranText, AyahFlow, AyahMarker, Besmele
├─ pager/               sağdan sola sayfalayıcı: Pager, ReaderPager, mapping, turn, settle
├─ sheets/              SheetHost, SettingsSheet, SourceSheet, WordSheet
├─ selection/           "Seç" adımları, eylem çubuğu, kopyalanan metin (A25)
├─ link/                derin bağlantı çözümü ve ekranı, kelimenin metindeki yeri (A25)
├─ chain.ts             atlamanın zincire ve açık olanlara etkisi; kuralın kendisi `reader-core/backstack`
├─ fihrist/             FihristScreen, AddressField
├─ hooks/               useReader (Zustand deposu), useJump, içerik sorgu kancaları
├─ layout.ts            biçime ve genişliğe göre panel düzeni
└─ reading-position.ts  okuma konumunu okuma ve yazma
```

`mushaf-b/` (sayfa görseli, `ayah_box` katmanı) A40'ta eklenir; bugün yoktur. Mod A'nın yazı tipini `src/lib/mushaf-a-font.ts` yükler. Sorgu anahtarları `src/lib/query.ts` içindedir (bölüm 5).

`crossref`, `reader`'ı içe aktarmaz: sure adlarını, Arapça metin kutusunu, kopyalamayı ve atlamayı okuyucu verir. Okuyucunun deposu `crossref`'ten yalnız tip alır.

Kurallar:
- `src/app/` iş mantığı tutmaz. Rota dosyası bir özellik bileşenini çağırır.
- Özellikler birbirini yalnız `index.ts` üzerinden kullanır.
- Bağımlılık yönü `src/app → features → (db, packs, lib) → packages/*` şeklindedir. Ters yön ESLint `no-restricted-imports` ve `no-restricted-syntax` kurallarıyla engellenir ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 9).
- Bazı kitaplıkların tek sahibi vardır: `react-native-mmkv` yalnız `src/lib/kv.ts`, `@sentry/*` yalnız `src/lib/telemetry/`, `expo-network` yalnız `src/lib/network.ts` içinden kullanılır; `@react-native-community/netinfo` hiç içe aktarılmaz. `process.env` ve `extra` yalnız `src/lib/env.ts` içinden okunur. Sabit renk kodu ve ekrana sabit yazılmış metin de ESLint ile yakalanır.
- Platformdan bağımsız mantık `packages/*` içinde durur; web sonra aynı kodu kullanır.

| Paylaşılan paket | Mobildeki görevi |
|---|---|
| `packages/anchors` | Çapa ayrıştırma, biçimlendirme, doğrulama; derin bağlantı çözümü |
| `packages/content-schema` | Paket tablo tipleri; kullanıcı veritabanının Drizzle şeması |
| `packages/search` | Türkçe ve Arapça normalleştirme, FTS5 sorgu kurucu ([Arama](../03-veri/05-arama-fts5.md)) |
| `packages/reader-core` | SQL yürütücü arayüzü (`SqlExecutor`) ve HLC; A24'ten itibaren metin bölme ve bütünlük denetimi, `page_map` denetimi, sayfa yokken âyet bölümleri, meal sonucu, okuma konumu hesabı, yazılan adresin okunması, `resolveAnchor` ve içerik sorguları; A25'te seçim aralığı hesabı; A26'da Mod A'nın satırları, geometrisi, isabet testi ve jest geçişleri (`mushaf-a/`) |
| `packages/player` | XState oynatıcı makinesi ve motor arayüzü ([Ses sistemi](./02-ses-sistemi.md)) |
| `packages/ui-tokens` | Renk, tip ölçeği ve boşluk jetonları ([Tasarım sistemi](../01-urun/04-tasarim-sistemi.md)) |

```mermaid
flowchart TD
  R[src/app rotaları] --> F[src/features]
  F --> Z[Zustand depoları]
  F --> Q[TanStack Query]
  F --> X[XState oynatıcı aktörü]
  F --> L[Drizzle useLiveQuery]
  Q --> D[src/db: ContentDb, UserDb, DeviceDb]
  L --> D
  F --> P[src/packs: manifest, kurulum]
  P --> D
  X --> E[src/features/audio: AudioEngine (PlaylistEngine, SingleEngine)]
  D --> N1[expo-sqlite]
  E --> N2[expo-audio]
  P --> N3[expo-file-system]
  F --> N4[expo-font, expo-image]
  F --> K[packages]
```

### 3.1 Betikler

`apps/mobile/package.json` içindeki betikler `pnpm --filter @mutalaa/mobile run <betik>` ile çalışır.

| Betik | İş |
|---|---|
| `packages` | Mobilin bağlı olduğu çalışma alanı paketlerini derler. `postinstall`, `start`, `export:dev` ve `export:public` önce bunu çalıştırır |
| `fetch:core` | `scripts/fetch-core.mjs`: imzalı manifestten gömülü `core` çiftini alır ([Yerel geliştirme](../02-mimari/04-yerel-gelistirme.md) §6 adım 7) |
| `eas-build-post-install` | EAS kancası: `fetch-core.mjs --eas` ([Proje yapısı](../02-mimari/03-proje-yapisi.md) §7) |
| `gen:manifest-validator` | `manifest.schema.json` dosyasından `src/packs/manifest-schema.generated.js` üretir. Çıktı depodadır; güncel olduğunu Node testi bayt bayt denetler |
| `db:generate` | `user.db` ve `device.db` göçlerini drizzle-kit ile üretir; uygulanmış göç değiştirilmez |
| `verify` | Yer tutucu `core` ile `dev`, `internal` ve `public` paketlerini dışa aktarır, sonra Node testlerini koşar |

## 4. Rotalar (Expo Router)

```
src/app/
├─ _layout.tsx                         kök: sağlayıcılar, açılış kapısı, hata sınırı
├─ index.tsx                           `/` → `/oku`
├─ [...capa].tsx                       çapa derin bağlantısı; başka her yol "Bulunamadı"
├─ (tabs)/
│  ├─ _layout.tsx                      beş sekme + mini oynatıcı
│  ├─ oku/index.tsx
│  ├─ kutuphane/index.tsx
│  ├─ kutuphane/tefsir/[sure]/[ayet].tsx
│  ├─ kutuphane/hadis/[koleksiyon]/[no].tsx
│  ├─ kutuphane/risale/[kitap]/[...bolum].tsx
│  ├─ ara/index.tsx
│  ├─ defterim/index.tsx
│  ├─ ayarlar/index.tsx
│  ├─ ayarlar/gorunum.tsx              tema, yazı boyutları
│  ├─ ayarlar/mushaf.tsx               mushaf modu, sayfa çevirme yönü
│  ├─ ayarlar/okuyucu.tsx
│  ├─ ayarlar/depolama/index.tsx       Depolama yöneticisi
│  ├─ ayarlar/depolama/[packId].tsx    paket ya da okuyucu kaydı ayrıntısı
│  ├─ ayarlar/kaynaklar.tsx            Kaynaklar: atıf satırları ve açık kaynak bağımlılık listesi
│  └─ ayarlar/gelistirici/             yalnız dev ve internal: index, vitrin, veri-katmani, cizim-sinamasi, meal-secimi, baglanti-olcumu, mushaf-a
├─ not/[id].tsx                        not düzenleyici; kök düzeyinde tam ekran modal
├─ [...capa].tsx                       derin bağlantı, tek yakalayıcı rota: mutalaa://q/2/255, mutalaa://q/2/255/3-7 …
└─ onboarding/index.tsx
```

Ağacın tamamı ve eklemeleri (Fihrist, Oku içindeki tefsir, hatim modalı, diğer çapa türlerinin derin bağlantıları) [Mobil ekranlar §2](../01-urun/03-mobil-ekranlar.md#2-rota-ağacı) dosyasındadır. Not düzenleyici kök düzeyinde modal olduğu için okuyucudan açılınca sekme değişmez.

- **Kök sağlayıcı sırası:** `GestureHandlerRootView` → `SafeAreaProvider` → `ThemeProvider` (NativeWind değişkenleri) → `QueryClientProvider` → `DbGate` → `Stack`. `PortalHost` `Stack`'ten sonradır. A22'de `ThemeProvider` `vars()` taşıyan bir `View` çizer; bu `View` `PortalHost`'u da sarar, yoksa Dialog, Select ve Popover tema renklerini alamaz. `DbGate` veritabanları açılıp göçler bitmeden ekran çizdirmez (bölüm 6.2). Alt sayfa için kök sağlayıcı yoktur; TrueSheet'i okuyucudaki `SheetHost` kurar. `BottomSheetModalProvider` eklenmedi ve `@gorhom/bottom-sheet` kaldırıldı (27 Aralık 2026).
- **Açılış sırası:** `src/features/startup` modülü kök düzenin ilk içe aktarmasıdır. MMKV açılır, ayarlar okunur, ayarlar okunabildiyse ve hata raporu açıksa telemetri başlar (bölüm 12), sonra ayar değişikliği dinlenir. Sağlayıcılar bundan sonra çizilir. Aynı modül açılış ekranını tutar; onu `DbGate` veritabanları açılınca, kök hata ekranı da çizilince kaldırır.
- **Kök yığın:** `unstable_settings.anchor` değeri `(tabs)`'tir. `not/[id]` tam ekran modal, `hatim/yeni` modaldır. İç yığınlarda `anchor` yoktur.
- **Ayarlar sekmesi** (A24.6): İç yığınlarda `anchor` olmadığı için başka bir sekme, altında liste olmayan bir ayar ekranı açabilir. Tefsir ekranının "İndir" düğmesi Depolama ekranını böyle açar. `(tabs)/_layout` içindeki `tabPress` dinleyicisi, Ayarlar yığınının ilk rotası `index` değilse varsayılan davranışı durdurur ve `router.dismissTo('/ayarlar')` çağırır.
- **Derin bağlantı** ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10): Kök düzeyindeki tek yakalayıcı rota `[...capa].tsx` yolu `fromRoute` ile çapaya çevirir (`q/2/255/3-7` → `q:2:255:3-7`) ve `packages/anchors` ile doğrular; karakter aralığı `?aralik=` sorgusundadır ([Çapa şeması §11](../03-veri/01-capa-semasi.md#11-packagesanchors-api)). Biçim kesinleşti (MM-14). `?panel=baglantilar` rotada ayrılır. Derin bağlantı bir atlamadır. Açılış sırası duruma bağlıdır: bağlantı bekletilir ve okuyucu konumu okuduktan sonra işlenir; başlangıç yeri geri dönüş yığınına yazılır, hedef `useReader.jump` alanına yazılır (bölüm 5, "Sıçrama sözleşmesi") ve `router.replace('/oku')` çağrılır. Geçersiz ya da aralık dışı adres en yakın âyete yuvarlanmaz; Oku sekmesi açılır ve "Bağlantı geçersiz" uyarısı görünür. Geçerli adres `resolveAnchor` ile kurulu paketlerde aranır; sonuçları [Çapa şeması §6](../03-veri/01-capa-semasi.md#6-kararlılık-kuralları) tanımlar, ekrandaki karşılıkları [A25](../10-claude-code/asamalar/A25-secim-kelime-karti-baglantilar.md) A25.5 tablosundadır. A25 yalnız Kur'an adreslerini açar; diğer çapa türlerinin (`tf/…`, `rn/…`, `h/…`) çözümü aynı rotaya, hedef ekranlarıyla eklenir ([Mobil ekranlar §7](../01-urun/03-mobil-ekranlar.md#7-derin-bağlantılar)). `fromRoute` bugün yalnız üç yerel şemayı (`mutalaa`, `mutalaa-internal`, `mutalaa-dev`) çözer ([K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları)). Web gelince `/kuran/2/255` biçiminin bu çözücüye nasıl bağlanacağı web rotalarıyla birlikte A38'de kesinleşir ([belge çelişkileri](../10-claude-code/07-belge-celiskileri.md) BÇ-36).
- **Hata sınırı:** Kök düzen Expo Router'ın `ErrorBoundary` dışa aktarımını verir ("Yeniden dene", "Okumaya dön", "Uygulamayı yeniden yükle"). Ekran düzeyindeki sınır `(tabs)/_layout` ve `oku/_layout` içinde `unstable_settings.screenErrorBoundary` ile kurulur; Oku'daki ikinci düğme "Kütüphane'ye git"tir. Ekranlar kendi `ErrorBoundary`'sini vermez. "Yeniden dene" yalnız hata durumunu temizler. API `unstable` olduğu için davranış testle kilitlidir.
- **Mini oynatıcı** sekme çubuğunun üstünde durur. Çözüldü (22 Aralık 2026, MM-9): `expo-router/js-tabs` `Tabs` bileşeninin `tabBar` özelliğinde `MiniPlayerSlot` ile `BottomTabBar` alt alta çizilir ([A21](../10-claude-code/asamalar/A21-mobil-iskelet.md)). `MiniPlayerSlot` bugün boştur. `expo-router/native-tabs` bu yuvaya uygun değildir. Cihazda görünüm İ-30'da sınanır. Sekmeler A22'ye kadar yalnız metinlidir.
- **Alt sayfalar** (`SheetHost` A24'te kuruldu; TrueSheet, modal olmayan kullanım `dimmed={false}`): Tek bir `SheetHost` aynı anda tek alt sayfa açar. Yeni sayfa eskisinin yerini alır, üst üste yığılmaz ve her sayfada görünür bir "Kapat" düğmesi bulunur ([NN/g](https://www.nngroup.com/articles/bottom-sheet/)). Başlık ve "Kapat" TrueSheet'in `header` alanındadır; içerik altında kayarken yerinde kalır. Alt sayfanın Android geri tuşunu kitaplık dinler; TrueSheet'e `onBackPress` verilmez. Seçim ve zincir için uygulama tek ve sabit bir dinleyici kullanır; sıra alt sayfa, seçim, zincir, yönlendiricidir ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 8; A25). Okuyucudan ayrılınca sayfa kapanır. Bugünkü sayfalar Okuma ayarları ("Aa"), menü ("…") ve Kaynak'tır. A25 kelime kartını (%40) ve Bağlantılar panelini (%90) aynı sayfaya ekler (madde 5). Bağlantılar panelinin kendi iç geri yığını vardır.
- **Çip yuvası:** Okuyucu ekranının altında, mini oynatıcının hemen üstünde tek bir `ChipSlot` bulunur. Atlama zinciri açıkken (`useReader` geri dönüş yığını boş değilken) yuvayı "↩ Okuduğun yere dön" ve "Burada kal" tutar. Zincir yokken, takip kapalıysa ve çalan âyet ekranda değilse "Okunan âyete dön" çıkar ([Ses sistemi](./02-ses-sistemi.md), bölüm 7). İki çip hiçbir zaman birlikte görünmez ([Okuma deneyimi §9](../01-urun/02-okuma-deneyimi.md#9-atla-ve-dön)).
- **Kaynaklar ekranı.** Ayarlar › Kaynaklar çevrimdışı açılır ve iki bölüm gösterir. İçerik kaynakları bölümü her kaynağın adını, sürümünü, atıf satırını, kaynak bağlantısını ve varsa kaynağın kendi bildirimini listeler. Veri koddan gelmez: `core` ile kurulu paketlerin `attribution` tablolarındaki `title`, `version`, `required_credit`, `source_url` ve `notice_text` alanları birleştirilir; Yayınlayıcı atıf alanlarını kaynak kaydından aynen yazar (`atif_metni` → `required_credit`, `atif_url` → `source_url`; `notice_text` aynı adla; P-11 ve [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 4). Açık kaynak yazılım bölümü, derlemede `scripts/ci/list-licenses.mjs --json` çıktısından üretilen bağımlılık listesini (paket adı, sürüm, paketin bildirdiği lisans) gösterir; liste yalnız gösterilir. Okuyucunun "…" menüsündeki "Kaynak" bunun kısa hâlidir: Tanzil atfı, bağlantısı ve bildiriminin tam metni ile Amiri Quran'ın lisans metni. Ayrıntı [Yayın süreci](../07-yayin/01-yayin-sureci.md) §6 ve [İçerik paketleri](../03-veri/03-icerik-paketleri.md) §3.1'dedir.

## 5. Durum yönetimi

[K-29](../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) dört araç belirler. Her durum tek bir yerde yaşar.

| Durum | Yer | Kalıcılık | Örnek |
|---|---|---|---|
| Tercihler | Zustand `useSettings` + MMKV; senkrona girenler ayrıca `user.db` `setting` | Kalıcı | Tema, mushaf modu, yazı boyutları, ses kaydı (okuyucu) |
| Okuyucunun geçici durumu | Zustand `useReader` | Bellek | Açık sayfa ve üstündeki yer, "Sayfa \| Meal" sekmesi, açık alt sayfa, sıçrama isteği, geri dönüş yığını; seçim A25'te; Mod A'nın alan yüksekliği (`areaHeight`), yakınlaştırması (`zoom`) ve yazı tipi hatası (`fontFailed`) A26'da |
| Okuma konumu | `user.db` `reading_position` (cihaz başına; esas) + MMKV kopyası; atlama zinciri açıkken yazılmaz | Kalıcı | Son âyet ve karakter oranı |
| İçerik sorguları | TanStack Query; anahtar paket sürümünü içerir | Bellek önbelleği | Sayfanın âyetleri, meal, tefsir paragrafı |
| Kullanıcı verisi listeleri | Drizzle `useLiveQuery` | `user.db` | Vurgular, notlar, yer imleri |
| Manifest | TanStack Query; son bilinen kopya MMKV'de | Kalıcı | Paket kataloğu |
| İndirme kuyruğu | `device.db` `download_job` (kaynak) + Zustand (ekran) | Kalıcı | İlerleme, duraklatma |
| Oynatıcı | XState aktörü (uygulama boyunca tek) | Bellek; ses tercihleri MMKV'de | Çalan âyet, tekrar sayacı |
| Çalma ilerlemesi | Zustand `usePlayback` (100 ms'de bir yazılır) | Bellek | Kelime vurgusu |

Hangi ayarların senkrona girdiği [Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) dosyasında belirlenir. Cihaza özgü ayarlar (Yalnız Wi-Fi, otomatik temizlik) yalnız MMKV'de durur.

Tercihler `src/features/settings/schema.ts` içindeki alanlardır. Depo `store.ts` dosyasındadır.

| Alan | Değer | Varsayılan |
|---|---|---|
| `theme` | `sistem`, `kagit`, `ahar`, `gece` (`sistem`: açıkta Kâğıt, koyuda Gece) | `sistem` |
| `mushafRender` | `A`, `B`, `C`. Mod A çizilemezse değer korunur, sayfa Akan metinle çizilir (bölüm 7.4) | `C` (indirme gerektirmez, bölüm 7.4) |
| `readingLayout` | `mushaf`, `mushaf_meal`, `ayet_ayet` | `mushaf_meal` ([Okuma deneyimi §2](../01-urun/02-okuma-deneyimi.md)) |
| `mealId` | `elmalili`, `elmalili-sade` (gösterilecek meal). Pakette yoksa değer korunur, seçenek listelenmez ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 8) | `elmalili` (orijinal meal) |
| `panelsLinked` | açık ya da kapalı ("Panelleri bağla"; bölüm 8) | açık |
| `turnDirection` | `rtl`, `ltr` (sayfa çevirme yönü; arayüz yönü değil) | `rtl` |
| `arabicScale`, `turkishScale` | sayı; 1 = varsayılan, iki ayar ayrıdır | 1 |
| `reciterId` | metin ya da boş | boş |
| `hataRaporlari` | açık ya da kapalı ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 4) | açık |

Zustand `persist` kendi depolama sarmalayıcısıyla kullanılır (`createJSONStorage` değil). Kayıt anahtarı `ayarlar.tercihler`, sürüm 2'dir. Göç eski kayıttaki eksik alanı varsayılanla tamamlar: sürüm 0'da `hataRaporlari`, sürüm 0 ve 1'de `mealId` ve `panelsLinked`. Okuma sonucu `yuklemeDurumu` (`yeni`, `yuklendi`, `okunamadi`) alanında tutulur. Okunamayınca varsayılanlar geçerli olur ve hata raporu kapalı kalır:

| `okunamadiNedeni` | Davranış |
|---|---|
| `bozuk` | Sonraki yazma varsayılanları ve `hataRaporlari: false` değerini yazar |
| `ileri_surum` | Daha yeni sürümün kaydı; oturum salt okunur |
| `goc_hatasi` | Göç başarısız; oturum salt okunur |
| `kv_hata` | MMKV açılamadı; bellek yedeği kullanılır |

**Sıçrama sözleşmesi** (A24.6). Okuyucuda başka bir yere gitmenin tek yolu `useReader.jump` alanıdır.

- İsteyen taraf `{ anchor, view? }` yazar. `anchor` bir âyet çapasıdır (`q:2:255`). `view` gösterilecek metindir; verilmezse sayfanın ilk açıldığı metin kullanılır.
- `useJump` isteği ancak okuyucu ekranı öne gelince alır ve alanı boşaltır. Üstünü örten ekran (ör. Fihrist) o anda kapanmıştır; sayfalar kaydırılabilir durumdadır.
- `page_map` yoksa açıklama ekranı da isteği alır: konumu yazar ve sesli söyler; "Âyet âyet oku" oradan açılır.
- Bugün isteği Fihrist ve başka sayfada duran birleşik meal bağlantısı yazar. A25'teki derin bağlantılar da bunu kullanır.
- Bugün sıçrama geri dönüş yığınını doldurmaz. A25'te istek atlama ya da geçiş olduğunu da taşır: derin bağlantı, panel sonucu ve başka sayfadaki birleşik meal atlamadır; Fihrist geçiştir ve yığına yazmaz ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 8).

**Alan yüksekliği** (A26). `useReader.areaHeight` sayfa alanının kalıcı yüksekliğidir ve Mod A'nın satır boyunu belirler. Odak kipinin açtığı yer ile seçim çubuğunun ya da uyarının kapladığı yer geçici sayılır, değeri değiştirmez. "Sayfa | Meal" sekmesi gibi kalıcı parçalar sonradan gelse de sayılır. `moving` ve `sliding` parmağın ve çevirmenin sürdüğünü söyler; Mod A bu sırada sayfa çizmez (bölüm 7.1).

**Okuma konumu** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 6). Alanların anlamı ve oran hesabı [Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) §2'dedir. Uygulama kuralları:

- **Zaman.** Kayıt, sayfa ya da içerik durduktan 1 saniye sonra, uygulama arka plana geçince hemen yazılır. Tek bekleyen kayıt vardır; yeni konum eskisini iptal eder. Uygulama aniden kapatılırsa son kayıt garanti edilmez. A25'te okuyucudaki bütün yazımlar bu tek bekletme yolundan geçer; Fihrist hedefi ve kayıtsız açılıştaki bağlantı hedefi hemen yazılır ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 7).
- **Atlama zinciri** (A25; madde 7). Zincir varken hiçbir şey yazılmaz; süre dolması ve arka plana geçiş de. Yalnız "Burada kal" yazar. İlk atlamadan önce bekleyen konum yazılır.
- **Sıra.** Önce `user.db`, yazma başarılıysa MMKV. `user.db` hatasında MMKV değişmez. Okuyucu veritabanları açılınca çizilir ve konumu `user.db`'den eşzamanlı okur; MMKV kopyası yalnız `user.db` okunamazsa kullanılır. A25'te MMKV hatası kaydın sonucunu değiştirmez; kopyanın onarımı ve eski kayıtların okunması da [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 7'dedir.
- **Satırdan karaktere.** En üstteki görünen satır `onTextLayout` ile bulunur; süsler (âyet numarası, sure başlığı) çıkarılır, kalan metin kanonik metinle kod noktası düzeyinde karşılaştırılır. Fark varsa âyetin başına gidilir.
- **İki panel.** Tek kayıt vardır ve sürücü panelindir; "Panelleri bağla" kapalıysa son dokunulan panelindir.

MMKV yalnız `src/lib/kv.ts` içinden kullanılır. Çözüldü (22 Aralık 2026): örnek `createMMKV({ id: 'mmkv.default', recoveryStrategy: 'recover-on-error' })` ile oluşturulur ([react-native-mmkv](https://github.com/mrousavy/react-native-mmkv)). Kitaplığın varsayılanı bozuk dosyayı atar; bu, kapatılmış hata raporunu yeniden açardı. Kalan risk: dosya 4 bayttan küçükse ya da kurtarma başarısız olursa veri kaybolur ve `hataRaporlari` yeniden açık olabilir.

`query.ts` tek `QueryClient`'ı kurar, odak yöneticisini `AppState`'e, `onlineManager`'ı ağ modülüne (bölüm 11) bağlar. İçerik sorgusu `contentQuery` seçeneklerini kullanır ve anahtarı paket sürümüyle biter. Okuyucunun sorgu anahtarları `qk` içindedir (A24).

```ts
// src/lib/query.ts
import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { bindOnlineManager } from './network';

AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
bindOnlineManager();

// İçerik sorguları ağ beklemez ve paket sürümü değişene kadar bayatlamaz.
export const contentQuery = { networkMode: 'always', staleTime: Infinity, gcTime: 10 * 60_000 } as const;

export const qk = {
  manifest: (flavor: string) => ['manifest', flavor] as const,
  // İçerik anahtarı `core` sürümüyle biter; pageMap, surahs, juz, ayahs, lineLayout, pageLines, mealIds, meals, credit.
  ayahs: (first: number, last: number, coreVersion: string) =>
    ['kuran', 'ayetler', first, last, coreVersion] as const,
};

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 5 * 60_000 } },
});
```

Manifest sorgusu `src/packs/manifest.ts` içindeki `manifestQuery`'dir. MMKV'deki son geçerli kopyayla başlar; yeni manifest reddedilince ya da cihaz çevrimdışıyken o kopya kalır.

Oynatıcı aktörü kökte bir kez oluşur ve gezinmeden etkilenmez. Bileşenler `@xstate/react` `useSelector` ile yalnız ihtiyaç duydukları alanı okur. Ayrıntı [Ses sistemi](./02-ses-sistemi.md) dosyasında.

## 6. Veri erişimi

### 6.1 Veritabanı dosyaları

| Dosya | İçerik | Bağlantı | Yazma | Konum |
|---|---|---|---|---|
| `core` (`packs/core/<sürüm>/pack.db`) ve ATTACH edilen metin paketleri | Kur'an, meal, bağlantı indeksleri; `tefsir-elmalili`, `hadis-*`, `risale-*`, `kelime-kok` (QAC kaynaklı kök ve lemma ile Türkçe kelime anlamları) | Tek içerik bağlantısı; `core` `main` şemadır | Yok (`PRAGMA query_only`: uygulama düzeyinde engel) | `Paths.document/mutalaa/packs/` |
| `mushaf-b`, `ses-katalog`, `ses-zaman-{kayit}` paketleri | Görsel, ses kataloğu, âyet ve kelime zamanlaması (ses dosyaları paket dışında, aynadan) | Paket başına ayrı, yazması kapalı bağlantı (LRU, en çok 3) | Yok | Aynı |
| `user.db` | `bookmark`, `highlight`, `note`, `reading_position`, `hatim`, `hatim_page`, `collection`, `setting`, `vocab`; yalnız yerel `outbox`, `sync_state` | Drizzle | Var; WAL | `Paths.document/mutalaa/db/` |
| `device.db` | `installed_pack`, `download_job`, `audio_file` | Drizzle | Var; WAL | Aynı |

`device.db` cihaza özgü kayıtları tutar. Senkrona girmez ve yedekten geri dönüldüğünde diskle uzlaştırılır ([Depolama yöneticisi](./03-depolama-yoneticisi.md)). Kullanıcı veritabanı v1'den itibaren senkrona hazır şemayla kurulur ([K-15](../00-ozet/02-karar-defteri.md#k-15--hesap-ve-senkron-v1xte)).

expo-sqlite iki yerde bizi doğrudan etkiler. `openDatabaseAsync(databaseName, options, directory)` özel bir klasörde veritabanı açar. `enableFTS` yapılandırma seçeneği varsayılan olarak açıktır ve Android ile iOS'ta FTS5'i etkinleştirir. Web derlemesinde FTS yoktur ([expo-sqlite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite.md)).

### 6.2 Açılış sırası

```mermaid
sequenceDiagram
  participant A as Açılış ekranı
  participant K as kv (MMKV)
  participant DB as src/db
  participant UI as Oku
  participant P as src/packs
  A->>K: tema, mod, son konum (eşzamanlı okuma)
  A->>DB: user.db ve device.db göçleri
  A->>DB: core içe aktarımı (yalnız ilk açılışta ya da yeni gömülü sürümde)
  A->>DB: içerik bağlantısını aç, query_only
  A->>UI: son sayfayı çiz, açılış ekranını kaldır
  UI-->>P: boşta: uzlaştırma, manifest kontrolü, kuyruğu sürdürme
```

Sıra `src/db/open.ts` içindedir. `DbGate` hatayı kök hata sınırına verir; "Yeniden dene" kapıyı yeniden kurar ve her şeyi baştan açar. Yeni açılış, önceki bağlantılar kapandıktan sonra başlar; bitmeyen bir sorgu için en çok 5 saniye beklenir. Uzlaştırma (`src/db/reconcile.ts`) ilk kareden sonra koşar; hatası bildirilir ve uygulamayı durdurmaz. Manifestin ne zaman isteneceği ve kuyruk A29'dadır.

**Gömülü `core`** ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 7). Varlık `assets/db/core.db` ve `assets/db/core.json` çiftidir. `core.json` `version`, `sha256`, `size_bytes`, `manifest_generated_at`, `manifest_digest` ve `fixture` alanlarını taşır. Uygulama ikisini `src/db/core-asset.ts` içinde sabit `require()` ile okur; `app.config.ts` okumaz. İçe aktarım `src/db/embedded-core.ts` içindedir ve `expo-asset` ile elle yapılır: varlık `tmp/core-gomulu.part` dosyasına kopyalanır, boyutu ve sha256 değeri `core.json` ile karşılaştırılır, dosya `validatePack` denetiminden geçer, sonra `packs/core/<sürüm>/pack.db` adını alır ve `installed_pack` satırı yazılır. Bir adım geçmezse uygulama açılmaz (`core_missing`). Kurulu `core` sağlamsa ve aynı sürüm ile özetteyse ya da indirilmiş ve daha yeniyse kopyalama yapılmaz. Yeni sürüm kendi klasörüne yazılır; eskisi uzlaştırmada silinir. `SQLiteProvider` `assetSource` kullanılmaz: sürümlü yol ve özet denetimi vermez. `.db` uzantısı Metro varlık listesine eklenir.

`dev` derleme türünde dosya yoksa EAS kancası sentetik yer tutucu yazar (`fixture: true`). `internal` ve `public` yer tutucuyu paketleme anında ve açılışta reddeder. Metro ayrıca başka derleme türünün `core` paketini paketlemez (`pack_meta.flavor`).

### 6.3 İçerik bağlantısı ve ATTACH yöneticisi

Metin paketleri tek bağlantıda ATTACH edilir, böylece arama ve bağlantı sorguları paketler arasında birlikte çalışır ([Sözlük](../00-ozet/03-sozluk.md)). expo-sqlite belgesi ATTACH ile açılan şemaların değişiklik olaylarında ayrı adla göründüğünü yazar ([expo-sqlite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite.md)).

Kurallar ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 2):
- `core` bağlantının `main` şemasıdır; ona ek olarak en çok 8 metin paketi ATTACH edilir.
- `PRAGMA query_only` uygulama düzeyinde yazma engelidir; gerçek salt okunurluk değildir ([SQLite](https://www.sqlite.org/pragma.html#pragma_query_only)). Bağlantı her açılışta değeri uygular ve geri okur.
- Dosya yolu yalnız `(pack_id, sürüm)` çiftinden üretilir (`src/db/paths.ts`); dışarıdan yol kabul edilmez. SQLite olmayan dosyayı oluşturduğu için açmadan ve bağlamadan önce dosyanın var ve dolu olduğu denetlenir (`src/db/readonly.ts`).
- `use(packs, (sql, schemas) => …)` paketleri sorgu boyunca kiralar. LRU yalnız kiralanmamış paketi ayırır; süren sorgu bitmeden DETACH yapılmaz.
- Paketlerin hepsi kiralıysa sıradaki sorgu bir kira bitene kadar bekler. Aynı paketin yeni sürümü istenirse eski sürümün sorguları biter, eskisi ayrılır, yenisi bağlanır.
- Bir sorgu en çok 8 paket ister, `core`'u ve aynı paketi iki kez istemez; daha çok paket gruplar hâlinde sorgulanır. `use` iç içe çağrılmaz: kendi kirasını bekler.

```ts
// src/db/content.ts (dışa açık yüz)
export const MAX_ATTACHED = 8;     // `main` (core) dışında; SQLite'ın varsayılan sınırı 10'dur

/** Şema adı parametre olamaz; yalnız denetlenmiş paket kimliğinden üretilir: 'kelime-kok' → 'p_kelime_kok'. */
export function schemaOf(packId: string): string;

export class ContentDb {
  static open(coreVersion: string): Promise<ContentDb>;
  readonly sql: SqlExecutor;       // yalnız `core` (`main`) isteyen sorgular; arayüz packages/reader-core'dadır
  get attachedPacks(): string[];   // `core` hariç; en uzun süredir kullanılmayan önce
  use<R>(
    packs: readonly PackRef[],     // { packId, version }
    query: (sql: SqlExecutor, schemas: string[]) => Promise<R>,   // `schemas` `packs` sırasındadır
  ): Promise<R>;
  close(): Promise<void>;
}
```

- Kiralama ve LRU `src/db/lease-pool.ts` (`LeasePool`) içindedir. `ContentDb` ve `PackConnections` aynı sınıfı kullanır.
- Mushaf ve ses paketleri ATTACH edilmez. Aramaya ve birleştirmeye girmedikleri için `src/db/packs.ts` (`PackConnections`) onları yazması kapalı kendi bağlantılarıyla açar; aynı anda en çok 3 paket açık kalır (LRU).
- Risale kitap başına paket olduğunda (`risale-{kitap}`) metin paketi sayısı ATTACH sınırını aşabilir. Arama bu durumda paketleri gruplar hâlinde sorgulayıp sonuçları birleştirir. Bu maliyet Açık soru; [Arama](../03-veri/05-arama-fts5.md) dosyasıyla birlikte ölçülecek.
- İçerik sorguları `packages/reader-core` içinde parametreli SQL olarak yazılır. Drizzle'ın SQLite tablo tanımında ATTACH şema öneki desteği görünmüyor (Doğrulanacak); bu yüzden Drizzle yalnız `user.db` ve `device.db` için kullanılır.
- Salt okunur açmanın daha sıkı yolu URI biçimli dosya adıdır (`mode=ro`, `immutable=1`). Çözüldü (23 Aralık 2026): expo-sqlite'ın yerel derlemesinde URI desteği yoktur; bu kısıt bilinerek kabul edilir ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 2, [A23 Tedarik](../10-claude-code/asamalar/A23-cihaz-veri-katmani.md#tedarik)).

### 6.4 Kullanıcı ve cihaz veritabanı

```ts
// src/db/user.ts (özet)
import * as schema from '@mutalaa/content-schema/user';

export async function openUserDb(): Promise<UserDb> {
  const client = openDatabaseSync('user.db', { enableChangeListener: true }, nativePath(dbDir()));
  client.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const db = drizzle(client, { schema });
  await applyMigrations(db, migrations, 'user');   // src/db/migrate.ts
  ensureDeviceId(db);                              // sync_state.device_id, ilk açılışta
  return db;                                       // hata olursa bağlantı kapatılır
}
```

- **Göçler** ekran çizilmeden önce `src/db/migrate.ts` içinde uygulanır; `useMigrations` kullanılmaz. Bekleyen göçler tek işlemdedir: biri hata verirse şema, satırlar ve göç tablosu değişmeden kalır ve `migration_failed` doğar.
- **Yazma** yalnız `src/db/write.ts` ile yapılır: `writeUser(db, (writer) => …)`. `writer` `insert`, `update` ve `remove` (yumuşak silme) verir; HLC ve ortak sütunlar aynı işlemde yazılır ([Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) §2). Görev eşzamanlıdır; `Promise` döndüren görev hatadır ve işlem geri alınır.
- `useLiveQuery` canlı sorgu için `enableChangeListener: true` ister. `.sql` göçleri metin olarak içe aktarılır: Babel'de `inline-import`, Metro'da `sourceExts` ([React Native Relay](https://reactnativerelay.com/article/building-offline-first-react-native-apps-2026-expo-sqlite-drizzle-orm-sync-strategies)). Aynı yol `.txt` lisans metinleri için de kullanılır (A24, A26): Amiri Quran'ın ve DigitalKhatt Old Madina'nın lisans metni `assets/fonts/notices/` altındaki dosyalardan `src/lib/font-notice.ts` ile gelir, koda yazılmaz.
- Bir karşılaştırmaya göre WAL ve toplu işlem, kitaplık seçiminden daha çok fark yaratır ([PowerSync](https://powersync.com/blog/react-native-database-performance-comparison)); expo-sqlite belgesi de yeni veritabanlarında WAL önerir.
- `device.db` aynı kalıpla, değişiklik dinleyicisi olmadan açılır (`src/db/device.ts`). Şeması [Depolama yöneticisi](./03-depolama-yoneticisi.md) dosyasındadır.
- Kullanıcı kaydı içeriğe çapa ve `content_hash` ile bağlanır. Okuma konumu her sayfa değişiminde değil, sayfa durduktan 1 saniye sonra ya da uygulama arka plana geçince yazılır (bölüm 5). Atlama zinciri açıkken (`useReader` geri dönüş yığını boş değilken) `reading_position` ve MMKV kopyası yazılmaz. "Burada kal" zinciri bitirir ve bulunulan yeri yazar; "↩ Okuduğun yere dön" başlangıca döner ([Okuma deneyimi §9](../01-urun/02-okuma-deneyimi.md#9-atla-ve-dön)).

## 7. Mushaf çizimi

Üç çizim yolu [K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek) ile karara bağlıdır. Okuma düzeni ayrı bir eksendir: "Mushaf", "Mushaf + Meal" ve "Âyet âyet". Bu üçlü Quran.com'un üç okuma tercihinden alınmıştır ([QuranReader.ts](https://github.com/quran/quran.com-frontend-next/blob/production/types/QuranReader.ts)). Âyet âyet düzeni her zaman Mod C'nin Unicode metnini kullanır; Quran.com da âyet âyet ve meal modlarında tek bir Unicode font kullanır.

| | A · Medine düzeni | B · Türk hattı | C · Akan Unicode |
|---|---|---|---|
| Kaynak | `core`: Tanzil metni + `page_line`, `page_layout` | `mushaf-b`: sayfa görselleri + `ayah_box` | `core`: Tanzil metni |
| Font ya da görsel | DigitalKhatt Old Madina; tek dosya, çalışma anında yüklenir ([K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)) | expo-image | Amiri Quran ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 10) |
| Kelime seçimi | Var (kelime başına) | Yok | Var (kelime parçası başına) |
| Âyet vurgusu | Kelime zemini | `ayah_box` katmanı | Metin parçası zemini |
| Ekran okuyucu | Âyet başına öğe taşıyan kardeş katman | Âyet başına etiket | Doğrudan metin |
| Kullanılabilirlik | `core` iki tabloyu tam taşıyorsa ve bayrak açıksa | `mushaf-b` paketi kurulunca | Her zaman |

Ortak sözleşme (hedef). Bu dosya A24 ve A26'da yazılmadı. Vurgu girdisi Mod C'de `mushaf-c/AyahFlow.tsx` içindeki `AyahHighlight`'tır (`activeAyah`, `activeWord`, `onWordPress`); Mod A'da `activeAyah` ve seçim deposudur. Mod A'nın kullanılabilirliğine `mushaf-a/drawing.ts`, önceden hazırlığına `mushaf-a/draw-queue.ts` bakar.

```ts
// packages/reader-core/src/render.ts (henüz yok)
export type AyahAnchor = `q:${number}:${number}`;
export type WordAnchor = `q:${number}:${number}:${number}`;

export interface HighlightInput {
  activeAyah?: AyahAnchor;        // sesle okunan âyet
  activeWord?: WordAnchor;        // yalnız kelime zamanlaması olan kayıtlarda, kelimeTakibi açıkken
  selection?: { from: WordAnchor; to: WordAnchor };
  user: { anchor: string; color: string; label: string }[]; // vurgular; renk tek başına anlam taşımaz
}

export interface MushafRenderer {
  readonly mode: 'A' | 'B' | 'C';
  isAvailable(page: number): Promise<boolean>; // paket cihazda mı
  prefetch(page: number): Promise<void>;       // satırları ya da görseli hazırlar
}
```

**Kelime kartı ve `kelime-kok` paketi.** QAC kaynaklı kök ve lemma verisi ile Türkçe kelime anlamları `core` paketinde değil, ayrı `kelime-kok` paketindedir ([İçerik paketleri §1](../03-veri/03-icerik-paketleri.md#1-paket-listesi), §3.3). Paket bütün derleme türlerinde yer alır; boyutu yüzünden ayrı ve isteğe bağlı bir pakettir. Kart iki durumda da çalışır:
- Paket kuruluysa Arapça kelime, Türkçe anlam, kök, lemma, "Bu kök Kur'an'da N yerde geçer" satırı ve "Kökü incele" görünür.
- Paket kurulu değilse Arapça kelime, konumu ve eylemler görünür. Türkçe anlam, kök satırı, sıklık ve "Kökü incele" boşluk bırakmadan gizlenir; kartta eksiklik uyarısı gösterilmez. Bağlantılar paneli ise "Kelime bilgisi paketi yüklü değil · İndir" satırını gösterir ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 5).

Kök ve lemma türündeki bağlantılar (`kok`, `lemma`) ve Ara sekmesindeki kök araması da aynı veriden türediği için yalnız paket kuruluyken görünür. Bu bağlantıların `core` yerine `kelime-kok` ile dağıtılması [İçerik paketleri](../03-veri/03-icerik-paketleri.md) ile uyumlanmalı.

### 7.1 Mod A · Medine düzeni

Bu bölüm [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) kararının uygulamasıdır. Kod [A26](../10-claude-code/asamalar/A26-mushaf-a.md) ile yazıldı (1 Ocak 2027): `src/features/reader/mushaf-a/`, `src/lib/mushaf-a-font.ts` ve `packages/reader-core/src/mushaf-a/`. Android kabulü İ-38'i bekler. Adımlar, kapılar ve ölçümler aşama dosyasındadır.

**Ne gösterir.** 604 sayfa, basılı Medine mushafının (1405 baskısı) satır bölünmesiyle çizilir. Metin Tanzil'dir. Harf biçimleri ve kelime aralıkları baskıyla birebir değildir. Tecvid renkleri v1'de yoktur (`tecvidRenkleri` kapalı).

**Yazı tipi.** `DigitalKhattOldMadina-VF.ttf` (SIL OFL 1.1; kayıt `digitalkhatt-old-madina-font`, [Kaynaklar §3.1](../04-icerik/01-kaynaklar.md#31-kuran-metni-fontlar-ve-mushaf-düzeni)). Dosya değiştirilmez, varsayılan örneği (`wght=400`) kullanılır. Uygulamayla gelir, çalışma anında yüklenir; `expo-font` eklentisine girmez. Dosya ve OFL metni üç derlemede de pakettedir; metin "Kaynak" alt sayfasında görünür. QPC yazı tipleri kullanılmaz (dağıtım izni belirsiz). `test/node/bundle.test.mjs` depodaki ve paketlerdeki her yazı tipini (WOFF ve WOFF2 dahil) `assets/fonts/SHA256SUMS` listesiyle karşılaştırır.

**Veri.** Satırlar `core` içindeki `page_line`'dan, düzen ve ölçüm profili tek satırlık `page_layout`'tan okunur ([İçerik paketleri §3.2](../03-veri/03-icerik-paketleri.md)). Uygulama `page_layout`'taki düzen kimliğini ve yazı tipi özetini kendi yazı tipiyle karşılaştırır.

**Çizim metni.** Saklanan metin değişmez (K-26): kopyalama, arama, çapa, ofset ve ekran okuyucu her zaman `unit.text`'i kullanır. Yalnız ekranda:
- Durak ve sekte işareti (U+06D6–U+06DC) kelimeye boşluksuz bitişir; secde işareti (U+06E9) normal boşlukla ayrı kalır. Mod A'da U+00A0 kullanılmaz, çünkü yazı tipinde yoktur.
- 350 kelimelik kapalı listede işaretler yazı tipi yazarının yazımıyla çizilir: 339 kelimede küçük mimden önceki tenvin tek hareke olur, 11 kelimede yazarın kod noktaları kullanılır. Bu kelimelerde ekrandaki işaret Tanzil'dekinden farklıdır. Liste testle sabittir; ekleme yeni karar ister.
- Bilinen fark: basılı mushaf açık ve üst üste tenvini ayırır; Tanzil'de tek kodlama olduğu için Mod A da Mod C gibi tek biçim çizer.

**Âyet sonu işareti.** Kelimenin âyet sonu olup olmadığı `quran_word`'den bulunur. O âyet sonraki satırın `start_mark_ayah` değeriyse işaret orada, ilk kelimeden önce çizilir; değilse son kelimenin ardındadır. İşaret her zaman kendi âyetinin çapasını taşır.

**Geometri.** Temel yazı boyutu bütün sayfalarda ortaktır: sütun genişliği 17,2 em'dir. Kural `packages/reader-core` içindeki `rowLayout` işlevidir.
- Sığmayan satırda önce öğeler arasındaki boşluk 0,2 em'den 0,15 em'e daralır, sonra yalnız o satırın yazısı küçülür (en çok %16); harfler yatay ölçeklenmez.
- Dar satırda öbekler arasına eşit boşluk eklenir ve satır sütunu doldurur: `(sütun − doğal genişlik) / (k − 1)`, en çok 2,4 em. İşaret önündeki kelimeyle tek öbektir. `centered` satır ortalanır, boşluk eklenmez.
- Satır yüksekliği kullanılabilir yüksekliğin 1/15'idir; harekelerin sığacağı alt sınırın altına inmez, o zaman sayfa dikey kayar. Sekiz satırlı 1. ve 2. sayfa dikey ortalanır; sayfaları, kendi satırları daha çok yer istemedikçe bölmeden yüksek değildir. Yükseklik kalıcı alandan alınır (`areaHeight`, bölüm 5).
- Sure başlığı, besmele ve âyet sonu işareti de aynı yazı tipiyle çizilir; sure başlığı tek satırlık yalın biçimdedir.
- Seçili ve etkin kelimelerin zemini ayrı katmandadır ve bütün satırların altındadır; üst satırdan sarkan harfleri örtmez. Seçili kelime ayrıca alt çizgi taşır.

**Önceden çizim** (`draw-queue.ts`). Bir sayfanın çizilmesi orta sınıf telefonda 164 ms'yi bulur (P95). Bu yüzden açık sayfa hemen, sonraki ve önceki sayfa okur dururken 300 ms arayla çizilir. Parmak, kayma ya da çevirme sürerken çizim başlamaz. Dururken en çok üç çizili sayfa kalır: her biri kelime başına bir `Text` tutar. Uzağa atlanınca sayfa önceden çizilmemiştir; yer tutucu görünür.

**Yön.** Öğeler okuma sırasıyla verilir. Satır `direction: 'ltr'` ve `flexDirection: 'row-reverse'`, her metin `writingDirection: 'rtl'` taşır. `I18nManager` kullanılmaz; sıra başka yerde çevrilmez.

**Koordinat ve isabet.** Her kelime ve işaret ayrı `Text`'tir; yeri, parmak değince yalnız o satır için ekrandaki yerleşimden okunur (`measureLayout`) ve yakınlaştırılmamış sayfa koordinatındadır. Jest dinleyicisi dönüşümsüz dış görünümdedir. Dönüşüm, geometri ve `hitTest` `packages/reader-core` içinde saf işlevlerdir. Yerler saklanmaz; satır yeni boyutuyla henüz yerleşmediyse dokunma yok sayılır.
1. Satır, y'nin düştüğü banttır. Sayfanın üstü, altı, başlık ve besmele kelime seçmez.
2. Kelimenin ve işaretin alanı en az 48 dp genişliktedir; işaret ayrı hedeftir.
3. Nokta hiçbir alana girmiyorsa seçim yapılmaz.
4. Birden çok alana giriyorsa merkeze uzaklığı kendi yarı genişliğine oranla en küçük olan kazanır; eşitlikte okuma sırasında önce gelen.

48 dp yükseklik normal görünümde sağlanmaz (360 × 640 dp telefonda satır yaklaşık 36 dp). Bu açık istisnadır; karşılığı yakınlaştırmadır.

| Hareket | Sonuç |
|---|---|
| Kelimeye kısa dokunma | [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 2 |
| İşarete kısa dokunma | O âyeti seçer, eylem çubuğunu açar. "Seç" kipinde başlangıç varsa âyetin son kelimesi bitiş olur |
| 350 ms dolmadan kayma | Sayfa çevirme ya da kaydırma |
| 350 ms basılı tutma, sonra sürükleme | Seçim başlar ve genişler; sayfa çevirme iptal olur |
| İkinci parmak | Seçim iptal olur, yakınlaştırma başlar (1–3 kat) |

"Seç" düğmesi ile "Büyüt" ve "Küçült" düğmeleri jestlerin karşılığıdır. Büyüteç simgeli iki düğme sayfa numarasının yanındadır ve yarım kat adımla çalışır. Yanlarında "Sonraki sayfa" sığmayacak kadar dar ekranda sayfa düğmeleri iki satıra geçer. Büyükken sürükleme sayfayı taşır ve çevirmez; yeni sayfa normal boyutta açılır.

**Reanimated ve bellek.** Reanimated, animasyon stili bağlanan görünümü bağlandığı andaki alt ağacıyla birlikte, görünüm atıldıktan çok sonra da tutar. Büyük alt ağacı olan bir görünüm animasyonlu yapılacaksa stil boş görünüme bağlanır, içerik hemen ardından konur (`MushafAPane` `FingerPane`; 604 sayfada ortalama bellek 406 MB'tan 291 MB'a indi).

**Yazı tipi yükleme.** Beklerken yer tutucu görünür; yanlış yazı tipiyle sayfa gösterilmez. Tek istek paylaşılır, eski sayfanın sonucu yenisini etkilemez. Yüklemeden önce dosyanın boyutu denetlenir; boş ya da yarım kopya hata sayılır. Hatada Mod C ve kısa bir açıklama gelir. Medine düzenini yeniden seçmek yazı tipini yeniden dener.

**Erişilebilirlik.** Çizim katmanı ekran okuyucudan gizlidir; ekran okuyucu açıkken jestler kapalıdır. Kardeş katmanda âyet başına bir öğe vardır.

| | Android | iOS |
|---|---|---|
| Âyet öğesi | Türkçe adres ve "Arapça metin bu sürümde seslendirilmiyor"; Arapça metin ağaca konmaz | Türkçe adres ve `accessibilityLanguage="ar"` ile Tanzil metni |
| "Seç" kipinde kelime | Türkçe adres ve kelime sırası | Aynısı, Arapça kelimeyle |

Android'de Arapça, [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 13'teki yerel ek gelince eklenir. Âyet öğesine basmak âyeti seçer, öğe yerinde kalır ve "… seçildi" duyurulur. Kelime öğeleri yalnız "Seç" düğmesine basılınca kurulur. Ekran okuyucu açıkken sayfa kaydırılır, yakınlaştırma düğmeleri görünmez.

**Cihaz kaydı** (`trace.ts`). Dokunulan yer, bulunan çapa ve sayfanın bekleme süresi telefonun kaydına yazılır; yalnız `gelistiriciMenusu` bayrağı açıkken. Metin yazılmaz. İ-38 ölçümleri bu kayıttan okunur.

### 7.2 Mod B · Türk hattı

`mushaf-b` paketi sayfa görsellerini ve `ayah_box` kayıtlarını taşır. Koordinatlar görsel piksel uzayındadır; bir âyet satır başına bir kutu olmak üzere birden fazla kutu taşır. Yaklaşım Quran for Android'den alınmıştır; onun veri biçimi bu çalışmada doğrulanmadı.

```tsx
// src/features/reader/mushaf-b/MushafImagePage.tsx (özet)
type Box = { ayah: AyahAnchor; seq: number; x: number; y: number; w: number; h: number };

export function MushafImagePage({ page, uri, imgW, imgH, boxes, active, onAyahPress }: Props) {
  const { width } = useWindowDimensions();
  const scale = width / imgW;
  const tokens = useThemeTokens();
  return (
    <Pressable onPress={(e) => {
      const { locationX: x, locationY: y } = e.nativeEvent;
      const hit = boxes.find((b) => x >= b.x * scale && x <= (b.x + b.w) * scale
                                  && y >= b.y * scale && y <= (b.y + b.h) * scale);
      if (hit) onAyahPress(hit.ayah);
    }}>
      <Image source={{ uri }} style={{ width, height: imgH * scale }} contentFit="contain"
             tintColor={tokens.pageInk} accessibilityIgnoresInvertColors />
      {boxes.filter((b) => b.ayah === active).map((b) => (
        <View key={`${b.ayah}:${b.seq}`} pointerEvents="none" style={{
          position: 'absolute', left: b.x * scale, top: b.y * scale,
          width: b.w * scale, height: b.h * scale,
          backgroundColor: tokens.audioHighlight, borderBottomWidth: 2, borderColor: tokens.accent,
        }} />
      ))}
    </Pressable>
  );
}
```

- **Tema.** Brif koyu temada görüntünün ters çevrilmesini ister. İki yol var. Birincisi, sayfalar saydam zeminli mürekkep maskesi olarak paketlenir ve expo-image `tintColor` ile temanın metin rengine boyanır; renkli tezhip bu yolda tek renge iner. İkincisi, renk ters çevirme filtresi kullanılır; React Native `filter` desteği platforma göre Doğrulanacak. Görsel biçimi A40'ın tedarikinde seçilen kaynağa bağlı olduğu için Açık soru (MM-7).
- **Seçim.** Kelime seçimi yoktur ([K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek)). Kelime aralığına yapılmış kullanıcı vurguları bu modda âyet kutusunun kenarında bir işaretle gösterilir.
- **Yakınlaştırma.** Kıstırma ile yakınlaştırma kutu katmanını da aynı dönüşümle büyütür. Taranmış görseller tema, seçim ve net yakınlaştırma özelliklerini kaybeder ([araştırma raporu](../09-kaynakca.md)).
- **Bellek.** Aynı anda en fazla üç çözülmüş sayfa tutulur (açık sayfa ve iki komşu).

### 7.3 Mod C · Akan Unicode

Mod C sayfa sınırlarını (`page_map`) korur ve satırları akıtır; basılı mushafın satır düzenini kopyalamaz ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 3). Sayfa, Medine sayfasındaki âyetlerden oluşur; sığmayan sayfa kendi içinde dikey kayar.

```tsx
// src/features/reader/mushaf-c/AyahFlow.tsx (özet). `QuranText` kutusu: selectable={false} (Android 15+ çizimi),
// overflow 'visible', iki yanda ve altta yazı boyutunun en az %10'u pay, writingDirection 'rtl', textAlign 'justify',
// lineHeight = fontSize * 2.2 (jetondan).
<QuranText>
  {ayahs.map(({ anchor, parts }) => (
    <Text key={anchor}>                      {/* etkin âyet bir `Text` daha ile sarılır: yalnız zemin tonu */}
      {parts.map((p) =>
        p.kind === 'sus'
          ? p.role === 'ayet-sonu' ? <AyahMarker ayet={p.ayet} active={anchor === activeAyah} /> : p.text
          : p.word === null || screenReader ? p.text   // boşluk ve işaretler de parçadır; araya boşluk eklenmez
          : <Text key={p.word} onPress={() => onWordPress?.(p.word)}   // kısa dokunuş: kelime kartı
              style={p.word === activeWord ? styles.activeWord : undefined}>{p.text}</Text>)}
    </Text>
  ))}
</QuranText>
// activeWord: zemin + alt çizgi. Etkin âyette metin yalnız zemin tonuyla belli; alt çizgi yalnız âyet sonu
// işaretindedir (BÇ-107).
```

- **Metin bütünlüğü** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 1). Çizimin kaynağı `unit.text`tir. Kanonik metin, çizim parçaları ve çapa ayrı modellerdir. Parçalar metni eksiksiz, sırayla ve örtüşmeden böler; birleştirilince aynı metin çıkar. Kelimeler boşlukla birleştirilmez, normalizasyon uygulanmaz, hiçbir çizim düğümü birleştirici işaretle başlamaz. Bu bozulursa (`TextIntegrityError`) sayfa çizilmez, hata gösterilir. Ofset kuralı [Çapa şeması §8](../03-veri/01-capa-semasi.md)'dir.
- **Besmele, secde ve âyet numarası** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 2). Besmele metin eşleştirmesiyle aranmaz: 1. âyetin ilk numaralı kelimesinden önceki parçadır ve numara almaz. Fâtiha'da 1. âyettir, Tevbe'de yoktur. Secde işareti (U+06E9) metinde olduğu için ikinci kez çizilmez; `SecdeMarker` yalnız "Secde âyeti" yazısıdır. Âyet numarası üretilen süstür, kanonik metne katılmaz.
- **Font.** Arapça yazı tipi Amiri Quran'dır. A21'de expo-font yapılandırma eklentisiyle gömülür; belge gömmeyi çalışma anında yüklemekten daha verimli bulur ([expo-font](https://docs.expo.dev/versions/latest/sdk/font/)). KFGQPC Hafs 3.0'ın lisansı belirsizdir ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 9; [Kaynaklar §3.1](../04-icerik/01-kaynaklar.md#31-kuran-metni-fontlar-ve-mushaf-düzeni)); depoya, EAS arşivine ve `expo export` çıktısına girmez. Amiri Quran, Kur'an metnindeki 68 ayırt edici kod noktasının hepsini içerir (25 Aralık 2026 ölçümü, `scripts/fonts/kod_noktasi_kapsami.py`). Türkçe Latin harfi içermez, bu yüzden Türkçe metinde kullanılmaz ([google/fonts: Amiri Quran](https://github.com/google/fonts/tree/main/ofl/amiriquran)).
- **Yazı tipi yedeği.** Seçilen yazı tipi yüklenemezse Amiri Quran kullanılır. O da yoksa Kur'an metni sistem yazı tipiyle çizilmez; hata ve "Yeniden dene" gösterilir ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 10).
- **Android 15+ çizimi** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 9). Android 15 (API 35) ve üstünde satır başındaki harfin taşan kısmı kesilebilir ([#58064](https://github.com/react/react-native/issues/58064)); React Native 0.88.2 düzeltmeyi taşımaz. Sıra şudur: (1) `selectable={false}` ve `overflow: 'visible'`; (2) yetmezse dört commit'lik yama ve React Native'in kaynaktan derlenmesi (ücretli derleme, ayrıca onay); (3) o da yetmezse kendi yerel metin görünümümüz. Yöntem gerçek cihazda ekran görüntüsüyle kanıtlanmadan Mod C çizimi yazılmaz ([İ-33](../10-claude-code/06-insan-adimlari.md)). Ayrıntı: [A24](../10-claude-code/asamalar/A24-okuyucu-mushaf-c.md).
- **Seçim.** Mod C'de işletim sisteminin metin seçimi yoktur; uzun basış bir şey açmaz (kelime düğümü boş `onLongPress` alır). Seçim ve kopyalama A25'teki "Seç" kipiyle gelir: başlangıç kelimesine, sonra bitiş kelimesine dokunulur ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 2). Meal metni bugün `selectable` değildir (`MealEntry`). "Seç" kipi mealde de gelir; yerel seçim kullanılmaz: İ-35'te (29 Aralık 2026) iki varyant da geçmedi (madde 3). ~~React Native `Text` seçilen aralığın ofsetini bildirmez (Doğrulanacak, MM-15).~~ **Çözüldü (28 Aralık 2026):** `Text` aralık bildirmez, `TextInput` bildirir ([A25 Tedarik](../10-claude-code/asamalar/A25-secim-kelime-karti-baglantilar.md#tedarik)). Ama SM-S938B'de salt okunur alanda seçim ve tutamaç çıkmadı (İ-35, 29 Aralık 2026; MM-15). Tefsir ve Risale metni için hedef uzun basışla sistem seçimidir; A31 (Risale) ve A37 (tefsir) sırasında kesinleşir. O zamana kadar bu metinlerde de aralık "Seç" kipiyle kurulur ([Okuma deneyimi §3](../01-urun/02-okuma-deneyimi.md#3-seçim)).
- **Kelime düğümü ne zaman kurulur.** Açılıştaki sayfada hemen; sonradan açılan sayfada, parmak ve kayma durduktan 700 ms sonra. Komşu ve hızla geçilen sayfalar kelime düğümü olmadan çizilir; metin aynıdır. O ana kadar kelimeye basış sayfaya basış sayılır (A25'te kelime kartı buna göre yazılır). A25'teki "Seç" kipi bu beklemeyi uygulamaz; düğümleri hemen kurar ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 2). Gerekçe (İ-34, 28 Aralık 2026, SM-S938B, hata ayıklanabilir derleme): her kelime ve boşluk Android için ayrı bir metin parçasıdır; kayan komşu sayfanın kurulması arayüz iş parçacığını kare başına 100 ms'den fazla tutuyordu.
- **Ekran okuyucu.** Paragraf tek öğe olarak okunur; ekran okuyucu açıkken kelime düğümü yalnız A25'teki "Seç" kipinde kurulur. Ekran okuyucu kullanıcılarına her âyetin ayrı öğe olduğu "Âyet âyet" düzeni önerilir (bölüm 13).
- **Tek düğüme geçiş.** Ekran okuyucu kelime kelime durursa ya da tek `Text` ile parçalı çizim arasında harf, hareke veya boşluk farkı görülürse âyet başına tek düğüm kullanılır; kelimelere "Seç" kipiyle ulaşılır.
- **Âyet sonu işareti.** U+06DD fontun kapsamındadır. Rakamla birleşik çizimi Doğrulanacak.

### 7.4 Mod seçimi ve eksik paket

- Varsayılanlar [Okuma deneyimi §2](../01-urun/02-okuma-deneyimi.md#2-okuma-biçimleri) ile kesinleşti: çizim yolu C (indirme gerektirmez), okuma biçimi Mushaf + Meal (`mushaf_meal`). Mod A indirme istemez; "Mushaf çizimi: Akan metin / Medine düzeni" ayarıyla seçilir (varsayılan Akan metin). Ayar "Aa" alt sayfasındadır; "Âyet âyet" biçiminde ve Mod A çizilemediğinde görünmez. Medine düzeni seçiliyken Arapça boyut yerine açıklama durur.
- Kararı tek yer verir: `mushaf-a/drawing.ts` (bayrak, `core` tabloları, ayar). `page_line` ve `page_layout` yoksa Mod A sessizce kapanır; tablosuz eski `core` geçerli pakettir ([K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)). Tablolar bozuksa Mod A kapanır ve `satir_duzeni` hatası raporlanır. İki durumda da Mod C çizilir, okura açıklama gösterilmez, kayıtlı seçim değişmez.
- Yazı tipi yüklenemezse Mod C ve kısa bir açıklama gelir, konum korunur; Arapça boyut ayarı görünür.
- Mod B'nin paketi manifestte yoksa seçenek listede yer almaz.
- `page_map` eksikse bu bir veri bütünlüğü sorunudur ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 4): Mushaf biçimi kapanır, açıklama ve "Âyet âyet oku" düğmesi görünür, konum korunur ve geliştirici günlüğüne yazılır. Biçim kendiliğinden değişmez. Âyet âyet biçiminde sayfanın yerini sure içinde 20 âyetlik bölümler alır; bölüm sure sınırını aşmaz (`reader-core` `ayahGroups`).
- Ekran okuyucu açılınca "Erişilebilir metin modu" önerilir (bölüm 13).

## 8. Sağdan sola sayfalayıcı

Quran for Android sayfalayıcıyı ters çevirir: sonraki sayfa soldan gelir ve tablette yatayda [sayfa 2][sayfa 1] düzeni kullanılır ([QuranInfo.kt](https://github.com/quran/quran_android/blob/main/common/data/src/main/java/com/quran/data/core/QuranInfo.kt)). Diyanet ise sağ ok tuşunu "sonraki sayfa"ya bağlar. Bu yüzden "Sayfa çevirme yönü" ayarı bulunur. Mushafta varsayılan sağdan sola, meal ve Risale kitaplarında soldan sağadır ([araştırma notu 04](../09-kaynakca.md)).

```ts
// src/features/reader/pager/mapping.ts (özet)
// Uygulama arayüzü soldan sağadır. Sağdan sola düzende veri ters sıralanır.
// `count` sayfa sayısıdır (`PAGE_COUNT` = 604) ya da `page_map` yokken âyet bölümü sayısıdır.
export const pageToIndex = (page: number, direction: TurnDirection, count = PAGE_COUNT) =>
  direction === 'rtl' ? count - page : page - 1;
export const indexToPage = (index: number, direction: TurnDirection, count = PAGE_COUNT) =>
  direction === 'rtl' ? count - index : index + 1;
// rtl: sayfa 1 → indeks 603; sağa kaydırınca indeks 602 → sayfa 2.
```

```tsx
// src/features/reader/pager/Pager.tsx (kullanımı)
// Liste kendisi kaymaz (`scrollEnabled={false}`); bir pan hareketi taşır. rtl: veri 604 → 1; `inverted` kullanılmaz.
// Genişlik onLayout ile ölçülmeden sayfalayıcı kurulmaz; `removeClippedSubviews` kodda açıkça `false`dur.
// `key` satırların kırıldığı yeri değiştiren her şeyi ve sıçrama sayacını taşır; değişince liste yeniden kurulur.
<Pager
  key={key}
  data={pages}
  width={width}
  initialIndex={pageToIndex(startPage, dir)}
  reduceMotion={reduceMotion}
  keyExtractor={(page) => String(page)}
  onSettle={(index) => setPage(indexToPage(index, dir, pages.length))}
  renderItem={(page) => <PageView page={page} />}
/>
```

- **Kitaplık seçimi** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 5). Çekirdek `FlatList` kullanılır: veri 604 → 1, `inverted` yok. Cihaz ölçümü (İ-33, İ-34) yetmezse `react-native-pager-view` `/karar` ile gelir.
- **Eksen kuralı.** Bir hareket tek eksene aittir: ya sayfa çevrilir ya içerik kayar; bir kaydırma en çok bir sayfa çevirir. Yerel kaydırıcılar İ-33'te (26 Aralık 2026) iki ekseni birlikte oynattı ve hızlı kaydırmada sayfa atladı. Bu yüzden Gesture Handler ile açık eksen kilidi vardır: parmak 7 dp gidince baskın yön eksendir, eşitlikte dikey; hedef sayfa `pager/turn.ts` içindeki saf fonksiyondan gelir. Hareketi Azalt açıkken sayfa kaymadan değişir. Liste parmakla kendisi kaymadığı için görünür önceki ve sonraki sayfa düğmeleri zorunludur.
- **Ekran okuyucu** (2 Ocak 2027). TalkBack ya da VoiceOver açıkken liste kurulmaz, yalnız açık sayfa çizilir; sayfa düğmelerle ve kaydırma hareketiyle yine çevrilir. Neden: React Native 0.88 `ReactHorizontalScrollView.dispatchGenericMotionEvent`, `scrollEnabled` kapalıyken `false` döndürür; hover olayları da bu yoldan geçtiği için Android'de TalkBack parmakla gezinmede sayfanın içine hiç ulaşmıyordu. React Native sürümü yükseltilince yeniden bakılır.
- **Mod A ile paylaşım** (A26). Sayfanın kendi jesti dokunmayı aldığında (seçim, yakınlaştırma, taşıma) `locked` değeri açılır ve sayfalayıcı o dokunmayı bırakır; ikinci parmakta da bırakır.
- **Dikey başlangıç.** Sayfa değişince, ileri ya da geri, yeni sayfa baştan açılır; ayrılan sayfa görünmez olunca başa alınır. Âyete dönüş yalnız açılışta, döndürmede, yazı boyutu ve biçim değişiminde ve sıçramada (bölüm 5) olur.
- **Düğmeler.** Her zaman görünen, etiketli "Önceki sayfa" ve "Sonraki sayfa" düğmeleri bulunur. Sağdan sola düzende "Sonraki sayfa" solda durur; Apple gezinme kontrollerinin okuma yönüne göre çevrilmesini önerir ([Apple HIG RTL](https://developer.apple.com/design/human-interface-guidelines/right-to-left)).
- **Yön değişimi.** Ayar değişince liste yeni `initialScrollIndex` ile yeniden kurulur; açık sayfa korunur.
- **Konum koruma.** Ekran döndüğünde ya da panel kapandığında tam konum (âyet ve karakter oranı, bölüm 5) geri yüklenir. Feyzü'l-Furkân kullanıcılarının en belirgin şikâyeti okurken yerin kaybolmasıdır ([App Store](https://apps.apple.com/app/id378448713)).
- **Tablet.** 900 dp ve üstünde Mushaf + Meal açık kitaptır: sağda tek mushaf sayfası, solda o sayfanın meali. Mushaf biçimi tek sayfayı ortalar ([Okuma deneyimi §4](../01-urun/02-okuma-deneyimi.md#4-ekran-düzenleri)).
- **Panelleri bağla** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 7; `panelsLinked`, varsayılan açık). Dokunulan panel sürücüdür. Öteki panel, etkin âyet değişince aynı âyete hizalanır ve bu hizalama geri hareket üretmez. Ayar kapalıysa paneller bağımsız kayar.
- **Çift sayfa.** İki mushaf sayfasının [s2][s1] düzeni v1.x'tedir ([Kapsam §4.1](../01-urun/01-kapsam-ve-fazlar.md#41-kuran-okuyucu)); gelince eşleme QuranInfo.kt'deki çift sayfa kuralını izler.
- **Hareketi Azalt** açıkken düğmeyle ve takip moduyla yapılan çevirmeler `scrollToIndex({ animated: false })` kullanır.
- **Takip modu.** Kullanıcı sürüklemeye başlayınca oynatıcıya `USER_SCROLLED` gider ve takip kapanır ([Ses sistemi](./02-ses-sistemi.md)). Programla yapılan kaydırma `onScrollBeginDrag` tetiklemez.

## 9. Performans bütçeleri

| Ölçüt | Bütçe | Kaynak |
|---|---|---|
| Sayfa çevirme | 60 fps; referans orta seviye Android'de çevirme başına en fazla 2 düşen kare (p95) | Öneri. Risale okuma uygulaması kullanıcıları yeni Android sürümlerinde yavaş sayfa geçişinden yakınıyor ([Kimola](https://kimola.com/reports/unlock-insights-risale-i-nur-reading-program-feedback-report-google-play-tr-154638)) |
| Sonraki sayfa | Çevirmeden önce hazır (±2 sayfa; Mod A'da ±1, bölüm 7.1) | Öneri |
| Mod A'nın ilk sayfası, yazı tipi yüklemesi dahil | P95 ≤ 500 ms | [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) |
| Mod A'da komşu sayfaya çevirdikten sonra sayfanın çizilmesi (hazır olmayan uzak sayfaya atlamada sınır yoktur) | P95 ≤ 100 ms | [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) |
| Soğuk açılış (son okunan sayfa görünür) | iPhone 12'de < 1,5 s; düşük seviye Android'de P95 < 2,5 s | Eski plan `quran-app-docs/10-operasyon/04-performance.md`. Aynı planın genel mimarisi "TTI < 3 s" der; sıkı olan seçildi |
| Arama | Orta seviye Android'de < 50 ms | [K-17](../00-ozet/02-karar-defteri.md#k-17--arama-sqlite-fts5) |
| Kelime kartı açılışı | < 100 ms | Öneri |
| Bellek, 604 sayfa dolaşımı | Ortalama < 300 MB; P95 ≤ 350 MB; tepe ≤ 400 MB | Ölçüme dayanır (1 Ocak 2027); [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) madde 11. Önceki sınır 200 / 250 / 300 MB idi |
| Bellek artışı | İkinci tam dolaşımın sonu, birincinin sonundan en çok %5 fazla | [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) |
| Uygulama ikilisi | < 30 MB (React Native ve yerel modüller) + gömülü `core` | Eski plan; `core` boyutu Açık soru |

"Orta seviye Android" referans cihazı [Test stratejisi](../07-yayin/03-test-stratejisi.md) dosyasında adıyla belirlenir (Açık soru). Kesin ölçüm yalnız sürüm (release) derlemesinde yapılır; geliştirme derlemesindeki ölçüm ön elemedir.

**Ölçüm yöntemi** ([K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)):
- **Bellek:** `adb shell dumpsys meminfo` çıktısındaki TOTAL PSS, dolaşım boyunca 2 saniyede bir. RSS ve Java heap ile karıştırılmaz.
- **Düşen kare:** pencere tek bir çevirmedir; parmak kalkınca başlar, sayfa durunca biter. Kaynak `dumpsys gfxinfo framestats`; en az 100 çevirme.
- **Soğuk açılış ve ilk Mod A sayfası:** uygulama her seferinde zorla kapatılır; en az 20 açılış.
- **Sayfa çizimi:** 604 sayfanın tamamı.
- P95 en yakın sıra yöntemiyle hesaplanır ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 12). Her ölçütte ortalama ve P95 birlikte yazılır. Rapor cihazı, Android sürümünü, derlemeyi ve örnek sayısını taşır. Aynı telefonda Mod C de ölçülür.
- İ-34'te geliştirme derlemesinde Mod C açılışta 525 MB, 100 sayfadan sonra 724 MB ölçüldü. 31 Aralık 2026'da sürüm derlemesinde Mod C ortalama 256 MB, Mod A 277 MB ölçüldü; ana ekran boşta 264 MB'tır (SM-S938B, 1440 × 3120; pencere arabelleği 70 MB). Düşük donanımlı telefon ölçümü aşağıdadır ([A26](../10-claude-code/asamalar/A26-mushaf-a.md) A26.5).
- 1 Ocak 2027'de Mod A gerçek okuyucuda, sürüm derlemesinde ölçüldü (Xiaomi 22101316UP, Android 13, 120 Hz; [A26](../10-claude-code/asamalar/A26-mushaf-a.md#a265--kapanış) A26.5):
  - 24 çevirmenin hepsinde sayfa önceden çizilmişti. Dört sayfa birden atlayınca bekleme P95 154 ms'dir ve 100 ms sınırını aşar (15 örnek; Açık soru, proje sahibinin kararı).
  - Düşen kare: 100 çevirmede ortalama 1,37, P95 2. Mod C aynı telefonda ileri-geri P95 4, yalnız ileri P95 13 (60'ar çevirme); Mod C bu telefonda sınırı aşar.
  - Soğuk açılış: 20 açılışta ortalama 1.054, P95 1.091 ms.
- 1 Ocak 2027, düşük donanımlı telefon (Redmi 12, Android 14, sürüm derlemesi), 604 sayfalık dolaşım: Mod A ortalama 291, P95 328, tepe 338 MB; Mod C 259 / 325 / 343 MB. İki mod da bellek sınırını aşar; ikinci dolaşım artmaz. Soğuk açılış (30 açılış, `speed-profile`): ortalama 2229, P95 2497 ms. Bellek sınırı bu ölçümle yükseltildi (K-59 madde 11). Belleği azaltmak okuyucunun bütünü için A33'ün işidir.

Uygulama kuralları:
- Sayfa bileşeni `React.memo` ile sarılır. Veri çizimden önce sorgudan gelir; ses ilerlemesi sayfa özelliklerine girmez.
- Kelime vurgusu dar abonelikle çalışır: her ilerleme adımında yalnız durumu değişen iki kelime yeniden çizilir.
- Font ve görsel ısıtma boşta yapılır; momentum kaydırması sırasında JS işi başlatılmaz.
- Soğuk açılışta tema MMKV'den eşzamanlı okunur; son konum, veritabanları açılınca `user.db`'den okunur. Fontlar derlemeye gömülüdür. Manifest kontrolü, uzlaştırma ve kuyruk ilk kareden sonra başlar.
- Mod B'de çözülmüş görsel penceresi ve SQLite önbellek boyutu (`PRAGMA cache_size`) bellek bütçesine göre ayarlanır.

## 10. Derleme türleri ve özellik bayrakları

| | `dev` | `internal` | `public` |
|---|---|---|---|
| Kullanıcılar | Yalnız ekip | Davetli test kullanıcıları | Herkes |
| Dağıtım | Geliştirme derlemesi | EAS iç dağıtım | Mağaza |
| Paket deposu | Yerel SeaweedFS, S3 arayüzü (K-21; Doğrulanacak) | Canlı S3 uyumlu depo | Canlı S3 uyumlu depo (öneri Cloudflare R2) |
| Uygulama kimliği | `….dev` | `….internal` | Ana kimlik |
| Derin bağlantı şeması | `mutalaa-dev` | `mutalaa-internal` | `mutalaa` |
| EAS Update kanalı | yok (`developmentClient`) | `internal` | `production` |
| Sentry | Kapalı | Ayar açıksa (bölüm 12) | Ayar açıksa (bölüm 12) |
| Geliştirici menüsü | Var | Var | Yok |

İçerik görünürlüğü editoryal kaliteye bağlıdır ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 5):

| İçerik | `dev` | `internal` | `public` |
|---|---|---|---|
| Onaylı birim, onaylı bağlantı | var | var | var |
| Onaysız birim, onaysız yapay zekâ taslağı | "doğrulanmamış" rozetiyle | "doğrulanmamış" rozetiyle | yok |
| Aday bağlantı (onay isteyen tür) | var | var | yok |
| `red` bağlantı | yok | yok | yok |
| `test-` önekli kaynak | var | yalnız uçtan uca fikstürler (`test-kucuk`, `test-ses`) | yok |

Süzme kaynak ve birim düzeyinde, paket üretilirken yapılır; aynı paket kimliği derleme türüne göre farklı içerik taşıyabilir. Yayınlayıcı her derleme türü için ayrı paket ve ayrı, imzalı manifest üretir. İnsan onayı isteyen türün (`atif`, `iktibas`, `ima`, `konu`) aday bağlantısı yalnız `dev` ve `internal`'dadır; otomatik türler (`kok`, `lemma`, `benzer_ayet`, `anlamsal`) `confidence ≥ 0,50` ile her derlemeye girer ([Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md#8-yayın-kuralı-ve-insan-onayı) §8). Kuralların sahibi [Yayın süreci](../07-yayin/01-yayin-sureci.md) belgesidir (§3 görünürlük, §4 kalite kapısı kuralları: P-01 ve P-07…P-14); tablo [İçerik paketleri](../03-veri/03-icerik-paketleri.md) §7 ile aynıdır. Üç derleme ayrı uygulama kimliğiyle kurulur; böylece iç derlemelerde görünen içerik (`test-` kaynaklar, onay isteyen türdeki aday bağlantılar, doğrulanmamış taslaklar) mağaza sürümünün veri alanına girmez. Kimlikler yer tutucudur; alan adı kararı [Sonra yapılacaklar](../08-yol-haritasi/02-sonra-yapilacaklar.md) listesindedir.

```ts
// app.config.ts (özet)
const flavor = readFlavor(process.env.APP_FLAVOR); // yoksa 'dev'; bilinmeyen değerde hata verir
const APP_ID = { dev: 'app.mutalaa.dev', internal: 'app.mutalaa.internal', public: 'app.mutalaa' };
const SCHEME = { dev: 'mutalaa-dev', internal: 'mutalaa-internal', public: 'mutalaa' };
const FONT_FILES = ['Literata-Regular', /* … 23 ad */ 'ScheherazadeNew-Bold']
  .map((name) => `./assets/fonts/${name}.ttf`);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: flavor === 'public' ? 'Mütâlaa' : `Mütâlaa ${flavor}`,
  slug: 'mutalaa',
  scheme: SCHEME[flavor],
  ios: { bundleIdentifier: APP_ID[flavor], supportsTablet: true },
  android: { package: APP_ID[flavor], blockedPermissions: ['android.permission.RECORD_AUDIO'] },
  runtimeVersion: { policy: 'fingerprint' },
  updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  plugins: [
    ['expo-router', { sitemap: false }],
    ['expo-audio', { microphonePermission: false, recordAudioAndroid: false,
      enableBackgroundRecording: false, enableBackgroundPlayback: true }],
    ['expo-sqlite', { enableFTS: true }],
    ['expo-font', { fonts: FONT_FILES }],
    ['expo-splash-screen', { image: './assets/images/splash-icon.png', imageWidth: 76 }],
    ['expo-build-properties', { android: { minSdkVersion: 24 } }],
    '@sentry/react-native/expo',
  ],
  extra: {
    flavor,
    manifestUrl: process.env.MANIFEST_URL ?? null,
    sentryDsn: process.env.SENTRY_DSN ?? null,
    eas: { projectId: EAS_PROJECT_ID },
  },
});
```

Uygulama ses kaydetmez. `recordAudioAndroid: false` yalnız izni eklemez; başka bir kitaplığın eklediği izni `android.blockedPermissions` siler ([expo-audio](https://docs.expo.dev/versions/latest/sdk/audio/)). Arka plan çalma (`enableBackgroundPlayback`) dinleme (A27) için şimdiden açıktır; sonradan açmak yeni yerel derleme ister. İzin tablosu [A21](../10-claude-code/asamalar/A21-mobil-iskelet.md) aşama dosyasındadır.

`extra` yalnız `src/lib/env.ts` içinden okunur. Boş değer `{}` olarak gelebildiği için dizge olmayan ya da boş değer yok sayılır.

```json
{
  "cli": { "version": "28.5.0", "appVersionSource": "remote", "requireCommit": true },
  "build": {
    "development": { "developmentClient": true, "distribution": "internal", "environment": "development",
      "pnpm": "12.14.0", "node": "24.21.0", "android": { "image": "sdk-58" },
      "env": { "APP_FLAVOR": "dev", "SENTRY_DISABLE_AUTO_UPLOAD": "true" } },
    "internal": { "distribution": "internal", "environment": "preview", "channel": "internal",
      "pnpm": "12.14.0", "node": "24.21.0", "android": { "image": "sdk-58" },
      "env": { "APP_FLAVOR": "internal" } },
    "production": { "environment": "production", "channel": "production", "autoIncrement": true,
      "pnpm": "12.14.0", "node": "24.21.0", "android": { "image": "sdk-58" },
      "env": { "APP_FLAVOR": "public" } }
  }
}
```

`APP_FLAVOR` yalnız `eas.json` `env` alanında tanımlanır; yerelde varsayılan `dev`'dir ve yerel betikler `scripts/with-flavor.mjs` ile ayarlar. EAS ortam değişkenleri `MANIFEST_URL`, `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL` ve `SENTRY_AUTH_TOKEN` olarak adlandırılır; aynı ad iki yerde tanımlanmaz. `MANIFEST_URL` EAS'ta henüz tanımlı değildir: `internal` ve `public` depoları canlı depoyu ([İ-18](../10-claude-code/06-insan-adimlari.md)) bekler, `dev` kancası adres istemez.

**Geliştirici kodu `public`'te yoktur** ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 5). `ayarlar/gelistirici`, `ayarlar/gelistirici/veri-katmani`, `ayarlar/gelistirici/cizim-sinamasi` (İ-33 çizim sınaması), `ayarlar/gelistirici/meal-secimi` (İ-35), `ayarlar/gelistirici/baglanti-olcumu` (A25, İ-36 süre ölçümü) ve `ayarlar/gelistirici/mushaf-a` (A26, İ-37) rotaları `gelistiriciMenusu` bayrağı kapalıysa `/ayarlar`'a yönlendirir. `metro.config.js` de `APP_FLAVOR=public` iken `src/features/dev-tools` içindeki her modülü boş bir modülle değiştirir. Kanıt gerçek paket testidir (`verify`). A22 aynı kuralı `src/features/vitrin` klasörüne ve `tasarimVitrini` bayrağına uygular. Dikkat: bu, ortam değişkenine bağlıdır; `eas update` `APP_FLAVOR` verilmeden çalışırsa geliştirici kodu pakete girer (A33 ve A34).

```ts
// src/packs/visibility.ts
import type { Flavor } from '@/lib/env';

// internal derlemeye girebilen tek `test-` önekli kaynaklar: uçtan uca fikstürler (P-12).
const INTERNAL_FIXTURES: ReadonlySet<string> = new Set(['test-kucuk', 'test-ses']);

/** Paketin kendi üst verisi: `pack_meta.flavor` ve `pack_source`. */
export interface PackOrigin {
  flavor: string;
  source_ids: readonly string[];
}

/** Paket görünürlüğü ve derleme türü denetimi. */
export function isPackVisible(pack: PackOrigin, flavor: Flavor): boolean {
  if (pack.flavor !== flavor) return false; // başka derleme türünün paketi açılmaz
  if (flavor === 'dev') return true;        // dev: `test-` önekli kaynaklar dahil hepsi
  return pack.source_ids.every(             // internal: yalnız fikstürler; public: hiçbiri
    (id) => !id.startsWith('test-') || (flavor === 'internal' && INTERNAL_FIXTURES.has(id)),
  );
}
```

Manifest paket satırı kaynak bilgisi taşımaz (alanlar [İçerik paketleri](../03-veri/03-icerik-paketleri.md) §5'tedir). Bu yüzden kontrol paket doğrulamasının bir adımıdır ve indirilen dosyanın `pack_meta` ile `pack_source` tablolarından okunur ([İçerik paketleri](../03-veri/03-icerik-paketleri.md) §8). Ölçüt yalnız derleme türü ve kaynak önekidir; birimin onay durumu paket üretilirken Yayınlayıcıda uygulanır (P-08, P-10). Manifest her derleme türünde imzalıdır. Uygulama imzayı gömülü açık anahtarla doğrular; imzasız ya da imzası tutmayan manifesti her derleme türünde reddeder ve son geçerli manifestle sürer. `kid` yalnız uygulamanın kendi derleme türünün anahtar listesinde aranır; doğrulama sırası ve geri oynatma kuralı [İçerik paketleri](../03-veri/03-icerik-paketleri.md) §5'tedir. Bu kesin kuraldır ([Depolama yöneticisi](./03-depolama-yoneticisi.md), bölüm 5).

`'paket'` kurallı bayraklar paket dosyasına değil manifeste bakar: `flags.ts` içindeki `isFlagPackVisible`, son kabul edilen manifest (`src/packs/last-manifest.ts`, MMKV) bu derleme türünündür ve bayrağın paketini listeliyorsa `true` döner. Kabul edilmiş manifest yoksa bayrak kapalıdır. Dosyanın kendisi açılmadan önce ayrıca `isPackVisible` ile denetlenir.

```ts
// src/lib/flags.ts
type Rule = boolean | 'paket' | { android: boolean; ios: boolean };   // 'paket': son kabul edilen manifest paketi listeliyorsa (isFlagPackVisible) açık
const MATRIX = {
  mushafA:           { dev: true, internal: { android: true, ios: false }, public: { android: false, ios: false } },   // platforma göre (aşağıda)
  mushafB:           { dev: 'paket', internal: 'paket', public: 'paket' },
  kelimeKok:         { dev: 'paket', internal: 'paket', public: 'paket' },   // her derlemede; ayrı ve isteğe bağlı paket
  tecvidRenkleri:    { dev: true,  internal: false,   public: false },   // V4 doğrulanmadı
  mealSesi:          { dev: true,  internal: false,   public: false },   // v1.x
  kelimeTakibi:      { dev: true,  internal: false,   public: false },   // QUD kelime eşlemesi doğrulanınca (K-41 madde 9)
  hesapVeSenkron:    { dev: false, internal: false,   public: false },   // v1.x (K-15)
  tasarimVitrini:    { dev: true,  internal: true,    public: false },
  gelistiriciMenusu: { dev: true,  internal: true,    public: false },
} as const satisfies Record<string, Record<Flavor, Rule>>;
```

Kurallar:
- Bayraklar derleme anında sabitlenir. v1'de uzaktan bayrak servisi yoktur.
- EAS Update yalnız JavaScript değişikliği için kullanılır. Gömülü `core` veritabanı EAS Update ile değiştirilmez; yeni içerik ya yeni ikiliyle ya da kalite kapısından geçen imzalı manifest güncellemesiyle gelir. `eas update` varlıkları da taşıdığı için kural kendiliğinden sağlanmaz: `core`'un özeti git'te izlenir ve `runtimeVersion` hesabına girer ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 10; A33). İlk `eas update` bu önlemden önce çalıştırılmaz. Gömülü `core` her `public` sürümde Yayınlayıcının `verify --flavor public --embedded-core` komutuyla denetlenir; EAS Update bu denetimin dışında kalacağı için kural zorunludur ([Yayın süreci](../07-yayin/01-yayin-sureci.md)).
- `mushafA` pakete bağlı değildir, platforma göredir ([K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)). `dev`: Android ve iOS açık. `internal`: Android açık, iOS İ-39 geçince. `public`: Android İ-38 geçince, iOS İ-39 geçince. Bayrak açık olsa da `core` tabloları denetimden geçmezse Mod A kapalıdır.
- Kütüphane sekmesi Elmalılı tefsiri, hadis ve Risale bölümlerini paket görünürlüğüne göre gösterir.

## 11. Hata ve çevrimdışı davranış

Hata iki parçadır: `AppErrorCode` kod adlarının birleşimidir; `AppError` bu kodu ve koda göre türlü ayrıntıyı (`detail`) taşıyan sınıftır. Hata raporuna yalnız `code` girer; `detail` cihazdan çıkmaz. `isAppError(error, code)` bilinmeyen hatayı koda göre daraltır.

```ts
// src/lib/errors.ts (özet)
export const APP_ERROR_CODES = [     // telemetri yalnız bu listedeki kodu geçirir
  'settings_future_version', 'settings_invalid',
  'offline', 'http', 'integrity', 'storage_full',
  'pack_missing', 'not_visible', 'manifest_invalid',
  'core_missing', 'migration_failed',
  'db', 'audio', 'unknown',
] as const;
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

/** Listede olmayan kodun ayrıntısı yoktur. */
export interface AppErrorDetails {
  http: { status: number; url: string };
  integrity: { packId: string; expected: string; actual: string };
  storage_full: { neededBytes: number; freeBytes: number };
  pack_missing: { packId: string; anchor?: string };
  not_visible: { packId: string };
  manifest_invalid: { reason: 'imzasiz' | 'imza_gecersiz' | 'bicim' | 'eski' | 'cakisma' };
  core_missing: { reason: string };                               // 'dosya yok', 'yer tutucu', 'ozet tutmadi' …
  migration_failed: { database: 'user' | 'device'; cause: unknown };
  db: { op: string; cause?: unknown };
  audio: { code: string };
  unknown: { cause: unknown };
}

export class AppError<C extends AppErrorCode = AppErrorCode> extends Error {
  override readonly name = 'AppError';
  readonly code: C;
  readonly detail: DetailOf<C>;
  constructor(code: C, ...detail: DetailArgs<C>);   // ayrıntısı olmayan kodda ikinci değer verilmez; ileti yalnız koddur
}
```

| Kod | Kullanıcıya | Sentry | Yeniden deneme |
|---|---|---|---|
| `offline` | "İnternet bağlantısı yok. İndirilen içerik okunabilir." | Hayır | Bağlantı gelince otomatik |
| `http` 5xx | "Sunucuya ulaşılamadı. Biraz sonra yeniden denenecek." | Hayır (sayaç) | Geri çekilmeli |
| `http` 404 (paket) | "Bu paket artık dağıtılmıyor." | Evet | Manifest yenilenir |
| `integrity` | "Dosya doğrulanamadı. Yeniden indirilecek." | Evet | Bir kez baştan |
| `storage_full` | "Yer yetersiz." + temizlik önerisi | Hayır | Yer açılınca |
| `pack_missing` | "Bu içerik cihazda yok. İndir" | Hayır | Kullanıcı başlatır |
| `not_visible` | "Bu içerik bu sürümde yok." | Hayır | Yok |
| `manifest_invalid` | Gösterilmez; son geçerli katalog kullanılır | Evet | Sonraki denetimde |
| `core_missing`, `migration_failed`, `db`, `unknown` | "Bir sorun oluştu." + "Yeniden dene" | Evet | Kullanıcı başlatır |
| `audio` | [Ses sistemi](./02-ses-sistemi.md) | Evet (kodla) | Âyeti atla ya da yeniden dene |

| Özellik | Çevrimdışı davranış |
|---|---|
| Kur'an ve Elmalılı mealleri (`core`) | Tam |
| Mushaf A | Tam (`core` ve uygulamadaki yazı tipi) |
| Mushaf B | İndirildiyse tam |
| Tefsir, hadis, Risale | İndirildiyse tam; değilse "İndir" kartı |
| Arama | Cihazdaki paketlerde tam |
| Bağlantılar paneli | Hedef paketi cihazda olanlar açılır; diğerleri "paket gerekli" etiketi taşır |
| Ses | İndirilen sure ve cüzlerde tam; akış yok |
| Manifest ve güncelleme | Son bilinen katalog gösterilir; kontrol bağlantı gelince |

Ağ durumu tek bir `src/lib/network.ts` modülünden okunur (`isOnline`, `useNetworkState`, `readNetworkState`, `bindOnlineManager`). Kaynak `expo-network`'tür ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 9). Uygulama şu koşulda çevrimiçi sayılır: `isConnected === true && isInternetReachable !== false`. Erişilebilirlik bilinmiyorsa (`undefined`) bağlantı var sayılır; TanStack Query `onlineManager` her zaman kesin boolean alır. Durum hiç okunamazsa çevrimiçi varsayılır ve istek kendi hatasını verir. `@react-native-community/netinfo` kurulu kalır ama içe aktarılmaz.

## 12. Hata izleme (Sentry) ve gizlilik

Sentry yalnız çökme ve hata kaydı için kullanılır ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 4 ve 10). Kullanıcı tanımlayıcısı, cihaz bilgisi, IP, okunan âyet, arama sorgusu, not metni ve ekran görüntüsü gönderilmez. Rapor analitikte kişisel veri bulunmamasını önerir ([araştırma raporu](../09-kaynakca.md)). Okuma alışkanlığı kişinin dinî tercihini gösterebileceği için okunan içerik ve konum hata kaydına hiç girmez. Gizlilik tasarımının bütünü [Gizlilik](../07-yayin/02-gizlilik.md) dosyasındadır.

Kod `src/lib/telemetry/` altındadır: `index.ts` (Sentry'yi içe aktaran tek modül) ve `scrub.ts` (veri politikası). Uygulama hata bildirmek için yalnız `captureError(error, { errorKind })` kullanır.

- **Yalnız JavaScript katmanı gönderir** (`enableNative: false`). Yerel Sentry SDK'sı yerel olaylara kurulum kimliğini (`user.id`) yazar ve JavaScript süzgeçleri yerel olayları görmez. Yerel çökme, ANR ve oturum raporlanmaz. Çevrimdışıyken gönderilemeyen olaylar kaybolabilir; bu, kabul edilen bedeldir. Yerel katman A33'te yeniden değerlendirilir.
- **Başlama koşulu.** Derleme `dev` değilse, `SENTRY_DSN` varsa, ayarlar okunabildiyse ve `hataRaporlari` açıksa başlar. Varsayılan açıktır. Ayar kapatılınca Sentry kapanır ve kırıntılar silinir; açılınca yeniden başlar.
- **İzin listesi.** Gönderilen olay yeniden kurulur; listede olmayan alan gitmez. Tablo [A21 veri gönderim politikasındadır](../10-claude-code/asamalar/A21-mobil-iskelet.md#veri-gönderim-politikası). Hata iletisi yalnız `AppError` koduysa gider, değilse `[ayıklandı]` yazılır. Kırıntılardan yalnız gezinme (parametresiz rota şablonu) ve ağ (sorgusuz adres) kalır. `extra` içinde yalnız `errorKind`, `packId` ve `packVersion` vardır.
- **`release` ve `dist`:** `release` = `<uygulama kimliği>@<sürüm>+<derleme no>`, `dist` = derleme no.
- Oturum izleme, ekran görüntüsü, görünüm ağacı, oturum tekrarı (session replay) ve başarım izi kapalıdır; hiçbir örnekleme oranı verilmez. v1'de analitik ya da izleme SDK'sı yoktur; Sentry tek dış telemetri hizmetidir.
- Zarfa `infer_ip: never` yazılır. Sentry'nin proje ayarında IP saklama ayrıca kapatılır (Doğrulanacak).
- Saklama süresi plana bağlıdır: Developer 30 gün, Team 90 gün ([insan adımları](../10-claude-code/06-insan-adimlari.md) İ-27). Servisin veri bölgesi Doğrulanacak (İ-27).
- Açık soru (A27): ağ kırıntısı adres yolunu tutar; âyet başına ses adresi okuma konumunu gösterebilir.

## 13. Erişilebilirlik uygulaması

Kurallar [Tasarım sistemi](../01-urun/04-tasarim-sistemi.md) dosyasından ve Apple'ın sayılarından gelir ([Apple HIG Erişilebilirlik](https://developer.apple.com/design/human-interface-guidelines/accessibility)).

| Gereksinim | Uygulama |
|---|---|
| Ekran okuyucu ile mushaf | `AccessibilityInfo.isScreenReaderEnabled()` ve `screenReaderChanged` dinlenir. Açıksa bir kez "Erişilebilir metin modu" (Âyet âyet + Unicode) önerilir. Mod A'da çizim katmanı gizlidir; kardeş katmanda âyet başına bir öğe vardır (§7.1) |
| Dil | Arayüz Türkçe. Arapça öğelerde iOS `accessibilityLanguage="ar"`. React Native 0.88.2'nin Android'de karşılığı yoktur (kaynağında `LocaleSpan` yok; 28 Aralık 2026'da bakıldı): TalkBack Arapça metinde sessiz kalır. Metni işaretleyen yerel ek sonraki derlemeye girer ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 13) |
| Okuma sırası | Âyet öğeleri görsel sırayla değil âyet sırasıyla dizilir |
| Metni saran dokunma alanı | Kendisi öğe olmayan `Pressable`, `importantForAccessibility="no"` taşır. React Native her `Pressable`'a erişilebilirlik durumu ekler; Android de kaba içindeki bütün metinden bir açıklama yapar ve TalkBack paragrafları gezmez (İ-34'te görüldü) |
| Özel eylemler | Âyet öğesinde `accessibilityActions`: "Dinle", "Meali oku", "Tefsir", "Vurgula", "Bağlantılar". "Tefsir" yalnız tefsir paketi kuruluyken görünür (tefsir v1.x) ([Okuma deneyimi §13](../01-urun/02-okuma-deneyimi.md#13-erişilebilirlik)) |
| Dokunma hedefi | iOS 44×44 pt, Android 48×48 dp; uygulamada tek değer 48 ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 7). Mod A'da kelime alanı en az 48 dp genişliğe büyür; 48 dp yükseklik normal görünümde sağlanmaz (açık istisna, [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)), karşılığı yakınlaştırmadır. "Âyet seç" modu büyük hedef verir |
| Her jestin düğmesi | Sayfa çevirme için ‹ › düğmeleri, Mod A'da "Büyüt", "Küçült" ve "Seç", alt sayfalarda "Kapat", listelerde kaydırarak silmenin yanında "Sil" düğmesi |
| Yazı boyutu | Arayüz metni işletim sistemi ölçeğini izler (`maxFontSizeMultiplier` ile sınırlı). Okuma metni uygulama ayarı × sistem ölçeği ile en az %200'e çıkar. Arapça ve Türkçe ayrı ayarlanır. Mod A sayfası `allowFontScaling={false}` taşır ve yakınlaştırmayla büyür (1–3 kat); yazı boyutu ayarı orada kapalıdır ve Akan metne yönlendirir |
| Büyük yazıda düzen | Sistem yazı ölçeği 1,5 ve üstünde iki panel tek sütuna iner; okuyucunun üst çubuğu ve sayfa düğmeleri iki satıra bölünür (`features/reader/layout.ts` `ONE_COLUMN_SCALE`) |
| Hareketi Azalt | `AccessibilityInfo.isReduceMotionEnabled()` ve `reduceMotionChanged`. A22'nin `useReduceMotion()` bağlamı sistem değerini uygulama tercihiyle VEYA'lar; A32 kalıcı ayarı aynı bağlama bağlar ([BÇ-100](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler)). Sayfa çevirme ve takip kaydırması animasyonsuz; alt sayfa geçişleri solma |
| Renk | Vurgu zemin + alt çizgi; renk adları etiketli ("Önemli", "Ezber"); depolama çubuğu bölümleri yazıyla da verilir. Mod C'de etkin âyetin metni bugün yalnız zemin tonuyla belli ([BÇ-107](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler)) |
| Duyurular | Sayfa yarım saniye durunca `announceForAccessibilityWithOptions("Sayfa {no}, {âyet aralığı}", { queue: false })`; hızlı çevirmede yalnız son sayfa söylenir |
| Sağdan sola ve soldan sağa | Arayüz soldan sağa. Arapça bloklar sağdan sola. Türkçe paragraf içindeki her Arapça dizi ayrı `Text` parçası olarak `writingDirection: 'rtl'` alır ([W3C](https://www.w3.org/International/articles/inline-bidi-markup/)) |

VoiceOver ve TalkBack ile elle denetim listesi [Test stratejisi](../07-yayin/03-test-stratejisi.md) dosyasındadır.

## 14. Dil: Türkçe arayüz, i18n'e hazır metinler

v1 arayüzü yalnız Türkçedir. Bütün metinler anahtarla çağrılır, böylece ikinci dil eklemek kod değiştirmez.

```ts
// src/lib/i18n/tr.ts (anahtar örnekleri; bölümler genel.*, tab.*, hata.*, bulunamadi.*, ayarlar.*)
export const tr = {
  'genel.okumayaDon': 'Okumaya dön',
  'tab.oku': 'Oku',
  'tab.kutuphane': 'Kütüphane',
  'tab.ara': 'Ara',
  'tab.defterim': 'Defterim',
  'tab.ayarlar': 'Ayarlar',
  'hata.baslik': 'Bir sorun oluştu',
  'hata.yenidenDene': 'Yeniden dene',
} as const;
export type MessageKey = keyof typeof tr;

// src/lib/i18n/index.ts
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let s: string = tr[key];
  for (const [k, v] of Object.entries(params ?? {})) s = s.split(`{${k}}`).join(String(v));
  return s;
}
```

- Okura "sen" diye seslenilir.
- Geliştirici ekranının metinleri bu sözlükte değildir. `src/features/dev-tools/texts.ts` dosyasında durur; `public` paketine girmedikleri `verify` ile sınanır.
- Türkçede sayıdan sonra çoğul eki gelmez ("3 sure"). v1 için çoğul kuralı gerekmez. İkinci dil eklenirken `i18next` gibi bir kitaplığa aynı anahtarlarla geçilir. Ortak paket (`packages/i18n`) web geldiğinde açılır.
- Büyük-küçük harf dönüşümü Türkçe kurala göre yapılır. A21'de açık eşleme yazıldı (`src/lib/i18n/case.ts`): cihazın yerel ayarına bakmaz, ayrışmış İ'yi (I + U+0307) de `i` yapar. `toLocaleLowerCase('tr')` kullanılmaz. Arama normalleştirmesi de aynı yolu izlemeli ve `shared/test-vectors` Hermes üzerinde koşulmalıdır ([Arama](../03-veri/05-arama-fts5.md)). Hermes'te düzenli ifade özellikleri (`\p{Mn}`, adlandırılmış grup, ileri bakış) A32 öz testinde denetlenir.

```ts
export function trLower(text: string): string {
  return text.replace(/I\u0307/g, 'i').replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
}
export function trUpper(text: string): string {
  return text.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
}
```

- Sayı ve boyutlar Türkçe biçimdedir: "12,4 MB", "1.204 âyet". Hermes'te `Intl` kapsamı Doğrulanacak; boyut ve göreli tarih ("dün", "3 gün önce") için küçük yerel biçimlendiriciler yazılır.
- Arayüz fontu IBM Plex Sans, Türkçe gövde Literata. Metin içi hadis Arapçası Noto Naskh Arabic'tir; Scheherazade New'in dört ağırlığı da gömülür ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 6, [Tasarım sistemi](../01-urun/04-tasarim-sistemi.md)).

## 15. Açık sorular ve doğrulanacaklar

| No | Konu | Tür | Nerede kapanır |
|---|---|---|---|
| MM-3 | expo-font yerelde woff2 kabul ediyor mu; TTF ile cüz paketi boyutu | Çözüldü (30 Aralık 2026): gerekmez. Mod A tek TTF dosyasıyla çizilir, cüz paketi yoktur | [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) |
| MM-4 | expo-font ile font boşaltma; 604 sayfalık bellek ölçümü; gerekirse Skia | Çözüldü (30 Aralık 2026): sayfa başına yazı tipi yüklenmediği için boşaltma ve Skia gerekmez. Bellek ölçümü İ-37 ve İ-38'dedir | [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) |
| MM-5 | ATTACH sınırı ve Risale kitap paketleriyle arama | Doğrulanacak: cihazda 8 ek paket İ-32'de denenir | [İnsan adımları](../10-claude-code/06-insan-adimlari.md) İ-32; [Arama](../03-veri/05-arama-fts5.md) |
| MM-6 | `PRAGMA query_only` ile ATTACH; URI dosya adı desteği | URI Çözüldü (23 Aralık 2026): yerel derlemede yok ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 2); `query_only` altında ATTACH cihazda Doğrulanacak | [İnsan adımları](../10-claude-code/06-insan-adimlari.md) İ-32 |
| MM-7 | Mod B görsel biçimi (maske ve `tintColor` ya da ters çevirme filtresi) | Açık soru | A40: kaynak seçimi ve prototip |
| MM-9 | Mini oynatıcının Expo Router sekmeleriyle yerleşimi | Çözüldü (22 Aralık 2026): `js-tabs` `tabBar` yuvası (bölüm 4) | [A21](../10-claude-code/asamalar/A21-mobil-iskelet.md); cihaz denemesi İ-30 |
| MM-10 | Sayfalayıcı kitaplığı (FlatList, pager-view, FlashList) | Çözüldü (25 Aralık 2026): `FlatList` ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 5); cihaz ölçümü Doğrulanacak | [İnsan adımları](../10-claude-code/06-insan-adimlari.md) İ-33 ve İ-34 |
| MM-11 | Hermes'te Türkçe büyük-küçük harf ve `Intl` | Büyük-küçük harf açık eşlemeyle çözüldü (22 Aralık 2026, bölüm 14); `Intl` Doğrulanacak | Birim testi, A32 öz testi |
| MM-12 | Asgari Android sürümü | Kapandı (21 Aralık 2026): Android 7, minSdk 24. Referans orta seviye cihaz [Test stratejisinde](../07-yayin/03-test-stratejisi.md) açık kalır | [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 3 |
| MM-13 | İlk açılıştaki varsayılan mod | Kapandı: C ve Mushaf + Meal | [Okuma deneyimi §2](../01-urun/02-okuma-deneyimi.md#2-okuma-biçimleri) |
| MM-14 | Çapa türlerinin derin bağlantı biçimi | Kapandı (28 Aralık 2026): `toRoute` ve tek yakalayıcı rota; A25 Kur'an adreslerini açar ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10) | [Çapa şeması §11](../03-veri/01-capa-semasi.md#11-packagesanchors-api); [Mobil ekranlar §7](../01-urun/03-mobil-ekranlar.md#7-derin-bağlantılar) |
| MM-15 | Türkçe metinde yerel seçimin ofsetini almak (seçim köprüsü ya da salt okunur metin alanı) | Mod C çözüldü (25 Aralık 2026): sistem seçimi yok, "Seç" kipi ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 9). Meal **çözüldü** (29 Aralık 2026): "Seç" kipi; yerel seçim İ-35'te geçmedi ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 3). Tefsir ve Risale Doğrulanacak | [İnsan adımları](../10-claude-code/06-insan-adimlari.md) İ-35; [Okuma deneyimi](../01-urun/02-okuma-deneyimi.md) OD-2 |

## İlgili dosyalar

- [Ses sistemi](./02-ses-sistemi.md) · [Depolama yöneticisi](./03-depolama-yoneticisi.md)
- [Okuma deneyimi](../01-urun/02-okuma-deneyimi.md) · [Mobil ekranlar](../01-urun/03-mobil-ekranlar.md) · [Tasarım sistemi](../01-urun/04-tasarim-sistemi.md)
- [Genel mimari](../02-mimari/01-genel-mimari.md) · [Teknoloji yığını](../02-mimari/02-teknoloji-yigini.md) · [Proje yapısı](../02-mimari/03-proje-yapisi.md) · [Yerel geliştirme](../02-mimari/04-yerel-gelistirme.md)
- [Çapa şeması](../03-veri/01-capa-semasi.md) · [İçerik paketleri](../03-veri/03-icerik-paketleri.md) · [Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) · [Arama (FTS5)](../03-veri/05-arama-fts5.md)
- [Kaynaklar](../04-icerik/01-kaynaklar.md) · [Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md)
- [Yayın süreci](../07-yayin/01-yayin-sureci.md) · [Gizlilik](../07-yayin/02-gizlilik.md) · [Test stratejisi](../07-yayin/03-test-stratejisi.md)
- [Karar defteri](../00-ozet/02-karar-defteri.md) · [Sözlük](../00-ozet/03-sozluk.md) · [Kaynakça](../09-kaynakca.md)
