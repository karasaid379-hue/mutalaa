# A21 · Mobil iskelet

> **Sürüm:** 1.7 · **Tarih:** 30 Aralık 2026 · **Durum:** Taslak · **Bağlı kararlar:** [K-59](../../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-09](../../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji) · [K-29](../../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) · [K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-24](../../00-ozet/02-karar-defteri.md#k-24--tasarım-dili) · [K-30](../../00-ozet/02-karar-defteri.md#k-30--eski-plandan-çıkarılanlar) · [K-31](../../00-ozet/02-karar-defteri.md#k-31--geliştirme-aracı-claude-code) · [K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen)
> **Faz:** 2 · Mobil v1 (iç test) · **Önkoşul:** [A02](./A02-tek-depo-iskeleti.md) · [A04](./A04-capa-ve-test-vektorleri.md) · **İnsan adımı:** [İ-15](../06-insan-adimlari.md) (Expo hesabı, `eas login`; yalnız `eas init` ve EAS derlemesini bekletir) · [İ-30](../06-insan-adimlari.md) (cihaz kabulü; A22'yi bekletir)
> **Ajanlar:** `mobil-gelistirici` · `arastirmaci` · `test-yazari` · `metin-denetcisi` · `arayuz-denetcisi` · `inceleyici` · `belge-bekcisi` · **Beceriler:** `mobil-ekran` · `windows-sorun` · `karar` · **Tahmini oturum:** 3–4
> **Başlat:** `/asama A21`

## Amaç
Bu aşama `apps/mobile` altında Expo uygulamasının iskeletini kurar: rota ağacı (`src/app`), kök sağlayıcılar, hata sınırları, NativeWind ve tema altyapısı, ayar deposu, i18n'e hazır Türkçe metinler, üç derleme türü (`dev`, `internal`, `public`), EAS profilleri ve hata izleme. Sonraki mobil aşamalar (A22–A33) bu iskelete ekleme yapar. Aşama tedarikle başlar: çatı, kitaplıklar ve yazı tipleri hazır yapılardan, sabitlenmiş sürümlerle alınır (A21.0).

Aşama iki durumla izlenir ([K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 8):
- **Teknik tamam:** kod ve otomatik testler geçti, EAS geliştirme derlemesi alındı (A21.0–A21.7, A21.9).
- **Cihaz kabulü tamam:** kullanıcı A21.8 kontrol listesini emülatörlerde ve gerçek cihazda yürüttü ve bildirdi (İ-30).

İ-30 bitene kadar [İlerleme](../05-ilerleme.md) dosyasında A21 `engelli` olur (Not: "teknik tamam; İ-30 bekleniyor"). A22'nin önkoşuluna İ-30 dahildir. Bu, çalışma düzeni 3'ün genel kuralına (emülatör doğrulaması aşamayı bekletmez) K-54 ile getirilen istisnadır; kullanıcı doğrulamayı yapar, Claude Code emülatörde uygulama çalıştırmaz.

Proje taşıma ön adımı 21 Aralık 2026'da tamamlandı: proje kökü `C:\mutalaa-kit` (K-31). Bu aşamaya atanmış açık belge çelişkisi BÇ-91'dir (mobil kısmı): karar K-54 madde 6'da verildi; madde A21.0 yazı tipi denetimi ve A21.8 cihaz kabulü gelince `çözüldü` olur.

## Okunacak belgeler
- [Mobil mimari](../../06-mobil/01-mobil-mimari.md): §1–§5, §10, §12 (Sentry), §13, §14, §15
- [Mobil ekranlar](../../01-urun/03-mobil-ekranlar.md): §1 Alt sekmeler, §2 Rota ağacı, §6 hizalama notları
- [Teknoloji yığını](../../02-mimari/02-teknoloji-yigini.md): §2.1 Mobil, §4 Sürüm sabitleme ve yükseltme
- [Proje yapısı](../../02-mimari/03-proje-yapisi.md): §1 (`apps/mobile`), §2 bağımlılık kuralları, §5 lint, §7 `eas-build.yml`, §8
- [Yerel geliştirme](../../02-mimari/04-yerel-gelistirme.md): §1 (EAS CLI, hesaplar), §5 `apps/mobile/.env.example`, §6 adım 8–9, §10.4
- [Tasarım sistemi](../../01-urun/04-tasarim-sistemi.md): §3.1 yazı tipleri, §10 (`vars()` ile tema yöntemi)
- [Gizlilik](../../07-yayin/02-gizlilik.md): §2.2 ve §2.5 (kişisel veri içermeyen hata raporu)
- [Kaynaklar](../../04-icerik/01-kaynaklar.md): §1 (kaynak kaydı ve atıf), §3.1 (yazı tipi kartları), §5 (yeni kaynak ekleme)

## Kapsam
**Yapılır**
- Tedarik: çatı, kitaplık ve yazı tipi sürümlerinin yeniden ölçülüp sabitlenmesi, yazı tiplerinin ve bildirimlerinin indirilmesi, kaynak kayıtları ve yazı tipi denetimi (A21.0).
- Belge revizyonu ve kararlar (A21.R).
- Expo SDK 58'in doğrulanması ve `apps/mobile` uygulamasının kurulması.
- Rota ağacı (`src/app`), kök sağlayıcılar, beş sekme, ekran ve kök hata sınırları, mini oynatıcı yuvası, geliştirici rotasının `public` paketten çıkarılması (ME-3).
- NativeWind v4, React Native Reusables'ın altyapısı (bileşenler A22'de), Reanimated 4, Gesture Handler, MMKV, TrueSheet (aday; kullanılmaz) ve v1'in öteki yerel modüllerinin kurulumu.
- Ayar deposu, tema altyapısı (`sistem`, `kagit`, `ahar`, `gece`) ve yazı tiplerinin derlemeye gömülmesi.
- `app.config.ts`, `eas.json`, `src/lib/env.ts`, `src/lib/flags.ts`, i18n, telemetri ve veri gönderim politikası.
- ESLint (uygulamaya özel), Jest ve Node testleri, prebuild denetimi, EAS arşiv denetimi ve ilk EAS geliştirme derlemesi.
- Cihaz kabulü için kontrol listesinin yazılması (A21.8; sonuçları kullanıcı bildirir).

**Yapılmaz**
- `packages/ui-tokens`, tam jeton seti, simge takımı, React Native Reusables bileşenleri ve Tasarım vitrini: [A22](./A22-tasarim-vitrini.md).
- Veritabanları, manifest, `fetch-core.mjs`, `.db` Metro ayarı, `AppError` türlerinin tamamı: [A23](./A23-cihaz-veri-katmani.md).
- Alt sayfa kitaplığının seçimi ve `SheetHost`: [A24](./A24-okuyucu-mushaf-c.md) (A24.0 cihaz denemesi). Okuyucu: A24; alt sayfa içerikleri ve `[...capa].tsx` derin bağlantı rotası: A25; ses ve mini oynatıcının kendisi: A27.
- Mod C Kur'an yazı tipi adayı KFGQPC Hafs'ın indirilmesi ve yazı tipi seçimi (görsel kaliteye göre): A24.0.
- Ayar ekranlarının içeriği ve "Hata raporları" anahtarının ekranı, öz test (A32); Sentry yerel katmanının yeniden değerlendirilmesi, Maestro ve iç dağıtım derlemesi (A33); mağaza derlemesi (A34).
- Tanıtım ekranının içeriği ([Mobil ekranlar](../../01-urun/03-mobil-ekranlar.md) §5): [A32](./A32-ayarlar-erisilebilirlik-oz-test.md) A32.7. Bu aşama yalnız rotayı açar.
- Emülatörde ya da cihazda uygulama çalıştırma, Maestro akışı çalıştırma, ekran görüntüsü alma ve inceleme: kullanıcı yapar (A21.8, İ-30).

## Tedarik
Yapılar internetten, GitHub'dan ve paket kayıtlarından alınır; sürümler sabitlenir ([K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük)). Ölçümler 21 Aralık 2026'dadır; uygulama günü farklıysa A21.0 değerleri yeniden ölçer. Ölçüm yolları: `pnpm view` (kökteki `devEngines` yüzünden `npm view` hata verir), jsDelivr ve `arastirmaci`. Kesilmiş gösterilen özetlerin (`…`) tam değeri A21.0'da yazılır.

| Gerekli yapı | Seçilen kaynak (ad, sürüm, biçim) | Alma yolu | Eksiksizlik kanıtı ve not | Yedek aday | Son doğrulama |
|---|---|---|---|---|---|
| Expo SDK 58 çatısı ve şablonu | `expo` 58.1.4 (npm `latest`; React Native 0.88.2, React 19.3.0); `expo-template-default` 58.0.40 (npm `sdk-58`; integrity `sha512-FnhSa3Lu27d4…90T0g==`; 51 dosya); `create-expo` 5.1.10; şablon TypeScript `~6.0.3` taşır (K-34 ile uyumlu) | Şablon tarball'ı `expo-template-default@58.0.40` olarak indirilir ve `apps/mobile`e açılır (A21.2); `create-expo`nun yerel tarball şablonunu kabul edip etmediği A21.1'de doğrulanır | SDK 59 betası (`next` = 59.0.5) 16 Aralık 2026'da başladı, kararlısı Ocak başında bekleniyor; kullanılmaz (K-09). Tarball'ın integrity ve SHA-256 değeri `.tmp/a21/` altına ve bu dosyaya yazılır | `pnpm create expo-app apps/mobile --template default@sdk-58 --no-install --yes` | 21 Aralık 2026 |
| Expo'ya bağlı modüller | `bundledNativeModules.json` @ `expo@58.1.4` (SHA-256 `3676cfad8d16019d5f5a126872cb8dd900e955f9a1cbef667a3e4a7cdb1d55b5`; jsDelivr ve unpkg aynı içeriği verir): `expo-router` ~58.1.1, `expo-dev-client` ~58.0.23, `expo-updates` ~58.0.24, `expo-sqlite` ~58.0.19, `expo-audio` ~58.0.12, `expo-file-system` ~58.0.18, `expo-font` ~58.0.12, `expo-image` ~58.0.19, `expo-build-properties` ~58.0.12, `expo-constants` ~58.0.16, `expo-application` ~58.1.2 (Sentry `release` ve `dist` için), `react-native-screens` ~4.31.0, `react-native-safe-area-context` ~5.11.1, `react-native-svg` 15.16.0, `jest-expo` ~58.0.17 | `pnpm --filter @mutalaa/mobile exec expo install <paket>` aralığı verir; aralığın en yüksek sürümü çözülür ve `pnpm add --save-exact paket@x.y.z` ile tam sürüm yazılır (A21.2) | `expo install --check` A21.2'de hatasız olmalı | — | 21 Aralık 2026 |
| Animasyon ve jestler | `react-native-reanimated` 4.7.1, `react-native-worklets` 0.13.3, `react-native-gesture-handler` ~3.3.0 (aynı `bundledNativeModules.json`) | Yukarıdaki yol | `babel-preset-expo` worklets eklentisini kendisi ekler (A21.1'de doğrulanır) | — | 21 Aralık 2026 |
| Seçilmiş v1 modülleri | A22–A33 aşamalarının `## Tedarik` tablolarından çıkarılan envanter (A21.0, 21 Aralık 2026; `bundledNativeModules.json` @ `expo@58.1.4`): `expo-crypto` ~58.0.9 (A23 UUIDv7), `expo-sharing` ~58.0.24 (A28, A30), `expo-document-picker` ~58.0.5 (A30), `expo-clipboard` ~58.0.4 (A25), `expo-keep-awake` ~58.0.4 (A24), `expo-haptics` ~58.0.8 (A32; Android `VIBRATE` ekler), `expo-device` ~58.0.5 (A28; şablonla gelir, silinmez), `expo-asset` ~58.0.21 (A23); ağ modülü adayları `expo-network` ~58.0.6 ve `@react-native-community/netinfo` 12.0.1 (A23.1, A29, DY-8; ikisi de kurulur, seçim A23.1'de yapılınca kullanılmayan çıkarılır; 21 Aralık 2026 kararı, kapsam değişikliği: sonradan yeni geliştirme derlemesi istememek için). Hiçbiri `RECORD_AUDIO` ya da `POST_NOTIFICATIONS` istemez; ağ modülleri `ACCESS_NETWORK_STATE` ve `ACCESS_WIFI_STATE` ekler | Yukarıdaki yol | Plugin'siz ya da varsayılan seçenekle çalışır; `expo-sharing` yalnız giden paylaşım için kullanılır, plugin eklenmez | — | 21 Aralık 2026 |
| Kurulmayan adaylar (açık soruya bağlı) | `react-native-pager-view` 9.0.7 (MM-10; yerel) ve `@shopify/flash-list` ~2.3.2 (MM-10; yalnız JS); `@shopify/react-native-skia` 2.14.0 (MM-4; yerel); metin seçimi köprüsü (MM-15; yerel); iCloud yedek dışlama modülü (A27.6); `react-native-audio-api` ya da özel Media3 modülü (A27.9 yedeği); `@op-engineering/op-sqlite` (yedek) | — | Seçilirlerse yeni geliştirme derlemesi gerekir (yalnız JS olan `@shopify/flash-list` hariç) | — | 21 Aralık 2026 |
| Durum ve yerel depolama | `zustand` 5.1.0, `@tanstack/react-query` 5.108.9, `react-native-mmkv` 4.3.2, `react-native-nitro-modules` 0.37.2 | `pnpm --filter @mutalaa/mobile add --save-exact <paket>@<sürüm>` | MMKV `createMMKV()` ve `useMMKV()` dışa aktarır ve `react-native-nitro-modules` ister (A21.1'de doğrulanır) | — | 21 Aralık 2026 |
| Stil | `nativewind` 4.2.7, `tailwindcss` 3.4.19 | `pnpm --filter @mutalaa/mobile add --save-exact nativewind@4.2.7`; `tailwindcss` geliştirme bağımlılığı | SDK 58 için resmî beyan yok; doğrulama cihaz kabulündedir. NativeWind'in #1875 numaralı hatası yüzünden `animate-*` sınıfları kullanılmaz. NativeWind v5 kullanılmaz (K-29) | — | 21 Aralık 2026 |
| Arayüz bileşenleri altyapısı | React Native Reusables elle kurulur; `@react-native-reusables/cli` 0.7.1 yalnız `add` için; `@rn-primitives/portal` 1.5.3 | A21.2 | Bileşenlerin kendisi A22'de eklenir | Bileşenleri elle yazmak | 21 Aralık 2026 |
| Alt sayfa (aday) | TrueSheet 4.2.3 (17 Aralık 2026'da yayımlandı); gorhom 5.2.14 kurulmaz | `pnpm --filter @mutalaa/mobile add --save-exact` | Seçim A24.0'da cihaz denemesiyle yapılır (K-29); TrueSheet A21 derlemesine aday olarak girer ve kullanılmaz. A24.0'da seçilmeyen aday aynı aşamada `package.json`'dan çıkarılır. Çözüldü (27 Aralık 2026): [A24](./A24-okuyucu-mushaf-c.md#tedarik) TrueSheet'i seçti; `@gorhom/bottom-sheet` A24.0'da karşılaştırma için kuruldu ve A24.5'te kaldırıldı | gorhom 5.2.14 (A24.0'da karşılaştırma adayı) | 21 Aralık 2026 |
| Hata izleme | `@sentry/react-native` ~8.28.1 (Expo SDK 58 listesi); eklenti `@sentry/react-native/expo`, Metro ayarı `@sentry/react-native/metro`; hesap: altyapı (İ-27) | `expo install` yolu | Expo SDK 58 ile uyum A21.1'de sınanır | — | 21 Aralık 2026 |
| Test | `jest` 30.5.2, `@testing-library/react-native` 14.1.1, `test-renderer` 1.3.0, `@react-native/jest-preset` 0.88.2, `jest-expo` ~58.0.17 | `pnpm --filter @mutalaa/mobile add --save-exact -D` | `test-renderer` 1.3.0 jest-expo'nun sabitlediği sürümdür; tek kopya olduğu `pnpm why test-renderer` ile kanıtlanır | — | 21 Aralık 2026 |
| Lint | `eslint-plugin-react-hooks` 7.1.1 | `pnpm --filter @mutalaa/mobile add --save-exact -D` | `eslint-config-expo` kullanılmaz: eklentilerini ESLint en çok 9 destekliyor, depo ESLint 10 kullanıyor (K-54 madde 9) | — | 21 Aralık 2026 |
| Araçlar | `eas-cli` 28.5.0 (`pnpm dlx` ile; yerelde 25.2.0 kurulu), `expo-doctor` 1.21.9, Node 24.21.0 (`.nvmrc`), pnpm 12.14.0 (K-32); hesap: altyapı (İ-15) | `pnpm --filter @mutalaa/mobile exec pnpm dlx eas-cli@28.5.0 …` | `eas.json` `cli.version` ve `eas-build.yml` aynı eas-cli sürümünü taşır. Ücretsiz plan ayda 15 Android ve 15 iOS derleme verir, düşük öncelikli kuyruk ([fiyatlar](https://expo.dev/pricing)) | Yerel `expo run:android` (isteğe bağlı) | 21 Aralık 2026 |
| Yazı tipi denetim araçları | `fonttools` 4.69.1, `uharfbuzz` 0.57.0 (PyPI; Python 3.13 için Windows paketi var) | `uv run --no-project --with fonttools==4.69.1 --with uharfbuzz==0.57.0 python -I scripts/fonts/check_fonts.py` | Sürümler bu satırda sabittir | — | 21 Aralık 2026 |
| Yazı tipleri | Aile başına kaynak tablosu aşağıdadır | `curl` ile, kaynak başına yeni boş klasöre | Dosya ve bildirim aynı arşivden ya da aynı commit'ten gelir | Aşağıdaki notlar | 21 Aralık 2026 |

### Yazı tipi kaynakları
Her ailede TTF dosyaları ile bildirim dosyası aynı commit'ten ya da aynı arşivden gelir. Altı ailenin hepsinde hazır statik dosya bulundu; `instancer` ile örnek üretmek gerekmiyor. Ölçüm tarihi 21 Aralık 2026. İndirme ve denetim A21.0'da tamamlandı (altı aile, 23 TTF dosyası ve altı bildirim; kayıtlar `pipeline/sources/` altında, indirme betiği `scripts/fonts/indir.py`, denetim betiği `scripts/fonts/check_fonts.py`, rapor `data/reports/a21-yazi-tipi-denetimi.json`). Bayt sayıları ve SHA-256 değerleri her klasördeki `SHA256SUMS` dosyasındadır.

| Aile ve ağırlıklar | Kaynak (sürüm, commit) | Dosyalar | Bildirim |
|---|---|---|---|
| Literata 400, 400 italik, 500, 600, 700, 700 italik | `googlefonts/literata` etiketi 3.103, commit `0c2761b727a1b3a7cffd313c37f0f5163dfc7a63`; tek tek ham dosya | `fonts/ttf/Literata-{Regular,Italic,Medium,SemiBold,Bold,BoldItalic}.ttf` (eksiz optik boyut seti) | `OFL.txt` (4.389 bayt), aynı commit |
| IBM Plex Sans 400, 400 italik, 500, 600, 700, 700 italik | `IBM/plex` etiketi `@ibm/plex-sans@1.3.6`, commit `2e90fe366fdc27c12682db13e5aa20ded3d90908`; tek tek ham dosya | `packages/plex-sans/fonts/complete/ttf/IBMPlexSans-{Regular,Italic,Medium,SemiBold,Bold,BoldItalic}.ttf` | `license.txt`, aynı klasörde. npm paketi elendi: içinde TTF yok |
| Noto Naskh Arabic 400, 500, 600, 700 | `notofonts/arabic` sürüm arşivi `NotoNaskhArabic-v2.021.zip` (SHA-256 `6c050ab9bd087d69b733c505a7576e60c528c2f33cd7b91005a5bd7da4514032`, 30 üye, 2.922.060 bayt; etiketin işaret ettiği commit `59f5a3fd985bf24858915c3dddfc51a537640965`) | `NotoNaskhArabic/unhinted/ttf/NotoNaskhArabic-{Regular,Medium,SemiBold,Bold}.ttf` | Arşiv kökündeki `OFL.txt` |
| Amiri 400, 700 | `google/fonts` commit `6c1dbe27dcf7d817d4b62cec033ba77fa8e2a5ec` | `ofl/amiri/Amiri-{Regular,Bold}.ttf` (sürüm 1.002) | `ofl/amiri/OFL.txt` |
| Amiri Quran 400 | `google/fonts` commit `6c1dbe27dcf7d817d4b62cec033ba77fa8e2a5ec` (A15 baytları korunur; `data/gelen/amiri-quran-font/2026-11-10/`, aynı commit'ten yeniden çekilen baytlar kayıtlı özetle aynı) | `ofl/amiriquran/AmiriQuran-Regular.ttf` (1.003; 136.920 bayt) | `ofl/amiriquran/OFL.txt` (4.392 bayt) |
| Scheherazade New 400, 500, 600, 700 | `google/fonts` commit `6c1dbe27dcf7d817d4b62cec033ba77fa8e2a5ec` (mevcut kayıt ve panel kopyası; Regular baytları A19 ile aynı) | `ofl/scheherazadenew/ScheherazadeNew-{Regular,Medium,SemiBold,Bold}.ttf` (4.500) | `ofl/scheherazadenew/OFL.txt` |

Notlar:
- **Amiri 1.002:** google/fonts'taki Amiri 1.002'dir. 1.003 sürümü yalnız Latin aralık (kerning) düzeltmesi getirir. Amiri yalnız Arapça dizilerde kullanıldığı için 1.002 yeterlidir. Yedek: `aliftype/amiri` 1.003 arşivi (SHA-256 `81af0aff7d2086d8af24cea7202f7546130997982534691373485cd96744d05e`, 1.033.533 bayt; özet GitHub API'den alındı, arşiv indirilmedi).
- **Noto arşivi:** Arşiv diske açılmaz; `pipeline` içindeki `ingest/arsiv_guvenli.py` ile bellekte okunur. Önce üye listesi alınır (`unzip -l` eşdeğeri) ve beklenen yollar doğrulanır. Yalnız listedeki TTF dosyaları ve `OFL.txt` yazılır, SHA-256 değerleri kaydedilir.
- **İki nokta (A21.0 denetimiyle çözüldü, 21 Aralık 2026):**
  - Literata'nın eksiz seti metin boyutudur: değişken dosyada opsz ekseni 7–72, varsayılan 12; Regular'ın 1.789 glifinde ilerleme genişliği opsz 12 örneğiyle 0 fark gösterir (opsz 7, 36 ve 72 ile 1.680, 1.578 ve 1.593 fark). Öteki beş dosyada da en yakın örnek 12'dir.
  - Scheherazade Regular dosyası (331.504 bayt) öteki üç ağırlığın (582.492–593.472 bayt) yarısı kadardır, ama dört dosyada cmap aynıdır (800 kod noktası) ve glif kapsamı denktir. Fark `glyf` tablosundadır: Regular'da bileşik (composite) glifler (1.130) ağırlıklıdır, ötekilerde parçalar açılmıştır (301 bileşik glif).
- **PostScript adı:** Denetim betiği her dosyada `name` ID 6'yı okur. PostScript adı dosya adından farklıysa `assets/fonts` kopyası PostScript adıyla adlandırılır; baytlar değişmez, SHA-256 aynı kalır. Dosya adı ve PostScript adı kayda yazılır. A21.0 sonucu: 23 dosyanın 20'sinde ad dosya adıyla aynıdır; IBM Plex Sans'ta üç dosya farklıdır ve `assets/fonts` altında şu adlarla durur: `IBMPlexSans-Regular.ttf` → `IBMPlexSans.ttf`, `IBMPlexSans-Medium.ttf` → `IBMPlexSans-Medm.ttf`, `IBMPlexSans-SemiBold.ttf` → `IBMPlexSans-SmBld.ttf`.
- **BÇ-91 ölçümü:** U+FD40–FD4F kapsamı Noto Naskh Arabic ve Scheherazade New'in her dosyasında 16/16 ve anahatlar dolu; Amiri ve Amiri Quran'da 0/16. Tanzil Uthmani'nin 6.236 ayetinin hepsi bütün Arapça dosyalarda `.notdef`'siz şekillenir; `ar-tz-*` parçalarında işaretler GPOS ile konumlanır.
- **Scheherazade bildirimi CRLF'lidir** (94 CR). `notice_text` kayıtta kaçışlı temel dizge olarak (`\r\n`) yazıldı; ayrıştırılan değer kaynağın baytlarıyla aynıdır ve kayıt dosyası LF kalır.
- **Yazı tipi dosyası ve bildirim kaynak kaydındadır:** bildirim metni `notice_text` alanında bayt bayt durur ve uygulamayla dağıtılır; lisans adı ya da lisans denetimi eklenmez (K-54 madde 2, K-42).

Mod C'nin ikinci Kur'an yazı tipi adayı KFGQPC Hafs 3.0 (`https://fonts.qurancomplex.gov.sa/fonts/KFGQPC-Hafs-V30.zip`, doğrudan indirilir) [A24](./A24-okuyucu-mushaf-c.md) A24.0'da alınır; bu aşama yalnız Amiri Quran'ı gömer. Sonradan eklenecek Kur'an yazı tipleri (A26'da DigitalKhatt Old Madina, [K-59](../../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26); KFGQPC Hafs, `QPC1BSML` ve `Surahs` kullanılmaz) `expo-font` eklentisiyle gömülmez; çalışma anında `Font.loadAsync` ile yüklenir (21 Aralık 2026 kararı), böylece her ekleme yeni geliştirme derlemesi istemez. Ayrıntı A24.0 ve A26'dadır; A21.9'da o aşama dosyaları eşitlenir.

Kendimiz yapacağımız işler: rota ağacı ve kök sağlayıcılar, hata sınırları, ayar deposu, tema altyapısı, `src/lib` modülleri (`env`, `flags`, `kv`, `query`, `telemetry`, `fonts`, `i18n` ve açık eşlemeli `trLower`/`trUpper`), `app.config.ts` ve `eas.json`, Node betikleri (`scripts/`), ESLint yapılandırması ve sınırları, yazı tipi denetim betiği, yapılandırma ve EAS testleri. Hesaplar (Expo, Sentry) altyapıdır.

## Veri gönderim politikası
Tek kaynak burasıdır; A21.3 ve A21.6 buna uyar. Mobil mimari §12 ve [Gizlilik](../../07-yayin/02-gizlilik.md) §2.2 bu politikaya göre eşitlenir (A21.9).

### Katman kararı: A21'de yalnız JavaScript katmanı gönderir
Araştırmada `@sentry/react-native` 8.28.1 ve sentry-android 8.57.0 kaynakları okundu (21 Aralık 2026). Bulgular:
- JS `beforeSend` ve `beforeBreadcrumb` yerel olayları süzmez. Yerel çökme ve ANR olayları JS süzgecinden hiç geçmeden gider (Sentry belgesi, "Filtering").
- sentry-android her yerel olaya kurulum kimliği yazar: `user.id = Installation.id(context)`. Bu `sendDefaultPii` değerine bağlı değil. Bu kimlik Gizlilik ve Mobil mimari §12'deki "kullanıcı tanımlayıcısı gönderilmez" kuralını çiğner.
- Yerel olayları süzmenin yolu şu: `autoInitializeNativeSdk: false` verilir ve yerel SDK `MainApplication` (Android) ve `AppDelegate` (iOS) içinde kendi `beforeSend` işleviyle elle başlatılır. Sentry'nin Expo eklentisi bu geri çağırmayı yazamıyor; bunun için kendi config plugin'imiz gerekir. Bu yolun doğrulanması Sentry hesabı ve `dev` dışında bir derleme ister; ikisi de A21'de yok, ilk `internal` derleme A33'te.

Bu yüzden yerel süzgeç doğrulanamıyorsa yerel gönderim kapalı başlar:
- `init` seçeneklerinde `enableNative: false`. Yerel SDK hiç başlamaz. Olaylar JS'nin `fetch` taşımasıyla gider ve hepsi `beforeSend`'den geçer. Yerel çökme, ANR ve oturum gönderilmez. JS ölümcül hataları yine raporlanır.
- Bedeli: MMKV, SQLite ve ses gibi yerel modüllerin çökmeleri raporlanmaz.
- A33'te yerel katman yeniden değerlendirilir (`/karar`). Açılacaksa kendi config plugin'imiz ve yerel `beforeSend` yazılır. Bu `beforeSend` `user`'ı ve yerel kırıntıları siler. `internal` derlemede deneme çökmesiyle Sentry panelinde doğrulanır.
- Yerel SDK kapalı olduğu için `release` ve `dist` kendiliğinden gelmez; `init` içinde açıkça verilir. Değerler `expo-application`'dan alınır: uygulama kimliği, `nativeApplicationVersion` ve `nativeBuildVersion`. Biçim A21.1'de Sentry Gradle betiği ve sentry-cli kaynağından doğrulandı: Android'de `release` = `<applicationId>@<versionName>+<versionCode>`, `dist` = `versionCode`. `init` içinde `release` = `${Application.applicationId}@${Application.nativeApplicationVersion}+${Application.nativeBuildVersion}` ve `dist` = `Application.nativeBuildVersion` verilir. Yığın izi eşleşmesi asıl olarak `debug_meta` içindeki Debug ID ile yapılır; `release` ve `dist` zayıf bağdır.

### İzin listesi
`beforeSend` olayı silerek değil, **yeniden kurarak** süzer: listede olmayan her alan düşer.

| Alan | Gönderilen |
|---|---|
| Üst düzey | `event_id`, `timestamp`, `platform`, `level`, `release`, `dist`, `environment`, `exception`, `breadcrumbs`, `sdk`, `debug_meta`, `tags`, `extra`, `contexts` (her birinin içi aşağıdaki satırlara göre süzülür) |
| İstisna | Tür; değer olarak yalnız `AppError` kodu, ötekiler `[ayıklandı]`; `mechanism` (`type`, `handled`); yığın çerçevelerinde `filename`, `abs_path`, `function`, `lineno`, `colno`, `in_app` |
| `sdk` | Yalnız `name` ve `version`; `packages` ve `integrations` düşer (SDK bunları `beforeSend`’den sonra ekler, `beforeEnvelope` kancası yeniden süzer). Ek olarak uygulama `settings.infer_ip: 'never'` yazar: veri taşımaz, sunucunun IP’yi bağlantıdan doldurmasını kapatır |
| `debug_meta.images[]` | Yalnız `type`, `code_file`, `debug_id`. Hermes kaynak eşlemeleri Debug ID ile bu alandan eşleşir; alan düşerse yığın izi okunmaz |
| `tags` | Yalnız `flavor` |
| `extra` | Yalnız `errorKind`, `packId`, `packVersion` |
| `contexts.os` | `name`, `version` |
| `contexts.ota_updates` | `channel`, `runtime_version`, `update_id` |
| `contexts.react_native_context` | `react_native_version`, `js_engine`, `hermes_version` |
| Cihaz | Hiçbir alan: model, üretici, ad, kimlik, bellek, ekran, dil ve saat dilimi gönderilmez |
| `breadcrumbs[]` | Her kırıntı yeniden kurulur: `type`, `category`, `level`, `timestamp` ve süzülmüş `data`. Gezinmede (`navigation`) yalnız `data.from` ve `data.to` rota şablonu olarak, parametresiz. Ağda (`xhr`, `fetch`) yalnız sorgusuz ve parçasız `data.url`, `data.method`, `data.status_code`. `message` alanı düşer. Öteki bütün türler (`console`, `touch`, `ui.*` vb.) atılır |
| Hiç gönderilmez | `user`, `request` (gövde, sorgu, başlık, çerez), `server_name`, `modules`, `fingerprint`, `contexts.device`, `contexts.app`, `contexts.expo_constants` (`session_id` ve `eas_project_id` taşır), öteki bütün bağlamlar |
| Kapalı | Oturum izleme, ekran görüntüsü, görünüm hiyerarşisi, oturum tekrarı, başarım izleme |

Hata sınırı hatayı `captureError(error, { errorKind })` ile bildirir; kalan alanlar bu politikadan geçer. Ayar kapalıyken hiçbir şey gönderilmez, çünkü SDK kapatılır.

## Adımlar
### A21.R · Belge revizyonu ve kararlar (`belge-bekcisi`, `/karar`)
Taşımadan sonra, `feat/a21-mobil-iskelet` dalında yapılır. Aşamaya atanmış `açık` belge çelişkisi BÇ-91 (mobil kısmı) planın ilk maddesidir: karar K-54 madde 6'da verildi ([Belge çelişkileri](../07-belge-celiskileri.md)).
- Bu dosya 1.3 sürümüne yazılır: 16 madde, on karar, cihaz kabulü kuralı, veri gönderim politikası ve bu adım yapısı.
- `/karar` ile:
  - K-09: SDK 58; alt sınır `expo` ≥ 58.1.4; SDK 59 betası kullanılmaz.
  - K-29: alt sayfa A24.0'da seçilir.
  - K-31: proje yolu.
  - Yeni K-54 "Mobil iskelet": karar 3–7, 9 ve 10, cihaz kabulü kuralı, ESLint yolu, veri gönderim politikası. Politikanın içinde Sentry yerel katmanının A21'de kapalı olduğu (`enableNative: false`) ve A33'te yeniden değerlendirileceği de yazılır.
- İ-30 açılır ([İnsan adımları](../06-insan-adimlari.md)). [Aşama haritası](../04-asama-haritasi.md)nda A22 önkoşuluna İ-30 eklenir. CLAUDE.md çalışma düzeni 3'e istisna satırı eklenir (korunan dosya; kanca onay sorar).
- **Bitti sayılır:** K-09, K-29, K-31 ve K-54 karar defterinde; İ-30 açık; bağlantı denetimi (`node .claude/skills/belge-esitle/baglanti-denetimi.mjs docs CLAUDE.md .claude`) temiz.

### A21.0 · Tedarik ve indirme (`arastirmaci`, Claude)
- Tablo yeniden ölçülür (npm `latest` ve `sdk-58` etiketleri, `bundledNativeModules.json`, GitHub etiketleri `git ls-remote`, belge sayfaları). SDK 59 etiketleri "kullanılmaz" notuyla yazılır. Açılmayan adresin ya da uyumsuz sürümün yerine "Yedek aday" sütunundaki kaynak kullanılır ve tablo güncellenir.
- Kitaplıkların sürümü paket kaydından doğrulanır (`pnpm view <paket> version`, `dist-tags` ve eş bağımlılık aralıkları); değerler tablodakiyle aynı olmalıdır. Kitaplıkları bu adım kurmaz; kurulum A21.2'dedir.
- A22–A33 aşamalarının Tedarik tablolarından yerel modül envanteri çıkarılır.
  - Seçilmiş modüller kurulur: ör. `expo-crypto`, `expo-sharing`, `expo-document-picker`, `expo-clipboard`, `expo-keep-awake`.
  - Açık soruya bağlı adaylar (MM-10, MM-15, ağ modülü, Skia) kurulmaz; gerekçeleriyle listelenir.
- Yazı tipleri "Yazı tipi kaynakları" tablosundaki gibi indirilir. Her kaynak `data/gelen/<kaynak>/<YYYY-AA-GG>/` altına yeni boş klasöre iner; klasörde TTF dosyaları, bildirim dosyası ve `SHA256SUMS` (sha256sum biçimi) bulunur. Her dosyanın bayt sayısı ölçülüp kayda yazılır. Amiri Quran için A15.0'ın `data/gelen/amiri-quran-font/` klasörü varsa dosya özeti karşılaştırılır (baytlar korunur), yoksa burada indirilir. İndirme formu çıkarsa Claude Code doldurur.
- Kaynak kayıtları (`pipeline/sources/<kimlik>.toml`):
  - Yeni kayıtlar: `literata-font`, `ibm-plex-sans-font`, `amiri-font`, `noto-naskh-arabic-font` (`tur = "font"`).
  - Güncellenen kayıtlar: `amiri-quran-font`, `scheherazade-new-font`.
  - Kayıt alanları: gerçek kaynak, sürüm ya da commit, bildirim dosyasının yolu, `notice_text`. Dosya adları ve PostScript adları notlara yazılır.
  - Kayıt sayısını sınayan test varsa güncellenir. `uv --directory pipeline run mutalaa sources check` 0 hata vermeli.
- Yazı tipi denetimi `scripts/fonts/check_fonts.py` ile yapılır (`uv run --no-project --with fonttools==4.69.1 --with uharfbuzz==0.57.0 python -I scripts/fonts/check_fonts.py`). Denetlenenler:
  - PostScript adı dosya adıyla aynı mı (`name` ID 6).
  - Latin ailelerde Türkçe harflerin kapsamı %100.
  - Arapça ailelerde `ar-tz-*` Tanzil parçaları HarfBuzz ile şekillendirilir: `.notdef` sayısı 0, işaretler GPOS ile konumlanmış, küme sırası sağdan sola. Bu parçalar kaynaktan alınmıştır; hafızadan metin yazılmaz.
  - U+FD40–FD4F kapsamı (BÇ-91).
  - Scheherazade New ağırlıkları arasında glif kapsamının denkliği.
  - Rapor: `data/reports/a21-yazi-tipi-denetimi.json`.
- **Bitti sayılır:** tablodaki her adres açılıyor ya da yedeğe geçildiği tabloda yazılı; altı yazı tipi ailesinin dosyaları, bildirimleri ve `SHA256SUMS` `data/gelen/` altında; altı font kaydı `sources check`ten geçiyor; yazı tipi denetim raporu temiz; kitaplık sürümleri tabloyla aynı; "Son doğrulama" sütunu dolu.

### A21.1 · Doğrulamalar ve denemeler (`arastirmaci`; denemeleri `mobil-gelistirici` yapar)
- Belgeden doğrulanacaklar (resmî belge ve kaynak; sonuçlar `/belge-esitle` ile ilgili dokümana işlenir):
  - `create-expo` yerel tarball şablonunu kabul ediyor mu.
  - `expo-font` eklentisinin statik dosya adlandırması (PostScript adı) ve iki platformda aynı çözümlenmesi.
  - Sentry AB bölgesi için eklentideki `url` değeri. Eklenti belgesinde AB örneği yok; veri konumu sayfası AB alan adını `de.sentry.io` diye veriyor. Değer İ-27'de bölge seçilince veri konumu sayfasından ve sentry-cli kaynağından (`config.rs` 3.8.0) kesinleşir; sentry-cli belgesi `cli.sentry.dev` sitesine taşındı. ABD seçilirse varsayılan kalır.
  - Sentry `release` ve `dist` adlarının kaynak eşlemesi yüklemesinde (Expo eklentisi, Gradle adımı) hangi biçimde üretildiği. `init` içindeki adlar bununla aynı olmalı (politika bölümü).
  - pnpm izole düzeni ile Metro'nun birlikte çalışması (K-32'nin yeniden sınanması; Expo SDK 58'e özel uyumluluk tablosu yoktur). Sorun çıkarsa yedek `pnpm-workspace.yaml` içinde `nodeLinker: hoisted`'dır ve `/karar` ister. EAS'in pnpm çalışma alanını derlemesi.
  - Expo Router'da `Tabs` için özel sekme çubuğu yöntemi (MM-9) ve rota testi yardımcısı. Rota klasörü `src/app` olarak kararlaştırıldı (K-54).
  - `eas.json` profil `env` değerlerinin `app.config.ts` değerlendirilirken okunabilmesi; EAS proje kimliğinin dinamik yapılandırmadaki yeri; `expo-updates` kanal ayarı.
  - SDK 58'de Yeni Mimari'nin tek mod olduğu.
- **Belge doğrulaması sonuçları** (21 Aralık 2026, `arastirmaci`; kaynaklar Expo `sdk-58` dalı ve docs.expo.dev, eas-cli `v28.5.0`, sentry-react-native `8.28.1`, sentry-cli `3.8.0`):
  - **`create-expo` yerel tarball:** `--template ./yol/sablon.tgz` ya da `file:` önekli yol kabul edilir ([README](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/create-expo/README.md)); docs.expo.dev sayfası yerel yoldan söz etmez. Kullanılırsa `--no-install --no-agents-md` şarttır, hedef klasör boş olmalıdır (çakışan dosyada komut çıkar), `package.json` adı klasör adına yeniden yazılır ve sonradan `@mutalaa/mobile` yapılır. Elle açma da geçerlidir (A02 yer tutucusu varsa bu tercih edilir): tarball'daki `package/` öneki atılır, `gitignore` → `.gitignore` yapılır, `_vscode/` klasörü alınmaz; `app.json` yer tutucuları (`name: "HelloWorld"`, `slug`, `scheme`) yazılır. Tarball: 51 dosya, `shasum` `a75a489dc73afe609f49ca14d64bc99aba5f00d5`, `integrity` `sha512-FnhSa3Lu27d4b7kgQKutyUHgPolh/ED75xoZxPZve4oyTfuhcm6r8p5IPfvmc7kzTR6snoRhlICVEmYag90T0g==`.
  - **`expo-font` eklentisi:** Android'de aile adı dosya adından gelir; iOS adı dosyanın içinden okur; Expo, iki platformda aynı adı almak için dosya adını PostScript adıyla aynı yapmayı önerir ([Fonts kılavuzu](https://docs.expo.dev/develop/user-interface/fonts/)). Eklenti dosyaları Android'de `assets/fonts` altına adı değişmeden kopyalar, iOS'ta `UIAppFonts` girdisi dosyanın `basename` değeridir. Yalnız küçük harfli `.ttf`, `.otf`, `.woff`, `.woff2` uzantıları kabul edilir; klasör verilirse tek seviye açılır.
  - **Sentry eklentisi ve AB:** `organization`, `project`, `url` isteğe bağlıdır; eksikse prebuild uyarı verir (anahtarı `undefined` yazmak susturur). Ortam değişkenleri (`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL`) eklenti ayarından önce gelir ([withSentry.ts](https://raw.githubusercontent.com/getsentry/sentry-react-native/8.28.1/packages/core/plugin/src/withSentry.ts), [config.rs](https://raw.githubusercontent.com/getsentry/sentry-cli/3.8.0/src/config.rs)). AB organizasyonunda `SENTRY_URL` unutulursa yükleme ABD'ye gider. AB alan adı `de.sentry.io` ([veri konumu](https://docs.sentry.io/organization/data-storage-location/)); tam `https://` biçimi belgede yoktur.
  - **`release` ve `dist`:** biçim "`release` ve `dist` adları" maddesindeki gibidir (Gradle betiği ve sentry-cli kaynağı). `debug_meta` `enableNative: false` iken de JS SDK'sı tarafından doldurulur.
  - **MM-9 ve test:** özel sekme çubuğu için kaynaktaki yol `tabBar` prop'u ve `BottomTabBar`'dır (`expo-router/js-tabs`); kök `expo-router` dışa aktarması kaynakta `@deprecated` işaretlidir. `expo-router/native-tabs` yuva için uygun değildir. `renderRouter` `async`'tir ve varsayılan bağlamı `./app`'tir; bizde `./src/app` verilir. Hata sınırları yöntemi (`unstable_settings.screenErrorBoundary`) belge ve kaynakla doğrulandı; navigator düzeyindeki `unstable_screenErrorBoundary` prop'u kaynakta bulunamadı (kullanılmaz).
  - **`eas.json` `env`:** yerelde profil `env` değeri sunucu değişkenini ezer ve çakışmada uyarı verilir ([evaluateConfigWithEnvVarsAsync.ts](https://raw.githubusercontent.com/expo/eas-cli/v28.5.0/packages/eas-cli/src/build/evaluateConfigWithEnvVarsAsync.ts)); derleyici tarafındaki öncelik belgelenmemiştir, bu yüzden aynı ad iki yerde tanımlanmaz. `extra.eas.projectId` ve `updates.url` (`https://u.expo.dev/<proje kimliği>`) `app.config.ts`'e elle yazılır. `channel` alanı `developmentClient` profilinde etkisizdir. `runtimeVersion: { policy: 'fingerprint' }` belgelidir.
  - **Yeni Mimari:** SDK 55'ten beri tek moddur, `newArchEnabled: false` yok sayılır ([new-architecture](https://raw.githubusercontent.com/expo/expo/sdk-58/docs/pages/guides/new-architecture.mdx)). TrueSheet 4.2.3: RN ≥ 0.82, Yeni Mimari, Expo eklentisi yok, Expo Go'da çalışmaz; `minSdk` 24 `gradle.properties`'ten gelir; `consumerProguardFiles` vardır.
  - **`expo-audio` eklentisi:** A21.5 tablosu `sdk-58` kaynağıyla uyuşur. `android.blockedPermissions` izni `tools:node="remove"` ile siler.
  - **pnpm ve Metro:** pnpm izole kurulum SDK 54'ten beri desteklenir; `expo/metro-config` monorepoyu kendisi kurar, elle `watchFolders` ya da `nodeModulesPaths` yazılmaz; pnpm ayarları yalnız `pnpm-workspace.yaml`'dadır. Sentry'nin Expo için Metro yardımcısı `getSentryExpoConfig`'dir.
  - **Doğrulanamayanlar:** AB `SENTRY_URL` tam biçimi; org belirtecinin URL gömüp gömmediği (yalnız sentry-cli koduna dayanır); EAS'in `devEngines.packageManager` alanını okuyup okumadığı; `eas.json` `env` ile EAS ortam değişkeninin derleyicideki önceliği; `tabBar` prop'unun çalışma doğrulaması (A21.3 testi); `renderRouter` ile `src/app` kullanımı (A21.3 testi).
- Çözülenler (21 Aralık 2026, `arastirmaci`; kaynaklar Expo `sdk-58`, eas-cli `v28.5.0`, sentry-react-native `8.28.1`):
  - Sentry hata saklama süresi plana bağlıdır ve veri alındığı andaki plana göre belirlenir: Developer (ücretsiz) 30 gün, Team ve Business 90 gün. Organizasyon ayarıyla kısaltma belgede bulunamadı.
  - `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL` ortam değişkenleri varsa eklenti ayarından önce gelir (Sentry Expo kaynak eşlemesi belgesi).
  - Sentry yerel katmanı: politika bölümündeki katman kararı. `enableNative: false` olunca yerel SDK başlamaz, taşıma `fetch` olur, JS ölümcül hataları yine yakalanır.
  - `close()` sonrası yeniden `init()`: yerel SDK kapalı olduğu için davranış saf JS'dir. JS SDK belgesi bu sırayı tarif ediyor (`await Sentry.close()`, sonra `Sentry.init()`). A21.6'da sahte taşımayla Jest testi kanıtlar; test geçmezse açma yeniden açılışta etkili olur.
  - expo-audio eklenti seçenekleri ve varsayılanları (A21.5 tablosu). Varsayılanlar: `recordAudioAndroid: true`, `enableBackgroundPlayback: true`. `recordAudioAndroid: false` izni yalnız eklemez; başka bir kitaplık eklerse silmez.
  - EAS proje arşivi varsayılan olarak commit edilmemiş ve izlenmeyen dosyaları da içerir. `cli.requireCommit` varsayılanı `false`. Plan `requireCommit: true` kullanır; arşiv o zaman yalnız HEAD'den çıkar (A21.5).
  - `eas build:inspect`: bayraklar `-p/--platform` (zorunlu), `-e/--profile`, `-s/--stage` (`archive`, `pre-build`, `post-build`; zorunlu), `-o/--output` (zorunlu), `--force`. Derleme başlatmaz; ücret ve kota harcamaz. Çıktı klasörü proje içinde olabilir. `eas login` ister; `--non-interactive` bayrağı yoktur.
  - EAS imajı: `sdk-58` takma adı `ubuntu-26.04-jdk-17-ndk-r27b-sdk-58` imajını gösterir; içinde pnpm 11.27.0 ve Node 22.23.2 var. Profilde `node`, `pnpm` ve `image` alanları sabitlenir.
  - `eas build --json` etkileşimsiz kipi de açar. `--no-wait` ile stdout'a bir **dizi** basar; öğeler `BuildFragment` nesnesidir (`id`, `status`, `platform`, `buildProfile`, `gitCommitHash` …). `build:view <id> --json` tek nesne basar; APK adresi `artifacts.buildUrl` alanındadır. Durumlar: `NEW`, `IN_QUEUE`, `IN_PROGRESS`, `PENDING_CANCEL`, `FINISHED`, `ERRORED`, `CANCELED`. JSON dışındaki iletiler stderr'e gider.
  - `eas.json` profil `env` değerleri `app.config.ts` değerlendirilirken hem yerelde hem EAS derleyicisinde okunur. Aynı ad EAS ortamında da varsa öncelik yerelde ve derleyicide farklı olabilir. Bu yüzden aynı ad iki yerde tanımlanmaz (A21.5).
  - pnpm Windows'ta betikleri `cmd.exe` ile koşar. `shellEmulator` varsayılanı `false`. Bu yüzden `with-flavor.mjs` kullanılır ve ayar değiştirilmez.
- TrueSheet 4.2.3 denetimleri:
  - Yeni Mimari zorunlu; RN ≥ 0.82 ve Expo SDK 55+ ister. Bizde RN 0.88.2 ve SDK 58 var. SDK 58'de Yeni Mimari'nin tek mod olduğu yine de belgeden doğrulanır.
  - minSdk: kitaplığın varsayılanı 24; uygulamanın `rootProject.ext` değeri varsa o kullanılır. Bizim 24 ile uyumlu.
  - Expo eklentisi yok ve gerekmiyor; CNG ile kendiliğinden bağlanır. Expo Go'da çalışmaz, geliştirme derlemesi gerekir.
  - ProGuard/R8: kitaplık kendi kurallarını `consumerProguardFiles` ile taşıyor (R8 sorunu #883 kapalı). Elle kural yazılmaz. Küçültme açık ilk derleme A33'teki `internal` derlemedir; orada yeniden sınanır.
  - Klavye: Android'de pencere `adjustResize` olmalı. `app.config.ts` içinde `android.softwareKeyboardLayoutMode` ya hiç yazılmaz ya da `resize` olur; `pan` olmaz (A21.5 testi).
  - Erişilebilirlik: `accessibilityOptions` prop'u ekran okuyucu metinlerini yerelleştirir. Türkçe metinler A24.0 denemesinde verilir.
  - Bağlanma autolinking iledir ve prebuild çıktısında görünmez; kitaplığın autolinking listesinde olduğu 22 Aralık 2026'da elle görüldü. Çalışma zamanı İ-30'da sınanır.
- ME-3 paket denemesi; yalnız belge okumakla yetinilmez:
  - Örnek kod: `@/features/dev-tools` içinde `DevToolsScreen` ve işaret dizgesi.
  - Metro'da `resolveRequest`, hem takma adı (`@/features/dev-tools`) hem de çözülmüş dosya yolunu yakalar.
  - Paketler `pnpm --filter @mutalaa/mobile exec expo export --platform android --output-dir dist/<tür>` ile üretilir (`dist/` git dışı).
  - `dev` paketinde işaret dizgesi bulunmalı, `public` paketinde bulunmamalıdır.
  - Boş modül gerçek modülün dışa aktarma arayüzünü taşır: `satisfies typeof import('./index')` ile `typecheck` bunu kilitler.
- **Bitti sayılır:** her maddenin sonucu kaynak bağlantısıyla `/belge-esitle` üzerinden ilgili dokümanda; ME-3 denemesi `dev` ve `public` paketlerinde beklenen sonucu verdi; SDK 58 seçimi K-09'dadır (A21.R).

### A21.2 · Kurulum (`mobil-gelistirici`)
Mobil komutlar `apps/mobile` bağlamında çalışır: `pnpm --filter @mutalaa/mobile exec …`; `dlx` ile çalışan araçlar `pnpm --filter @mutalaa/mobile exec pnpm dlx <araç>@<sürüm> …` biçiminde verilir. `pnpm -C apps/mobile dlx …` çalışmaz: `dlx` çalışma alanı kökünde koşar, orada Expo projesi yoktur ve `npx` kökteki `devEngines.packageManager` yüzünden `EBADDEVENGINES` verir (21 Aralık 2026'da denendi). `cd` kullanılmaz.
- Şablon `expo-template-default@58.0.40` tarball'ından kurulur. Integrity ve SHA-256 değeri `.tmp/a21/` altına ve bu dosyaya yazılır. A02'nin bıraktığı yer tutucu varsa onun yerine geçer; bu durumda tarball elle açılır (`package/` öneki atılır, `gitignore` → `.gitignore`, `_vscode/` alınmaz, `app.json` ve `package.json` yer tutucuları yazılır; A21.1 sonuçları). `create-expo` kullanılırsa `--no-install --no-agents-md` verilir.
- `src/app` yapısı korunur. Örnek içerik ve `scripts/reset-project.js` silinir. Gereksiz şablon paketleri çıkarılır: `expo-glass-effect`, `expo-symbols`, `expo-web-browser`, `@expo/ui`, `react-native-web`, `react-dom`.
- Bütün paketler `pnpm add --save-exact paket@x.y.z` ile tam sürümle kurulur. Expo paketlerinin sürümü SDK tablosundan alınır. Expo'ya bağlı paketler `expo install` aralığından çözülür: `expo-router`, `expo-dev-client`, `expo-updates`, `expo-sqlite`, `expo-audio`, `expo-file-system`, `expo-font`, `expo-image`, `expo-application`, `expo-constants`, `expo-build-properties`, `react-native-reanimated`, `react-native-worklets`, `react-native-gesture-handler`, `react-native-safe-area-context`, `react-native-svg`, `@sentry/react-native` ve A21.0'ın seçtiği yerel modüller (`expo-crypto`, `expo-sharing`, `expo-document-picker`, `expo-clipboard`, `expo-keep-awake`, `expo-haptics`, `expo-device`, `expo-asset`, `expo-network`) ve `@react-native-community/netinfo`. pnpm'in izole düzeninde uygulama kodunun içe aktardığı her paket `package.json`'da doğrudan bağımlılık olarak yazılır (`expo-asset`, `expo-constants`, `expo-font`, `expo-file-system` dahil). v1'in yerel modülleri burada bir kez kurulur ki sonraki aşamalar yeni geliştirme derlemesi istemesin.
- JS paketleri: `zustand`, `@tanstack/react-query`, `react-native-mmkv` (ve `react-native-nitro-modules`), `nativewind` (`tailwindcss` geliştirme bağımlılığı), `@rn-primitives/portal`, TrueSheet (aday). React Native Reusables elle kurulur. NativeWind v5, `eslint-config-expo` ve eski plandaki kitaplıklar eklenmez.
- Paket adı `@mutalaa/mobile`. `tsconfig.json` kökteki `tsconfig.base.json`'u genişletir; `@/*` → `src/*`.
- Betikler: `start` (`expo start --dev-client`), `typecheck`, `lint` (`eslint …`), `test` (`jest`), `export:dev`, `export:public`, `verify`, `prebuild:check`.
  - Kökteki `dev:mobile` betiği zaten var (`pnpm --filter @mutalaa/mobile start`, 21 Aralık 2026'da denetlendi); A21.8 onu kullanır.
  - Ortam değişkeni betik satırına `APP_FLAVOR=public expo …` biçiminde yazılmaz; bu biçim Windows'un `cmd` kabuğunda çalışmaz. Bunun yerine `node scripts/with-flavor.mjs <tür> <komut…>` kullanılır: betik `APP_FLAVOR` değerini çocuk sürecin ortamına koyar ve komutu çalıştırır. Örnek: `export:public` = `node scripts/with-flavor.mjs public expo export --platform android --output-dir dist/public`.
  - `verify` = `node scripts/verify.mjs`. Önce iki paketi üretir (`dev`, `public`), sonra `node --test test/node/*.test.mjs` ile Node testlerini koşar (klasör değil glob verilir: Node 22'den beri `node --test <klasör>` klasörü dosya sayıp hata verir). Bu testler A21.5 ve A21.6'da tanımlıdır.
  - Böylece kabul ölçütlerindeki her komut Git Bash'te ve PowerShell'de aynı çalışır.
  - Windows'ta çocuk süreç başlatma (`scripts/lib/spawn-bin.mjs`; `with-flavor`, `verify` ve `prebuild-check` bunu kullanır):
    - Node 20.12'den beri `.cmd` ve `.bat` dosyaları `shell: true` olmadan başlatılamıyor (`EINVAL`). Kabuk açmak da tırnak sorunları getirir. Bu yüzden `expo.cmd` ya da `pnpm.cmd` çağrılmaz.
    - Expo CLI: `expo/package.json` içindeki `bin.expo` alanı okunur ve JS giriş dosyası çözülür. Sonra `spawn(process.execPath, [giriş, …argümanlar], { shell: false, env })` çağrılır.
    - pnpm: betikler pnpm altında koştuğu için `process.env.npm_execpath` pnpm'i gösterir. Değer JS dosyasıysa aynı yolla `process.execPath` ile çalıştırılır; pnpm 12'nin bağımsız yerel derlemesinde (bu makinede böyle) `.exe` dosyasını gösterir ve doğrudan başlatılır. `.cmd`, `.bat`, `.ps1` ve boş değer açık bir iletiyle 2 ile çıkar.
    - Ortam her zaman `{ ...process.env, APP_FLAVOR, CI: '1' }` biçiminde çocuk sürece verilir; komut satırında önek yok.
    - Birim testi (`test/node/spawn-bin.test.mjs`): çözülen giriş `.cmd` ya da `.bat` değil; `shell` `false`; ortam değerleri çocuk sürece geçiyor (çocuk süreç `process.env` değerini yazdırır).
- `metro.config.js`: `withNativeWind`, Sentry Metro ayarı (`getSentryExpoConfig`), `dev-tools` çözücüsü. pnpm çalışma alanı için elle `watchFolders` ya da `nodeModulesPaths` yazılmaz; `expo/metro-config` monorepoyu kendisi kurar (A21.1). NativeWind ve Sentry sarmalayıcılarının sırası denemede sınanır.
- Sabitlemeler:
  - `.nvmrc` 24.21.0.
  - `eas-build.yml` içinde `eas-version: 28.5.0`.
  - Dependabot'a Expo paketleri için `ignore` (A08 devri; Dikkat bölümü).
- **Bitti sayılır:** şu komutlar ayrı ayrı geçer:
  ```text
  pnpm install --frozen-lockfile
  pnpm --filter @mutalaa/mobile exec expo install --check
  pnpm --filter @mutalaa/mobile exec pnpm dlx expo-doctor@1.21.9
  pnpm --filter @mutalaa/mobile run typecheck
  pnpm --filter @mutalaa/mobile run export:dev
  ```
  `expo-doctor` kritik bulgu vermemeli.
- **A21.2 sonuçları** (21 Aralık 2026; `mobil-gelistirici` kurdu, komutları ayrıca yeniden koştum):
  - **Şablon:** `https://registry.npmjs.org/expo-template-default/-/expo-template-default-58.0.40.tgz`, 1.407.861 bayt; `shasum` ve `integrity` A21.1'deki değerlerle aynı; **SHA-256 `b2c7bda4d3268d12a149c82c5def51caf86862a03d81b687c4125fd045a90276`**. Elle açıldı (`create-expo` kullanılmadı); `_vscode/` alınmadı, `gitignore` → `.gitignore` oldu. `app.json` ve `package.json` yer tutucuları yazıldı; şablonun `reactCompiler` ve `typedRoutes` deneyleri, `web` bölümü ve onaltılık renkleri kaldırıldı (karar defterinde yoktur; A21.3 ve A22 karar verir). Simgeler Expo'nun yer tutucusudur.
  - **Kurulum:** bütün sürümler `apps/mobile/package.json` içinde tam sürümdür. `expo install` aralıkları taban sürüme çözüldü. `pnpm why test-renderer`: tek sürüm (1.3.0). TrueSheet 4.2.3 `minimumReleaseAge` korumasına takılmadı; `minimumReleaseAgeExclude`'a satır eklenmedi. Kurulmayanlar: gorhom, NativeWind v5, `eslint-config-expo`, eski plan kitaplıkları. Kilit dosyası: önceki 617 paketin hiçbiri silinmedi ya da çözümü değişmedi, 805 paket eklendi; `apps/editor` ve `packages/*` importer blokları aynı kaldı.
  - **Listenin dışında eklenenler** (pnpm izole düzeninde doğrudan bağımlılık gerekti): `react-native-css-interop` 0.2.7 (derlenen kod `react-native-css-interop/jsx-runtime` içe aktarır), `@babel/plugin-transform-react-jsx` 7.29.17 (`nativewind/babel` eklentiyi ada göre verir, Babel onu `apps/mobile`'dan çözer) ve `babel-preset-expo` 58.0.31 (dev).
  - **Kök dosyalar:** `.nvmrc` 24.21.0; `eas-build.yml` `eas-version: 28.5.0`; Dependabot `npm` girdisine Expo'ya bağlı paketler için `ignore` (`react` başta listede değildi. İlk Dependabot grubu (PR #48) `expo install --check` adımında kaldığı için 22 Aralık 2026'da `react` ve mobilin alamayacağı öteki paketler de eklendi; güncel liste [Teknoloji yığını §4.2](../../02-mimari/02-teknoloji-yigini.md)). `pnpm-workspace.yaml` içine `allowBuilds: { '@parcel/watcher': false, '@sentry/cli': false }` eklendi: pnpm 12 gözden geçirilmemiş kurulum betiğinde `ERR_PNPM_IGNORED_BUILDS` ile duruyordu; bu iki paketin betiği yalnız yedek ikili indirir, platform ikilisi isteğe bağlı bağımlılıktan zaten kurulur. Yani bir güvenlik ayarı gevşetilmedi, **reddetme** kaydı eklendi. `hoisted` gerekmedi.
  - **Metro ve Babel:** sarmalayıcı sırası `withNativeWind(getSentryExpoConfig(__dirname), …)`; iki sıra da aynı JS paketini ve kaynak eşlemesini verdi, paketlerde Sentry `debugId` ve NativeWind'in derlediği stil görüldü. `disableTypeScriptGeneration: true` verildi (yoksa NativeWind `tsconfig.json`'u yeniden yazar). `babel-preset-expo` worklets eklentisini kendisi ekliyor; `nativewind/babel` de aynı eklentiyi `react-native-reanimated/plugin` üzerinden ekliyor. Paket derleniyor, çalışma zamanı etkisi İ-30'da görülür. TypeScript 6 yan etkili `.css` içe aktarmasını denetlediği için `nativewind-env.d.ts` içine `declare module '*.css'` yazıldı.
  - **Komut sonuçları:** `pnpm install --frozen-lockfile` 0; `expo install --check` 0 ("Dependencies are up to date"); `expo-doctor@1.21.9` (`exec pnpm dlx` biçimiyle) 20/20 denetim geçti; mobil `typecheck`, `lint`, `test` (henüz test yok, `--passWithNoTests`) 0; `verify` 0 (dev ve public paketleri, 10/10 Node testi); kökte `pnpm lint`, `typecheck`, `test` 0; hook testleri 68/68, `scripts/ci` testleri 15/15; actionlint 1.7.12 ve `check-jsonschema` 0 (ajan koştu).
  - **Açık notlar:** `pnpm peers check` iki isteğe bağlı eş bağımlılığı eşleşmemiş gösteriyor (`react-dom@19.3.1`, `@react-native/metro-config@0.89.1`); kurulumu, tip denetimini ve export'u etkilemiyor, A21.7'de EAS derlemesinde sorun çıkarsa `peerDependencyRules` ile bakılır. pnpm 12 `expo-sqlite` için "agent skills awaiting approval" uyarısı veriyor (bilgi amaçlı). ESLint yalnız taban ve `react-hooks` kurallarını içeriyor; katman, renk ve metin kuralları A21.6'dadır, `jest --passWithNoTests` bayrağı da o zaman kalkar. `prebuild-check.mjs` bir yer tutucudur ve bilerek 2 ile çıkar (A21.7). Tailwind mobilde 3, editörde 4'tür; Dependabot'a `tailwindcss` ve `nativewind` için ana sürüm engeli o gün eklenmedi; `tailwindcss` 4 PR'ı (#52) `verify` adımında kalınca 22 Aralık 2026'da eklendi.
  - **A21.9'da eşitlenecekler:** Teknoloji yığını §2 (`.nvmrc (24)`), A15 satır 53 ve A02'deki eski `.nvmrc` değeri; `eas-build.yml` içindeki "the app does not exist until A21" yorumu.

### A21.3 · Rotalar, sağlayıcılar, hata sınırları, ME-3 (`mobil-gelistirici`)
- `src/app/` ağacı [Mobil ekranlar](../../01-urun/03-mobil-ekranlar.md) §2'deki gibi kurulur. Rota dosyası yalnız `src/features/<özellik>/index.ts`'den bir bileşen çağırır; bileşen şimdilik `t('genel.hazirlaniyor')` metnini gösterir. Hariç kalan rotalar: vitrin (`ayarlar/gelistirici/vitrin.tsx`, A22), `[...capa]` (A25; öteki çapa türleri MM-14 kapanınca aynı rotaya eklenir), `ayarlar/gelistirici/arama-olcumu.tsx` (A28), `ayarlar/gelistirici/oz-test.tsx` (A32), `sayfa/[no]` (MM-14).
- Açılış sırası, `src/app/_layout.tsx` modül düzeyinde ve içe aktarma sırasıyla:
  1. `kv.ts` MMKV'yi açar (hata olursa bellek yedeği, `kvDurumu: 'hata'`).
  2. Ayar deposu oluşur ve eşzamanlı yüklenir (`yeni`, `yuklendi` ya da `okunamadi`).
  3. `telemetry.init(ayarlar)` çağrılır. Sentry yalnız şu koşulların hepsi sağlanırsa başlar: yükleme durumu `okunamadi` değil, `hataRaporlari` `true`, derleme türü `dev` değil, DSN var.
  4. Depoya abone olunur; `hataRaporlari` değişince `telemetry.setEnabled()` çağrılır.
  5. Sağlayıcılar çizilir.
- Kök sağlayıcı sırası: `GestureHandlerRootView` → `SafeAreaProvider` → tema → `QueryClientProvider` → `DbGate` (A23 doldurur; şimdilik geçirgen) → `Stack`. `PortalHost` `DbGate` içinde `Stack`'ten sonradır. `not/[id]` ve `hatim/yeni` kök düzeyinde modaldır.
- `(tabs)/_layout.tsx`: Oku, Kütüphane, Ara, Defterim, Ayarlar; etiketler `tab.*` anahtarlarından. Sekme çubuğunun üstünde boş `MiniPlayerSlot` durur (A27 doldurur); yöntem A21.1'deki MM-9 sonucudur: `expo-router/js-tabs` içinden `Tabs` ve `BottomTabBar` alınır, `tabBar` prop'unda `<View><MiniPlayerSlot /><BottomTabBar {...props} /></View>` verilir (kök `expo-router` dışa aktarması kaynakta `@deprecated`; `tabBar` prop'u Expo belgesinde anlatılmaz, kaynaktan çıkarımdır ve rota testiyle kilitlenir). Simgeler A22'de seçilir; o zamana kadar yalnız yazılı etiket.
- Hata sınırları (Expo Router SDK 58 belgesi ve `sdk-58` kaynağı, 21 Aralık 2026'da okundu):
  - **Kök:** `src/app/_layout.tsx` `export function ErrorBoundary({ error, retry })` dışa aktarır. Düğmeler: "Yeniden dene", "Okumaya dön", "Uygulamayı yeniden yükle". Düzenlerin kendi hataları ve ekran sınırı bileşeninin içinde atılan hatalar buraya gelir; bu durumda sekme çubuğu da gider.
  - **Ekran:** `src/app/(tabs)/_layout.tsx` içinde `export const unstable_settings = { screenErrorBoundary: EkranHataEkrani }`. Değer bir bileşendir (`ComponentType<ErrorBoundaryProps>`), boolean değil. Belgeye göre ekran sınırı başlık ve sekme çubuğunu yerinde tutar; kullanıcı başka sekmeye geçebilir.
  - Ekran sınırı yalnız rota ekranını sarar, düzenin kendi içeriğini sarmaz. Bu yüzden ekran hatasını kök sınırdan önce yakalar.
  - İç düzenler bu ayarı miras alır. Oku sekmesinin kendi yığın düzeni var (`oku/_layout.tsx`, Mobil ekranlar §2); orada kendi `screenErrorBoundary` değeri verilir ve ikinci düğme "Kütüphane'ye git" olur. Öteki sekmelerde düğmeler "Yeniden dene" ve "Okumaya dön"dür.
  - Öncelik sırası: ekranın kendi `ErrorBoundary` dışa aktarımı, navigator'daki `unstable_screenErrorBoundary` prop'u, en son `unstable_settings.screenErrorBoundary`. Ekranlar kendi `ErrorBoundary` değerini dışa aktarmaz; sekme düzeyinde de düzen sınırı dışa aktarılmaz. Böylece iki mekanizma karışmaz.
  - `retry` yalnız hata durumunu temizler. Hata kalıcıysa ekran yeniden hata verir ve sınır yeniden görünür; test bunu da sınar.
  - Ekran sınırı bileşeni yalın tutulur (çeviri ve tema dışında bağımlılık yok); kendi hatası köke düşer.
  - `unstable_` API değişebilir; davranış testle kilitlenir.
  - Bildirim veri gönderim politikasına uyar.
- `+not-found`: açıklama, "Ara'da dene", "Okumaya dön".
- ME-3:
  - `ayarlar/gelistirici/index.tsx`, `gelistiriciMenusu` bayrağı kapalıysa `<Redirect href="/ayarlar" />` döner; doğrudan bağlantıda da aynı olur.
  - Kod `src/features/dev-tools` altındadır. `public` derlemede Metro onu boş modülle değiştirir; yöntem A21.1 denemesinde kanıtlanır.
  - Ayarlar'daki satır gizlenir.
- Geliştirici ekranı (`dev`, `internal`):
  - **Yerel modül denetimi:**
    - MMKV: yaz, oku, sil.
    - SQLite: aç, sürümü oku, FTS5'i dene.
    - `expo-audio` ve TrueSheet: modül yükleniyor mu.
    - Reanimated: basit bir animasyon.
    - Gesture Handler: sürükleme.
    - NativeWind: sınıf uygulanıyor mu.
    - `expo-updates`: `runtimeVersion` ve `channel`. Geliştirme derlemesinde kanal boş beklenir, çünkü `developmentClient` profilinde kanal alanı etkisizdir; boş kanal "tamam" sayılır.
    - "Hata üret" düğmesi. Sentry için ekranda yalnız "`dev`'de kapalı (A32/A33)" yazar.
  - **Yazı tipi örnekleri:** `ar-tz-*` parçaları, sentetik uzun Türkçe paragraf, Arapça ve Latin karışık paragraf, bütün ağırlıklar.
  - Mantık `native-checks.ts` dosyasındadır ve sahte modüllerle birim testinden geçer.
- **Bitti sayılır:** rota testi bütün rotaların çizildiğini ve `public` bayrağıyla geliştirici rotasının yönlendiğini gösterir; ekran ve kök hata sınırı testleri (A21.6) yeşil.

- **A21.3 sonuçları** (22 Aralık 2026):
  - Rota ağacı, sağlayıcılar, ekran ve kök hata sınırları, `+not-found`, geliştirici ekranı ve ME-3 kuruldu; mobil Jest 198, `verify` 47. ME-3: `public` paketinde `DevToolsScreen` yok; çözücü kapatılınca `bundle.test.mjs` düşüyor.
  - **Plandan yorumlar:** `src/app/index.tsx` (`/` → `/oku`) eklendi; kök düzende `unstable_settings = { anchor: '(tabs)' }` (onsuz doğrudan açılan modallar kart çiziliyor); `PortalHost` `Stack`’ten sonra; sekme simgesi A22’ye kadar gizli; yeniden yükleme `reloadAppAsync`; dışa aktarılan ad `DeveloperScreen` (boş modül `DevToolsScreen` dizgisini `public` pakete taşımasın).
  - **Site haritası:** `expo-router` eklentisi `sitemap: false` (`/_sitemap` rota adlarını listeliyordu).
  - **İ-30’da bakılacaklar:** sürükleme, animasyon, NativeWind ölçüsü, yeniden yükleme, modal sunumu, koyu sistem temasında gezinme zemini.

### A21.4 · Ayar deposu, tema, yazı tipleri (`mobil-gelistirici`)
- `src/lib/kv.ts` tek MMKV giriş noktasıdır. MMKV açılamazsa bellekteki yedeğe düşer ve durumu `kvDurumu: 'hata'` olarak dışa verir. Hata yalnız geliştirme günlüğüne yazılır; telemetriye gitmez (aşağıdaki kurala göre telemetri o oturumda kapalıdır). Anahtarlar `alan.ad` biçiminde küçük ASCII olur ve `kv-keys.ts` dosyasında listelenir. `src/lib/query.ts`: `QueryClient` ve `focusManager` (AppState); `onlineManager` ağ modülü seçilince A23'te bağlanır.
- `src/features/settings/` altında `store.ts` (`persist`, sürüm 1, `migrate`), `schema.ts`, `defaults.ts`, `migrations.ts`. `useSettings` Mobil mimari §5'teki gibidir; `theme` `sistem` değerini de alır; varsayılanlar `sistem`, `C`, `mushaf_meal`, `rtl`, ölçekler 1.
  - MMKV eşzamanlı çalışır. Bu yüzden `persist` ayarları depo oluşturulurken eşzamanlı yükler; `persist.hasHydrated()` ile doğrulanır.
  - Depo bir yükleme durumu taşır:
    - `yeni`: MMKV çalışıyor, anahtar yok (ilk kurulum). Varsayılanlar kullanılır, `hataRaporlari: true`.
    - `yuklendi`: kayıt okundu, şemadan geçti, gerekiyorsa göç edildi. Kayıttaki değer kullanılır.
    - `okunamadi`: kayıt kullanılamadı. Her durumda öteki ayarlar varsayılana döner ve `hataRaporlari` **`false`** olur. Böylece kullanıcının kapattığı tercih bir depolama hatasıyla yeniden açılmaz; kullanıcı isterse Ayarlar'dan açar. Kaydın üzerine yazılıp yazılmayacağı nedene göre değişir (`okunamadiNedeni`):

      | Neden | Örnek | Kayda ne olur |
      |---|---|---|
      | `bozuk` | JSON ayrışmıyor; kayıt geçerli sürümde ama şemaya uymuyor | Sonraki yazmada varsayılanlar ve `hataRaporlari: false` yazılır (eski içerik kullanılamaz) |
      | `ileri_surum` | Kayıttaki sürüm uygulamanın sürümünden büyük (ör. kayıt 3, uygulama 1). Bir OTA geri alması ya da elle eski sürüm kurulumu bunu doğurabilir | **Salt okuma oturumu.** Kayda hiç yazılmaz; ayar değişiklikleri yalnız bellekte kalır. Yeni sürüm döndüğünde kendi ayarlarını bozulmamış bulur |
      | `goc_hatasi` | Eski sürümden göç sırasında `migrate` hata verdi | Salt okuma oturumu. Göç kodu düzelince kayıt yeniden okunabilsin diye kayda yazılmaz |
      | `kv_hata` | MMKV açılamadı | Bellek yedeği kullanılır; kalıcı yazma zaten yok |

  - `migrate(kalici, surum)` kayıttaki sürüm uygulamanın sürümünden büyükse `AppError('settings_future_version')` atar. Zustand bunu yükleme hatası olarak `onRehydrateStorage` hata dalına verir.
  - `persist`'in yükleme hatası (`onRehydrateStorage` hata dalı) ve depolama sarmalayıcısının ayrıştırma hatası `okunamadi` yoluna gider. Zustand'ın hatada başlangıç durumunu (yani `hataRaporlari: true`) bırakması bu yolla engellenir. Salt okuma durumunda depolama sarmalayıcısının `setItem` ve `removeItem` işlevleri hiçbir şey yazmaz.
  - `turnDirection` mushafta sayfa çevirme yönüdür, arayüzün yönü değildir; Mobil mimari §13'e yazılır.
- Tema: `sistem` değeri açık görünümde Kâğıt, koyu görünümde Gece olur; etkin tema adı kökten bağlamla yayılır ve işletim sisteminin görünüm değişikliği dinlenir. Renk değerleri A22'de `@mutalaa/ui-tokens`'tan NativeWind `vars()` ile bağlanır; bu aşamada uygulama koduna renk kodu yazılmaz (mobil kuralları). React Native Reusables'ın tema değişkenleri de A22'de jetonlara eşlenir.
- Yazı tipleri A21.0'da `data/gelen/` altına inen dosyalardan `apps/mobile/assets/fonts/` altına PostScript adıyla kopyalanır; SHA-256 değeri `SHA256SUMS` ile aynıdır. Bildirimler `assets/fonts/notices/` altına girer. Yazı tipleri `expo-font` yapılandırma eklentisiyle derlemeye gömülür. `src/lib/fonts.ts` ağırlık ve eğimden yazı tipi adını eşler; dosya adı PostScript adı olduğu için ad iki platformda aynıdır (Expo önerisi) ve platforma özgü eşleme gerekmez; özel yazı tipinde `fontWeight` kullanılmaz. Eklenti yalnız küçük harfli `.ttf` uzantısını kabul eder (`.TTF` sessizce atlanır); yazı tipleri açık dosya listesiyle verilir. Hadis Arapçası için metin içi yazı tipi Noto Naskh Arabic'tir; Scheherazade New'in dört ağırlığı da gömülür (K-54 madde 6).
- Testler:
  - Depo modülü yeniden yüklenir ve tema seçiminin korunduğu görülür.
  - v0→v1 geçişi.
  - Bozuk JSON ve şemaya uymayan kayıt (`bozuk`): durum `okunamadi`, `hataRaporlari` `false`; tema değişikliğinden sonra kalıcı kayıt varsayılanlar ve `hataRaporlari: false` olur.
  - İleri sürüm (`ileri_surum`): kayıt sürümü 3, uygulama sürümü 1. `migrate` hata atar; durum `okunamadi`, `hataRaporlari` `false`. Tema değiştirilince bellekteki değer değişir, ama MMKV'deki ham dizge testin başındaki dizgeyle **bayt bayt aynı** kalır.
  - Göç hatası (`goc_hatasi`): sahte `migrate` hata atar; ham kayıt bayt bayt korunur.
  - MMKV hatası (`kv_hata`): bellek yedeğine düşülür, durum `okunamadi`.
  - İlk kurulum: durum `yeni`, `hataRaporlari` `true`.
  - Tema çözümü: `sistem` açık ve koyu görünümde doğru temaya çözülür.
  - Yazı tipi eşlemesindeki her ad, eklenti listesinde bulunur.
- **Bitti sayılır:** yukarıdaki testler yeşil; `assets/fonts/` altı yazı tipi ailesini ve `notices/` klasörünü içerir ve her dosyanın özeti A21.0 kaydıyla aynıdır (`fonts.test.mjs`, A21.6).

- **A21.4 sonuçları** (22 Aralık 2026):
  - **MMKV kurtarma:** `createMMKV({ id: 'mmkv.default', recoveryStrategy: 'recover-on-error' })`. MMKV’nin varsayılanı CRC ya da uzunluk hatasında dosyayı atar (`OnErrorDiscard`); depo `yeni` görünür ve kapatılmış hata raporları yeniden açılırdı. Kaynak: MMKV `Core/MMKV.cpp`, `MMKV_IO.cpp` (master 2.5.0 okundu; uygulamadaki çekirdek 2.4.1).
  - **Kalan risk:** dosya 4 bayttan kısaysa ya da kurtarma girdiyi okuyamazsa veri yine sessizce kaybolabilir; MMKV son onaylanan eski duruma da dönebilir. Bu durumda `hataRaporlari` `true` olabilir.
  - **Plandan yorumlar:** ayar anahtarı `ayarlar.tercihler` (`alan.ad` kuralı); `createJSONStorage` yerine zarfı denetleyen kendi sarmalayıcı; sürüm 0 = `hataRaporlari` alanı olmayan kayıt; göç edilen veri şemaya uymazsa `goc_hatasi`; MMKV açık olup okuma hata verirse `kv_hata`; tema `src/lib/theme/` altında ve tercihi prop olarak alır; `AppError` `code` alanlı sınıftır.
  - **Testler:** mobil Jest 85 (`@jest/globals` 30.5.2 eklendi, testler TypeScript). `ThemeProvider` A21.3’te `_layout`’a bağlanır.

### A21.5 · Derleme türleri ve EAS (`mobil-gelistirici`)
- `app.config.ts`:
  - Mobil mimari §10'daki yapı: `APP_FLAVOR` (varsayılan `dev`), ad, kimlikler `app.mutalaa.dev` / `app.mutalaa.internal` / `app.mutalaa`, şemalar `mutalaa-dev` / `mutalaa-internal` / `mutalaa`, `runtimeVersion: { policy: 'fingerprint' }`, eklentiler (`expo-router`, `expo-audio`, `enableFTS: true` ile `expo-sqlite`, `expo-font`, Sentry). Kimlikler yer tutucudur.
  - `expo-build-properties` ile `minSdkVersion: 24` (K-54 madde 3).
  - Statik yazı tipi listesi.
  - Sentry eklentisi (`@sentry/react-native/expo`): `organization`, `project` ve `url` alanları eklentiye yazılmaz; derleme ortamındaki `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL` değişkenleri kullanılır. Böylece değerler tek yerde (EAS ortamı) durur.
  - `android.softwareKeyboardLayoutMode` yazılmaz (varsayılan `resize`; TrueSheet klavye şartı).
  - `expo-audio` eklentisi bütün seçenekleriyle açıkça yazılır. Seçeneksiz yazılırsa Android'e `RECORD_AUDIO` eklenir.
    ```ts
    ['expo-audio', {
      microphonePermission: false,
      recordAudioAndroid: false,
      enableBackgroundRecording: false,
      enableBackgroundPlayback: true,
    }]
    ```
  - `recordAudioAndroid: false` izni yalnız eklemez, başka bir kitaplığın eklediği izni silmez. Bu yüzden ayrıca `android.blockedPermissions: ['android.permission.RECORD_AUDIO']` yazılır. Kaynak manifestte bu izin `tools:node="remove"` ile görünür ve birleşik manifestten düşer.
  - Beklenen izin ve özellik tablosu (`expo-audio` `sdk-58` eklenti kaynağından):

    | İzin ya da özellik | Durum | Nereden |
    |---|---|---|
    | Android `RECORD_AUDIO` | yok | `recordAudioAndroid: false` ve `blockedPermissions` |
    | iOS mikrofon açıklaması (`NSMicrophoneUsageDescription`) | yok | `microphonePermission: false` |
    | Arka planda kayıt; `FOREGROUND_SERVICE_MICROPHONE`, `POST_NOTIFICATIONS` | yok | `enableBackgroundRecording: false` |
    | Arka planda çalma | açık | `enableBackgroundPlayback: true` |
    | Android `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | var | arka planda çalma |
    | Android servis `expo.modules.audio.service.AudioControlsService` (`mediaPlayback`, dışa kapalı) | var | arka planda çalma |
    | Android `MODIFY_AUDIO_SETTINGS` | var | `expo-audio` her durumda ekler |
    | iOS `UIBackgroundModes: audio` | var | arka planda çalma |

    Arka planda çalma A27'deki Kur'an ve Risale dinleme ile mini oynatıcı içindir. A21'de açılır, çünkü sonradan açmak yeni bir yerel derleme ister. Google Play'in ön plan servisi beyanı mağaza aşamasında yapılır.
  - `extra.eas.projectId` ve `updates.url` elle yazılır; `eas init` dinamik yapılandırmaya kendisi yazamıyor.
  - Çalışma anına aktarım, Mobil mimari §10'daki biçimle: `extra: { flavor, manifestUrl: process.env.MANIFEST_URL ?? null, sentryDsn: process.env.SENTRY_DSN ?? null }`. EAS ortam değişkenleri yalnız `app.config.ts` değerlendirilirken okunur; JS uygulaması onları `process.env` üzerinden göremez. Uygulama bu değerleri yalnız `src/lib/env.ts` içinden, `Constants.expoConfig?.extra` üzerinden okur; başka hiçbir dosya `process.env` ya da `extra` okumaz (ESLint kuralı).
- `apps/mobile/.env.example` [Yerel geliştirme](../../02-mimari/04-yerel-gelistirme.md) §5 ile aynıdır. Gerçek `.env.local` kullanıcıdadır; Claude Code onu okumaz.
- `src/lib/env.ts` (`flavor`, `manifestUrl`, `sentryDsn`) ve `src/lib/flags.ts` (MATRIX aynen). `'paket'` kuralı paket görünürlüğünü bir işleve sorar; işlev A23'e kadar `false` döner.
- `eas.json`:
  - `cli: { version: "28.5.0", appVersionSource: "remote", requireCommit: true }`.
    - `requireCommit: true` iken eas-cli çalışma ağacını `git status -s -uall` ile denetler; izlenmeyen dosyalar da ağacı kirli yapar. Kirli ağaçta etkileşimsiz kipte "Commit all changes. Aborting..." ile durur.
    - Arşiv yalnız HEAD commit'inden çıkar (`git clone --depth 1`, çalışma ağacı kopyalanmaz). Böylece derlenen kod, prebuild denetiminden geçen ve commit edilen koddur.
    - Bu yüzden `.easignore` eklenmez. `requireCommit` ile birlikte kullanılınca uyarı verir ve `.gitignore` dosyalarını devre dışı bırakır.
  - Her profilde `pnpm: "12.14.0"` (eas-json şeması yalnız tam semver kabul eder) ve `node: "24.21.0"`. EAS'in `sdk-58` imajı pnpm 11.27.0 ve Node 22.23.2 ile geliyor; sabitleme yapılmazsa derleme bunlarla koşar. `corepack` verilmez (K-32; varsayılanı `false`).
  - Her profilde `android.image: "sdk-58"` (profil kökünde `image` yazılamaz; eas-cli 28.5.0 doğrulayıcısı reddeder). Bu ad `ubuntu-26.04-jdk-17-ndk-r27b-sdk-58` imajının takma adıdır. `latest` hâlâ SDK 57 imajını gösteriyor.

    | Ortam | Node | pnpm |
    |---|---|---|
    | Yerel Windows | 24.21.0 (`.nvmrc`) | 12.14.0 (`devEngines`) |
    | CI Linux | 24.21.0 (`.nvmrc`) | 12.14.0 (`devEngines`) |
    | EAS `development`, `internal`, `production` | 24.21.0 (`eas.json`) | 12.14.0 (`eas.json`) |
  - Profiller, `environment` eşlemesi ve profilin `env` alanı:

    | Profil | `environment` | `env` alanı (`eas.json`, git'te) | Kanal |
    |---|---|---|---|
    | `development` | `development` | `APP_FLAVOR=dev`, `SENTRY_DISABLE_AUTO_UPLOAD=true` | yok (`developmentClient`, `distribution: internal`) |
    | `internal` | `preview` | `APP_FLAVOR=internal` | `internal` |
    | `production` | `production` | `APP_FLAVOR=public` | `production`, `autoIncrement` |

  - Değerlerin yeri iki gruba ayrılır ve aynı ad iki yerde tanımlanmaz:
    - **`eas.json` profil `env` alanı:** derleme türünü belirleyen ve gizli olmayan değerler (`APP_FLAVOR`, `SENTRY_DISABLE_AUTO_UPLOAD`). Git'te durur ve `eas.json` testi bunları denetler. `app.config.ts` değerlendirilirken okunabilir olmaları A21.1'de belgeden doğrulanır.
    - **EAS ortam değişkenleri:** hesaba bağlı değerler (aşağıdaki tablo).
  - Yerelde `APP_FLAVOR` yoksa `app.config.ts` `dev` kabul eder; `export:*` ve `verify` betikleri değeri `with-flavor.mjs` ile verir.
  - EAS'in `devEngines.packageManager` alanını okuyup okumadığı belgede yok. Derleme günlüğündeki `pnpm --version` satırından doğrulanır (A21.7).
- EAS ortam değişkenleri (`eas env:set`; `APP_FLAVOR` burada yok):

  | Değişken | Görünürlük | Ortamlar | Kim |
  |---|---|---|---|
  | `MANIFEST_URL` | plaintext | development, preview, production | Claude (İ-15 sonrası) |
  | `SENTRY_DSN` | plaintext | preview, production | Claude (DSN İ-27'den gelince) |
  | `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_URL` | plaintext | preview, production | Claude (İ-27 sonrası) |
  | `SENTRY_AUTH_TOKEN` | **sensitive** | preview, production | Kullanıcı (İ-27) |

  `sensitive` gerekçesi: Expo'nun Sentry kılavuzu ve Sentry belgesi bu görünürlüğü önerir. Sentry belgesine göre `secret` değerler Expo sunucularından hiç çıkmaz. Bu yüzden `eas update` sonrasında kaynak eşlemesini yerelden yüklemek için çekilemezler.

  `development` profilinde kaynak eşlemesi yüklenmez. `.env.local` yalnız yereldedir; EAS bulutu onu okumaz.
- `eas init` İ-15'ten sonra yapılır; komut etkileşim isterse kullanıcı PowerShell'de çalıştırır. Ardından `expo config` çıktısında proje kimliği, `updates.url`, kanallar ve kimlikler doğrulanır. `internal` ve `production` bu aşamada derlenmez.
- Testler:
  - Yapılandırma: `MANIFEST_URL` ve `SENTRY_DSN` ortamda varken `extra.manifestUrl` ve `extra.sentryDsn` onları taşır, yokken `null` olur; `env.ts` bu değerleri `Constants.expoConfig.extra`'dan okur (sahte `expo-constants` ile). Üç derleme türünde ad, kimlik, şema, minSdk ve eklentiler; Sentry eklentisinde `organization`, `project` ve `url` alanları yok; `softwareKeyboardLayoutMode` `pan` değil; `expo-audio` eklentisinin dört seçeneği yukarıdaki değerlerde; `blockedPermissions` içinde `RECORD_AUDIO` var.
  - `eas.json`: `cli.requireCommit` `true`; her profilde `pnpm` kök `package.json` içindeki `devEngines.packageManager` sürümüyle, `node` `.nvmrc` ile aynı; her profilde `image` `sdk-58`; `corepack` yok; profil ve ortam eşlemesi; her profilde `env.APP_FLAVOR` tablodaki değer; yalnız `development` profilinde `SENTRY_DISABLE_AUTO_UPLOAD=true`; kanal; `cli` alanı; `env` alanında EAS ortamındaki adlardan (`SENTRY_*`, `MANIFEST_URL`) hiçbiri yok.
- **A21.5 sonuçları** (22 Aralık 2026; yazı tipi kopyaları A21.4’ten buraya alındı):
  - **`image` yeri:** `android.image`. `ios.image` yazılmadı (doğrulanmadı).
  - **`null` değerleri:** Expo `app.config.ts` içindeki `null` değerini `{}` olarak serileştirir. `env.ts` boş olmayan dize dışındaki her şeyi "yok" sayar; testler bunu sınar.
  - **Proje kimliği:** `app.config.ts` içindeki `EAS_PROJECT_ID` sabiti `null`; `updates.url` ve `extra.eas` yazılmaz. A21.7 `eas init` sonrası doldurur.
  - **Yazı tipleri:** 23 `.ttf` ve 6 bildirim `assets/fonts/` altında, `SHA256SUMS` ile; bildirimler için `.gitattributes` `-text` kuralı. PostScript adı = dosya adı (test).
  - **İzinler** (`expo config --type introspect`): `RECORD_AUDIO`, `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE_MICROPHONE` yok.
  - **Testler:** mobil Jest 47, Node 45; `verify` 0, `expo-doctor` 20/20 (ajan koştu), kök `lint`/`typecheck`/`test` 0.
  - **Açık:** Jest testleri `.js` yazıldı; `@jest/globals` 30.5.2 devDependency eklenince `.ts`’e çevrilir (A21.4). A21.6’daki `process.env` ESLint kuralı `app.config.ts` ve `test/` dosyalarını muaf tutar.
- **Bitti sayılır:** yapılandırma testi üç `APP_FLAVOR` değerinde ad, kimlik ve şemayı; `eas.json` testi profil, kanal ve `APP_FLAVOR` eşlemesini doğrular.

### A21.6 · Metinler, telemetri, lint, testler (`mobil-gelistirici`, `test-yazari`)
- `src/lib/i18n/tr.ts` ve `t()` Mobil mimari §14'teki gibidir; ekranlarda düz Türkçe dizgi yazılmaz. Hermes'teki davranış (MM-11) öz test ekranında sınanır (A32). A04'ten devreden: `snapSpan` Hermes'te `\p{Mn}`, adlı grup ve ileri bakış desteğine dayanır; destek A32 öz testinde sınanır, burada yalnız kullanılan düzenli ifade özellikleri listelenir ve `snapSpan` cihazda hesaplanacaksa Unicode sürüm farkı (A04 aşama kaydı) dikkate alınır.
- `trLower` ve `trUpper` açık eşlemeyle yazılır. Testler `LANG=tr_TR.UTF-8` altında da geçmeli:
  - `IŞIK`→`ışık`, `İSTANBUL`→`istanbul`, `IĞDIR`→`ığdır`
  - `ışık`→`IŞIK`, `istanbul`→`İSTANBUL`
  - NFD `I`+U+0307 → `i`; `â î û` korunur; Arapça değişmez.
- `src/lib/telemetry/`:
  - `init(ayarlar)`: ayar deposu yüklendikten sonra çağrılır (A21.3 açılış sırası). Sentry'yi yalnız yükleme durumu `okunamadi` değilse, `hataRaporlari` açıksa, `flavor ≠ dev` ise ve DSN varsa başlatır. `expoRouterIntegration` kullanılır.
  - `init` seçenekleri politika bölümünden gelir ve tek bir `sentryOptions()` işlevinde toplanır:
    - `enableNative: false`, `sendDefaultPii: false`, `enableAutoSessionTracking: false`
    - `attachScreenshot: false`, `attachViewHierarchy: false`
    - başarım izleme ve oturum tekrarı yok
    - `release` ve `dist` `expo-application`'dan
    - `beforeSend` ve `beforeBreadcrumb` politika süzgeçleri
  - `setEnabled(açık)`: ayar değişince çağrılır. Kapatma her zaman anında etkili olur; açma A21.1 sonucuna bağlıdır.
    - **Kapatma:** önce iç bayrak kapanır; `beforeSend` ve `beforeBreadcrumb` bundan sonra `null` döner. Sonra `await Sentry.close()` çağrılır; bekleyen olaylar boşaltılır ve istemci kapanır. Yerel SDK zaten hiç başlamadığı için yerel tarafta kapanacak bir şey kalmaz. Sonraki açılışlarda ayar kapalı olduğu için `init()` hiç çağrılmaz.
    - **Açma:** aynı süreçte Sentry hiç başlatılmadıysa `init()` hemen çalışır. Kapatılıp yeniden açıldıysa `close()` sonrası yeniden `init()` çalışır; yerel SDK kapalı olduğu için bu saf JS davranışıdır ve Jest testiyle kanıtlanır. Test geçmezse açma bir sonraki açılışta etkili olur ve A32'deki Ayarlar anahtarı bunu söyler ("Uygulama yeniden açılınca etkinleşir").
  - `captureError(error, { errorKind, packId?, packVersion? })` tek bildirim yoludur.
  - `shutdown()`.
  - `beforeSend` ve `beforeBreadcrumb` veri gönderim politikasını uygular.
  - Testler gerçek SDK ile ve sahte taşımayla (`transport` seçeneği) koşar; giden zarflar bellekte toplanır:
    - Sızıntı: `GIZLI-DENEME-METNI-7F3A` dizgesi olayın her alanına konur: `user`, `request`, `extra`, `tags`, `contexts.device`, `contexts.app`, `contexts.expo_constants`, istisna değeri, `message`. Aynı dizge her kırıntı türüne de konur; gezinme parametresi ve URL sorgusu dahil. Giden zarfın JSON metninde dizge bulunmamalı. Olayda `user` anahtarı hiç olmamalı.
    - İzin listesi: giden olayın anahtar kümesi politika tablosundaki kümenin alt kümesi.
    - `debug_meta` korunur: `images[]` içindeki `type`, `code_file` ve `debug_id` değerleri süzgeçten sonra girdideki değerlerle aynı; öteki image alanları düşer.
    - `sdk` içinde yalnız `name` ve `version` kalır.
    - Kırıntılar: girdide her türden kırıntı varken çıktıda yalnız `navigation`, `xhr` ve `fetch` kalır. Gezinme kırıntısında parametre yok; ağ kırıntısında URL sorgusuz ve parçasız.
    - `sentryOptions()` değerleri: `enableNative: false`, `sendDefaultPii: false`, `enableAutoSessionTracking: false`, ekran görüntüsü ve görünüm hiyerarşisi kapalı.
    - Aç, kapat, aç: başlatılınca olay gider; kapatılınca `captureError` hiçbir zarf üretmez ve `Sentry.close` çağrılır; yeniden açılınca olay yine gider.
    - Kayıtlı ayar `false` iken açılışta Sentry başlamaz.
    - Ayar okunamadığında (`okunamadi`) açılışta Sentry başlamaz.
    - İlk kurulumda (`yeni`) `internal` türünde, sahte DSN ile Sentry başlar.
    - `init`, ayar deposu yüklenmeden çağrılamaz: açılış modülünün içe aktarma sırası testle kilitlenir.
    - `dev` derlemede `init` Sentry'yi başlatmaz.
- Kullanıcı bilgilendirmesi:
  - [Gizlilik](../../07-yayin/02-gizlilik.md) §2.2 ve §2.5 güncellenir: hangi verinin gittiği (izin listesi), yerel çökmelerin gönderilmediği, cihaz bilgisi ve kullanıcı kimliği gitmediği, saklama süresi ve kapatma yolu.
  - Saklama süresi Sentry planına bağlıdır: Developer (ücretsiz) planda 30 gün, Team planında 90 gün. İ-27'de seçilen plana göre yazılır; plan değişirse Gizlilik de değişir.
  - Tanıtım ekranındaki bilgi satırı (A32.7) ve Ayarlar anahtarı (A32) A32'nin girdisi olarak yazılır.
- ESLint: editördeki gibi uygulamaya özel düz yapılandırma (K-54 madde 9).
  - Katman sınırları `no-restricted-imports` ile kurulur; kalıplar `**/` ile başlar. Yön `app → features → (db, packs, lib) → packages/*`; özelliğe derin içe aktarma yasaktır.
  - Onaltılık renk yasağı, JSX'te sabit metin yasağı, yerel ayar kuralları, `process.env` ve `extra` okumanın yalnız `env.ts` içinde olması.
  - Sınır testi: yasak içe aktarma içeren örnek dosya hata vermeli.
- Jest: `jest-expo`. RNTL 14'te `render` ve `fireEvent` `await` ile çağrılır; `renderRouter` da `await` ile çağrılır ve bağlamı `'./src/app'` olarak alır (varsayılan `./app`); RNTL ≥ 14 ve Jest 30 gerekir; pnpm için `transformIgnorePatterns` `.pnpm` yolunu içerir. Testler `test/` altında durur ve rota klasörünün dışındadır. Test listesi:
  - yapılandırma, `eas.json`, bayraklar, `t()`, Türkçe harf, telemetri, ESLint sınırları
  - rotalar: hepsi çizilir; `public`'te geliştirici rotası yönlendirir; bilinmeyen adres `+not-found`'a gider
  - ekran hata sınırı: sekme çubuğu kalır; bir kez hata veren ekranda "Yeniden dene" kurtarır; kalıcı hatada sınır yeniden görünür; başka sekmeye geçilebilir; Oku yığınında "Kütüphane'ye git" düğmesi çıkar
  - kök hata sınırı: düzen hatası köke düşer ve "Yeniden dene" kurtarır
  - ayar deposu, tema, yazı tipleri, `native-checks`
- Node testleri (`apps/mobile/test/node/*.test.mjs`, `verify` betiği koşar; kabuk komutu içermez):
  - `bundle.test.mjs`: A21.1'deki ME-3 denemesi kalıcı teste çevrilir. `public` paketinde işaret dizgesi ve `DevToolsScreen` yok; `dev` paketinde var.
  - `expo-config.test.mjs`: her derleme türü için `expo config --json --type public` komutunu, `APP_FLAVOR` değerini çocuk sürecin ortamına koyarak çalıştırır. Uygulama kimliği, şema, minSdk ve eklenti listesini denetler. `--type introspect` çıktısında Android izinlerine bakar: `RECORD_AUDIO` yok.
  - `fonts.test.mjs`: `assets/fonts/*.ttf` dosyalarının SHA-256 değerleri `SHA256SUMS` dosyasıyla aynı; her bildirim dosyası yerinde.
  - `spawn-bin.test.mjs` (A21.2).
  - Onaltılık renk denetimi ESLint kuralındadır; ayrıca `grep` kullanılmaz.
- **Bitti sayılır:** `lint`, `typecheck`, `test` ve `verify` yeşil.

- **A21.6 sonuçları, ilk yarı** (22 Aralık 2026; metinler ve telemetri):
  - `close()` sonrası yeniden `init()` gerçek SDK (8.28.1) ve sahte taşımayla geçti; yedek davranışa gerek yok.
  - Yığın ayrıştırıcısı hata iletisinden sahte çerçeve üretebiliyor. İleti çok satırlıysa fonksiyon adlarının hepsi, ada benzemiyorsa o ad gönderilmez; satır ve sütun kalır. Adların kaynak eşlemesinden geri gelmesi A33’te doğrulanır.
  - Açılış modülü `src/features/startup` (A21.3’te `_layout.tsx` içe aktarır). Gezinme kırıntısında yalnız `scrub.ts` içindeki `ROUTE_SEGMENTS` parçaları kalır; rota testi `src/app` parçalarının bu listede olduğunu sınar.
  - Mobil Jest 120, `verify` 45.
  - **Açık soru (A27):** politika ağ kırıntısında URL yolunu korur; âyet başına ses adresi okuma konumunu taşıyabilir. Yolun da kısaltılıp kısaltılmayacağı A27’de karara bağlanır.
- **A21.6 sonuçları, ikinci yarı** (22 Aralık 2026; ESLint):
  - Katman, tek sahip (`react-native-mmkv`, `@sentry/*`), `process.env`/`extra`, onaltılık renk, sabit metin ve yerel ayar kuralları `no-restricted-imports` ve `no-restricted-syntax` ile; 12 sınır testi. Mobil Jest 198, `verify` 59.
  - **Görmediği durumlar:** veri dizilerindeki metinler, `rgb()` ve renk adları, `process` takma adı, beş klasörden derin özellik dosyaları.
  - `jest.config.js` `testTimeout: 60_000`: soğuk önbellekte ilk ekran çizimi 5 sn’yi aşıyor.

### A21.7 · EAS geliştirme derlemesi (Claude; İ-15'ten sonra ve kullanıcının açık onayıyla)
- Ücretsiz planda ayda 15 Android derlemesi var; bu bir tanesi. Kota içinde maliyeti 0'dır.
- Derlemeden önce prebuild denetimi, çalışma ağacının **güncel hâlinin** kopyasında yapılır. `git worktree … HEAD` kullanılmaz, çünkü HEAD commit edilmemiş değişiklikleri içermez.
  - Kopya betiği `apps/mobile/scripts/prebuild-snapshot.mjs` (Node; yeni derleme gerektiren her aşamada yeniden kullanılır):
    - Dosya listesi: `git ls-files -z --cached --others --exclude-standard`. İzlenen ve izlenmeyen ama yok sayılmayan dosyalar alınır; silinmiş izlenen dosyalar atlanır. EAS'in yükleyeceği küme budur.
    - Hedef her seferinde yeni ve boş bir klasördür: `.tmp/a21/prebuild-src/`. Dosyalar göreli yollarıyla kopyalanır.
    - Kanıt: betik her dosyanın SHA-256 değerini kaynakta ve kopyada ayrı ayrı hesaplar ve `.tmp/a21/prebuild-src.sha256` listesine yazar. İki taraf dosya dosya aynı değilse betik 1 ile çıkar. `apps/mobile` altındaki dosya kümesi gerçek ağaçla kopyada birebir aynı olmalı.
  - Bütün sıra tek bir Node betiğindedir: `apps/mobile/scripts/prebuild-check.mjs`, paket betiği olarak `prebuild:check`. Betik kopyayı alır, kurar, prebuild çalıştırır, denetler ve kopyayı siler. Çocuk süreçler `spawn-bin.mjs` ile kabuksuz başlar; ortam değişkenleri betiğin içinden verilir. Komut satırında `CI=1` gibi önek yoktur, bu yüzden PowerShell'de de aynı çalışır.
  - Kopyada kurulum: `pnpm install --frozen-lockfile`, çalışma dizini `.tmp/a21/prebuild-src`. Kopyanın kendi `pnpm-workspace.yaml` dosyası olduğu için pnpm kopyayı ayrı çalışma alanı sayar.
  - Prebuild: `expo prebuild --platform android --no-install --clean`, çalışma dizini `.tmp/a21/prebuild-src/apps/mobile`, ortamda `CI: '1'` (soruları kapatır) ve `APP_FLAVOR: 'dev'`.
  - Üretilen `android/` klasörü `apps/mobile/scripts/check-prebuild.mjs` ile denetlenir:
    - `minSdkVersion 24`
    - `AndroidManifest.xml`: `RECORD_AUDIO` ya hiç yok ya da yalnız `tools:node="remove"` ile var; `FOREGROUND_SERVICE_MICROPHONE` ve `POST_NOTIFICATIONS` yok; `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` ve `AudioControlsService` var (A21.5 tablosu)
    - yazı tipi varlıkları PostScript adlarıyla var
    - `softwareKeyboardLayoutMode` `pan` değil
  - Kopya betiğin sonunda silinir (`fs.rm`, yalnız `.tmp/a21/prebuild-src`). Asıl `apps/mobile` içinde `android/` klasörü oluşmaz.
  - `prebuild-snapshot.mjs` ve `check-prebuild.mjs` modül olarak `prebuild-check.mjs` tarafından çağrılır; ayrı ayrı da çalıştırılabilir.
- Prebuild denetimi geçince iş aşama dalına ara commit olarak atılır. `requireCommit: true` olduğu için EAS yalnız bu commit'i derler. Derleme kimliğinin yanına commit SHA'sı yazılır. Dal birleşirken squash edilir.
- Temiz ağaç önkoşulu: `git status --porcelain -uall` boş olmalı; eas-cli izlenmeyen dosyaları da kirli sayar.
  - Bugün izlenmeyen tek yol kullanıcının `.vscode/` klasörü. Klasöre dokunulmaz, commit edilmez ve `.gitignore` değişmez. Yolu yalnız bu klonda yok saymak için `.git/info/exclude` dosyasına `/.vscode/` satırı eklenir. Bu dosya yereldir ve commit'e girmez. İşlem geri alınabilir: satır silinir.
  - Ağaç başka bir nedenle kirliyse derleme başlatılmaz; değişiklik listesi kullanıcıya gösterilir.
- Arşiv denetimi (derleme başlatmaz, ücretsizdir; İ-15'teki `eas login` gerekir):
  - `pnpm --filter @mutalaa/mobile exec pnpm dlx eas-cli@28.5.0 build:inspect --platform android --profile development --stage archive --output ../../.tmp/a21/eas-archive --force`. Çıktı `.tmp/` altındadır (git dışı); `--force` eski klasörü siler.
  - `apps/mobile/scripts/check-eas-archive.mjs .tmp/a21/eas-archive` arşivi tarar. Şunlardan biri bulunursa 1 ile çıkar:
    - `.env` ve `.env.*` dosyaları (`.env.example` dışında)
    - `.tmp/`, `data/` (`gold`, `backups`, `raw`, `staged`, `gelen` dahil), `node_modules/`, `.venv/`
    - `.vscode/`, `.claude/settings.local.json`
    - `*.apk`, `*.aab`, `*.jks`, `*.keystore`, `*.p12`, `credentials.json`
    - `apps/mobile/android/`, `apps/mobile/ios/`
  - Betik ayrıca arşivdeki dosya kümesinin `git ls-tree -r --name-only HEAD` kümesiyle aynı olduğunu denetler. Ayrıca toplam boyutu yazar.
  - `build:inspect` etkileşimsiz kipte çalışmazsa (bayrağı yok, soru sorabilir), denetim aynı betikle `git ls-tree` kümesi üzerinden yapılır; `requireCommit` iken arşiv HEAD'in klonudur. Bu durum ilerleme notuna yazılır.
- Derleme:
  - `pnpm --filter @mutalaa/mobile exec pnpm dlx eas-cli@28.5.0 build --profile development --platform android --non-interactive --no-wait --json > .tmp/a21/eas-build.json`. Dosyaya yalnız stdout yazılır; eas-cli JSON dışındaki iletileri stderr'e basar. Komut derlemeyi kuyruğa koyup döner; Bash aracının süre sınırına takılmaz. Komut yeniden çalıştırılırsa ikinci derleme başlar; bu yüzden tekrarlanmaz. İlk derlemede anahtar deposu gibi bir soru gerekiyorsa `--non-interactive` hata verir; o zaman komutu kullanıcı kendi terminalinde etkileşimli çalıştırır.
  - Kimlik `apps/mobile/scripts/eas-build-id.mjs` ile okunur. Biçim eas-cli `v28.5.0` kaynağından alındı (A21.1 çözülenler). Betik şunları denetler; biri tutmazsa kimlik vermez ve 1 ile çıkar:
    - çıktı geçerli JSON ve tam bir öğeli dizi
    - `id` UUID biçiminde
    - `platform` `ANDROID`, `buildProfile` `development`
    - `status` `NEW`, `IN_QUEUE` ya da `IN_PROGRESS`
    - `gitCommitHash` yerel `HEAD` ile aynı (ara commit)
  - Kimlik, commit SHA'sı ve başlangıç zamanı `.tmp/a21/eas-build-id.txt` dosyasına ve bu dosyaya yazılır.
  - Durum yalnız bu kimlikle izlenir: `build:view <id> --json`, birkaç dakika arayla. Aynı betik bu tek nesnenin `id` değerinin kayıtlı kimlikle aynı olduğunu denetler. `build:list` kullanılmaz.
  - `FINISHED` olunca APK `artifacts.buildUrl` adresinden `.tmp/a21/apk/mutalaa-dev.apk` altına iner; SHA-256 değeri kaydedilir.
  - Derleme günlüğünde Node 24.21.0 ve pnpm 12.14.0 kullanıldığı görülür ve bu dosyaya yazılır.
  - `ERRORED` ya da `CANCELED` olursa `error.message` ve derleme bağlantısı kullanıcıya verilir; yeni derleme yalnız onayla başlar.
- iOS geliştirme derlemesi isteğe bağlıdır; Apple Developer hesabı (İ-15) ve `eas device:create` gerekir.
- **Bitti sayılır:** prebuild denetimi ve arşiv denetimi temiz; derleme kimliği kayıtlı, `gitCommitHash` ara commit'e eşit, durum `FINISHED`, APK ve SHA-256 var, günlükte Node 24.21.0 ve pnpm 12.14.0 görüldü. Bu noktada A21 **teknik tamam**dır ve İlerleme'de `engelli` ("teknik tamam; İ-30 bekleniyor") yazılır.
- **A21.7 sonuçları, hesap istemeyen kısım** (22 Aralık 2026):
  - `eas init` yapıldı: `@erdemdogan/mutalaa`, proje kimliği `app.config.ts` içinde.
  - `prebuild:check` 0: `minSdkVersion` 24, `adjustResize`, yazı tipleri 23/23, `AudioControlsService` var; `RECORD_AUDIO` yalnız `tools:node="remove"` ile; `POST_NOTIFICATIONS` ve `FOREGROUND_SERVICE_MICROPHONE` yok. `verify` 77.
  - Denetim yalnız kaynak manifesti görür; birleşik manifestin kanıtı A21.8’deki `dumpsys` çıktısıdır.
  - **A33/A34’te karar:** tabloda olmayan `SYSTEM_ALERT_WINDOW`, `READ_EXTERNAL_STORAGE` ve `WRITE_EXTERNAL_STORAGE` (son ikisi `maxSdkVersion` 32) manifestte var; mağaza derlemesinden önce engellenip engellenmeyeceği belirlenir.
  - `MANIFEST_URL` EAS ortam değişkeni A23’e bırakıldı (A21’de uygulama okumuyor).
- **A21.7 sonuçları, derleme** (22 Aralık 2026; kullanıcı onayıyla tek derleme):
  - **Arşiv denetimi:** `build:inspect` etkileşimsiz çalıştı; 1701 dosya, 35.116.176 bayt, HEAD kümesiyle aynı, yasak dosya yok. `pnpm`’in kendi satırları stdout’a karışmasın diye komutlar `pnpm --silent --filter @mutalaa/mobile exec pnpm --silent dlx …` biçiminde koşar.
  - **Derleme:** kimlik `0b43eb37-8df6-427c-9eb0-7ddba66b676e`, commit `c70d35c9a421b44a9d1b97a1616b76fb2fa1e848`, `FINISHED` (yaklaşık 24 dakika). Anahtar deposu `--non-interactive` kipte Expo sunucusunda üretildi (uzak kimlik bilgisi); `versionCode` 1.
  - **APK:** `.tmp/a21/apk/mutalaa-dev.apk`, 326.838.168 bayt (dört ABI, geliştirme derlemesi), SHA-256 `49283dab79a45c3816e2d688c46ce039870e86be1a37b9f117817238272cff4c`.
  - **Günlük:** Node 24.21.0 ve pnpm 12.14.0 kuruldu (imajdaki 22.23.5 ve 11.28.13 yerine); `devEngines` derlemeyi kırmadı; `expo doctor` 20/20; runtime sürümü `93fc43154252ba0daa2415795d05f0659f6930c2`.
  - **Birleşik manifest (APK’den okundu):** `app.mutalaa.dev`, `minSdk` 24, `targetSdk` 36, `adjustResize`; `RECORD_AUDIO`, `FOREGROUND_SERVICE_MICROPHONE` ve `POST_NOTIFICATIONS` yok; 23/23 yazı tipi bayt bayt aynı.
  - **Tabloda olmayan izinler (A33/A34’te karar):** `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `ACCESS_LOCAL_NETWORK`, `WAKE_LOCK`, `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` (`expo-application` içindeki `installreferrer` 2.2; uygulama çağırmıyor, mağaza derlemesine de girer).
  - **Google ML Kit ve `datatransport`:** yalnız `expo-dev-launcher`’ın `debugOnly` bağımlılığı; mağaza derlemesine girmez. A33’te `internal` derlemenin manifestinde doğrulanır (Gizlilik: analitik yoktur).

### A21.8 · Cihaz kabulü (İ-30; kullanıcı yapar; A22'nin önkoşulu)
- Claude adım adım kontrol listesini bu dosyaya yazar; sonuçları kullanıcı bildirir. Claude Code emülatörde ya da cihazda uygulama çalıştırmaz, ekran görüntüsü almaz.
- Ortam matrisi:
  - Android API 24 emülatörü (asgari sürüm).
  - Güncel Android emülatörü (API 36).
  - Gerçek bir Android cihaz.
  - Küçük ve büyük ekran.
  - iOS isteğe bağlıdır (Apple hesabı gerekir).
- Bağlantı sırası:
  1. `adb install -r .tmp/a21/apk/mutalaa-dev.apk`
  2. `pnpm dev:mobile` çalıştırılır (kökte tanımlı: `pnpm --filter @mutalaa/mobile start`), `a` tuşuna basılır. Yedek yol: `adb reverse tcp:8081 tcp:8081`, sonra `exp+mutalaa://?__expo_url=http%3A%2F%2F127.0.0.1%3A8081`.
  3. JS paketi yüklenir.
  4. Uygulama açıkken `mutalaa-dev://bilinmeyen-yol` açılır ve `+not-found` görünür. Uygulamaya özgü bağlantıyla soğuk açılış desteklenmiyor.
- Denetimler:
  - beş sekme
  - yerel modül denetiminde bütün satırlar "tamam" (boş kanal beklenen sonuçtur)
  - yazı tiplerinde harf birleşmesi, hareke, şedde, med, sağdan sola akış, karışık paragraf ve ağırlıklar; API 24'te de
  - sistem açık ve koyu tema; küçük ve büyük yazı ölçeği. Koyu temada her ekranda metin ve düğme kenarı okunur; en büyük ölçekte sekme etiketleri kesilmez ve "Kütüphane" sözcük ortasından bölünmez
  - TalkBack etiketleri; 48 dp hedefler
  - uygulama zorla kapatılıp açılınca temanın korunması (A32'ye kaldı: bu aşamada uygulamada tema seçimi yoktur)
  - izinler: `adb shell dumpsys package app.mutalaa.dev` çıktısında `RECORD_AUDIO` yok; `FOREGROUND_SERVICE_MEDIA_PLAYBACK` var. Bu, birleşik manifestin kanıtıdır; prebuild denetimi yalnız kaynak manifesti görür.
  - "Hata üret" sonrası sekme çubuğunun kalması ve kurtarma
  - NativeWind ve React Native Reusables'ın SDK 58 ile çalışması (resmî sınama yok; doğrulama burada)
- Bildirilen hata düzeltilir ve ilgili satır yeniden denenir (yeni yerel derleme gerekirse EAS kotasından düşer ve kullanıcı onayı ister). Bütün satırlar geçince İ-30 `tamam`, A21 `tamam` olur. BÇ-91'in mobil kısmı A21.0 yazı tipi denetimi ve bu adımın sonucuyla `çözüldü` yapılır.
- **Bitti sayılır:** yukarıdaki listenin tamamı kullanıcı tarafından bildirildi ve [İnsan adımları](../06-insan-adimlari.md) dosyasında İ-30 `tamam`.
- **Sonuç** (22 Aralık 2026, kullanıcı bildirimi): uygulama kullanıcının kendi telefonunda açıldı; bütün ekranlar gezildi; hata sınamasından sonra "Yeniden dene" ekranı geldi; koyu tema ve büyük yazı için sorun bildirilmedi. İzin satırı APK manifestinden doğrulandı. API 24 ve API 36 emülatörleri, TalkBack satırı ve öteki bildirilmeyen satırlar kullanıcı kararıyla atlandı. Android 7 denenmedi; A33'te sınanır.

### A21.9 · İnceleme, belgeler, kapanış
- İnceleme:
  - `inceleyici`
  - `metin-denetcisi`: Türkçe harf dönüşümü, Arapça parçalar, yazı tipi denetimi.
  - `arayuz-denetcisi`: yalnız kod düzeyinde etiketler, 48 dp, i18n, renk yok.
- Eski rota yolları elle sayılmaz, aranır. Claude'un arama aracıyla `docs/`, `.claude/` ve `CLAUDE.md` içinde şu düzenli ifade aranır: `apps/mobile/app([^.a-z]|$)|(^|[^/])app/\(tabs\)|(^|[^/])app/_layout` (ilk parça `app.config.ts` yolunu eşlemez). Bu aşama dosyasının kendisi aramadan çıkarılır. Önünde `/` olan `src/app/...` yolları eşleşmez. Çıkan her yer `src/app`'e eşitlenir; arama tekrarlanınca sonuç boş olmalı.
- `belge-bekcisi` şu belgeleri eşitler:
  - Mobil mimari §2, §3, §4, §5, §10, §12, §13, §15. §10'da `expo-audio` cümlesi düzeltilir: `recordAudioAndroid: false` izni yalnız eklemez, silmez; silme `blockedPermissions` ile yapılır. Aynı bölüme `APP_FLAVOR`'ın yalnız `eas.json` `env` alanında durduğu yazılır ve `development` profilindeki `"channel": "development"` alanı kaldırılır (`developmentClient` profilinde etkisizdir). §12 yerel katman kararını ve izin listesini alır.
  - Mobil ekranlar §2 ve ME-3
  - Gizlilik §2.2 ve §2.5
  - Tasarım sistemi §3.1 ve dokunma hedefi (iOS 44×44 pt, Android 48×48 dp; uygulamada 48); Kapsam B-10; Test stratejisi
  - Mobil mimari §10 örnekleri: `android.image`, `development` profilinde `channel` yok, `app.config.ts` örneği (yazı tipi listesi, `extra`, `expo-audio` seçenekleri)
  - Mobil mimari §5 (ayar anahtarı, `hataRaporlari`, kendi depolama sarmalayıcısı, `recover-on-error`) ve §11 (`AppError` biçimi)
  - Mobil ekranlar §2 (`index.tsx`), Mobil mimari §3 (`features/errors`, `lib/ui`) ve §4 (`BottomSheetModalProvider` ve sekme grubu `ErrorBoundary` satırları eskidi)
  - A25’e not: iç yığınlarda `anchor` yok; doğrudan bağlantıyla açılan alt ekranın altında kök ekran olmaz. A33/A34’e not: `eas update` `APP_FLAVOR` verilmeden çalışırsa geliştirici kodu pakete girer (ME-3 bu değişkene bağlı)
  - Proje yapısı §2 ve §5, Mobil mimari: `import/no-restricted-paths` ve “Expo ESLint yapılandırması” ifadeleri (`no-restricted-imports`, K-54 madde 9)
  - Kaynaklar §3.1; Teknoloji yığını §2.1 ve §2'deki `.nvmrc (24)` satırı (`24.21.0`); Proje yapısı §1 ve §5; Yerel geliştirme §1, §2, §5, §6; A15 satır 53 ve A02'deki eski `.nvmrc` değeri; `eas-build.yml` içindeki "the app does not exist until A21" yorumu
  - A22, A24 ve A25'teki alt sayfa satırları (A24.0 karşılaştırma ölçütleri: sürükleme, klavye, modal yaşam döngüsü, ekran okuyucu, Android ve iOS davranışı, uzun içerik)
  - A24 ve A26 yazı tipi satırları (güncel yazı tipi: DigitalKhatt Old Madina, A26): `expo-font` eklentisiyle gömme yerine çalışma anında `Font.loadAsync`; A23, A29 ve Mobil mimari §11 ağ modülü satırları: `expo-network` ve `@react-native-community/netinfo` A21'de kurulu, seçim A23.1'de; Mobil mimari §7.1 `fontCache.ts` örneğindeki `File.write()` çağrısı (SDK 58'de asenkron; kaynak kodundan doğrulanır)
  - `.claude/rules/mobil.md`, `mobil-ekran` becerisi, `arayuz-denetcisi`
  - BÇ-91, insan adımları (İ-30), aşama haritası
- İlerleme: teknik tamam olunca A21 `engelli` ("teknik tamam; İ-30 bekleniyor"), İ-30 bitince `tamam`. Kapanış raporunda cihaz kabulünün kullanıcıya bırakıldığı yazılır.
- `/commit`, dal itilir, PR açılır. PR'ı kullanıcı birleştirir. Bir aşama bitince kullanıcıya `/clear` ile yeni oturum açması önerilir.
- **A21.9 sonuçları** (22 Aralık 2026):
  - İnceleme: `inceleyici`, `metin-denetcisi`, `arayuz-denetcisi`. Bir engelleyici bulgu çıktı: Android'de koyu temada metin okunmuyordu. Gezinme teması ve temalı metinle düzeltildi.
  - Önemli bulgular da düzeltildi: CI `verify` çalıştırmıyordu; sekme etiketleri büyük yazıda kesiliyordu; telemetri bağlam testi boşa geçiyordu; depodaki yazı tipi bildirimleri `data/gelen` olmadan sınanmıyordu; belgeler koda eşit değildi.
  - Küçük öneriler uygulandı: kaydırılabilir ekran, Arapça parçalar ayrı satırda ve çapasıyla, başlık rolleri, ayrışık I/i dönüşümü, `textTransform` yasağı, geliştirici metinlerinin `public` paketinden çıkarılması, indirme betiğinde yol sınırı.
  - `expo-updates` açıldığında giden kalıcı `EAS-Client-ID` kararı A33'e bırakıldı (BÇ-97, kullanıcı kararı). BÇ-98 ve BÇ-99 açık.
  - `metin-denetcisi` engelleyici bulmadı.
  - Düzeltmeler yalnız JavaScript, test, betik ve CI dosyalarındadır. A21.7 derlemesinden sonra `app.config.ts`, `eas.json`, paketler ve varlıklar değişmedi; yeni derleme gerekmez, düzeltmeler Metro'dan yüklenir.
  - Son denetimler: mobil `typecheck` ve `lint` 0; Jest 238/238; `verify` Git Bash'te ve PowerShell'de 0, 78/78; kök `pnpm lint`, `typecheck`, `test` 0; `install --frozen-lockfile` ve `expo install --check` 0; `expo-doctor` 1.21.9 ile 20/20 (Sentry `organization`/`project` uyarısı beklenir, İ-27); `test-renderer` tek sürüm (1.3.0); `prebuild:check` temiz; yazı tipi raporu temiz (IBM Plex'te üç dosyada bilinen PostScript adı farkı); `sources check` 67 kayıt 0 hata; içerik hattında `mypy` 0 ve tam `pytest` 5589 geçti, 4 atlandı; actionlint ve şema temiz; `scripts/ci` 15/15; kit 68/68; bağlantı denetimi 120 dosya.
  - Teknik tamam ölçütlerinin kanıtı A21.0–A21.9 sonuç satırlarındadır. Cihaz kabulü (İ-30) kullanıcıya bırakıldı.

## Kabul ölçütleri
**Teknik tamam (Claude kanıtlar).** Her komut ayrı çalışır; komutlarda yalnız `pnpm`, `node` ve `uv` vardır (Git Bash'te ve PowerShell'de aynı çalışırlar).
- [x] A21.0: `## Tedarik` tablosundaki adresler açıldı (ya da yedeğe geçildi ve tablo güncellendi); tabloda "Son doğrulama" sütunu dolu; altı yazı tipi ailesinin dosyaları ve bildirimleri `data/gelen/<kaynak>/<YYYY-AA-GG>/` altında `SHA256SUMS` ile duruyor; altı font kaydı `uv --directory pipeline run mutalaa sources check`ten hatasız geçiyor; kitaplık sürümleri tabloyla aynı; yazı tipi denetim raporu temiz.
- [x] SDK 58 seçimi karar defterinde (K-09 ve K-54); `apps/mobile/package.json` `expo` ≥ 58.1.4 taşır.
- [x] `pnpm install --frozen-lockfile` ve `pnpm --filter @mutalaa/mobile exec expo install --check` hatasız; `expo-doctor` kritik bulgu vermiyor; `pnpm why test-renderer` tek sürüm gösteriyor.
- [x] `typecheck`, `lint` (onaltılık renk yasağı dahil) ve `test` (Jest) yeşil.
- [x] `verify` iki kabukta da 0 ile çıkıyor ve aynı sayıda test geçiyor: ME-3 paketi (`public` paketinde `DevToolsScreen` yok), üç derleme türünün yapılandırması (`app.mutalaa.internal` ve `mutalaa-internal`; `app.mutalaa` ve `mutalaa`), `RECORD_AUDIO` yok, yazı tipi SHA-256 değerleri `SHA256SUMS` ile aynı.
- [x] `eas.json` üç profili, kanalları, `APP_FLAVOR` değerlerini, `image`, `node` ve `pnpm` sabitlemelerini ve `requireCommit: true` değerini taşır (test).
- [x] `dev` derlemede Sentry başlatılmaz; sızıntı ve izin listesi testleri yeşil; `sentryOptions()` `enableNative: false` verir.
- [x] ESLint sınır testi: `src/lib` içinden `@/features/...` içe aktarımı ve özellik içine derin içe aktarım hata verir.
- [x] Rota ağacı Mobil ekranlar §2 ile aynıdır (A22, A25, A28, A32 ve MM-14 rotaları hariç); `public` bayrağıyla geliştirici rotası yönlenir; ekran ve kök hata sınırı testleri yeşil.
- [x] `apps/mobile/src` içinde (rotalar `src/app` dahil) onaltılık renk kodu yok (ESLint kuralı).
- [x] `apps/mobile/assets/fonts/` altı yazı tipi ailesini ve bildirimleri içerir; her dosyanın SHA-256 değeri A21.0 kaydıyla aynıdır.
- [x] `prebuild:check`: kopya ile ağaç aynı, manifest ve Gradle denetimi temiz; derlemeden önce `git status --porcelain -uall` boş.
- [x] Arşiv denetimi (`build:inspect` ve `check-eas-archive.mjs`) temiz: yasak yol yok ve dosya kümesi HEAD ile aynı.
- [x] EAS derleme kimliği kayıtlı; `gitCommitHash` ara commit'e eşit; durum `FINISHED`; APK ve SHA-256 var; günlükte Node 24.21.0 ve pnpm 12.14.0 (İ-15'e bağlı).
- [x] İnceleme bulgularında engelleyici yok; A21.9'daki belgeler eşitlendi ve eski rota yolu aramasının sonucu boş.

**Cihaz kabulü (İ-30, kullanıcı).** A21.8 listesinin tamamı. A22 bunu bekler.
- [x] Uygulama gerçek cihazda açılıyor ve kullanıcı sorun bildirmedi; İ-30 `tamam`. API 24 ve API 36 emülatörleri ile bildirilmeyen denetim satırları kullanıcı kararıyla atlandı (22 Aralık 2026; A21.8 sonucu).

## Doğrulama
```text
# A21.0: tedarik
pnpm view expo dist-tags --json                    # latest tablodaki 58.1.4 ile aynı ya da daha yeni 58.x
uv --directory pipeline run mutalaa sources check
uv run --no-project --with fonttools==4.69.1 --with uharfbuzz==0.57.0 python -I scripts/fonts/check_fonts.py
# A21.2 sonrası (her komut ayrı çalışır)
pnpm install --frozen-lockfile
pnpm --filter @mutalaa/mobile exec expo install --check
pnpm --filter @mutalaa/mobile exec pnpm dlx expo-doctor@1.21.9
pnpm --filter @mutalaa/mobile run typecheck
pnpm --filter @mutalaa/mobile run lint
pnpm --filter @mutalaa/mobile run test
pnpm --filter @mutalaa/mobile run verify
powershell.exe -NoProfile -Command "pnpm --filter @mutalaa/mobile run verify"
pnpm why test-renderer
pnpm --filter @mutalaa/mobile run prebuild:check
# A21.7: derlemeden önce
git status --porcelain -uall
```
`verify` iki kabukta da 0 ile çıkmalı ve aynı sayıda test geçmeli. Derleme komutları (`eas build`, `build:inspect`, `build:view`) A21.7'de yazılıdır ve kullanıcı onayıyla çalışır. Cihaz kabulü komutları (`adb install`, `pnpm dev:mobile`, `adb shell dumpsys`) A21.8'dedir ve kullanıcı çalıştırır. PowerShell'de ortam değişkeni gerekiyorsa `$env:ADI = "değer"` ile verilir; bu aşamanın betikleri değişkeni kendisi koyar.

## Dikkat
- Expo Go kullanılmaz; yalnız geliştirme derlemesi (K-09). Eski plandaki expo-av, WatermelonDB, react-native-track-player, react-native-fs ve Tamagui eklenmez (K-30). NativeWind v5 kullanılmaz (K-29).
- Proje yolu `C:\mutalaa-kit`: ASCII, boşluksuz ve OneDrive dışı (K-31). Android geliştirme derlemesi yine varsayılan olarak EAS bulutundadır; yerel `expo run:android` isteğe bağlıdır. Yol, Metro ve `adb` sorunlarında `windows-sorun`.
- EAS derlemesi geri dönüşü zor işlemdir ve kotadan düşer; kullanıcının açık onayı olmadan başlatılmaz. `eas submit` hiç çalıştırılmaz.
- Yeni yerel modül yeni geliştirme derlemesi ister (`fingerprint`). Toplu kurulum EAS kotasını korur. TrueSheet'in ilk derlemede kırılması riskine karşı prebuild denetimi derlemeden önce yapılır; kırılırsa modül çıkarılır ve bir derleme daha yapılır.
- `packages/*` içine `react-native` ve `expo-*` girmez (Proje yapısı §2). Yerel ayarlı büyük-küçük harf çağrıları kök ESLint kuralıyla yasaktır.
- Telemetri ve ayar kuralları: ayarlar okunamazsa hata raporu kapalı kalır; `dev` derlemede Sentry hiç başlamaz; `unstable_settings.screenErrorBoundary` kararlı bir API değildir, davranış testle kilitlenir.
- `MANIFEST_URL` ve `SENTRY_DSN` gizli değildir; EAS ortam değişkeni olarak tanımlanır, yerelde `.env.local` (git dışı) kullanılır; örnek değer yalnız `.env.example`'da. `SENTRY_AUTH_TOKEN` `sensitive` olur ve yalnız kullanıcı yazar (İ-27).
- `data/gelen/` git dışıdır; `apps/mobile/assets/fonts/` altındaki kopyalar commit'e girer.
- Commit kapsamı `mobile` (ör. `feat(mobile): add router skeleton and build flavors`).
- A08'den devir (CI): `apps/mobile` eklendiği PR'da (1) `.github/dependabot.yml` içindeki `npm` girdisine Expo'ya bağlı paketler için `ignore` kuralı yazılır; bu paketler yalnız SDK yükseltmesiyle güncellenir ([Teknoloji yığını §4.2](../../02-mimari/02-teknoloji-yigini.md)). (2) `EXPO_TOKEN` sırrı tanımlanır: Expo robot kullanıcısı, en dar rol; Expo hesabı İ-15'e bağlıdır ([İnsan adımları](../06-insan-adimlari.md)). `eas-build.yml` `apps/mobile` yokken zaten durur; `eas-version` 28.5.0'a sabitlenir. (3) EAS ücretsiz planı ayda 15 Android ve 15 iOS derleme verir; kota aşılınca ücret çıkmaz, derleme durur ([Proje yapısı §8](../../02-mimari/03-proje-yapisi.md#8-açık-sorular) madde 3). `mobile-v*` etiketi itmek ücretli bir üretim derlemesi başlatır (`eas-build.yml`). Ayrıca `ci-ts.yml` içindeki `expo install --check` adımı `apps/mobile/package.json` oluşunca kendiliğinden çalışmaya başlar.

## Riskler
- TrueSheet 4.2.3 dört günlük bir sürüm. Prebuild denetimi derlemeden önce yapılır. Derleme kırılırsa modül çıkarılır ve bir derleme daha yapılır; bu da ücretsiz kotadan düşer.
- `unstable_settings.screenErrorBoundary` kararlı bir API değil; testler davranışı kilitler. Ekran sınırı bileşeninin kendi hatası köke düşer; bileşen bu yüzden yalın tutulur.
- Sentry yerel katmanı kapalı olduğu için yerel modül çökmeleri (MMKV, SQLite, ses) ve ANR raporlanmaz. Gizlilik için kabul edilen bedel budur; A33'te kendi config plugin'imiz ve yerel `beforeSend` ile yeniden değerlendirilir.
- Yalnız JavaScript katmanı kullanıldığı için yerel SDK'nın çevrimdışı olay kuyruğu ve kalıcı olay saklama özelliği yoktur. İnternet bağlantısı yokken gönderilemeyen hata olayları kaybolabilir. Uygulama çevrimdışı öncelikli olduğu için bu kayıp küçük değildir; gizlilik kararı nedeniyle kabul edilmiştir. Gizlilik metnine bu davranış yazılmaz (veri toplamayı artırmaz); yalnız Mobil mimari §12'de ve K-54'te not olarak durur.
- `close()` sonrası yeniden `init()` Jest testinde geçmezse hata raporlarını açmak yeniden açılışta etkili olur. Kapatma her durumda anında etkilidir.
- `release` ve `dist` adları kaynak eşlemesi yüklemesindeki adlarla tutmazsa Sentry'de sürüm bağı kopar. Biçim A21.1'de doğrulandı; yığın izi eşleşmesi asıl olarak `debug_meta` Debug ID'siyle yapılır (bu yüzden `debug_meta` süzgeçten korunur). Asıl kanıt A33'teki `internal` derlemededir.
- `build:inspect` komutunun etkileşimsiz kip bayrağı yok; Claude'un terminalinde soru sorarsa durur. Yedek yol `git ls-tree` denetimidir (A21.7).
- EAS derleyicisinin `devEngines.packageManager` alanıyla etkileşimi belgede yok. Profildeki `pnpm` alanı başka bir sürüm kurarsa ya da `devEngines` uyumsuzluk hatası verirse derleme kırılır; günlükten görülür ve düzeltilir. Bu yeni bir derleme ister ve kotadan düşer.
- `blockedPermissions` kaynak manifeste `tools:node="remove"` satırı yazar. Birleşik manifestin kanıtı cihazda `dumpsys` çıktısıdır (A21.8).
- NativeWind ve React Native Reusables SDK 58 ile resmî olarak sınanmadı; doğrulama cihaz kabulünde olacak.
- pnpm izole düzeni ile Metro sorun çıkarabilir; çıkarsa K-32'nin `hoisted` yedeği `/karar` ister.
- Ayarlar okunamazsa hata raporu kapalı kalır. Bu durumda depolama hataları da raporlanmaz. Kabul edilen bedel budur: gizlilik önce gelir.

## İnsan adımları
- İ-15 · Expo hesabı ve `eas login`: A21.5'teki `eas init` ve A21.7'deki EAS derlemesi (arşiv denetimi dahil) için gerekir; yalnız bu alt adımları bekletir. Apple Developer hesabı yalnız iOS derlemesi için.
- İ-01 · Android Studio, emülatörler ve gerçek cihaz (isteğe bağlı araç): A21.8'den önce gerekir. Ayrıntı: [İnsan adımları](../06-insan-adimlari.md).
- İ-27 · Sentry hesabı, `SENTRY_AUTH_TOKEN`, AB ya da ABD bölge seçimi (sonradan değişmez) ve plan seçimi. Saklama süresi plana bağlıdır: Developer 30 gün, Team 90 gün. A21'i bekletmez.
- İ-30 · A21 cihaz kabulü: A21.8 kontrol listesini yürütmek ve sonucu bildirmek. A22'yi bekletir; A21 teknik tamam olunca İlerleme'de `engelli` olur.

## Çıktılar
- `apps/mobile/`: `package.json`, `app.config.ts`, `eas.json`, `metro.config.js`, `babel.config.js`, NativeWind v4 yapılandırması, `tsconfig.json`, ESLint ve Jest yapılandırması, `.env.example`
- `apps/mobile/src/app/**` rota dosyaları; `apps/mobile/src/features/*/index.ts` yer tutucuları ve `src/features/settings/`, `src/features/dev-tools/`
- `apps/mobile/src/lib/`: `env.ts`, `flags.ts`, `kv.ts`, `kv-keys.ts`, `query.ts`, `fonts.ts`, `telemetry/`, `i18n/`, `theme/`
- `apps/mobile/assets/fonts/` (altı yazı tipi ailesi) ve `assets/fonts/notices/`
- `apps/mobile/scripts/`: `with-flavor.mjs`, `verify.mjs`, `prebuild-check.mjs`, `prebuild-snapshot.mjs`, `check-prebuild.mjs`, `check-eas-archive.mjs`, `eas-build-id.mjs`, `lib/spawn-bin.mjs`; `apps/mobile/test/` (Jest) ve `apps/mobile/test/node/` (Node testleri)
- `scripts/fonts/check_fonts.py`; `data/reports/a21-yazi-tipi-denetimi.json` (git dışı)
- `data/gelen/<kaynak>/<YYYY-AA-GG>/` (git dışı): yazı tipi dosyaları, bildirimler ve `SHA256SUMS`; `pipeline/sources/` altında dört yeni yazı tipi kaydı (`literata-font`, `ibm-plex-sans-font`, `amiri-font`, `noto-naskh-arabic-font`) ve iki güncellenen kayıt (`amiri-quran-font`, `scheherazade-new-font`)
- Karar defterinde K-09, K-29, K-31 güncellemeleri ve K-54; `/belge-esitle` ile işlenen "Doğrulanacak" maddeleri; İ-30; `.tmp/a21/` (git dışı: derleme kimliği, APK, arşiv ve prebuild kanıtları)

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A21-mobil-iskelet.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · [İnsan adımları](../06-insan-adimlari.md) · [Kaynaklar](../../04-icerik/01-kaynaklar.md) · Önceki: [A20](./A20-risale-altyapisi.md) · Sonraki: [A22](./A22-tasarim-vitrini.md)
