# A22 · Tasarım vitrini ve `ui-tokens`

> **Sürüm:** 1.5 · **Tarih:** 27 Aralık 2026 · **Durum:** Taslak · **Bağlı kararlar:** [K-24](../../00-ozet/02-karar-defteri.md#k-24--tasarım-dili) · [K-29](../../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) · [K-25](../../00-ozet/02-karar-defteri.md#k-25--i̇lkeler) · [K-14](../../00-ozet/02-karar-defteri.md#k-14--web) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-55](../../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22)
> **Faz:** 2 · Mobil v1 (iç test) · **Önkoşul:** [A21](./A21-mobil-iskelet.md) · [İ-30](../06-insan-adimlari.md) (A21 cihaz kabulü) · **İnsan adımı:** İ-22 (durdurmaz) · İ-31 (görsel kabul; A22'yi ve A23'ü bekletmez, A24'ü bekletir)
> **Ajanlar:** `mobil-gelistirici` · `arayuz-denetcisi` · `arastirmaci` · `inceleyici` · **Beceriler:** `mobil-ekran` · **Tahmini oturum:** 2–3
> **Başlat:** `/asama A22`

## Amaç
"Sade Osmanlı" tasarım dilinin jetonları tek JSON kaynakta toplanır ve hem mobil (NativeWind v4) hem web ve editör (Tailwind v4) için derlenir. `yasak` listesinde olmayan, kontrast eşiğinin altındaki her jeton çifti derlemeyi durdurur. Ekranlar yazılmadan önce, yalnız geliştirici derlemelerinde görünen Tasarım vitrini kurulur; görsel kararlar üç tema ve üç yazı boyutunda gözden geçirilir.

## Okunacak belgeler
- [Tasarım sistemi](../../01-urun/04-tasarim-sistemi.md): tamamı
- [Test stratejisi](../../07-yayin/03-test-stratejisi.md): §11 Erişilebilirlik kontrolleri, §12 CI düzeni
- [Mobil mimari](../../06-mobil/01-mobil-mimari.md): §10 (`tasarimVitrini`), §13 Erişilebilirlik uygulaması
- [Mobil ekranlar](../../01-urun/03-mobil-ekranlar.md): §3.2 (Tasarım vitrini satırı), §6 yazı boyutu kademeleri
- [Depolama yöneticisi](../../06-mobil/03-depolama-yoneticisi.md): "Geri al" çubuğunun davranışı (`Snackbar`)
- [Proje yapısı](../../02-mimari/03-proje-yapisi.md): §2 bağımlılık kuralları, §4.1 Turborepo görevleri
- [Teknoloji yığını](../../02-mimari/02-teknoloji-yigini.md): mobil arayüz kitaplıkları; paylaşılan paketlerin bağımlılık kuralı
- [A21](./A21-mobil-iskelet.md): `## Tedarik` (NativeWind, Reusables, alt sayfa, yazı tipleri) ve A21.4 (tema sağlayıcısı)

## Kapsam
**Yapılır**
- `packages/ui-tokens`: `tokens.json`, `schema.json`, `build.ts`, kontrast testi ve `dist/` çıktıları.
- A21'deki tema sağlayıcısının ve React Native Reusables tema değişkenlerinin bu jetonlara bağlanması.
- Yazı rolleri ve kademeleri, hareket jetonları ve Hareketi Azalt bağı.
- Simge takımı `lucide-react-native` (TS-3; K-55 madde 1). Onaltılık renk ESLint kuralı A21.6'da kuruldu.
- A21'den kalanlar: iki modalın kapatma düğmesi, sekme simgeleri, iOS sekme konumu duyurusu.
- Tasarım vitrini rotası, ilk bölümleri ve üç tema × üç boyut ekran görüntüsü betiği (görüntüleri kullanıcı alır; İ-31).

**Yapılmaz**
- Okuyucu parçalarının kendisi: `PageView` ve `AyahMarker` (A24), `WordCard`, `LinkResult`, `ChipSlot` (A25), `MiniPlayer` ve `PlayerSheet` (A27). Her aşama kendi bileşenini vitrine ekler.
- Ayarlar › Görünüm ekranı (A32). Editörün ve webin `tailwind.css`'e geçişi `web-gelistirici`nin ayrı işidir. Tecvid renkleri (v1.x).
- Yazı tipi dosyalarının alınması (A21.4) ve Arapça yazı tipi ile Arapça örnek metin (A24).

## Tedarik
Araştırma tarihi: 3 Kasım 2026 (ilk geçiş 2 Kasım; adresler, sürümler ve ölçümler 3 Kasım'da yeniden okundu). Sürümler npm kaydından (`dist-tags.latest`), yayım tarihleri deps.dev'den, etiketler ve commit'ler `git ls-remote` ile okundu (`api.github.com` kullanılmadı); Expo'ya bağlı modüllerin sabitleri `bundledNativeModules.json` dosyalarından (`expo@58.0.22` ve `sdk-57` dalı) alındı. Stil katmanı, Reusables kurulumu, alt sayfa ve yazı tipleri A21'in `## Tedarik` tablosunda alınır; A22 onları kullanır, yeni olarak simge takımını, kontrast doğrulamasını, şema doğrulayıcısını, TypeScript çalıştırıcısını, Tailwind CLI'yi ve tip bildirimlerini ekler. Sürümler ve kurulum hedefi 22 Aralık 2026 planıyla güncellendi (K-55). Aşama içerik metni, hesap ya da anahtar gerektirmez; eklenen her şey paket kaydından ya da GitHub'dan doğrudan alınır.

| Gerekli yapı | Seçilen kaynak (ad, adres, sürüm ya da commit, biçim) | Alma yolu | Eksiksizlik kanıtı | Yedek aday |
|---|---|---|---|---|
| Stil katmanı (mobil) | `nativewind` 4.2.7 (14 Eylül 2026; npm `latest`) ve `tailwindcss` 3.4.19 (10 Aralık 2025; npm `v3-lts`); npm. `nativewind@5.0.0-rc.1` (`rc` etiketi) kullanılmaz (K-29). Belgeler: [kurulum](https://www.nativewind.dev/docs/getting-started/installation), [`vars()`](https://www.nativewind.dev/docs/api/vars), [Theme](https://www.nativewind.dev/docs/customization/theme) | A21.2 kurar; A22 yalnız `dist/nativewind-preset.cjs` ön ayarını ve `vars()` bağını ekler, sürüm değiştirmez | Üç belge sayfası açılıyor (3 Kasım 2026); `vars()` belgesi `import { vars } from "nativewind"`, `style={vars({ '--brand-color': … })}` ve `text-[--brand-color]` örneğini veriyor (sayfa 24 Mart 2026 güncel); kurulum belgesi `tailwindcss@^3.4.17` ister; `nativewind` 4.2.7 eş bağımlılığı `tailwindcss >3.3.0`; `react-native-css-interop` 0.2.7 eş bağımlılıkları `tailwindcss@~3` ve `react-native-reanimated >=3.6.2` | Unistyles 3 (Teknoloji yığını) |
| Stil katmanı (web ve editör) | `tailwindcss` 4.3.5 ve CLI `@tailwindcss/cli` 4.3.5 (editör paneli ve Teknoloji yığını ile aynı; 3 Kasım araştırmasındaki 4.3.4 yerine, 22 Aralık 2026); npm. Belgeler: [`@theme`](https://tailwindcss.com/docs/theme), [koyu kip](https://tailwindcss.com/docs/dark-mode) | Editörde A15 kurdu; A22 yalnız `dist/tailwind.css` üretir. `ui-tokens` ikisini geliştirme bağımlılığı olarak alır | A22.1 testi 4.3.5 CLI çıktısını inceler ve editörün sürümüyle eşitliği doğrular; iki belge sayfası 3 Kasım 2026'da açıldı (`@theme inline` ve `@custom-variant dark` örnekleri) | Yok (editörle aynı sürüm) |
| Bileşen kitaplığı | React Native Reusables: `github.com/founded-labs/react-native-reusables` commit `385834c2196f8a303cbc9057d1ac768f3bde0a3b` (2 ve 3 Kasım 2026'da `HEAD`); CLI `@react-native-reusables/cli` 0.7.1 (kullanılmadı); ilkeller `@rn-primitives/*` 1.5.2 (`portal` 1.5.3); yardımcılar `class-variance-authority` 0.7.1, `clsx` 2.1.1, `tailwind-merge` 3.7.0; npm. Biçem `nativewind` (`uniwind` kullanılmaz, K-29). `tailwindcss-animate` alınmaz (K-55 madde 6) | Sekiz bileşen: `button`, `dialog`, `tabs`, `toggle-group`, `select`, `switch`, `progress`, `popover` (Skeleton alınmaz). Hedef klasör `apps/mobile/src/lib/ui/reusables`; dosyalar sabit commit'ten doğrudan indirilir, `apps/mobile/components.json` elle yazılır (A21 oluşturmadı; A22.0) | `reusables/kaynak.json` her dosyanın kaynağını, commit'ini ve SHA-256'sını tutar. Kayıt adresinden öğeler 3 Kasım 2026'da okundu (HTTP 200); bağımlı dosyalar (`text`, `toggle`, `native-only-animated-view`, `utils`) birlikte alınır; kaynağın `icon` dosyası alınmaz (simgeler `lib/ui/Icon`) | Yalnız `@rn-primitives/*` ilkelleri üzerine kendi bileşenlerimiz |
| Simge takımı (TS-3; [K-55](../../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22) madde 1) | `lucide-react-native` 1.94.0 (editördeki `lucide-react` ile aynı sürüm); npm; [belge](https://lucide.dev/guide/react-native). `react-native-svg` A21'de kuruldu (15.16.0) | `pnpm --filter @mutalaa/mobile add lucide-react-native@1.94.0` | `pnpm-lock.yaml` bütünlük değeri; kullanılan 26 simge adı testle sınanır. 3 Kasım 2026 ölçümü 1.66.0 içindi (25 ad vardı; `trash-2` yoktu, `trash` vardı). `strokeWidth` varsayılanı 2'dir; 1,5 verilir | `@react-native-vector-icons/lucide` 14.0.0 (yazı tipi tabanlı) |
| Alt sayfa ve jestler | `@gorhom/bottom-sheet` 5.2.14 (9 Mayıs 2026; git etiketi `v5.2.14` → commit `9bfbeb521b90d525791a3400a68eec523ad7e444`); SDK 58 sabitleri: `react-native-reanimated` 4.7.1, `react-native-worklets` 0.13.0, `react-native-gesture-handler` ~3.3.0 (SDK 57: 4.5.1, 0.10.1, ~2.32.0) | A21'de `@gorhom/bottom-sheet` kurulmadı (`@lodev09/react-native-true-sheet` 4.2.3 aday olarak yüklü, kullanılmıyor). Kitaplık A24.0'da cihazda denenerek seçilir (K-29). A22 alt sayfa kurmaz; arka plan ve tutamaç renkleri seçilen kitaplığa A24'te `useThemeTokens()` ile verilir. Çözüldü (27 Aralık 2026): [A24](./A24-okuyucu-mushaf-c.md#tedarik) TrueSheet'i seçti; `@gorhom/bottom-sheet` karşılaştırmadan sonra kaldırıldı | 5.2.14 eş bağımlılıkları `react-native-gesture-handler` ≥ 2.16.1 ve `react-native-reanimated` ≥ 3.16.0 ya da ≥ 4.0.0 (önsürümler dahil); iki SDK'nın sabitleri bunları karşılıyor (npm kaydı, 3 Kasım 2026); A21 tablosundaki `13c0890c…` etiket nesnesidir, commit `9bfbeb52…`; Reusables kaydında alt sayfa yok | `@gorhom/bottom-sheet` 5.2.13 (git etiketi `v5.2.13` → commit `bc94d544d37395eab056d27a2a4b38c56c355cc7`) |
| Kontrast doğrulaması | `culori` 4.0.2 (27 Haziran 2025; git etiketi `v4.0.2` → commit `5e5bddb37b1dafeb88e4531bd19afeb1cc24ad29`); bağımlılığı yok; `wcagContrast`. Tip bildirimi pakette yok: `@types/culori` 4.0.1 (2 Eylül 2025). `ui-tokens` çalışma zamanı bağımlılığı taşımaz (Teknoloji yığını): ikisi de paketin yalnız `devDependencies` alanında durur; vitrin `culori`'yi `apps/mobile` bağımlılığı olarak alır | `pnpm --filter @mutalaa/ui-tokens add -D culori @types/culori`; `pnpm --filter @mutalaa/mobile add culori`; `pnpm --filter @mutalaa/mobile add -D @types/culori` | `src/index.js` `contrast as wcagContrast` dışa aktarıyor; `src/wcag.js` doğrusal RGB ağırlıklarıyla (0,2126 / 0,7152 / 0,0722) göreli parlaklığı ve (L1 + 0,05) / (L2 + 0,05) oranını uyguluyor; `package.json`'da `types` alanı ve `exports.types` yok (3 Kasım 2026); Tasarım sistemi §2.1–2.4'teki 46 oran WCAG formülüyle yeniden hesaplandı (2 ve 3 Kasım 2026) ve hepsi belgedeki değerle bir ondalık içinde aynı çıktı; vurgu çiftlerinin en küçük değerleri (metin ↔ zemin 13,0 / 10,8 / 8,8; işaret ↔ yüzey 4,74 / 5,09 / 6,09; işaret ↔ zemin en az 3,97) de aynı | `colorjs.io` 0.7.1 (24 Temmuz 2026; git etiketi `v0.7.1` = `1251997f0dda2f95c41724e4981c071f1defb180`; tip bildirimi pakette) |
| Şema doğrulayıcı | `ajv` 8.20.0 (24 Nisan 2026); npm; yalnız `devDependencies`. JSON Schema draft 2020-12: `Ajv2020` | `pnpm --filter @mutalaa/ui-tokens add -D ajv` | Kayıt doğrulandı (tip bildirimi pakette; bağımlılıkları `fast-deep-equal`, `fast-uri`, `json-schema-traverse`, `require-from-string`); `schema.json` doğrulaması ve sekiz kırılma testi A22.2'dedir | `@cfworker/json-schema` 4.1.4 (30 Ekim 2026; bağımlılığı yok) |
| Jeton derleyicisi | Kendi `src/build.ts` (yaklaşık 150 satır): `tokens.json` → dışa aktarma haritasındaki dosyalar ve `kontrast.md` (A22.2). Hazır araçlar değerlendirildi, seçilmedi: Terrazzo 2.10.0 (21 Ekim 2026; DTCG jetonları, kip desteği, `a11y/min-contrast` kuralı, CSS, JS ve Tailwind eklentileri; Tailwind eklentisi `tailwindcss ^4.0.0` ister) ve Style Dictionary 5.7.1 (24 Ekim 2026; git etiketi `v5.7.1` = `6e43a74285817ef07a6f3932e604c6824966a2a0`; Node ≥ 22). Gerekçe: NativeWind v4 Tailwind 3 ön ayarı ister; bu ön ayar ve `kontrast.md` için iki araçta da özel eklenti ya da biçimleyici yazılır; Tasarım sistemi §10'daki `tokens.json` biçimi DTCG değildir ve DTCG'ye geçiş bir biçim kararıdır; kontrast hesabı zaten `culori` ile yapılır | Yok (depoda yazılır); çalıştırıcı `tsx` (alt satır) | Node 24.21.0 yerelde. Terrazzo belgeleri açılıyor: `terrazzo.app/docs/linting` (`a11y/min-contrast` kuralı karşılaştırılacak ön plan ve arka plan çiftlerini bildirmeyi ister) ve `terrazzo.app/docs/integrations/tailwind` (Tailwind 4 teması üretir) | Terrazzo 2.10.0 (jeton dosyası DTCG'ye çevrilirse); Style Dictionary 5.7.1 |
| TypeScript çalıştırıcısı | `tsx` 4.23.15 (20 Eylül 2026); npm; yalnız `ui-tokens` `devDependencies` (`build.ts`'i koşar) | `pnpm --filter @mutalaa/ui-tokens add -D tsx` | Temiz kurulumla A22.2'de kanıtlanır. `tsx` ile gelen `esbuild` için `pnpm-workspace.yaml` › `allowBuilds` değeri `false` (ikili dosya isteğe bağlı paketle gelir); temiz kurulum ya da `tsx` çalışmazsa `true` | Node'un yerleşik TypeScript çalıştırması |
| Yazı tipleri (A21 alır) | `github.com/google/fonts` commit `6c1dbe27dcf7d817d4b62cec033ba77fa8e2a5ec` (A21'in sabiti; `HEAD` 3 Kasım 2026'da `2fe1e8c6b137fb13041a7cfca6fdcd8a910ea4dc`'ye ilerledi, sabit commit'teki dosyalar değişmedi): `ofl/ibmplexsans/IBMPlexSans[wdth,wght].ttf` (537.244 bayt, sürüm 3.201, SHA-256 `3b031aa4216174205bd8471f88a49b91f093169e9e87bd5262242bc5967fe2e3`) ve `ofl/literata/Literata[opsz,wght].ttf` (955.132 bayt, sürüm 3.103, SHA-256 `b41138c9373112f32abb589cc22e8674b06ed4048b0c513be922bdd26f274440`); biçim: TrueType, değişken eksenli | **A21'de alındı (22 Aralık 2026):** bu değişken eksenli dosyalar kullanılmadı; `apps/mobile/assets/fonts/` altında statik TTF dosyaları durur (kaynak ve sürümler [Kaynaklar §3.1](../../04-icerik/01-kaynaklar.md), K-54). A22 `tokens.json` mantıksal aile adı taşır; mobil `lib/fonts.ts` bunu bu dosyaların PostScript adlarına bağlar | İki dosyanın `cmap` tablosunda â î û Â Î Û ğ Ğ ş Ş ı İ ç Ç ö Ö ü Ü ile tipografik tırnak, çizgi ve üç nokta işaretleri var (IBM Plex Sans 891, Literata 1.163 kod noktası; 2 ve 3 Kasım 2026 ölçümü, kayıtlı kopyaların SHA-256 değerleri yukarıdakiyle aynı); aynı ölçüm `@expo-google-fonts/ibm-plex-sans` 0.4.1'in statik 400 / 500 / 600 / 700 dosyalarında da eksiksiz | Inter (TS-1): aynı commit'te `ofl/inter/Inter[opsz,wght].ttf` (876.576 bayt); `@expo-google-fonts/ibm-plex-sans` 0.4.1 (9 Eylül 2025; statik ağırlıklar) |
| Erişilebilirlik ve kod denetimi | ESLint çekirdek kuralı `no-restricted-syntax` (renk kuralı; ek paket yok; kökte ESLint ^10.13.0); `@testing-library/react-native` 14.1.0 (8 Ekim 2026; A21 kurulumunda 14.1.1): rol sorguları ve yerleşik eşleştiriciler (`toHaveAccessibleName`, `toBeOnTheScreen`, `toBeVisible`, `toHaveAccessibilityValue`; [belge](https://callstack.github.io/react-native-testing-library/docs/api/jest-matchers)); Vitest ^5.0.5 (kök; `ui-tokens` testi) | Ek kurulum yok; A21 ve kök sürümleri okunur. Renk kuralı A21.6'da kuruldu (`apps/mobile/eslint.config.mjs`) | `eslint.org/docs/latest/rules/no-restricted-syntax` ve eşleştirici belgesi açılıyor (3 Kasım 2026). Kullanılmaz: `eslint-plugin-react-native-a11y` 3.5.1 (4 Kasım 2024; eş bağımlılık ESLint 8 ve altı), `eslint-plugin-react-native` 5.0.0 (30 Aralık 2024; ESLint 9 ve altı), çünkü kökte ESLint 10 var; `react-native-accessibility-engine` 3.2.0 (15 Kasım 2022; eş bağımlılık `react-test-renderer`, RNTL 14 `test-renderer` ister). Android Erişilebilirlik Tarayıcısı ve Xcode Accessibility Inspector taraması (Test stratejisi §11) kullanıcıya bırakılır | Yerleşik kural yetmezse kendi ESLint kuralı |
| Vitrin çatısı | Kendi rota ve bölümleri (`src/app/(tabs)/ayarlar/gelistirici/vitrin.tsx`, içerik `src/features/vitrin/`; Tasarım sistemi §11). Hazır araç değerlendirildi, seçilmedi: Storybook for React Native `@storybook/react-native` 10.7.1 (30 Ekim 2026; npm) | Yok (depoda yazılır) | Eş bağımlılıkları `storybook ^10.5.4`, `@gorhom/bottom-sheet >=4`, `react-native-reanimated >=3`, `react-native-gesture-handler >=2` ve `react-native-safe-area-context` (npm kaydı, 3 Kasım 2026); vitrin ürünün içinde, `tasarimVitrini` bayrağıyla `dev` ve `internal` derlemede açılan bir rotadır (Mobil mimari §10); Storybook ayrı bir giriş noktası ve `storybook` paketi ekler | `@storybook/react-native` 10.7.1 |
| Ekran görüntüsü araçları (kullanıcı çalıştırır) | `adb` (Android SDK Platform-Tools; A00 "Android araçları"): `adb exec-out screencap` | Depodaki `apps/mobile/scripts/vitrin-screenshots.mjs` (A22.6); Claude Code cihazda çalıştırmaz (CLAUDE.md, Çalışma düzeni 3) | Komutlar Doğrulama bölümünde; `adb shell am start` biçimi [Yerel geliştirme](../../02-mimari/04-yerel-gelistirme.md) belgesinde de kullanılıyor | Yok (emülatör ve ekran görüntüsü işleri kullanıcıya bırakılır) |
| Geliştirme derlemesi (hesap: altyapı) | EAS Build geliştirme derlemesi; Expo hesabı altyapıdır (A21) | A21.7'deki derleme kullanılır; A22'nin eklediği paketler yalnız JS'tir (`lucide-react-native`, `culori`, `@rn-primitives/*`, yardımcı paketler ve geliştirme araçları); yerel modül gerekirse `eas build` ücretli iştir, tahmini maliyet söylenip kullanıcıya sorulur | A21.2 v1'in yerel modüllerini (Reusables'ın istediği `react-native-svg` dahil) bir kez kurmayı hedefler | Yerel derleme (A00 yol kararı) |

Kendimiz yapacağımız işler: `tokens.json` ve `schema.json` (değerler Tasarım sistemi'nden), jeton üreteci `build.ts`, kontrast testi ve `kontrast.md`, `ui-tokens` jetonlarının Reusables renk adlarına eşlenmesi, tema sağlayıcısının jetonlara bağlanması, `useThemeTokens`, `useReduceMotion`, `Skeleton` (Reanimated), `kaynak.json`, ekran görüntüsü betiği, `IconButton`, `EmptyState`, `Snackbar` (Reusables'ta yok), `TezhipFrame`, `SectionDivider`, `UnverifiedBadge`, vitrin ekranı ve bölümleri. Alana özgü simgeler (mushaf, meal, tefsir, âyet sonu …) ve Arapça yazı tipleri ilk gereken aşamada alınır (A24 ve sonrası).

## Adımlar
Dal: `feat/a22-tasarim-vitrini`. Her adım kendi testiyle biter ve ayrı commit olur.

### A22.0 · Tedarik, belge ve kurulum
- İlerleme `sürüyor` olur. [K-55](../../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22) yazılıdır; bu dosya, A21, A24, A32, A38 ve İnsan adımları 22 Aralık 2026'da eşitlendi.
- Paketler tam sürümle kurulur. `ui-tokens` (geliştirme): `ajv`, `culori`, `@types/culori`, `tsx`, `tailwindcss@4.3.5`, `@tailwindcss/cli@4.3.5`. Mobil: `lucide-react-native@1.94.0`, `culori`, `class-variance-authority`, `clsx`, `tailwind-merge`, gelen `@rn-primitives/*`; geliştirme: `@types/culori`.
- **Reusables hedefi:** dosyalar sabit commit'ten (`raw.githubusercontent.com`) doğrudan indirilip uyarlanır; böylece `source_sha256` o commit'in dosyasını gösterir. CLI kullanılmaz. `apps/mobile/components.json` elle yazılır (`ui` → `@/lib/ui/reusables`). Sekiz bileşen ve bağımlılarının dosyaları o klasördedir; `@/components/ui` ya da `@/registry` içe aktarması kalmaz (test). Skeleton alınmaz.
- **Kaynak kaydı:** `reusables/kaynak.json` her bileşen için `component`, `source_url`, `source_commit`, `source_sha256`, `adaptations` tutar. Kayıt, o commit'teki dosyanın özetini taşır; kaydı ya da özeti olmayan bileşen testi düşürür.
- **Sonradan eklenen uyarlamalar (23 Aralık 2026):** `cn()` jeton yazı rollerini tanır (`cn('text-govde', 'text-metin')` boyutu düşürmez). Dialog, Select ve Popover içeriği ekrana sığacak yükseklikte kalır ve kaydırılır. Popover ve Select Kâğıt ile Âhar'da hafif gölge alır. Progress değeri "%40" diye okutur. `IconButton` basılıyken zemin alır, pasifken solar; `link` düğmesi de basılıyken zemin alır. Popover sağ üstte 48 dp kapatma düğmesi taşır. Dialog içinden liste ya da açıklama açılınca alttaki pencere ekran okuyucudan gizlenir. `Snackbar` bir `eventId` ister: aynı ileti yeni olayda yeniden duyurulur.
- **Sekme etiketi (23 Aralık 2026):** tek satırdır; sığmayan sözcük bölünmez, küçültülür (`adjustsFontSizeToFit`). Beş etiket de tek sözcüktür. Etiket tablette de simgenin altındadır.
- Kullanılan 26 simge adı testle sınanır.
- **Bitti sayılır:** kilit dosyasındaki sürümler tabloyla aynı (fark tabloda yazılı); `expo install --check` temiz; Reusables bileşenleri kayıtlarıyla yerinde.

### A22.1 · Tailwind sınaması
- 4.3.5 CLI çıktısında `@theme inline`, üç `[data-theme]` bloğu ve `dark` varyantı (`[data-theme="gece"]`) denetlenir; kalıcı test olur. Aynı test editörün Tailwind sürümünün eşit olduğunu doğrular.
- Önceki doğrulama maddeleri:
  - Çözüldü (22 Aralık 2026): tema değişkeni yöntemi `vars()` ve RGB kanalıdır (TS-8; K-55 madde 4; [`vars()` belgesi](https://www.nativewind.dev/docs/api/vars)). Çalışması A22.4'ün ilk testiyle kanıtlanır.
  - Çözüldü (22 Aralık 2026): Reusables'ın beklediği değişken adları `apps/showcase/global.css` (commit `385834c2196f8a303cbc9057d1ac768f3bde0a3b`) dosyasından okundu; kitaplığın HSL üçlüleri kullanılmaz, eşleme A22.4'tedir.
  - Çözüldü (22 Aralık 2026): simge takımı `lucide-react-native` (TS-3; K-55 madde 1).
  - Çözüldü (22 Aralık 2026): IBM Plex Sans'ın Türkçe kapsamı A21'in statik dosyalarında tam ([Kaynaklar §3.1](../../04-icerik/01-kaynaklar.md)). Apple'ın Dynamic Type tablosu: ön araştırmada HIG "Large (default)" değerleri Tasarım sistemi §3.2 ile aynı çıktı.
- TS-1 (IBM Plex Sans ya da Inter) ve TS-4 (öneri jetonların onayı) İ-22 ile sunulur. Aşama bunu beklemez; karar değişirse jeton sürümü artar.
- **Bitti sayılır:** Tailwind testi yeşil.

### A22.2 · `packages/ui-tokens`
- Klasör düzeni Tasarım sistemi §10'daki gibidir; paket A02 iskeletinin üstüne kurulur. `build.ts` Node API'si kullandığından `tsconfig` kapsamı ve `types` ayarı buna göre güncellenir. `build.ts` çıktıya girmez.
- `tokens.json` değerleri dokümandan aynen taşır:
  - §2.1 temel jetonlar; §2.2 ek rol jetonları (`isaret-ustu` dahil); §2.3 beş vurgu rengi; §2.4 bölüm vurgusu; `sus` `yalnizSus` listesindedir.
  - §3.2 yazı rolleri ve kademe dizileri; §4 boşluk ve köşe; §5 hareket.
  - `kontrast` listesi (metin 4,5; `cizgi-guclu` 3,0; metin ↔ `vurgu.*.zemin` 4,5) ve `yasak` alanı (A22.3).
- Mantıksal yazı aileleri ortaktır. Mobil `lib/fonts.ts` ile PostScript adına, web `font-family` değişkenine bağlar. `@font-face` uygulamanındır.
- Ön ayar ve `tailwind.css` yalnız arayüz rollerinin (ve Tailwind boyut adlarının) boyut ve satır yüksekliğini taşır; okuma rolleri kademeye bağlıdır ve `./tokens`'tan hesaplanır.
- **Dışa aktarma haritası.** Tüketiciler `/dist/…` yolunu değil bu adları kullanır:

| Yol | Dosya | Tüketen |
|---|---|---|
| `.` | `dist/index.js`, `.d.ts` | mevcut giriş |
| `./tokens` | `dist/tokens.js`, `.d.ts` (`tokens.ts`'ten derlenir) | mobil, editör, web |
| `./nativewind-preset` | `dist/nativewind-preset.cjs`, `.d.cts` | `tailwind.config.js` |
| `./tailwind.css` | `dist/tailwind.css` | editör, web |

- Node `import` ve `require`, `tsc`, Jest ve Metro ile çözüldüğü sınanır.
- **`build` sırası:** `dist` temizlenir → şema → kontrast → `tokens.ts` → ön ayar → `tailwind.css` → `kontrast.md` → `tsc`.
- **Şema:** draft 2020-12, `Ajv2020`. Sekiz ayrı kırılma testi: zorunlu jeton eksik, bilinmeyen jeton, geçersiz renk, negatif yazı boyutu, geçersiz hareket süresi, desteklenmeyen tema, tanımsız yazı ailesi, geçersiz kontrast eşiği.
- Paket `react-native`, `expo-*` ve DOM API'si kullanmaz ve çalışma zamanı bağımlılığı taşımaz (Teknoloji yığını).
- **Paketin derlenme zamanı:**

| Yol | Güvence |
|---|---|
| Temiz kurulum, CI kurulumu, EAS | `apps/mobile` › `postinstall` `ui-tokens`'ı derler. EAS'ta yapılandırma okuma ve prebuild'den önce koşar; `eas-build-post-install` kullanılmaz |
| `dev:mobile`, `pnpm --filter @mutalaa/mobile start` | `start` betiği önce derler |
| `export:*`, `verify` | Betik önce derler |
| `turbo run …`, CI | Var olan `dependsOn: ["^build"]` |

- Bedeli: jetonlar bozuksa `pnpm install` da durur; hata iletisi nedeni açıkça yazar.
- **Bitti sayılır:** `pnpm --filter @mutalaa/ui-tokens build` dışa aktarma haritasındaki dosyaları ve `dist/kontrast.md`'yi üretir; şema testleri yeşil.

### A22.3 · Kontrast
- `test/contrast.test.ts` `culori`'nin `wcagContrast` işleviyle hesaplar; joker (`vurgu.*.zemin`) bütün vurgulara açılır. Eşik ham değerle uygulanır; bir ondalık yalnız gösterim içindir.
- Yarı saydam renk, üç temada ayrı ayrı gerçek zeminiyle birleştirilir, sonra oranı hesaplanır.
- Oranlar Test stratejisi §11 ve Tasarım sistemi §2 ile bir ondalık hassasiyetle aynıdır.
- **Yasak çiftler** (K-55 madde 7): plan hesabında 8 metin rengi × 10 zemin × 3 tema = 240 birleşimin 28'i 4,5'in altındadır (ör. `altin-metin` beş vurgu zemininde Kâğıt ve Âhar'da). Liste `tokens.json` `yasak` alanındadır. Derleme bütün matrisi hesaplar: listede olmayan eşik altı çift ya da artık eşiği geçen yasak satırı hata verir.
- **Kullanım denetimi:** mobil test aynı sınıf dizgisinde yasak zemin ve metin birlikteliğini yakalar; Reusables adlarını da çözer (`accent` = `secim`). Zemin üst öğede, metin alt öğedeyse dizgi taraması göremez; bunu bileşen durum listesi karşılar.
- **Bileşen durumları** raporda ve testtedir: `button.normal`, `button.pressed`, `button.disabled`, `button.link.pressed`, `button.icon.pressed`, `button.icon.disabled`, `dialog.title`, `dialog.description`, `dialog.close`, `progress.filled`, `progress.track`, `switch.enabled`, `switch.disabled`, `select.text`, `focus.ring`, `badge.unverified`. Devre dışı durum raporlanır, eşik uygulanmaz.
- `yalnizSus` jetonu hiçbir metin rolünde kullanılamaz. Odak halkası her yerde tam opaktır; `ring-*/50` testle yasaktır.
- **Bitti sayılır:** `pnpm --filter @mutalaa/ui-tokens test` yeşil; bozuk bellek içi jeton kümesiyle `build`'in hata verdiği sınanmış.

### A22.4 · Mobil bağlama
- `apps/mobile` pakete `workspace:*` ile bağlanır; `tailwind.config.js` `nativewind/preset` ile `@mutalaa/ui-tokens/nativewind-preset`'i birlikte kullanır.
- **Tema:** `src/lib/theme/provider.tsx` `vars()` taşıyan bir `View` çizer. Bu `View` `PortalHost`'u da sarar; yoksa Dialog, Select ve Popover renk alamaz. Değişkenler `*` altında tanımlanmaz. Gezinme temaları jetondan gelir. Ham renk isteyen yerler için `useThemeTokens()` eklenir. Mobilde `dark:` kullanılmaz.
- **Renk eşlemesi** (Reusables adı → jeton; kitaplığın kendi renkleri kullanılmaz):

| Reusables | Jeton |
|---|---|
| `background` | `yuzey` |
| `foreground`, `card-foreground`, `popover-foreground`, `secondary-foreground`, `accent-foreground` | `metin` |
| `card`, `popover` | `yuzey-ust` |
| `primary`, `ring` | `baglanti` |
| `primary-foreground` | `baglanti-ustu` |
| `destructive` | `isaret` |
| `destructive-foreground` | `isaret-ustu` |
| `secondary`, `muted` | `yuzey-cukur` |
| `muted-foreground` | `metin-ikincil` |
| `accent` | `secim` |
| `border` | `cizgi` |
| `input` | `cizgi-guclu` |
| Dialog örtüsü | `perde` |

- `chart-*` tanımlanmaz; kullanılırsa test düşer.
- **Köşe:** `sm` 4, `md` 8, `lg` 12, `xl` 16 ayrı ayrı. Boyutlar px'tir (NativeWind `rem` 14).
- **Yazı:** ölçek React Native'indir; kod boyutu `fontScale` ile çarpmaz (K-55 madde 5). Okuma rollerinde `maxFontSizeMultiplier` yoktur; arayüzde 2,0 (öneri), sekme etiketinde 1,3. Android satır yüksekliğini bu sınıra uydurmaz; sınırlı metnin satır yüksekliği `sınır / fontScale` oranıyla düşürülür, yazı boyutuna dokunulmaz. Arapça ve Türkçe ölçek ayrıdır.
- **Hareket:** `useReduceMotion()` = sistem VEYA bağlamdaki tercih. Sistem değeri `reduceMotionChanged` ile canlı izlenir (Reanimated'ın `useReducedMotion`'ı açılıştan sonra güncellenmez). Açıkken süreler `anlik` olur. A22'de tercihi yalnız vitrin verir; A32 kalıcı ayarı aynı bağlama bağlar ("Kapalı"nın anlamı: [BÇ-100](../07-belge-celiskileri.md#1-karar-bekleyenler)).
- **Skeleton:** `useSharedValue`, `withRepeat`, çıkışta açık `cancelAnimation`; Hareketi Azalt açıkken başlamaz; ekran okuyucudan gizlidir. `animate-*` kullanılmaz (K-55 madde 6).
- **Uyarlama:** etkileşim alanı en az 48×48; Dialog kapatma `t('genel.kapat')`; `IconButton` etiketi tip düzeyinde zorunlu. İngilizce sabit metin, `dark:` ve `animate-*` taraması bütün `src` için kalıcı testtir.
- **Simge:** `lucide-react-native`, `strokeWidth` 1,5 (Tasarım sistemi §8); sekme simgeleri yazılı etiketle görünür. Seçili sekme ayrıca simgenin üstündeki çubukla belli olur: iki sekme rengi neredeyse aynı parlaklıktadır (Tasarım sistemi §9, renk tek başına anlam taşımaz).
- **Ekran okuyucu:** Dialog, liste ya da açıklama açıkken gezgin Android'de TalkBack'ten gizlenir (`lib/ui/modal-layer`); liste tetiği seçili değeri `accessibilityValue` ile verir; "Geri al" çubuğu duyurulur.
- Onaltılık renk ESLint kuralı A21.6'da kuruldu; A22 onu korur.
- **A21'den kalanlar:** iki modal (`not/[id]`, `hatim/yeni`) için kapatma düğmesi, sekme simgeleri, iOS sekme konumu duyurusu.
- **Bitti sayılır:** tema testi üç temada değişkenlerin jeton değerlerini aldığını gösterir; etkileşim testleri (Kabul ölçütleri) yeşil; `apps/mobile/src` içinde onaltılık renk yok.

### A22.5 · Tasarım vitrini
- Rota `src/app/(tabs)/ayarlar/gelistirici/vitrin.tsx`; içerik `src/features/vitrin/`: `index.ts`, `empty.ts` (`satisfies typeof import('./index')`), `marker.ts`. `metro.config.js`'teki boş modül kuralı iki klasöre (`dev-tools`, `vitrin`) genellenir. Rota `tasarimVitrini` bayrağıyla yönlenir; `public`'te Ayarlar'a gider.
- **Paket testi:** işaret dizgesi, `VitrinScreen`, bir vitrin örnek metni ve `culori`'ye özgü bir dizge `dev` ve `internal` paketinde bulunur, `public`'te bulunmaz.
- Denetimler: tema, yazı boyutu, Hareketi Azalt, sayfa çevirme yönü, dokunma alanlarını gösteren katman.
- **Parametreler:** `tema=kagit|ahar|gece`, `boyut=varsayilan|8|200`, `bolum=…`, `hareket=azalt`, `denetim=gizli` (görüntü betiği denetimleri gizler), `hedefler=acik` (dokunma alanı katmanı; betikte `--hedefler acik`, dosya adına `hedef-` eklenir). `8` okuma kademesidir. `200` sistem ölçeği 2,0'ın benzetimidir (yalnız bu kipte `allowFontScaling` kapalı, çarpan bir kez).
- Bölümler (Tasarım sistemi §11):
  - Renkler: değer ve çalışma anında `culori` ile hesaplanan kontrast; eşik altı çift `isaret` çerçevesiyle.
  - Tipografi: bütün roller. Türkçe örnek açıkça sentetiktir ("Deneme paragrafı 1 · âlem, îman, ûlâ, İı, ğş"). Arapça alan A24'e kadar "Örnek metin `core` bağlanınca görünür" der; metin yazılmaz ve bu Türkçe not arayüz rolüyle çizilir (Amiri Quran'da ö, ğ, ı yoktur). Meal örneği de A24'te `core`'dan gelir.
  - Okuyucu parçaları: yer tutucu liste; A24, A25 ve A27 kendi bileşenlerini ekler.
  - Genel bileşenler: sekiz Reusables bileşeni; `EmptyState`, `Skeleton`, `Snackbar` ("Geri al" ekrandan çıkılana kadar durur, zamanlayıcıyla kaybolmaz: Tasarım sistemi §9, Depolama yöneticisi).
  - Motifler ve rozetler: `TezhipFrame`, `SectionDivider`, `UnverifiedBadge` ("doğrulanmamış"). İki motifin rengi `useThemeTokens()`'tan açıkça verilir; `currentColor` kullanılmaz (`Defs` içinde Android çökme kaydı açık).
- **Bitti sayılır:** vitrinin render testi (üç tema, her bölüm), `public` yönlendirme testi ve paket testi yeşil.

### A22.6 · Görsel kabul hazırlığı
- **Hazır işareti:** bölüm çizilip gömülü yazı tipleri yüklü görününce `vitrin-hazir-<tema>-<boyut>` test kimliği eklenir; öğe erişilebilirlik ağacında kalır.
- **`apps/mobile/scripts/vitrin-screenshots.mjs`** (kullanıcı çalıştırır): işareti `uiautomator dump` içinde süre sınırıyla arar. Süre dolarsa görüntü kaydetmez ve hata koduyla çıkar. Vitrini `hareket=azalt` ve `denetim=gizli` ile açar, çünkü süren animasyon `uiautomator`'ı bekletebilir ve denetimler görüntünün çoğunu kaplar. Ekrana sığmayan bölümü bitiş işaretine (`vitrin-son-<tema>-<boyut>`) kadar kaydırır ve her ekranı ayrı dosyaya yazar (`<tema>-<boyut>-2.png`, …). Ekran kaymıyorsa, 40 ekranda sona varılmıyorsa ya da `am start` çıktısında `Error` varsa hata koduyla çıkar. Her açılışa tekil `tur=` parametresi eklenir, ekran baştan kurulur. Aynı adlı görünümün önceki koşudan kalan dosyaları silinir. İletişim kutusu, liste ve açıklama penceresi açmaz; onlar elle bakılır. `--bolum` ile başka bölüm istenirse dosya adı bölümle başlar, dokuz görüntü ezilmez. Çözümleme, zaman aşımı ve kaydırma sahte `adb` çıktısıyla sınanır.
- **İ-31 listesi** ([İnsan adımları](../06-insan-adimlari.md)):
  1. Hazır işareti gerçek cihazın erişilebilirlik ağacında görünür (ilk çalıştırma kanıtlar).
  2. Dokuz görünüm (tipografi; Kâğıt, Âhar, Gece × varsayılan, kademe 8, %200 → `.tmp/vitrin/<tema>-<boyut>.png`, uzun olanlar ek dosyalarla): kesilen metin yok, Türkçe harfler doğru. Renkler ve motifler `--bolum` ile aynı betikten, bileşenler `--bolum bilesenler --hedefler acik` ile: eşik altı çerçeve yok, 48'in altında hedef yok, seçili sekme çubukla belli. Cihazda elle: iletişim kutusu, liste ve açıklama penceresi açılır; Kâğıt ile Âhar'da hafif gölge; %200 sistem ölçeğinde ekrandan taşmaz, parmakla kaydırılır ve açıklama penceresi kapatma düğmesiyle kapanır.
  3. Android'de %200 sistem yazı ölçeği.
  4. Literata ile uzun Türkçe paragraf.
  5. TalkBack ile Switch, Tabs, Toggle Group durumu, listedeki seçili değer, "Geri al" duyurusu, Dialog odağı ve açık pencere varken arkadaki ekrana geçilememesi.
  6. Dialog modal ekranda üstte kalır.
  7. Popover ekran sınırları içinde kalır.
  8. Select sekme çubuğuyla çakışmaz.
  9. iOS ölçek testi: iOS derlemesi olunca yapılır; A24'ü bekletmez (`eas.json` bugün yalnız Android görüntüsü tanımlar).
- Harekeli Arapça, karışık paragraf ve hareke kesilmesi gerçek metin ister; A24 kabulüne yazıldı.
- `arayuz-denetcisi` vitrin kaynağını Tasarım sistemi §9 kontrol listesiyle kod düzeyinde inceler: renkler `ui-tokens`'tan, simgeli düğmelerde erişilebilirlik adı, hedef boyutu (K-54), `maxFontSizeMultiplier`, `textTransform` yok, renk tek başına anlam taşımaz.
- A22'nin eklediği paketler yalnız JavaScript'tir. 23 Aralık 2026'da Expo SDK 58 yamaları da alındı (yerel modüller dahil); İ-31 o günkü derlemeyle yapılır. Gerekirse `eas build` ücretli iştir: tahmini maliyet söylenip kullanıcıya sorulur (CLAUDE.md, kural 11).
- Referans görüntülerin yeri öneridir (`apps/mobile/test/vitrin-referans/`); her jeton ya da bileşen değişikliğinde yeniden alınır.
- **Bitti sayılır:** betiğin testleri yeşil; `arayuz-denetcisi` incelemesinde engelleyici bulgu yok. A22 kod ve otomatik testlerle `tamam` olur; İ-31 `bekliyor` kalır ve yalnız A24'ü bekletir (K-55 madde 8).

## Kabul ölçütleri
- [ ] Kilit dosyasındaki sürümler `## Tedarik` tablosuyla aynı; `expo install --check` temiz; Reusables bileşenleri `src/lib/ui/reusables` altında, `kaynak.json` kayıtlarıyla; `@/components/ui` ve `@/registry` içe aktarması yok.
- [ ] `ui-tokens` build dışa aktarma haritasındaki dosyaları ve `kontrast.md`'yi üretir; iki ardışık derlemenin SHA-256 değerleri aynı.
- [ ] `pnpm --filter @mutalaa/ui-tokens test` yeşil: kontrast matrisi ve `yasak` listesi, sekiz şema kırılma testi, Tailwind çıktısı ve sürüm eşitliği.
- [ ] `kontrast.md` üç temanın bütün çiftlerini oranlarıyla listeler.
- [ ] Temiz derleme (`dist` silinmiş, Turbo önbelleği kapalı, Metro `--clear`) ile `verify` geçer; `.tmp/` altındaki ayrı kopyada `pnpm install --frozen-lockfile` sonrası `start` ve `export` yolu paketi bulur.
- [ ] `apps/mobile` `lint`, `typecheck` ve `test` yeşil; `src` içinde onaltılık renk, `dark:`, `animate-*` ve `ring-*/50` yok; yasak çift testi yeşil.
- [ ] Etkileşim testleri: Dialog (aç, kapat, Türkçe etiket), Select (aç, seç, kapan), Popover (aç, kapan), Switch, Tabs ve Toggle Group durum bildirimi, Button devre dışı ve basılı; 48 dp alan stil ve `hitSlop` toplamıyla; Progress Hareketi Azalt'ta animasyonsuz ve değeri doğru; Skeleton 30 kez kurulup kaldırılınca her animasyon iptal, her kurulumda tek animasyon.
- [ ] Vitrin kodu `dev` ve `internal` paketinde var, `public`'te yok; `public` bayrağında rota Ayarlar'a yönlenir (test).
- [ ] `vitrin-screenshots.mjs` çözümleme ve zaman aşımı testleri yeşil.
- [ ] Kontrast testi CI'daki `turbo run test` içinde koşar (`ci-ts.yml`; Test stratejisi §12).
- [ ] `inceleyici` ve `arayuz-denetcisi` raporlarında engelleyici bulgu yok; ilerleme notunda İ-31 `bekliyor` ve EAS derlemesinin sonucu yazılı.

## Doğrulama
```bash
pnpm --filter @mutalaa/ui-tokens build
pnpm --filter @mutalaa/ui-tokens test
pnpm --filter @mutalaa/ui-tokens typecheck
pnpm --filter @mutalaa/mobile exec expo install --check
pnpm --filter @mutalaa/mobile lint && pnpm --filter @mutalaa/mobile typecheck && pnpm --filter @mutalaa/mobile test
pnpm --filter @mutalaa/mobile verify
```
Üç Metro dışa aktarımı belleği zorlamamak için sırayla koşar. EAS'ta gerçek derleme ücretlidir ve onay ister; sıra yerelde temiz kurulumla, EAS'ta `ce5af4aa` geliştirme derlemesiyle (23 Aralık 2026, onaylı) kanıtlandı.

Aşağıdakiler emülatör ve ekran görüntüsü işidir; kullanıcıya bırakılır (CLAUDE.md, Çalışma düzeni 3; İ-31):
```bash
node apps/mobile/scripts/vitrin-screenshots.mjs
adb shell "am start -W -a android.intent.action.VIEW -d 'mutalaa-dev://ayarlar/gelistirici/vitrin?tema=gece&boyut=8&hareket=azalt'"
```
`adb shell` içinde `&` tırnak içinde kalmalıdır.

## Dikkat
- Değerler dokümandan aynen alınır; yeni değer "öneri" diye işaretlenir. Jeton değişikliği paket sürümünü artırır ve vitrin görüntüleri yeniden alınır (kullanıcı).
- `sus` açık temalarda metin olarak kullanılmaz (2,96:1 ve 3,33:1). Altın yalnız süs çizgisidir.
- Renk tek başına anlam taşımaz: vurgu zemin, alt çizgi ve simgeyle; güven etiketi yazıyla.
- İçerik etiği: Kur'an ve meal örneği elle yazılmaz, yalnız `core` paketinden okunur. Risale katmanları açıkça sentetik metinle gösterilir ("Deneme paragrafı 1 …").
- Türkçe metinde `textTransform: 'uppercase'` kullanılmaz (öneri); büyük harf `trUpper` ile.
- Klişe motif yok: cami silueti, hilal, ay-yıldız, yeşil-altın gradyan, süs amaçlı sahte Arapça (Tasarım sistemi §7, §8).
- Reusables güncellemesi elle taşınır; `kaynak.json` farkı görünür kılar.
- `vars()` ve satır yüksekliği telafisi kaynak okumasına dayanır; her biri kendi adımının ilk testidir. Tutmazsa durum bildirilir.
- Jest'te NativeWind sınıfları `apps/mobile/test/css.ts` ile derlenir (`nativewind/test` bu kurulumda çalışmadı). Simgeler `lib/ui/icons.ts`'te tek tek yoldan içe aktarılır; Jest yolu `jest.config.js` `moduleNameMapper` ile bağlar.
- NativeWind'de `rem` 14 px'tir; `rem` tabanlı sınıflar küçük çıkar. 48 dp hedefler açık px değeriyle yazılır.
- Git Bash'te `adb` yol dönüşümü ve tırnak sorunlarında `windows-sorun`.
- Commit kapsamları `ui-tokens` ve `mobile`.

## İnsan adımları
- İ-22 · Öneri işaretli değerlerin onayı: TS-4 (ek rol jetonları, vurgu renkleri, `bolum-risale`) ve TS-1 (arayüz yazı tipi). Aşamayı durdurmaz. Ayrıntı: [İnsan adımları](../06-insan-adimlari.md).
- İ-31 · A22 görsel kabulü (A22.6 listesi). A22'yi ve A23'ü bekletmez; A24'ün önkoşuludur (K-55 madde 8). CLAUDE.md, Çalışma düzeni 3'teki cihaz kabulü istisnasıyla aynı biçimdedir.

## Çıktılar
- `packages/ui-tokens/`: `package.json` (dışa aktarma haritası), `src/tokens.json`, `src/schema.json`, `src/build.ts`, `test/`; üretilen `dist/`
- `apps/mobile/`: tema sağlayıcısı (`vars()`), `useThemeTokens`, `useReduceMotion`, ön ayar bağlantısı, `components.json`, `src/lib/ui/reusables/` ve `kaynak.json`, `IconButton`, `Skeleton`, simgeler, `scripts/vitrin-screenshots.mjs`, `postinstall`
- `apps/mobile/src/app/(tabs)/ayarlar/gelistirici/vitrin.tsx`, `apps/mobile/src/features/vitrin/`
- `.tmp/vitrin/` (git dışı; görüntüleri kullanıcı alır)

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A22-tasarim-vitrini.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · Önceki: [A21](./A21-mobil-iskelet.md) · Sonraki: [A23](./A23-cihaz-veri-katmani.md)
