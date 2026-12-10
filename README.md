# Mütâlaa

Kur'an-ı Kerîm, Elmalılı meali, hadis ve Risale-i Nur metinlerini çevrimdışı okuyup aramaya ve metinler arası bağlantıları kaynak göstererek incelemeye yönelik çok katmanlı okuma ve içerik yönetim sistemi.

Bu depo, uygulamanın mobil arayüzünden önce kurulan çekirdek veri hattını, editoryal veritabanını, inceleme API'sini, editör panelini, paket yayınlayıcısını ve üç dilde ortak çalışan doğrulama kitaplıklarını barındırır.

## 1. Projenin Amacı ve Çözdüğü Problem

Mevcut Kur'an, meal, hadis ve Risale-i Nur uygulamalarının her biri ayrı bir alana odaklanır. Mushaf sayfasını, sayfaya hizalı meali ve ilgili âyetlerin başka eserlerdeki karşılıklarını tek akışta birleştiren, üstelik bunu internet bağlantısına bağımlı kalmadan ve kaynak bütünlüğünü koruyarak yapan bir yapı bulunmamaktadır.

Projeyi tasarlarken birkaç temel kısıttan yola çıktık:

- **Çevrimdışı çalışma:** Okur uygulaması ilk sürümde (v1) bir arka uç sunucusuna sürekli istek atmaz. Metinler önceden derlenmiş, imzalı SQLite paketleri halinde cihaza iner; arama cihazda SQLite FTS5 ile yapılır.
- **Metin bütünlüğü:** Kur'an metni (Tanzil) bayt bayt saklanır, otomatik düzeltmeye ya da Unicode yeniden yazımına uğramaz. Arama için normalleştirilmiş metin ayrı sütunda tutulur.
- **Editoryal onay ve şeffaflık:** Otomatik içerik hattının ürettiği hiçbir kayıt doğrudan son kullanıcı paketine (`public`) girmez. Önce `taslak` veya `aday` olarak veritabanına yazılır, editör incelemesinden ve yayın kapılarından geçtikten sonra yayımlanır.
- **Gizlilik ve sade ürün çizgisi:** İlk sürümde kullanıcı hesabı, reklam, analitik takip veya sıralama/liderlik tablosu yer almaz. Okuma notları ve yer imleri cihazda kalır.

## 2. Sistem Mimarisi ve Veri Akışı

Sistem iki ana kısma ayrılır: geliştirici/editör ortamında çalışan içerik üretim hattı ve son kullanıcının cihazında salt okunur paketleri tüketen okuma katmanı.

```mermaid
flowchart LR
  SRC["Ham Kaynaklar<br/>Tanzil, QAC, Elmalılı, Lügat"] --> PIPE["İçerik Hattı<br/>Python 3.13 + uv"]
  PIPE -->|"taslak / aday"| PG[("Editoryal Veritabanı<br/>PostgreSQL 18")]
  ED["Editör Paneli<br/>React 19 + Vite"] <-->|"REST / OpenAPI"| API["Editör API<br/>ASP.NET Core 10"]
  API <-->|"EF Core 10"| PG
  PG -->|"tutarlı anlık görüntü"| PUB["Yayınlayıcı<br/>Mutalaa.Publisher (.NET 10)"]
  PUB -->|"SQLite + FTS5 paketleri<br/>Ed25519 imzalı manifest"| S3[("Nesne Deposu<br/>S3 / SeaweedFS")]
  S3 -->|"paket + manifest"| APP["Okur Uygulaması<br/>Expo (Planlanan)"]
```

Veri akışı sırasıyla şöyle işler:

1. **İçerik hattı (`pipeline/`):** Kaynak dosyaları doğrular (SHA-256 özetleri ve TOML kaynak kayıtları), metinleri birimlere böler, kalıcı adres (çapa) atar, Arapça/Türkçe arama sütunlarını ve kelime-kök-bağlantı adaylarını çıkarıp PostgreSQL'e yazar.
2. **Editör incelemesi (`apps/editor` ve `server/Mutalaa.Api`):** Editörler kuyruklara düşen kayıtları (meal birimleri, sure adı adayları, kelime anlamları, çapraz bağlantılar) tarayıcı üzerinden inceler, düzenler veya onaylar. Eşzamanlı değişiklikler HTTP `ETag` / `If-Match` ile korunur.
3. **Paketleme ve yayın (`server/Mutalaa.Publisher`):** Veritabanından tek bir anlık görüntü alır, kalite kapılarını çalıştırır, FTS5 dizinli SQLite paketlerini üretir, `manifest.json` dosyasını RFC 8785 (JCS) kanonik JSON üzerinden Ed25519 ile imzalar ve S3 uyumlu depoya yükler. Manifest en son yazıldığı için istemci hiçbir zaman yarım kalmış bir yayın görmez.

Yayınlar üç görünürlük kanalına ayrılır:

| Kanal      | Hedef Kitle           | Kapsam                                                                     |
| ---------- | --------------------- | -------------------------------------------------------------------------- |
| `dev`      | Geliştirme ortamı     | Onaylı içerik + taslaklar + test fikstürleri (doğrulanmamış işaretli)      |
| `internal` | İç test kullanıcıları | Onaylı içerik + inceleme bekleyen birimler + yalnızca uçtan uca fikstürler |
| `public`   | Son kullanıcılar      | Yalnızca kalite kapısından ve editör onayından geçmiş birimler             |

## 3. Çok Dilli Tutarlılık ve Ortak Standartlar

Depoda Python, C# ve TypeScript birlikte kullanıldığı için ortak kuralların üç dilde birebir aynı sonucu vermesi kritik bir problemdir. Örneğin Türkçe `İ/ı` büyük-küçük harf dönüşümü veya Arapça hareke temizleme adımı bir dilde farklı davranırsa arama sorguları ile önceden derlenen dizin uyuşmaz.

Bunu çözmek için üç mekanizma kurduk:

- **Tek çapa (anchor) grameri:** Her metin birimi ve alt aralığı sabit bir adres biçimiyle tutulur (`q:2:255`, `q:2:255:3-7`, `meal:elmalili:2:255`, `tf:elmalili:2-255-257:p3`, `…@120-184`). Ofsetler Unicode kod noktası cinsindendir ve yarı açık `[başlangıç, bitiş)` aralığı kullanır. Çapalar yeniden numaralanmaz.
- **Ortak test vektörleri (`shared/test-vectors/`):** Çapa ayrıştırma, Türkçe/Arapça normalizasyon, gövdeleme (`snowballstemmer` 3.1.1 ile `snowball-stemmers-js` 3.1.2 birebir eşit), FTS5 sorgu üretimi ve çıkarım kuralları JSONL dosyalarında tanımlıdır. TypeScript, C# ve Python testleri aynı vektör dosyalarını okur; bir satır değiştiğinde üç dilde birden sınanır.
- **Yerel ayar (locale) bağımsızlığı:** CI ve yerel testler hem `C.UTF-8` hem `tr_TR.UTF-8` ortamlarında çalıştırılır. .NET tarafında `StringComparison.Ordinal` ve `CultureInfo.InvariantCulture`, Python tarafında açık `encoding="utf-8"` zorunlu tutulur.

## 4. Teknoloji Yığını

| Katman                        | Seçilen Teknoloji                                                                   | Kullanım Amacı                                                                  |
| ----------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Arka uç API                   | ASP.NET Core 10 Minimal API, EF Core 10, ASP.NET Core Identity                      | Editör uçları (23 işlem), rol tabanlı yetki, OpenAPI 3.1 + Scalar               |
| Paket Yayınlayıcı             | .NET 10 konsol, `Microsoft.Data.Sqlite`, `NSec.Cryptography`, `AWSSDK.S3`           | Kalite kapıları, FTS5 paket üretimi, Ed25519 + RFC 8785 JCS imzalama            |
| Editoryal Veritabanı          | PostgreSQL 18 (Docker)                                                              | Birimler, kelime/kök tabloları, çapraz bağlantılar, inceleme ve yayın kayıtları |
| İçerik Hattı                  | Python 3.13, `uv`, Typer, `psycopg`, `snowballstemmer`, `rapidfuzz`, `scikit-learn` | Kaynak alımı, normalizasyon, çapa üretimi, morfoloji, bağlantı ve QA            |
| Editör Paneli                 | React 19, TypeScript 6, Vite 8, Tailwind CSS v4, Base UI, TanStack Query            | İnceleme kuyrukları, metin farkı (`diff`), görsel yakınlaştırma, yayın yönetimi |
| Ortak Paketler                | pnpm 12 workspaces, Turborepo, Vitest                                               | Çapa, arama normalizasyonu/FTS5 sorgusu, ortak şema ve enum tanımları           |
| Yerel Nesne Deposu            | SeaweedFS 4.48 (S3 API)                                                             | Yerel paket ve manifest sunumu (MinIO bakım kipine geçtiği için seçildi)        |
| CI ve Otomasyon               | GitHub Actions, ESLint, Prettier, Ruff, Mypy, xUnit v3 (MTP), actionlint            | Çok dilli derleme, locale matrisi, OpenAPI/istemci eşitleme denetimi            |
| Mobil ve Web (Sonraki Fazlar) | Expo (React Native + `expo-sqlite`), Next.js 16                                     | Çevrimdışı mobil okuyucu ve statik web sayfaları                                |

## 5. Depo Yapısı

```text
mutalaa-kit/
├── apps/
│   └── editor/                 # React + Vite editör paneli (8 rota, kuyruk ve yayın ekranları)
├── packages/
│   ├── anchors/                # TypeScript çapa ayrıştırıcı, biçimleyici ve sıralayıcı
│   ├── search/                 # Türkçe/Arapça normalizasyon, gövdeleme ve FTS5 sorgu kurucusu
│   ├── content-schema/         # Ortak enum'lar, SQLite paket DDL'leri ve manifest JSON şeması
│   ├── reader-core/            # Mobil okuyucu çekirdeği (iskelet)
│   ├── player/                 # Ses oynatıcı durum makinesi (iskelet)
│   └── ui-tokens/              # Tasarım jetonları (iskelet)
├── server/
│   ├── Mutalaa.Domain/         # Varlıklar, çapa/metin kuralları, kapı ve inceleme iş kuralları
│   ├── Mutalaa.Infrastructure/ # EF Core DbContext, PostgreSQL göçleri, tohumlama
│   ├── Mutalaa.Api/            # ASP.NET Core 10 Minimal API, OpenAPI v1.json
│   ├── Mutalaa.Publisher/      # Kalite kapısı, SQLite paket yazıcı, imzalama ve S3 yükleme
│   └── tests/                  # Domain, Infrastructure, Api ve Publisher test projeleri
├── pipeline/
│   ├── src/mutalaa_pipeline/   # Kaynak alımı, normalizasyon, QAC, meal, bağlantı ve QA adımları
│   ├── sources/                # 39 adet TOML kaynak künyesi ve atıf kaydı
│   └── tests/                  # Birim, değişmezlik ve veritabanı testleri
├── shared/
│   └── test-vectors/           # Üç dilin ortak JSONL test vektörleri ve doğrulama betikleri
├── infra/local/                # SeaweedFS S3 örnek yapılandırması
├── scripts/                    # Veritabanı yedekleme/geri yükleme, gece koşusu ve CI betikleri
├── docs/                       # Ürün özeti, karar defteri, mimari, veri modeli ve ilerleme belgeleri
├── docker-compose.yml          # PostgreSQL 18, SeaweedFS ve opsiyonel app profili (API/Editor/Publisher)
└── package.json                # pnpm çalışma alanı ve Turborepo komutları
```

`data/` (indirilen ham kaynaklar, üretilen SQLite paketleri, raporlar ve yedekler) git dışında tutulur. Mobil (`apps/mobile`) ve web (`apps/web`) klasörleri sonraki fazlarda eklenecektir.

## 6. Mevcut Durum ve Tamamlanan Çalışmalar

Proje küçük, doğrulanabilir aşamalar halinde ilerlemektedir. Çekirdek altyapı ve editoryal sistem tamamlanmış, ilk `dev` içerik paketleri yerel S3 deposuna başarıyla yayımlanmıştır.

**Tamamlanan ana başlıklar:**

- **Temel iskelet ve yerel altyapı:** pnpm/Turborepo, .NET 10 çözümü, Python `uv` projesi, Docker Compose (`postgres:18`, `seaweedfs:4.48`) ve yedekleme/geri yükleme betikleri kuruldu.
- **Üç dilli çekirdek kitaplıklar:** Çapa grameri, Türkçe/Arapça normalizasyon, gövdeleme ve ortak enum şeması TypeScript, C# ve Python'da uygulanıp ortak test vektörleriyle kilitlendi.
- **Editoryal veritabanı ve CI:** PostgreSQL 18 üzerinde `icerik` ve `kimlik` şemaları, EF Core göçleri ve 7 adet GitHub Actions iş akışı (`.NET`, `TypeScript`, `Python`, `PR başlığı`, `workflow denetimi`, `gece koşusu`, `EAS`) devreye alındı.
- **Kur'an metni ve yapısal katman:** Tanzil (Uthmani ve Simple Clean) verisi bayt bütünlüğü testleriyle alındı (6.236 âyet); 77.429 kelime, 604 Medine sayfa eşlemesi, cüz/hizb/secde işaretleri ve sure adı adayları üretildi.
- **Arama dizini ve paket yayınlayıcı:** 16 parçalık SQLite paket DDL'leri, JSON Schema 2020-12 manifest şeması, Ed25519 + RFC 8785 JCS imzalama, kalite kapıları ve S3 yükleme/doğrulama/geri alma komutları yazıldı.
- **Editör API ve paneli:** OpenAPI 3.1 üreten 23 uçlu ASP.NET Core API ile buradan otomatik tip üreten (`openapi-typescript`) React editör paneli geliştirildi. Kuyruk ekranları, klavye kısayolları, erişilebilirlik (`axe-core`) ve yetki matrisi test edildi.
- **Elmalılı mealleri, kelime ve bağlantı katmanı:** Orijinal ve sadeleştirilmiş Elmalılı mealleri hazır metin yolundan `taslak` olarak yüklendi (OCR çalışması proje sonuna ertelendi). QAC morfolojisi ile 4.832 lemma ve 1.642 kök işlendi; Kur'an içi kök/lemma/benzer âyet bağlantıları, Türkçe-kök eşlemeleri, atıf/iktibas motoru ve altın/gümüş değerlendirme kapıları (`xref_gate`) eklendi.

**Sıradaki çalışmalar:**

- Hadis ve Risale-i Nur içerik hatlarının tamamlanması ve birleştirilmesi,
- Expo tabanlı çevrimdışı mobil uygulamanın geliştirilmesi (mushaf görünümleri, kelime kartı, bağlantılar paneli, ses oynatıcı, FTS5 arama ekranı ve depolama yöneticisi),
- Editör inceleme turlarının tamamlanıp `public` kanal yayınına geçilmesi,
- Sonraki fazda Next.js tabanlı statik web arayüzü.

## 7. Test ve Doğrulama Özeti

Her katmanda otomatik birim, tümleşik ve çapraz dil testleri bulunur. A18 aşaması kapanışında doğrulanan test kapsamı özetle şöyledir:

| Katman                     | Araçlar                                   | Kapsam                                                                                                |
| -------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| .NET (`server/`)           | xUnit v3 (MTP), Testcontainers PostgreSQL | 4.665 test (Domain, Infrastructure, 27 satırlık API yetki matrisi, Publisher uçtan uca)               |
| İçerik hattı (`pipeline/`) | pytest, ruff, mypy (strict)               | 3.739 test (değişmezlik, kaynak kaydı, QA kapıları, morfoloji, bağlantı ve değerlendirme setleri)     |
| Editör ve TS paketleri     | Vitest, ESLint, `axe-core`, `node:sqlite` | Editörde 1.094 test; `anchors`, `search`, `content-schema` ve `test-vectors` paketlerinde 1.500+ test |
| Çapraz doğrulama           | `shared/test-vectors/`                    | `C.UTF-8` ve `tr_TR.UTF-8` altında üç dilde aynı çıktı denetimi                                       |

## 8. Yerel Kurulum ve Çalıştırma

### Ön Koşullar

- Docker Desktop (Compose v2)
- Node.js 24 LTS (`24.15+`) ve `pnpm` (`12.14.0`)
- .NET 10 SDK (`global.json` ile sabitli)
- Python 3.13 ve `uv`

### Ortam Dosyaları ve Altyapı

Örnek yapılandırma dosyaları kopyalanır (`.env` dosyaları depoya girmez):

```powershell
Copy-Item .env.example .env
Copy-Item pipeline\.env.example pipeline\.env
Copy-Item infra\local\s3.example.json infra\local\s3.json
```

PostgreSQL 18 ve yerel SeaweedFS S3 deposu başlatılır:

```powershell
docker compose up -d
docker compose ps
```

İsteğe bağlı olarak API, editör paneli ve yayınlayıcı da konteyner içinde ayağa kaldırılabilir:

```powershell
docker compose --profile app up -d --build
```

### Temel Geliştirme ve Test Komutları

```powershell
# TypeScript çalışma alanı (paketler + editör)
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm dev:editor

# .NET çözümü (API, Domain, Infrastructure, Publisher)
dotnet build server/Mutalaa.slnx
dotnet test --solution server/Mutalaa.slnx
dotnet ef database update --project server/Mutalaa.Infrastructure --startup-project server/Mutalaa.Api

# Python içerik hattı
uv --directory pipeline sync --locked
uv --directory pipeline run pytest
uv --directory pipeline run ruff check .
uv --directory pipeline run mutalaa sources check

# Paket yayını ve doğrulama (dev kanalı)
dotnet run --project server/Mutalaa.Publisher -- publish --flavor dev
dotnet run --project server/Mutalaa.Publisher -- verify --flavor dev
```

## 9. Proje Belgeleri

Ayrıntılı tasarım kararları ve teknik şartnameler `docs/` dizininde tutulur:

- [Belgeler dizini](docs/README.md)
- [Ürün özeti](docs/00-ozet/01-urun-ozeti.md)
- [Karar defteri (tek doğruluk kaynağı)](docs/00-ozet/02-karar-defteri.md)
- [Genel mimari](docs/02-mimari/01-genel-mimari.md)
- [Teknoloji yığını](docs/02-mimari/02-teknoloji-yigini.md)
- [Yerel geliştirme kılavuzu](docs/02-mimari/04-yerel-gelistirme.md)
- [Çapa şeması](docs/03-veri/01-capa-semasi.md)
- [Bağlantı modeli](docs/05-capraz-referans/01-baglanti-modeli.md)
- [Yayın süreci](docs/07-yayin/01-yayin-sureci.md)
- [Test stratejisi](docs/07-yayin/03-test-stratejisi.md)
