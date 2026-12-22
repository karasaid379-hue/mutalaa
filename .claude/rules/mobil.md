---
paths:
  - "apps/mobile/**"
---

# Mobil uygulama kuralları (`apps/mobile`)

Kaynak: [Mobil mimari](../../docs/06-mobil/01-mobil-mimari.md), [Okuma deneyimi](../../docs/01-urun/02-okuma-deneyimi.md), [Tasarım sistemi](../../docs/01-urun/04-tasarim-sistemi.md).

- **Katmanlar.** `src/app/` yalnız rota ve ekran bağlar, iş mantığı tutmaz. Özellikler (`src/features/*`) birbirini yalnız `index.ts` üzerinden kullanır. Yön `app → features → (db, packs, lib) → packages/*`; ters yönü, tek sahip kurallarını (MMKV yalnız `lib/kv.ts`, Sentry yalnız `lib/telemetry`, ortam yalnız `lib/env.ts`), renk ve sabit metin yasağını ESLint engeller.
- **Kitaplıklar.** Expo'ya bağlı paketler `pnpm --filter @mutalaa/mobile exec expo install` ile kurulur (`npx` `EBADDEVENGINES` verir). NativeWind v4, React Native Reusables, Reanimated 4, Zustand, TanStack Query, MMKV (K-29); alt sayfa kitaplığı A24.0'da seçilir. expo-av, react-native-track-player ve WatermelonDB kullanılmaz (K-28, K-30).
- **Veri.** İçerik paketleri ATTACH ile bağlanır; aynı anda en çok 8 şema. `user.db` tablolarında `id` (UUIDv7), `hlc`, `updated_at`, `deleted_at`, `base_version`, `device_id` sütunları bulunur (K-15). Arama metni ekranda gösterilmez; okuyucu yalnız kanonik metni gösterir.
- **Derleme türleri.** `APP_FLAVOR` = `dev` | `internal` | `public`. Paket görünürlüğü yalnız `src/packs/visibility.ts` içindeki `isPackVisible` ile belirlenir. Görünürlük editoryal kaliteye bağlıdır ([K-42](../../docs/00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 5): onaysız birim ve onaysız yapay zekâ taslağı `public`'te yoktur, iç derlemelerde "doğrulanmamış" rozetiyle görünür; `test-` önekli kaynak `public`'te yoktur. İmzasız ya da imzası tutmayan manifest okunmaz. EAS Update gömülü `core` paketini değiştirmez.
- **Arayüz.** Renk, boşluk ve yazı boyutu yalnız `packages/ui-tokens` jetonlarından gelir; sabit renk kodu yazılmaz. Türkçe metinler i18n dosyasındadır. Arapça metin sağdan sola ve `accessibilityLanguage="ar"` ile yazılır (yalnız iOS'ta etkili; Android karşılığı Doğrulanacak); Arapça ve Türkçe yazı boyutu ayrı ayarlanır. NativeWind'de `rem` 14 px'tir; dokunma hedefi açık px ile yazılır (`min-h-[48px]`).
- **Erişilebilirlik.** Her dokunulabilir öğe en az 48×48 dp (iOS'ta 44 pt yeter, uygulamada 48 kullanılır; [K-54](../../docs/00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21)), Türkçe erişilebilirlik etiketi taşır; her kaydırma jestinin görünür düğme karşılığı vardır; Hareketi Azalt açıkken kayan geçiş yerine solma kullanılır; renk tek başına anlam taşımaz.
- **Test kimlikleri** çapa gramerini kullanır: `ayet-q:2:255`, `kelime-q:2:255:3` ([Test stratejisi](../../docs/07-yayin/03-test-stratejisi.md) §9).
- **Gizlilik.** Sentry `dev` derlemede kapalıdır; olaylara kullanıcı tanımlayıcısı, not metni ya da arama sorgusu girmez.
- **Derleme.** Geliştirme derlemesi varsayılan olarak EAS bulutunda üretilir (`eas build` kullanıcı onayı ister). Derleme `--non-interactive --no-wait` ile başlatılır ve beklenmez; durum kayıtlı kimlikle `eas build:view <id> --json` ile izlenir, APK `.tmp/` altına indirilir ([A21](../../docs/10-claude-code/asamalar/A21-mobil-iskelet.md) A21.7). Durum sorgusu yeni derleme başlatmaz. Emülatör ve cihaz denemelerini kullanıcı yapar (CLAUDE.md, "Çalışma düzeni" 3); ekranlar kod düzeyinde `arayuz-denetcisi` ile denetlenir.
