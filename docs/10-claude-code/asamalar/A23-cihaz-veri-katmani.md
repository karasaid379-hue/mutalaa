# A23 · Cihaz veri katmanı

> **Sürüm:** 1.5 · **Tarih:** 25 Aralık 2026 · **Durum:** Taslak · **Bağlı kararlar:** [K-56](../../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) · [K-45](../../00-ozet/02-karar-defteri.md#k-45--manifest-imzası-ve-kanonik-json) · [K-46](../../00-ozet/02-karar-defteri.md#k-46--yayın-kaydı-içerik-özetleri-ve-fikstürler) · [K-55](../../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22) · [K-41](../../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-15](../../00-ozet/02-karar-defteri.md#k-15--hesap-ve-senkron-v1xte) · [K-16](../../00-ozet/02-karar-defteri.md#k-16--senkron-çakışma-çözümü) · [K-21](../../00-ozet/02-karar-defteri.md#k-21--i̇çerik-dağıtımı) · [K-26](../../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21)
> **Faz:** 2 · Mobil v1 (iç test) · **Önkoşul:** [A13](./A13-yayinlayici-ve-kalite-kapisi.md) · [A21](./A21-mobil-iskelet.md) · **İnsan adımı:** [İ-32](../06-insan-adimlari.md) (cihaz kabulü; A23'ü bekletmez, A24'ü bekletir)
> **Ajanlar:** `mobil-gelistirici` · `test-yazari` · `arastirmaci` · `inceleyici` · **Beceriler:** `paket-yayini` · `windows-sorun` · **Tahmini oturum:** 3–4
> **Başlat:** `/asama A23`

## Amaç
Cihazdaki üç veri katmanı kurulur: gömülü `core` ve ATTACH edilen metin paketlerinden oluşan, yazması kapalı içerik bağlantısı, senkrona hazır `user.db` ve cihaza özgü `device.db`. Aşama tedarikle başlar: kitaplıkların sürümleri doğrulanır ve sabitlenir (A23.0). Manifest istemcisi imzayı ve güncelliği doğrular; `isPackVisible` paket görünürlüğünü ve derleme türünü denetler (`test-` önekli kaynak kuralı dahil). `scripts/fetch-core.mjs` gömülü `core`'u imzalı manifestten alır ve özetini doğrular. Okuyucu, Defterim, Depolama ve ses bu katmanın üstüne kurulur. Kararların tamamı [K-56](../../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) içindedir.

## Okunacak belgeler
- [Mobil mimari](../../06-mobil/01-mobil-mimari.md): §6 Veri erişimi, §10 (`isPackVisible`, manifest imzası), §11 Hata ve çevrimdışı davranış
- [İçerik paketleri](../../03-veri/03-icerik-paketleri.md): §2 ATTACH bütçesi, §3.1, §5 `manifest.json`, §6 Sürümleme, §7, §8 Cihazda yaşam döngüsü
- [Kullanıcı verisi ve senkron](../../03-veri/04-kullanici-verisi-ve-senkron.md): §1–§3
- [Depolama yöneticisi](../../06-mobil/03-depolama-yoneticisi.md): §2 `device.db`, §3 dosya düzeni, §5 bütünlük
- [Proje yapısı](../../02-mimari/03-proje-yapisi.md): §1 (`apps/mobile`), §7 son paragraf (`fetch-core.mjs`)
- [Yerel geliştirme](../../02-mimari/04-yerel-gelistirme.md): §3, §6 adım 6–7, §10.3
- [Test stratejisi](../../07-yayin/03-test-stratejisi.md): §6 · [Yayın süreci](../../07-yayin/01-yayin-sureci.md): §3 Derleme türleri ve görünürlük, §4.2 Manifest imzası, §4.3 Uygulamadaki ikinci kontrol

## Kapsam
**Yapılır**
- `packages/content-schema`: `user.db` Drizzle şeması ve ortak senkron sütunları. `packages/reader-core` iskeleti: SQL yürütücü arayüzü ve HLC. Ortak vektörler: `shared/test-vectors/hlc/`, `shared/test-vectors/manifest/`.
- `apps/mobile/src/db`: yollar, `user.db`, `device.db`, göçler, yazma yardımcısı, `ContentDb` (`core` `main`, ona ek en çok 8 paket), mushaf ve ses paketleri için ayrı bağlantılar, `DbGate`, açılış sırası, gömülü `core` içe aktarımı, `validatePack`.
- `apps/mobile/src/packs`: manifest istemcisi, manifest doğrulama modülü, üretilmiş biçim doğrulayıcısı, açık anahtarlar, geri oynatma denetimi, `isPackVisible`, `pack_source` denetimi.
- `src/lib/errors.ts` (`AppErrorCode`, `AppError`), `src/lib/network.ts`; `scripts/fetch-core.mjs`, yer tutucu `core` ve `eas-build-post-install`; göç fikstürü testleri.
- Geliştirici › Veri katmanı ekranı ve "Cihaz sınaması" eylemi; İ-32 kontrol listesi.
- Kitaplıkların kurulumu ve sürümlerinin sabitlenmesi (A23.0): `drizzle-orm`, `drizzle-kit`, `babel-plugin-inline-import`, `ajv`, `@noble/ed25519`, `@noble/hashes`, `canonicalize`, `uuid`. `expo-network` ve `expo-crypto` A21'de kuruldu.

**Yapılmaz**
- İndirme kuyruğu, uzlaştırmanın kuyruk ve sesle ilgili maddeleri, Depolama ekranı ve manifest güncelleme akışı: [A29](./A29-kutuphane-ve-depolama.md).
- Okuyucu sorguları ve sayfa modeli (A24); arama sorguları (A28); Defterim ekranları ve yedek (A30); senkron ve giden kutusu yazımı (A36).
- Yayınlayıcının imza ve paket kodu (A13'te). Değişiklik gerekirse `sunucu-gelistirici` ile ayrı iş açılır.

## Tedarik
Bu aşama dışarıdan metin ya da veri almaz; kitaplık ve araç alır. Tablo 23 Aralık 2026 durumudur: Expo paketleri `pnpm-lock.yaml` içindeki kurulu sürümlerdir. Paket kaynağına dayanan eski ölçümlerin tarihi hücrede yazılıdır (2 Kasım 2026). A23.0 ölçümleri yineler ve sayıları buraya yazar. Yeni yerel modül yoktur: eklenen kitaplıklar yalnız JavaScript'tir; gereken yerel modüller `ce5af4aa` geliştirme derlemesindedir.

| Gerekli yapı | Seçilen kaynak (ad, adres, sürüm) | Alma yolu | Kanıt | Yedek aday |
|---|---|---|---|---|
| Cihazda SQLite (ATTACH, FTS5, değişiklik dinleyici) | `expo-sqlite` 58.0.20 (`expo` 58.1.5; [belge](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/)) | Kurulu (A21) | Paket kaynağı, 58.0.15 arşivi (2 Kasım 2026): SQLite 3.53.3; `enableFTS` varsayılan açık; `SQLITE_MAX_ATTACHED` bayrağı yok, derleme varsayılanı 10; yerel kodda `SQLITE_OPEN_URI` ve `SQLITE_USE_URI` yok, yani `mode=ro` kullanılamaz. Yazma `PRAGMA query_only` ile kapatılır; bu gerçek salt okunurluk değildir ([SQLite](https://www.sqlite.org/pragma.html#pragma_query_only); K-56 madde 2). Cihaz ölçümü İ-32'dedir | Yok |
| Cihaz veritabanları için ORM ve göç üretimi | `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11, `babel-plugin-inline-import` 3.0.0 ([Drizzle Expo belgesi](https://orm.drizzle.team/docs/get-started/expo-new)) | `pnpm --filter … add` (A23.0) | Arşivde `drizzle-orm/expo-sqlite` altında `driver`, `migrator`, `query` ve `session` var (2 Kasım 2026). Drizzle belgesi 1.0 RC'yi anlatır; ön sürüm alınmaz | Ham SQL göçleri ve `PRAGMA user_version` |
| Manifest biçim doğrulaması | `ajv` 8.20.0 (Ajv2020): `manifest.schema.json` dosyasından önceden üretilen ve depoda duran bağımsız doğrulayıcı (K-56 madde 5) | `pnpm --filter @mutalaa/mobile add` (A23.0) | Plan ölçümü (23 Aralık 2026): üretilen kod 23.030 bayt; `new Function` yok; çalışma zamanı bağımlılığı yalnız `ajv/dist/runtime/equal` ve `ucs2length`; A13 fikstürü geçti, `signature` içinde ek alan ve bozuk `sha256` reddedildi. `format: date-time` denetlenmez; `generated_at` ayrıca katı ayrıştırılır | Elle yazılmış denetleyici (aynı korpusla) |
| Sıkı JSON ayrıştırma (yinelenen anahtar reddi) | `JSON.parse` ve kendi küçük sözcük tarayıcımız (yinelenen anahtar, güvenli aralık dışı tamsayı, sonlu olmayan sayı) | Kurulum yok | Ölçüldü (23 Aralık 2026): aday `lossless-json` 4.3.4 altı RFC 8785 çiftini geçti ama değeri aynı olan yinelenen anahtarı kabul etti (`{"a":1,"a":1}`); RFC 8785 bunu da yasaklar. Kitaplık bu yüzden alınmadı | Tam JSON ayrıştırıcısı (kendimiz) |
| Manifest imzası (Ed25519) ve kanonik JSON (RFC 8785) | `@noble/ed25519` 3.3.0 ve `@noble/hashes` 2.5.1 ([paulmillr/noble-ed25519](https://github.com/paulmillr/noble-ed25519)), `canonicalize` 5.1.0 ([erdtman/canonicalize](https://github.com/erdtman/canonicalize)) | `pnpm --filter @mutalaa/mobile add` (A23.0); `fetch-core.mjs` aynı paketleri kullanır | Ölçüldü (Node 24.21.0, 23 Aralık 2026): A13 fikstürü WebCrypto olmadan doğrulandı; değiştirilmiş mesaj, değiştirilmiş imza ve 63 baytlık imza reddedildi; altı RFC çifti bayt bayt aynı. `ed.hashes.sha512` atanır | `@noble/curves`; betikte `node:crypto` |
| Ağ durumu | `expo-network` 58.0.6 ([belge](https://docs.expo.dev/versions/v58.0.0/sdk/network/)) (K-56 madde 9) | Kurulu (A21) | Belgede `addNetworkStateListener`, `getNetworkStateAsync`, `useNetworkState` ve `isInternetReachable` var (2 Kasım 2026) | `@react-native-community/netinfo` 12.0.1 (kurulu; içe aktarımı ESLint ile kapatılır, paketten çıkarılması yerel derleme alan sonraki aşamaya not edilir) |
| Dosya yolları, kopyalama ve SHA-256 özeti | `expo-file-system` 58.0.18 ([belge](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/)) | Kurulu (A21) | Belgede `Paths.document`, `downloadFileAsync` ve `digest(algorithm)` (küçük harf onaltılık çıktı) var; DY-9 aynı sonuca varır | Yok |
| Gömülü `core` varlığının cihaza kopyalanması | `expo-asset` 58.0.21 ([belge](https://docs.expo.dev/versions/v58.0.0/sdk/asset/)) | Kurulu (A21) | Belgede `Asset.fromModule`, `downloadAsync` ve `localUri` var. `SQLiteProvider` `assetSource` sürümlü yol ve özet denetimi vermediği için kullanılmaz (K-56) | Yok |
| Satır kimliği UUIDv7 ve güvenli rastgele kaynak (KV-4) | `uuid` 14.0.3 `v7({ random })` ve `expo-crypto` 58.0.9 `getRandomValues(new Uint8Array(16))` (K-56 madde 6) | `uuid` A23.0'da eklenir; `expo-crypto` kurulu (A21) | `expo-crypto` 58.0.9 kaynağına göre `getRandomBytes` geliştirme paketinde `Math.random`'a düşebilir; bu yüzden kullanılmaz (cihaz davranışı İ-32'de görülür). `getRandomValues` eşzamanlıdır ve işlemin içinde çağrılabilir. Aynı milisaniyedeki sıra kimlikten değil `hlc` değerinden okunur | `react-native-get-random-values` |
| Son geçerli manifest önbelleği ve sorgu durumu | `react-native-mmkv` 4.3.2 ve `@tanstack/react-query` 5.108.9 (`onlineManager`) | Kurulu (A21) | `pnpm-lock.yaml` | `expo-sqlite/kv-store` |
| Node testlerinde SQLite sürücüsü | `node:sqlite` (Node 24.21.0'da yerleşik; SQLite 3.53.4; sürüm adayı düzeyinde) (K-56 madde 9) | Kurulum yok | Ölçüldü (2 Kasım 2026): FTS5 (`unicode61`, `trigram`) açık; `MAX_ATTACHED=10`; `query_only=ON` iken ATTACH çalışır, `INSERT` reddedilir; şema nitelemeli `MATCH` çalışır. Cihazdaki derlemeyle aynı değildir ve İ-32'nin yerine geçmez | `better-sqlite3` |
| Derleme ortamı ve `eas-build-post-install` kancası | EAS Build; [kanca belgesi](https://docs.expo.dev/build-reference/npm-hooks/); [yükleme kuralı](https://docs.expo.dev/build-reference/easignore/) | `eas build` (ücretli iş: tahmini maliyet söylenir, onay alınır); bu aşama yeni derleme istemez | Kanca `expo prebuild`'den sonra çalışır; `app.config.ts` kancanın yazdığı dosyayı göremez. `EAS_BUILD_PROFILE` değişkeni EAS kanca belgesinde vardır; profil ayrımı yine `eas.json` `env` içindeki `APP_FLAVOR` ile yapılır. `requireCommit: true` iken arşiv yalnız commit edilmiş içeriktir; `.easignore` git dışı dosyayı arşive ekleyemez ve kullanılmaz (K-56 madde 8) | Yerel derleme |

Kendimiz yapacağımız işler: `ContentDb` (ATTACH yönetimi, kiralama, LRU) ve `Mutex` (`src/lib/mutex.ts`), `DbGate` açılış sırası, `validatePack`, HLC (`tick`, `recv`) ve yazma yardımcısı, `user.db` ve `device.db` şemaları, manifest doğrulama modülü ve istemcisi, katı UTF-8 çözücü ve vekil taraması, geri oynatma denetimi, `isPackVisible`, `scripts/fetch-core.mjs`, yer tutucu `core`, `AppError`, göç fikstürleri. HLC biçimi (`{12 hane}-{4 hane}-{16 hane}`) sunucuyla ortak sözleşmedir; npm'deki hazır saatler uymaz (`@sozai/hlc` 0.1.0: `<ISO zaman>:<sayaç>:<düğüm>`; `liepoch` 1.0.3: 16 haneli onaltılık, düğüm kısmı yok; 2 Kasım 2026). `core` paketi, `dev` manifesti ve imzalı fikstür manifesti A13'ün çıktısıdır.

## Adımlar
### A23.0 · Tedarik ve ölçümler
- Kurulum `pnpm --filter … add` ile tam sürümle yapılır (`saveExact`); Expo paketleri yalnız `expo install` ile eklenir. Ön sürüm alınmaz. `expo install --check` temiz olmalıdır.
- Ölçümler `.tmp/a23/olcum/` altında çalışır ve sayılarıyla rapora ve Tedarik tablosuna yazılır:
  - `node:sqlite`: `compile_options` ve ATTACH sınırı; 10. ve 11. ATTACH; `query_only` altında değerin 1 okunması, ATTACH, DETACH ve INSERT hata kodu; şema nitelemeli `MATCH`; olmayan dosyayı ATTACH; bozuk dizinde `quick_check`; FTS5 `integrity-check`.
  - İmza: A13 fikstürü, altı RFC 8785 çifti, WebCrypto olmayan ortam, değiştirilmiş mesaj ve imza; sonuç [K-45](../../00-ozet/02-karar-defteri.md#k-45--manifest-imzası-ve-kanonik-json) madde 2'dedir.
  - Sıkı JSON ayrıştırma: yinelenen anahtar (değeri aynı olan dahil); altı RFC çifti; güvenli aralık dışı tamsayı ve sonsuz değer.
  - Ajv doğrulayıcısı: üretim belirlenimci mi (iki koşu aynı bayt), Jest ve Metro altında yükleniyor mu.
  - Node tip silmesiyle `.mjs` içinden `.ts` içe aktarımı; Jest içinde `node:sqlite`.
- **Sonuç (23 Aralık 2026).** `node:sqlite` (SQLite 3.53.4): FTS5 açık, `MAX_ATTACHED=10`, `limits.attach` 10, 10. ATTACH geçti, 11. "too many attached databases" verdi. `query_only` 1 okundu; altında ATTACH ve DETACH çalıştı, INSERT ve FTS5 `integrity-check` hata 8 (`SQLITE_READONLY`) verdi; şema nitelemeli `MATCH` yalnız kendi paketinin satırını buldu. Açık sorgu varken DETACH "database is locked" verdi: kiralama bu yüzden zorunludur. Olmayan dosyayı ATTACH ve açma dosyayı oluşturdu. Bozulmuş UNIQUE dizininde `quick_check` "ok", `integrity_check` hata verdi: bozulmaya karşı asıl denetim sha256'dır. Ajv üretimi belirlenimci (23.033 bayt, CommonJS). Drizzle'ın isteğe bağlı `expo-sqlite` eş bağımlılığı `content-schema` üzerinden ikinci bir `expo` ve `react-native` kopyası çektiği için `pnpm-workspace.yaml` içinde kaldırıldı (`overrides`).
- Bu aşama içerik kaynağı almaz: `data/gelen/` altına dosya inmez, `pipeline/sources/` altına kayıt yazılmaz. Test verisi kodla üretilen sentetik satırlardır.
- **Bitti sayılır:** kitaplık sürümleri `pnpm-lock.yaml` içinde sabit ve tablodakiyle aynı; ölçümlerin hepsi sayıyla yazılı; noble çifti seçildi.

### A23.1 · Doğrulamalar
- Kurulu paket kaynağından doğrulandı (23 Aralık 2026): EAS `development` derlemesinde JavaScript paketleme adımı; `expo-file-system` `File`, `Directory`, `Paths`, `copy` ve `digest` adları; NetInfo'nun varsayılan erişilebilirlik isteği. Sonuç: React Native Gradle eklentisi `debug` türünü `debuggableVariants` içinde sayar ve JavaScript paketlemez (`core` Metro'dan gelir); NetInfo varsayılan olarak `https://clients3.google.com/generate_204` adresine istek atar, `expo-network` atmaz.
- Ağ modülü seçimi `expo-network`'tür (K-56 madde 9). Ölçütler: üçüncü tarafa istek atmaz, bağlantı türünü verir, bilinmeyen durumu ayırt eder, yeni yerel derleme istemez. Doğrulama ölçütlerden birini çürütürse durulur ve `/karar` önerilir.
- Gömülü `core` `expo-asset` ile elle kopyalanır; `SQLiteProvider` `assetSource` kullanılmaz.
- Cihazda ölçülecekler (ATTACH sayısı, `query_only` altında ATTACH ve DETACH, şema nitelemeli `MATCH`) İ-32'dedir (MM-5, MM-6, IP-8) ve A23'ü bekletmez.
- **Bitti sayılır:** doğrulama sonuçları kaynak bağlantısıyla belgelerde; açık kalan maddeler İ-32'ye bağlı.

### A23.2 · Şemalar, göçler, HLC ve yazma yardımcısı
- `packages/content-schema/src/user/`: `columns.ts` (`syncColumns()`: `id`, `hlc`, `updated_at`, `deleted_at`, `base_version`, `device_id`) ve [Kullanıcı verisi](../../03-veri/04-kullanici-verisi-ve-senkron.md) §2'deki tablolar: `bookmark`, `highlight`, `note`, `reading_position`, `hatim`, `hatim_page`, `collection`, `setting`, `vocab` (v1.x tablosu, şema şimdiden), yalnız yerel `outbox` ve `sync_state`. Dizinler ve `CHECK` kısıtları DDL'deki gibidir. Paketin `exports` alanı `./user`, `./manifest.schema.json` ve `./sql/*` yollarını açar.
- `apps/mobile/src/db/device/schema.ts`: Depolama yöneticisi §2'deki `installed_pack`, `download_job`, `audio_file` (`audio_file` anahtarı `(kayit, sure, dosya_surumu)`, K-41).
- Göçler drizzle-kit ile `apps/mobile/src/db/migrations/user/` ve `.../device/` altına üretilir (`pnpm --filter @mutalaa/mobile run db:generate`); uygulanmış göç değiştirilmez.
- `packages/reader-core` açılır: içerik sorguları için SQL yürütücü arayüzü (`src/sql.ts`, `SqlExecutor`; platform kodu içeri verilir) ve `src/sync/hlc.ts`. HLC işlevleri saftır: `tick(last, now, node)`, `recv(last, remote, now, node)`, `parseHlc`, `formatHlc`, `nodeOfDevice`; modül durumu yoktur. Biçim 12 hane Unix milisaniyesi, 4 hane sayaç, 16 hane düğümdür (küçük harf onaltılık; düğüm `device_id` değerinin tiresiz ilk 16 hanesi). Sayaç `ffff` değerini aşarsa fiziksel kısım 1 artar.
- Ortak vektör `shared/test-vectors/hlc/hlc.jsonl`: `tick`, `recv`, taşma, saat geri alma, bozuk girdi. TypeScript koşar; C# ve Python açıkça atlar (A35, A36).
- Yazma yardımcısı `apps/mobile/src/db/write.ts` (K-56 madde 6): tek eşzamanlı işlemde `sync_state.hlc_last` okunur, HLC hesaplanır, `hlc_last` ve satır yazılır; hata ikisini de geri alır. `writeUser(db, görev)` görevi eşzamanlıdır; `Promise` döndüren görev reddedilir ve işlem geri alınır.
  - Satır kimliği `uuid` `v7({ random })`; `random` değeri `expo-crypto` `getRandomValues(new Uint8Array(16))` çıktısıdır.
  - `updated_at` HLC'nin fiziksel kısmıdır.
  - `base_version` yalnız eklemede 0 olur; güncelleme ve yumuşak silme ona dokunmaz.
  - `device_id` ilk açılışta `randomUUID()` ile üretilir ve `sync_state` içinde durur. v1'de `outbox` yazılmaz.
- **Bitti sayılır:** `content-schema` testi her senkron tablosunda altı ortak sütunu bulur; HLC vektörü ve testleri (tekdüzelik, saat geri alınınca küçülmeme, dizgi sırası = zaman sırası) yeşil; yazma yardımcısının geri alma, `base_version` ve `updated_at` testleri yeşil.

### A23.3 · Bağlantılar, açılış sırası ve paket doğrulaması
- `src/db/paths.ts`: `Paths.document/mutalaa/db/`, `.../packs/`, `.../tmp/`. Paket yolu yalnız `(pack_id, sürüm)` çiftinden üretilir: `packs/<pack_id>/<sürüm>/pack.db`; `core` dahil (BÇ-101). Dışarıdan yol kabul edilmez.
- `src/db/user.ts` ve `src/db/device.ts`: WAL ve `foreign_keys`; `user.db` `enableChangeListener: true` ile.
- `src/db/content.ts` (`ContentDb`, Mobil mimari §6.3): `core` bağlantının `main` şemasıdır; ona ek en çok 8 paket `ATTACH DATABASE ? AS p_…` ile bağlanır. Dosya yolu her zaman parametredir. Açmadan ve bağlamadan önce dosyanın var ve dolu olduğu denetlenir (`src/db/readonly.ts`). `use(packs, (sql, schemas) => …)` paketleri sorgu boyunca kiralar; LRU yalnız kiralanmamış paketi ayırır; süren sorgu bitmeden DETACH yoktur. Kiralama `src/db/lease-pool.ts` içindedir. Bağlantı her açılışta `PRAGMA query_only = ON` uygular ve değeri geri okur.
- `src/db/packs.ts`: mushaf ve ses paketleri ATTACH edilmez; yazması kapalı ayrı bağlantılar, aynı anda en çok 3, LRU (A26 ve A27 kullanır).
- `DbGate` Mobil mimari §6.2 sırasını uygular (`src/db/open.ts`): `user.db` göçleri; `device.db` göçleri; gömülü `core` içe aktarımı (ilk açılışta ya da yeni gömülü sürümde); içerik bağlantısı. Bunlar bitmeden ekran çizilmez ve açılış ekranı durur. Kapı kalkınca veritabanları kapanır; yeni açılış önceki kapanışı en çok 5 saniye bekler.
- Gömülü `core` (K-56 madde 7): `src/db/core-asset.ts` `assets/db/core.db` ve `assets/db/core.json` dosyalarını sabit `require()` ile okur; `app.config.ts` ikisini de okumaz. `src/db/embedded-core.ts` varlığı `tmp/core-gomulu.part` dosyasına kopyalar, boyutunu ve sha256 değerini `core.json` ile karşılaştırır, dosyayı `validatePack` ile doğrular, sonra `packs/core/<sürüm>/pack.db` adını verir. Bir adım geçmezse uygulama açılmaz (`core_missing`). `installed_pack` satırı `source = embedded` ile yazılır; indirilmiş `core` daha yeniyse o kalır.
- `metro.config.js`: `assetExts` listesine `db`, `sourceExts` listesine `sql`; yer tutucu yönlendirmesi A23.5'tedir. `.sql` göçlerini `babel-plugin-inline-import` metne çevirir. Jest gömülü `core` çiftini test sahtelerine eşler; temiz klonda ve CI'da dosya gerekmez.
- Açılış uzlaştırmasının kuyruktan bağımsız maddeleri burada yazılır (`src/db/reconcile.ts`; Depolama yöneticisi §3, madde 1, 2 ve 6): dosyası olmayan `installed_pack` satırı `broken` (`missing_file`), boyutu tutmayan satır `broken` (`integrity`) olur; kaydı olmayan sürüm klasörü ve boş kalan paket klasörü silinir; gömülü `core` sürümü değiştiyse içe aktarılır. Kuyruk ve sesle ilgili 3, 4, 5 ve 7. maddeler A29'dadır.
- `validatePack()` İçerik paketleri §8 adım 5'in tablosunu uygular ve `{ ok: true }` ya da `{ ok: false, problem, detail }` döndürür; `problem` `installed_pack.state_reason` değerlerinden biridir. sha256'yı çağıran denetler. Sıra: dosyanın varlığı ve boyutu; `min_app_version` (verildiyse) uygulama sürümünden büyük değil; paket türü `paketler.json` içinde; `PRAGMA user_version` `[PACK_SCHEMA_MIN, PACK_SCHEMA_MAX]` içinde; `pack_meta` içindeki `pack_id`, `version` ve `normalizer_version` (`major.minor`) beklenen değerde; `pack_source` dolu; paket görünürlüğü ve derleme türü (`isPackVisible`, A23.4); `PRAGMA quick_check(1)`; paket türüne göre koşullu: `unit` taşıyan türlerde (`core`, `tefsir-elmalili`, `hadis-*`, `risale-{kitap}`) `unit` sayısı `unit_count` ile aynı, `unit_fts` taşıyan türlerde (`core`, `tefsir-elmalili`, `hadis-*`, `risale-dizin`) FTS yoklaması: paketten alınan bir satırın sözcüğüyle `MATCH` çalışır ve o satır sonuçta bulunur (tür tabloları `sql/paketler.json`'dadır; öteki türlerde bu iki denetim atlanır). Sözcük `unit_search` tablosundan, içeriksiz indekste (`risale-dizin`) geçici bir `fts5vocab` tablosundan gelir. Paket DDL'inde yabancı anahtar olmadığı için `foreign_key_check` yapılmaz.
- `src/lib/errors.ts`: hata kodları `AppErrorCode` dizgi birleşimidir; `AppError` bu kodu (`code`) ve koda göre türlü `detail` alanını taşıyan sınıftır (Mobil mimari §11). Telemetri yalnız `code` gönderir.
- `src/lib/network.ts`: çevrimiçi sayılma koşulu `isConnected === true && isInternetReachable !== false`; TanStack Query `onlineManager` her zaman kesin boolean alır.
- **Bitti sayılır:** `ContentDb` testleri (dokuzuncu ek pakette kiralanmamış en eski ayrılır, kiralı paket ayrılmaz, yol değişince yeniden bağlanır, takma ad temizlenir), her başarısızlık nedeni için birer `validatePack` testi, gömülü `core` testleri ve altı ağ durumu testi yeşil.

### A23.4 · Manifest, imza ve görünürlük
- Doğrulamanın tek yeri `src/packs/manifest-verify.ts` modülüdür; uygulama ve `fetch-core.mjs` aynı dosyayı kullanır. Expo içe aktarmaz; tipleri silinebilir TypeScript'tir (`enum`, parametre özelliği ve yol takma adı yok). Sıra (K-56 madde 3):
  1. Ham baytlar katı UTF-8 ile çözülür (kendi çözücümüz; `TextDecoder` `fatal` ile eşdeğerliği Node testinde korpusla kanıtlanır).
  2. `JSON.parse` ile ayrıştırılır, ardından tek geçişli sözcük tarayıcısı (`findJsonProblem`) yinelenen anahtarı (değeri aynı olsa da), güvenli aralık dışı tamsayıyı ve sonlu olmayan sayıyı reddeder (desen `[0-9]`).
  3. Aynı tarama bütün dizgi değerlerinde ve anahtarlarda eşleşmemiş vekil arar.
  4. `signature` denetlenir: tam üç alan; `alg` tam `ed25519`; `kid` uygulamanın kendi derleme türünün listesinde; `value` kanonik Base64 ve tam 64 bayt.
  5. `signature` çıkarılır; kalan nesne RFC 8785 ile baytlara çevrilir (`canonicalize`; K-45 madde 2).
  6. Ed25519 imzası doğrulanır (`@noble/ed25519`).
  7. Biçim, üretilmiş Ajv doğrulayıcısıyla denetlenir; `generated_at` katı ayrıştırılır (`parseUtc`): takvimde var olmayan tarih ya da saat reddedilir; saniye 60 yalnız 23:59'da geçerlidir ve ertesi günün ilk saniyesi sayılır.
  8. İş kuralları: `flavor`, tekil `pack_id`, `depends_on` (yalnız manifestteki başka paketler), adres şeması (`dev` dışında `https`), geri oynatma.
- **Geri oynatma (K-56 madde 4).** Son kabul edilen manifestin `generated_at` değeri ve kanonik özeti (JCS baytlarının SHA-256'sı) saklanır; taban gömülü `core`'un manifestidir (`core.json`). Saklanan manifest tabandan eskiyse ya da aynı zamanlı ama farklı özetliyse yok sayılır. Zamanlar ayrıştırılmış UTC değeri olarak karşılaştırılır:

  | Gelen manifest | Sonuç |
  |---|---|
  | Daha eski zaman | Ret (`manifest_invalid`, neden `eski`) |
  | Aynı zaman, aynı özet | Kabul |
  | Aynı zaman, farklı özet | Ret (`manifest_invalid`, neden `cakisma`) |
  | Daha yeni zaman | Kabul |

- `scripts/gen-manifest-validator.mjs` (`gen:manifest-validator` betiği) `packages/content-schema/manifest.schema.json` dosyasından `src/packs/manifest-schema.generated.js` üretir; dosya depoda durur ve Node testi dosyanın güncel olduğunu bayt bayt doğrular. Elle yazılmış ikinci şema tutulmaz (K-56 madde 5).
- Ortak korpus `shared/test-vectors/manifest/schema.jsonl`: geçerli ve geçersiz manifestler, tarih durumları dahil. TypeScript ve C# koşar (C# tarafı yalnız test dosyasıdır; Yayınlayıcı kodu değişmez); Python açıkça atlar.
- Açık anahtarlar `src/packs/keys.json` dosyasındadır: `dev` listesinde `dev-2026-1`; `internal` ve `public` listeleri boştur ve boş liste her manifesti reddeder. Test anahtarı bu dosyaya girmez.
- `src/packs/manifest.ts`: `{flavor}/manifest.json` `ETag` ile istenir (`ETag` yalnız önbellek içindir); son geçerli kopya, zamanı ve özeti MMKV'dedir; sorgu anahtarı `qk.manifest(flavor)`. Reddedilen manifest `manifest_invalid` hatasıdır (`imzasiz`, `imza_gecersiz`, `bicim`, `eski`, `cakisma`); uygulama son geçerli manifestle ve yüklü paketlerle sürer (K-21, İçerik paketleri §5).
- `src/packs/visibility.ts`: `isPackVisible({ flavor, source_ids }, flavor)` paket görünürlüğü ve derleme türü denetimidir (Mobil mimari §10): paketin `pack_meta.flavor` değeri uygulamanın derleme türüyle aynı olmalıdır; `dev` hepsini açar; `internal` yalnız `test-kucuk` ve `test-ses` kaynaklarını açar, başka `test-` önekli kaynak taşıyan paketi açmaz; `public` hiçbir `test-` önekli kaynağı açmaz (P-12). Manifest paket satırı kaynak bilgisi taşımadığı için girdi, indirilen ya da cihazdaki paket dosyasının `pack_meta` ve `pack_source` tablolarından okunur (Yayın süreci §4.3). Birimin onay durumu paket üretilirken Yayınlayıcı'da uygulanır (P-08, P-10).
- Bayrakların `'paket'` kuralı (`src/lib/flags.ts`, `isFlagPackVisible`) son kabul edilen manifeste bakar: manifest bu derleme türünün olmalı ve bayrağın paketini listelemelidir. Paket dosyası açılmadan önce ayrıca `isPackVisible` ile denetlenir.
- **Bitti sayılır:** görünürlük matrisi testi Mobil mimari §10 ile aynı; doğrulama testleri yeşil: geçerli, imzasız, değiştirilmiş, bilinmeyen `kid`, başka derleme türünün `kid` değeri, yinelenen alan, bozuk UTF-8, eşleşmemiş vekil (değerde ve anahtarda), geçersiz ve kanonik olmayan Base64, 64 bayt olmayan imza, dört geri oynatma durumu, A13 fikstürü, gerçek `dev` manifestinin depoya alınmış kopyası, altı RFC 8785 çifti.

### A23.5 · `scripts/fetch-core.mjs`, yer tutucu `core` ve EAS kancası
- `fetchCore({ keys, fs, … })` dışa aktarılır; komut satırı girişi yalnız gömülü anahtarları kullanır. Betik `MANIFEST_URL` değerinden manifesti okur, A23.4 modülüyle doğrular, `flavor` alanını `APP_FLAVOR` ile karşılaştırır ve `core` girişini bulur. `flavor` uymuyorsa indirmeden durur. Paket adresi `dev`'de `MANIFEST_URL` sunucusundan istenir, çünkü manifest bilgisayarın eski LAN adresini taşıyabilir; içeriği imzalı sha256 korur. Öteki türlerde adres `https` olmalı ve manifestin kökü altında kalmalıdır.
- Sıra: başlangıçta onarım; `core.db.part` indirme (zaman aşımı, `size_bytes` üstünde kesme, yönlendirme reddi; `dev` dışında HTTPS ve aynı kök); sha256; `core.json.part` yazımı; `core.db` yerine koyma; son dosyanın özetini yeniden hesaplama; `core.json` yerine koyma.
- Onarım: `core.json.part` varsa ve `core.db` özeti onunla tutuyorsa ileri sarılır; `core.json` `core.db` ile tutuyorsa artık dosyalar silinir; hiçbiri tutmuyorsa çift silinir ve baştan indirilir. Betik tutmayan çiftle 0 koduyla bitmez; her hatada sıfırdan farklı kodla çıkar (1 denetim ya da indirme hatası, 2 kullanım hatası). Başka derleme türünün çifti geri oynatma tabanı sayılmaz; yenisi tamamlanana kadar yerinde kalır. Aynı `core` daha yeni bir manifestte ise yalnız `core.json` değişir.
- `core.json` alanları: `version`, `sha256`, `size_bytes`, `manifest_generated_at`, `manifest_digest`, `fixture` (K-56 madde 7).
- Sınama için manifest yerel dosyadan da okunabilir: `MANIFEST_FILE` ortam değişkeni. Yol deponun içinde olmalıdır; betik göreli yolu depo köküne göre çözer, çünkü `pnpm --filter … exec` çalışma dizinini `apps/mobile` yapar.
- **Kanca.** `apps/mobile/package.json` içindeki `eas-build-post-install` betiği `fetch-core.mjs --eas` komutunu çağırır; kanca `expo prebuild`'den sonra çalışır. `APP_FLAVOR=dev` iken indirme yapmaz, çünkü EAS bulutu yerel SeaweedFS'e ulaşamaz: geliştirme derlemesinde `core` yerel Metro'dan gelir; EAS sunucusunda dosya yoksa kanca sentetik yer tutucuyu yazar (BÇ-11). `dev` kancası `MANIFEST_URL` istemez. Değişken EAS'ta bu aşamada tanımlanmaz: `internal` ve `public` depoları canlı depoyla gelir (İ-18). Uygulama onu yalnız `src/lib/env.ts` üzerinden okur.
- **Yer tutucu.** `scripts/make-fixture-core.mjs` sentetik paketi `apps/mobile/test/fixtures/core/` altına üretir (git dışı; "Deneme paragrafı 1 …", kaynak `test-yer-tutucu`, `fixture: true`). `verify.mjs` dışa aktarım adımlarına `MUTALAA_FIXTURE_CORE=1` verir; `metro.config.js` yalnız bu bayrakla `assets/db/core.*` isteklerini o klasöre yönlendirir. `verify` üç derleme türünü de dışa aktarır ve `assets/db/` klasörüne dokunmaz.
- **Koruma.** Bayrak yokken ve derleme türü `dev` değilken `assets/db/core.json` `fixture: true` ise `metro.config.js` hata verir; uygulama da `internal` ve `public` türünde yer tutucuyu açılışta reddeder. Metro ayrıca `core.db` içindeki `pack_meta.flavor` derleme türüyle tutmuyorsa durur (`scripts/lib/core-flavor.cjs`). `eas.json` bayrağı taşımaz (Node testi kilitler).
- `core.db` paketleme anında çözüldüğü için dosya yokken Metro paketleyemez ve bunu bir uyarıyla söyler: `pnpm dev:mobile` ve yerel derlemeden önce `fetch-core.mjs` çalışır.
- `apps/mobile/assets/db/` altındaki `core.db`, `core.json`, `.part` dosyaları ve `apps/mobile/test/fixtures/core/` kökteki `.gitignore`'a eklenir (A02 kuralı: yalnız ekleme).
- **Bitti sayılır:** yerel `dev` manifestiyle betik 0 koduyla biter ve dosyanın sha256'sı manifesttekine eşittir; imzası bozulmuş kopyada ve `flavor` değeri uymayan manifestte sıfırdan farklı kodla durur. Hata testleri (yerel `node:http`) yeşil: 404, zaman aşımı, imza, `flavor`, sha256, büyük dosya, yarıda kesilme, yazma hatası, veritabanı taşındıktan sonra `core.json` taşınamaması; her birinde ya eski çift bayt bayt aynıdır ya da sonraki koşu çifti onarır.

### A23.6 · Göç testleri, Veri katmanı ekranı ve İ-32 hazırlığı
- `user.db` ve `device.db` için her şema sürümünün SQL dökümü `apps/mobile/test/fixtures/db/{user,device}-<göç etiketi>.sql` dosyasındadır (bugün `user` için `0000_init` ve `0001_live_row_uniqueness`, `device` için `0000_init`); satırlar sentetiktir ("Deneme notu 1"). `test/db-migrations.test.ts` bütün göçleri Node'da bu fikstüre uygular; satırların korunduğunu ve şemanın yeni kurulumla aynı olduğunu doğrular (Test stratejisi §6). Bilerek bozuk göçte şema, satırlar ve göç tablosu değişmeden kalır (`migration_failed`). Her yeni şema sürümü bir fikstür ekler.
- Geliştirici › Veri katmanı ekranı (`/ayarlar/gelistirici/veri-katmani`; rota `src/app/(tabs)/ayarlar/gelistirici/veri-katmani.tsx`). Satırları: "Core paketi", "Core içe aktarım zamanı (UTC)" (`installed_pack.installed_at`), "user.db göçleri", "device.db göçleri", "Bağlı ek paket sayısı", "Son manifest" (imza durumu; "Manifesti yeniden denetle" düğmesiyle), "Rastgele sayı kaynağı", "Ağ durumu". `fixture: true` iken "Sentetik yer tutucu" uyarısı görünür.
- "Cihaz sınamasını çalıştır" eylemi gerçek `ContentDb` ve dokuz sentetik paketle (`test-sinama-N`) aşağıdaki sekiz denetimi koşar; "JSON raporunu kopyala" raporu panoya alır.
- `test-yazari` testleri gözden geçirir. `inceleyici` `isPackVisible`, `pack_source` denetimi ve `fetch-core.mjs`'nin `flavor` kuralını Mobil mimari §10 ve Yayın süreci §4.3 ile karşılaştırır.
- **Bitti sayılır:** göç testleri yeşil; Veri katmanı ekranı ve "Cihaz sınaması" kodda ve birim testinde hazır; İ-32 listesi aşağıda.

#### İ-32 kontrol listesi (Android)
Hazırlık: yerel yığın açık, `fetch-core.mjs` çalışmış, `pnpm dev:mobile` açık; cihazda `ce5af4aa` geliştirme derlemesi kurulu. Sonucu siz bildirirsiniz; Claude Code uygulamayı çalıştırmaz.

- [x] Ayarlar › Geliştirici › Veri katmanı ekranı açılıyor.
- [x] "Cihaz sınaması" çalıştırıldı, sekiz denetim geçti ve JSON raporu kopyalanıp bildirildi:
  1. `core` yanında 8 paket ATTACH ediliyor.
  2. 9. pakette kiralanmamış en eski paket ayrılıyor (LRU).
  3. `PRAGMA query_only` 1 okunuyor.
  4. `query_only` altında ATTACH çalışıyor.
  5. `query_only` altında DETACH çalışıyor.
  6. INSERT `SQLITE_READONLY` ile reddediliyor.
  7. Şema nitelemeli FTS5 `MATCH` doğru satırı veriyor.
  8. Uzun sorgu sürerken DETACH sorgunun bitmesini bekliyor.
- [ ] "Core paketi" sürümü yerel `dev` manifestindekiyle aynı; "Son manifest" satırında "imza geçerli" yazıyor; "Sentetik yer tutucu" uyarısı yok.
- [x] "Rastgele sayı kaynağı" satırına bakıldı ve yazdığı değer bildirildi.
- [ ] Ağ durumları doğru görünüyor: internet var; Wi-Fi var, internet yok; mobil veri; uçak modu; bağlantı geri gelince.
- [ ] Uygulama kapatılıp açılınca `core` yeniden içe aktarılmıyor.

Sonuç (25 Aralık 2026, Android API 33): işaretli satırlar rapordan okunur. Üçüncü satırda sürüm ve yer tutucu raporla doğrulandı; "Son manifest" yazısı, ağ durumları ve yeniden açılış bildirilmedi ve proje sahibinin "devam edelim" demesiyle atlandı ([İnsan adımları](../06-insan-adimlari.md), İ-32).

#### iOS listesi
iOS derlemesi olunca yürütülür. A24'ü bekletmez; iOS'ta okuyucu desteği ilan edilmeden önce şarttır (K-56 madde 1).

- [ ] Veri katmanı ekranı açılıyor; "Cihaz sınaması"nın aynı sekiz denetimi geçiyor ve JSON raporu bildirildi.
- [ ] "Core paketi", "Son manifest" ve "Rastgele sayı kaynağı" satırlarına bakıldı.
- [ ] Aynı ağ durumları doğru görünüyor.
- [ ] Uygulama kapatılıp açılınca `core` yeniden içe aktarılmıyor.

## Kabul ölçütleri
- [x] A23.0: kitaplık sürümleri `pnpm-lock.yaml` içinde sabit ve Tedarik tablosundakiyle aynı; ölçümler sayıyla yazılı.
- [x] `pnpm --filter @mutalaa/content-schema test` ve `pnpm --filter @mutalaa/reader-core test` yeşil (ortak sütunlar, HLC).
- [x] `pnpm --filter @mutalaa/mobile test` yeşil: `ContentDb`, `validatePack`, görünürlük matrisi, imza, göç fikstürü.
- [x] Dokuzuncu ek pakette LRU'daki kiralanmamış en eski paket ayrılır (test).
- [x] `isPackVisible`: derleme türü uymayan paket hiçbir derlemede açılmaz; `dev` hepsini açar; `internal` yalnız `test-kucuk` ve `test-ses` kaynaklarını açar; `public` hiçbir `test-` önekli kaynağı açmaz (test).
- [x] Uzlaştırma testleri (dosyası olmayan kayıt `broken`, kayıtsız sürüm klasörü silinir, yeni gömülü `core` içe aktarılır) yeşil.
- [x] İmzasız ya da değiştirilmiş manifest reddedilir ve son geçerli manifest kalır (test).
- [x] `fetch-core.mjs` yerel manifestle 0, bozuk imzalı kopyayla ve derleme türüne uymayan `flavor` ile sıfırdan farklı kodla çıkar; indirilen dosyanın sha256'sı manifesttekiyle aynı (gözle karşılaştırma).
- [x] `git check-ignore` `apps/mobile/assets/db/core.db` ve `core.json` dosyalarını git dışı gösterir.
- [x] A23.1 doğrulamaları belgelere işlendi; seçilen noble sürümleri K-45 madde 2'de.
- [x] `inceleyici` raporunda engelleyici bulgu yok; Geliştirici › Veri katmanı ekranı kodda ve birim testinde hazır.
- [x] UUIDv7 `getRandomValues` ile üretilir; yazma yardımcısında `getRandomBytes` yok (test).
- [x] HLC ve satır aynı işlemde yazılır; hata ikisini de geri alır; `base_version` güncellemede korunur; `updated_at` HLC'nin fiziksel kısmıdır ve saat geri alınınca küçülmez (test).
- [x] Yinelenen anahtar, bozuk UTF-8, eşleşmemiş vekil, kanonik olmayan Base64 ve 64 bayt olmayan imza reddedilir; hiçbiri imza doğrulamasına ulaşmaz (test).
- [x] Ayrıştırılan değerin JCS çıktısı altı RFC 8785 çiftinde beklenen baytlarla aynı; güvenli aralık dışı tamsayı ve sonlu olmayan sayı reddedilir (test).
- [x] Üretilmiş doğrulayıcı güncel; ortak korpusta C# ve TypeScript aynı kabul ve ret sonucunu verir (test).
- [x] `public` uygulama `dev` anahtarıyla imzalı manifesti reddeder (test).
- [x] Dört geri oynatma durumu, aynı zamanlı farklı manifest dahil (test).
- [x] `verify` sonrası `assets/db/` içeriği koşudan öncekiyle aynı (test); `internal` ve `public` yer tutucuyu reddeder (test).
- [x] Veritabanı ile `core.json` arasında kesinti: tutmayan çift açılmaz, sonraki koşu onarır (test).
- [x] `onlineManager` her durumda kesin boolean alır (test).
- [x] `ContentDb`: `core` `main`, en çok 8 ek paket, kiralı paket ayrılmaz (test).
- [x] `app.config.ts` `core.json` okumaz; EAS arşivi A23 commit'ini temsil eder ve HEAD ile aynıdır (`build:inspect`, temiz ağaçta). Kanıt: commit `78690b5`, 1848 dosya, "Arsiv denetimi temiz".
- [x] `content-schema` ve `reader-core` `typecheck` yeşil.
- [x] İ-32 kontrol listesi hazır; A24 başlığında önkoşul.

## Doğrulama
```bash
pnpm --filter @mutalaa/mobile exec expo install --check
pnpm --filter @mutalaa/content-schema typecheck && pnpm --filter @mutalaa/content-schema test
pnpm --filter @mutalaa/reader-core typecheck && pnpm --filter @mutalaa/reader-core test
pnpm --filter @mutalaa/mobile typecheck && pnpm --filter @mutalaa/mobile lint && pnpm --filter @mutalaa/mobile test
pnpm --filter @mutalaa/mobile run verify
pnpm lint && pnpm typecheck && pnpm test
dotnet test --solution server/Mutalaa.slnx
uv --directory pipeline run pytest
```
`fetch-core.mjs` için üç koşu ve sha256 karşılaştırması:
```bash
mkdir -p .tmp/a23
curl -s http://localhost:8333/mutalaa/dev/manifest.json > .tmp/a23/dev-manifest.json
MANIFEST_URL=http://localhost:8333/mutalaa/dev/manifest.json pnpm --filter @mutalaa/mobile exec node scripts/fetch-core.mjs; echo "çıkış: $?"
sha256sum apps/mobile/assets/db/core.db
grep -oE '"sha256": *"[0-9a-f]{64}"' .tmp/a23/dev-manifest.json
sed -E 's/("release": *")/\1x/' .tmp/a23/dev-manifest.json > .tmp/a23/manifest-bozuk.json
MANIFEST_FILE=.tmp/a23/manifest-bozuk.json pnpm --filter @mutalaa/mobile exec node scripts/fetch-core.mjs; echo "çıkış (sıfırdan farklı olmalı): $?"
APP_FLAVOR=public MANIFEST_FILE=.tmp/a23/dev-manifest.json pnpm --filter @mutalaa/mobile exec node scripts/fetch-core.mjs; echo "çıkış (sıfırdan farklı olmalı): $?"
git check-ignore -v apps/mobile/assets/db/core.db apps/mobile/assets/db/core.json
```
Arşiv denetimi son commit'ten sonra ve temiz ağaçta koşar (`requireCommit`: yalnız HEAD incelenir); rapora incelenen commit kimliği yazılır:
```bash
git status --short && git rev-parse --short HEAD
pnpm --filter @mutalaa/mobile exec pnpm dlx eas-cli@28.5.0 build:inspect --platform android --stage archive --output ../../.tmp/a23/eas-archive --force
pnpm --filter @mutalaa/mobile exec node scripts/check-eas-archive.mjs ../../.tmp/a23/eas-archive
```
Cihaz kabulü İ-32'dir (A23.6 listesi). Geliştirme derlemesi açıkken kullanıcı Veri katmanı ekranını şöyle açabilir:
```bash
adb shell am start -W -a android.intent.action.VIEW -d "mutalaa-dev://ayarlar/gelistirici/veri-katmani"
```
PowerShell karşılığı: `$env:MANIFEST_URL = "http://localhost:8333/mutalaa/dev/manifest.json"; pnpm --filter @mutalaa/mobile exec node scripts/fetch-core.mjs`. Önce yerel yığın çalışır olmalıdır: `docker compose up -d` ve `dotnet run --project server/Mutalaa.Publisher -- publish --flavor dev`.

## Dikkat
- İçerik bağlantısına yazılmaz (`query_only`, uygulama düzeyinde engel). Kanonik metin cihazda dönüştürülmez; `content_hash` yeniden hesaplanmaz, paketten okunur (Çapa şeması §7). Ayrıntı: `metin-butunlugu`.
- Kalıcı başvuru yalnız çapayla yapılır; `rowid` paket sürümü değişince değişebilir (İçerik paketleri §3.2).
- ATTACH takma adı SQL'e bağlanamaz; yalnız temizlenmiş paket kimliğinden üretilir. Dosya yolu her zaman parametredir.
- İmza kuralı gevşetilmez: imzasız manifest `dev` dahil hiçbir derlemede okunmaz (K-21; İçerik paketleri §5, Yayın süreci §4.2).
- Görünürlük kuralı: `test-` önekli kaynak taşıyan paket `public`'te açılmaz; `internal`'da yalnız `test-kucuk` ve `test-ses` açılır (P-12). Onaysız birim süzmesi paket üretilirken Yayınlayıcı'da yapılır (P-08, P-10). Ayrıntı: `paket-yayini`.
- Kitaplık sürümleri tam sürümle sabittir; Expo paketleri yalnız `expo install` ile eklenir (SDK uyumu). Yeni yerel modül yeni geliştirme derlemesi ister; bu aşama yerel modül eklemez. EAS derlemesi ücretli iştir (tahmini maliyet söylenir, kullanıcı onayı alınır).
- Gizli değer yoktur: depoya yalnız açık anahtarlar girer; özel anahtar kullanıcı sırlarındadır (A13). `.env.local` okunmaz.
- Fikstürlerde yalnız sentetik metin ("Deneme notu 1") kullanılır.
- Aynı saniyede üretilen iki farklı `dev` manifesti `cakisma` ile reddedilir; bir sonraki yayın geçer. Bilinen ve kabul edilen bedeldir.
- `internal` ve `public` anahtarları ve canlı depo (İ-18) henüz yoktur; bu profillerde `fetch-core.mjs` yalnız testle kanıtlanır.
- Windows: `sha256sum` Git Bash'tedir, PowerShell'de `Get-FileHash`. Yayınlayıcı dosyayı taşımadan önce bağlantıyı kapatır; uygulama tarafında da açık dosya taşınmaz (`windows-sorun`).
- Commit kapsamları `mobile`, `content-schema`, `reader-core`.

## İnsan adımları
- İ-32 · Android cihaz kabulü (A23.6 listesi). A23'ü bekletmez: A23 kod ve otomatik testlerle kapanır. A24 İ-32 bitmeden başlamaz ([K-56](../../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 1).
- Yerel yığının (`docker compose up -d`) ve A13'ün `dev` anahtarıyla imzalanmış manifestin hazır olması önkoşuldur. Ayrıntı: [İnsan adımları](../06-insan-adimlari.md).

## Çıktılar
- `packages/content-schema/src/user/` (Drizzle şeması, `columns.ts`), testler
- `packages/reader-core/` iskeleti: SQL yürütücü arayüzü (`src/sql.ts`), `src/sync/hlc.ts`, testler
- `apps/mobile/src/db/`: `DbGate`, `open.ts`, `paths.ts`, `user.ts`, `device.ts`, `device/schema.ts`, `migrate.ts`, `migrations/`, `write.ts`, `content.ts`, `packs.ts`, `lease-pool.ts`, `readonly.ts`, `core-asset.ts`, `embedded-core.ts`, `reconcile.ts`
- `apps/mobile/src/packs/`: `manifest.ts`, `last-manifest.ts`, `manifest-verify.ts`, `manifest-schema.generated.js`, `keys.json`, `version.ts`, `visibility.ts`, `validate.ts`
- `apps/mobile/src/lib/errors.ts`, `network.ts`, `mutex.ts`, `query.ts`; `apps/mobile/scripts/`: `fetch-core.mjs`, `gen-manifest-validator.mjs`, `make-fixture-core.mjs`, `lib/core-flavor.cjs`; `drizzle.user.config.ts` ve `drizzle.device.config.ts`; `package.json` kancası; `metro.config.js` eki; `.gitignore` eki
- `shared/test-vectors/hlc/hlc.jsonl`, `shared/test-vectors/manifest/schema.jsonl`
- `apps/mobile/test/fixtures/db/` göç fikstürleri; Geliştirici › Veri katmanı ekranı; İ-32 ve iOS kontrol listeleri
- `pnpm-lock.yaml` içinde sabitlenen kitaplık sürümleri; Tedarik tablosunda ölçüm sonuçları

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A23-cihaz-veri-katmani.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · Önceki: [A22](./A22-tasarim-vitrini.md) · Sonraki: [A24](./A24-okuyucu-mushaf-c.md)
