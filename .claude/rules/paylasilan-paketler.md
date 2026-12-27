---
paths:
  - "packages/**"
  - "shared/**"
---

# Paylaşılan paketler ve test vektörleri (`packages/*`, `shared/*`)

Kaynak: [Proje yapısı](../../docs/02-mimari/03-proje-yapisi.md) §1–§3, [Test stratejisi](../../docs/07-yayin/03-test-stratejisi.md) §2.

- **Platformdan bağımsızlık.** `packages/*` içinde `react-native`, `expo-*`, `next` ve DOM API'si kullanılmaz. Platform işi arayüzle içeri verilir (`player` ses motoru arayüzü, `reader-core` SQL yürütücüsü alır).
- **Yaprak paketler.** `anchors` ve `search` başka iç pakete bağlanmaz. Döngüsel bağımlılık yasaktır. Tek istisna test kenarlarıdır ve yalnız `devDependencies` ile kurulur: `content-schema` `search` ve `test-vectors` paketlerine (node:sqlite düzeneği), `reader-core` `test-vectors` paketine (HLC ve `successors` vektörleri) bağlanır; `packages/anchors/test/graph.test.ts` kilitler. Paket adları `@mutalaa/<klasör>`, iç bağımlılıklar `workspace:*`.
- **Vektörler şartnamedir.** `shared/test-vectors/` dosyaları TypeScript, C# ve Python uygulamalarını aynı anda bağlar. Bir kural değişecekse önce o kuralı gösteren vektör eklenir; üç uygulama aynı değişiklikte geçer. Açık istisna çıkarılmış metin vektörüdür (`extract/meal.jsonl`): çıkarımı yalnız hat yapar, vektörü Python tüketir ([K-49](../../docs/00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi) madde 13); aynı durum `extract/risale-cumle.jsonl` için geçerlidir (cümle sınırlarını yalnız hat hesaplar, K-52 madde 8). Ayrıntı: `test-vektoru` becerisi.
- **Vektör biçimi.** JSONL, UTF-8, BOM yok, LF, satır başına bir nesne, her satırda benzersiz `id`. Düzen: `anchors/{valid,invalid,compare,contains,route}.jsonl`, `offsets/offsets.jsonl`, `normalize/{tr,ar,tr-govde}.jsonl`, `content-hash/hash.jsonl`, `fts-query/query.jsonl`, `hlc/hlc.jsonl`, `manifest/schema.jsonl`, `successors/successors.jsonl`. `fts-query/` yalnız TypeScript, `tr-govde.jsonl` TypeScript ve Python koşar; `hlc/` yalnız TypeScript (C# ve Python A35 ve A36'ya kadar), `manifest/` ve `successors/` TypeScript ve C# koşar; öteki koşucular onları açıkça atlar (K-44).
- **Yerel ayar.** `toLocaleLowerCase`, `toLocaleUpperCase` argümansız, `localeCompare` tek argümanla kullanılmaz (ESLint kuralı). Türkçe küçük harf açık eşlemeyle yapılır (`İ→i`, `I→ı`).
- **Ofset.** Ofsetler kod noktasıdır; UTF-16 dönüşümü yalnız `packages/anchors` içindeki `cpToUtf16` ve `utf16ToCp` ile yapılır.
- **Testler** Vitest ile yazılır ve `LANG=tr_TR.UTF-8` altında da geçmelidir. Kurulum dosyası etkin yerel ayarı koşu başında yazar; Windows'ta `LANG` Node'un yerel ayarını değiştirmez (`windows-sorun`).
