# Proje yapısı

> **Sürüm:** 1.18 · **Tarih:** 1 Ocak 2027 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) · [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-09](../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji) · [K-10](../00-ozet/02-karar-defteri.md#k-10--arka-uç) · [K-12](../00-ozet/02-karar-defteri.md#k-12--i̇çerik-hattı-python) · [K-13](../00-ozet/02-karar-defteri.md#k-13--editör-paneli) · [K-14](../00-ozet/02-karar-defteri.md#k-14--web) · [K-17](../00-ozet/02-karar-defteri.md#k-17--arama-sqlite-fts5) · [K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları) · [K-36](../00-ozet/02-karar-defteri.md#k-36--arama-normalizasyonu-ayrıntıları) · [K-32](../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen) · [K-33](../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)

Kod tek depoda durur: TypeScript uygulamaları ve paketleri pnpm + Turborepo ile, .NET projeleri `server/` altındaki çözümle, Python içerik hattı `pipeline/` altında uv ile yönetilir. Bu dosya klasörleri, bağımlılık kurallarını, araçları, kod biçimini, Git kurallarını ve CI iş akışlarını tanımlar.

---

## 1. Dizin ağacı

```
mutalaa/
├─ apps/
│  ├─ mobile/                    Expo uygulaması (ayrıntı: 06-mobil/01-mobil-mimari.md)
│  │  ├─ src/app/                Expo Router rotaları; iş mantığı tutmaz
│  │  ├─ src/features/           reader, crossref (planlı), audio, search, library, notebook,
│  │  │                          settings, storage, onboarding, errors, startup, dev-tools, vitrin
│  │  ├─ src/db/                 DbGate, açılış sırası; içerik bağlantısı, ATTACH, Drizzle bağlantıları ve göçler (user.db, device.db), yazma yardımcısı, uzlaştırma, device.db şeması
│  │  ├─ src/packs/              manifest istemcisi ve doğrulaması, açık anahtarlar, görünürlük, paket doğrulaması (kurulum A29)
│  │  ├─ src/lib/                env, flags, fonts, errors, network, mutex, kv, query, i18n/, telemetry/, theme/, ui/
│  │  ├─ assets/fonts/           statik TTF yazı tipleri ve notices/ bildirimleri
│  │  ├─ assets/db/              gömülü core.db ve core.json (git dışı; fetch-core yazar)
│  │  ├─ scripts/                fetch-core (gömülü core'u imzalı manifestten alır), make-fixture-core, gen-manifest-validator,
│  │  │                          verify, with-flavor, prebuild ve EAS arşivi denetimleri
│  │  ├─ test/                   Jest testleri, test/node/ Node testleri, test/fixtures/ (göç, manifest, yer tutucu core)
│  │  ├─ e2e/                    Maestro akışları (*.yaml; Test stratejisi §9, A33)
│  │  └─ app.config.ts · eas.json · eslint.config.mjs · metro · babel · tailwind · jest · drizzle yapılandırmaları
│  ├─ editor/                    editör paneli (React + Vite; A15)
│  │  ├─ src/app/                yönlendirme (routes.tsx, sekiz rota), oturum, kabuk, QueryClient
│  │  ├─ src/screens/            rota ekranları: ocr/, lemma/, baglanti/, sure-adi/, catalog/ (kaynaklar,
│  │  │                          birimler, yayinlar), giriş, yetki-yok ve hata sayfaları
│  │  ├─ src/review/             ortak inceleme: karar formu, toplu karar, 412 akışı, rozetler, kurallar
│  │  ├─ src/api/                yalnız client.ts ve schema.d.ts (OpenAPI belgesinden üretilir, elle düzenlenmez)
│  │  ├─ src/components/         ortak bileşenler; ui/ altında shadcn (Base UI) bileşenleri
│  │  ├─ src/lib/, src/i18n/     yardımcılar (çalışma anı okuyucuları lib/payload/); Türkçe arayüz metinleri tr*.ts
│  │  ├─ test/                   Vitest testleri, fake-api.ts, fikstürler
│  │  ├─ public/fonts/           AmiriQuran-Regular.ttf ve OFL.txt (kaynak kaydı amiri-quran-font)
│  │  ├─ Dockerfile · nginx.conf · components.json · eslint.config.mjs · vitest.config.ts
│  │  └─ vite.config.ts          /api vekili → http://127.0.0.1:5080 (changeOrigin: false)
│  └─ web/                       Next.js 16; Faz 5'te açılır
├─ packages/
│  ├─ anchors/                   çapa ayrıştırma, biçimlendirme, doğrulama; src/generated/ayet-sayilari.ts (üretilir, elle düzenlenmez)
│  ├─ content-schema/            sql/ (paket DDL'i; sql/paketler.json tür→dosya listesi), manifest.schema.json, src/user/ (user.db Drizzle şeması); test/ (DDL duman testleri ve node:sqlite FTS5 düzeneği, yalnız devDependency)
│  ├─ search/                    Türkçe ve Arapça normalizasyon (src/normalize.ts), Türkçe gövdeleyici (src/stem.ts, `stemTr`), FTS5 sorgu kurucu (src/fts-query.ts, `buildFtsQuery`); src/generated/ic-kesme.ts (üretilir, elle düzenlenmez)
│  ├─ reader-core/               SQL yürütücü arayüzü (src/sql.ts) ve HLC (src/sync/hlc.ts); A24: metin bölme, sayfa eşlemesi ve sayfa modeli, satır eşlemesi ve okuma konumu, meal, adres, âyet bölümleri, içerik sorguları, resolveAnchor; seçim A25'te
│  ├─ player/                    XState oynatıcı makinesi, motor arayüzü
│  └─ ui-tokens/                 renk, tip ölçeği, boşluk jetonları
├─ server/
│  ├─ Mutalaa.slnx · Directory.Build.props · Directory.Packages.props
│  ├─ Mutalaa.Domain/            varlıklar, çapa, derleme türü ve kalite kapısı kuralları (Releases), inceleme ve ikinci onay kuralları (Reviews), değişmez metin kuralı (Content/TextMutability.cs), C# normalizasyon (Text/SearchNormalizer.cs; Text/IcKesme.g.cs üretilir)
│  ├─ Mutalaa.Infrastructure/    EF Core, göçler, Identity, S3, SQLite paket yazıcı; Releases/ (GatePlanner, DataVersions, PackFiles: Yayınlayıcı ve API ortak kullanır)
│  ├─ Mutalaa.Api/               Minimal API
│  │  ├─ Program.cs · appsettings.json · Dockerfile
│  │  ├─ Auth/                   çerez, politikalar (Editor, Admin), DevAutoLogin
│  │  ├─ Endpoints/              auth, users, sources, units, reviews, scans, releases uçları
│  │  ├─ Hosting/                Serilog, OpenAPI, yayın hizmetleri kaydı
│  │  ├─ Paging/                 imleçli sayfalama
│  │  ├─ Problems/               ProblemDetails, hata kodları, yakalayıcılar
│  │  ├─ Releases/               önizleme, önceki paket çözücü, imleç, gizli değer maskeleme
│  │  ├─ Reviews/                inceleme sorguları, karar uygulayıcı, ETag
│  │  ├─ Settings/               ApiOptions, özellik bayrakları
│  │  ├─ Validation/             WritableText (NUL ve eşleşmemiş vekil denetimi)
│  │  ├─ Properties/             launchSettings.json
│  │  └─ openapi/v1.json         derlemede üretilir, depoya girer
│  ├─ Mutalaa.Publisher/         yayın konsolu (Commands/, Pipeline/, Dockerfile)
│  └─ tests/                     Domain, Api ve Publisher test projeleri
├─ pipeline/                     içerik hattı (ayrıntı: 04-icerik/02-icerik-hatti.md)
│  ├─ pyproject.toml · uv.lock · .python-version · mutalaa.toml
│  ├─ sources/                   kaynak kayıtları (`{kimlik}.toml`)
│  ├─ prompts/                   sürümlü yapay zekâ istemleri
│  ├─ stubs/                     tip bilgisi taşımayan paketler için mypy taslakları (snowballstemmer; A05)
│  ├─ src/mutalaa_pipeline/      cli.py (`mutalaa` komutu), staged.py, zincir.py, ingest/, adimlar/,
│  │                             normalize/, anchor/, enrich/, qa/, export/
│  └─ tests/                     birim testleri, test vektörü koşucusu ve fixtures/tanzil/ (dosyadan betikle kesilmiş Tanzil parçaları)
├─ shared/test-vectors/
│  ├─ package.json               JSONL biçim denetimi (Turborepo önbelleği için)
│  ├─ normalize/                 tr.jsonl, ar.jsonl, tr-govde.jsonl
│  ├─ anchors/                   valid.jsonl, invalid.jsonl, compare.jsonl, contains.jsonl, route.jsonl
│  ├─ content-hash/              hash.jsonl
│  ├─ offsets/                   offsets.jsonl (kod noktası ofsetleri, snapSpan)
│  ├─ fts-query/                 query.jsonl
│  ├─ hlc/                       hlc.jsonl (A23; TypeScript koşar, C# ve Python açıkça atlar)
│  ├─ manifest/                  schema.jsonl (A23; TypeScript ve C# koşar, Python açıkça atlar)
│  ├─ successors/                successors.jsonl (A24; yönlendirme ögeleri; TypeScript ve C# koşar, Python açıkça atlar)
│  ├─ extract/                   meal.jsonl (`ex-`), risale-cumle.jsonl (`rc-`; sentetik Risale cümle sınırları); yalnız Python koşar
│  ├─ mushaf-a/                  cizim.jsonl (`ma-`; kapalı çizim listesi), yerlesim.jsonl (`my-`; satır geometrisi) (A26; Python ve TypeScript koşar, C# açıkça atlar)
│  └─ arama/                     olcum.jsonl (arama ölçüm kümesi; vektör koşucuları okumaz)
├─ shared/data/                  ayet-sayilari.json (114 eleman; Tanzil üst verisinden üretilir, A04; üç kopyası src/generated/ayet-sayilari.ts, anchor/ayet_sayilari.py, Anchors/AyetSayilari.g.cs)
│                                ic-kesme.txt (iç kesme listesi, A05; kopyaları packages/search/src/generated/ic-kesme.ts ve Text/IcKesme.g.cs `uv run mutalaa export ic-kesme` ile üretilir; Python dosyayı doğrudan okur)
│                                sure-adlari.json (114 kayıt; Çapa şeması §12; A11'de gelir)
├─ infra/local/                  yerel konteyner yapılandırması (s3.example.json; s3.json git dışı)
├─ data/                         git dışı: raw/, gelen/, staged/, ocr/, gold/, llm-cache/, reports/, logs/, packs/, backups/ (§1.1)
├─ docs/                         proje belgeleri (eski adıyla mutalaa-docs); Claude Code rehberi docs/10-claude-code/
├─ scripts/                      backup-db.ps1, restore-db.ps1, test-db.ps1, lan-ip.ps1, nightly.ps1 (gerçek Tanzil verisiyle yerel gece koşusu)
│  ├─ sql/                       unit-redirect.sql (çapa yönlendirmesi yazma betiği; Editoryal veritabanı §4.1)
│  ├─ fonts/                     yazı tipi indirme ve denetim betikleri; kod_noktasi_kapsami.py (kod noktası kapsamı, A24)
│  └─ ci/                        CI yardımcıları (A08): list-licenses.mjs, pr-title.mjs ve *.test.mjs testleri
├─ CLAUDE.md · .claude/          Claude Code kiti: kılavuz, ajanlar, beceriler, kurallar, hook'lar (K-31)
├─ .tmp/                         git dışı geçici dosyalar ve Claude Code plan dosyaları
├─ .github/                      CI (§7)
│  ├─ workflows/                 ci-ts.yml, ci-dotnet.yml, ci-pipeline.yml, ci-workflows.yml, pr-title.yml, eas-build.yml, nightly.yml
│  └─ dependabot.yml             haftalık gruplu bağımlılık güncellemesi (Teknoloji yığını §4.2)
├─ docker-compose.yml · .env.example · .dockerignore
├─ package.json · pnpm-workspace.yaml · turbo.json · tsconfig.base.json   (.npmrc yalnız gerekirse, K-32)
├─ eslint.config.mjs · .prettierrc.json · .editorconfig · .gitattributes · .gitignore
└─ global.json · .nvmrc · .config/dotnet-tools.json
```

Mobil özellik klasörlerinin iç düzeni ve rotalar [Mobil mimari](../06-mobil/01-mobil-mimari.md) bölüm 3 ve 4'te, hattın modülleri ve komutları [İçerik hattı](../04-icerik/02-icerik-hatti.md) dosyasındadır.

Hat paketinde `normalize/` ve `anchor/` yaprak kitaplıktır: TypeScript ve C# karşılıklarıyla aynı rolü taşır ve aynı test vektörlerine bağlıdır. Kaynağa özgü adım kodu (`normalize --source`, `anchor --source`; staged okuma ve yazma, parmak izi, manifest, komut gövdesi) `adimlar/` altındadır ve kitaplıkları kullanır, tersi olmaz. `staged.py` (`units.jsonl` okuma ve yazma) ve `zincir.py` (`ingest → normalize → anchor` zincirini bulma ve doğrulama) `normalize`, `anchor` ve `qa` adımlarının ortak yardımcılarıdır. `qa/` altında `run.py` (`qa run`), `rapor.py` (rapor okuma ve kabul kararı), `vektorler.py` (G-NOR koşucusu) ve `checks/` (kaynağa özgü kapılar), `export/` altında `pg.py`, `test_vectors.py`, `tanzil_ornekleri.py`, `fts_ornekleri.py`, `ayet_sayilari.py` ve `ic_kesme.py` bulunur; modül tablosu İçerik hattı §2'dedir.

Editörün sekiz rotası vardır ([K-13](../00-ozet/02-karar-defteri.md#k-13--editör-paneli); `apps/editor/src/app/routes.tsx` içindeki `ROUTE_PATHS`): `giris`, `kuyruk/ocr`, `kuyruk/lemma`, `kuyruk/baglanti`, `kuyruk/sure-adi`, `kaynaklar`, `birimler` ve `yayinlar`. `giris` dışındakiler oturum ister; oturumsuz istek `/giris?sonraki=…` adresine yönlenir. Ayrıca rol eksikliğini gösteren `/yetki-yok` sayfası vardır (rota sayısına girmez). Kuyruk rotaları [Backend API](./05-backend-api.md#41-i̇nceleme-kuyrukları) §4.1'deki inceleme kuyruklarını şöyle karşılar: `kuyruk/ocr` OCR ve metin düzeltmelerini (`unit` + `metin`), `kuyruk/lemma` kelime anlamı taslaklarını ve lemma durumunu (`lemma_gloss`, `lemma`), `kuyruk/baglanti` bağlantı adaylarını (`xref`), `kuyruk/sure-adi` sure adı adaylarını (`surah_alias`) gösterir. `quran_word_fix` kartları A17'de `kuyruk/lemma` içine girer; Türkçe kelime → Arapça kök eşlemeleri (`tr_root_index`, `tr_form`) A18'dedir. `kaynaklar` kuyruk değildir: kaynak kayıtlarını (ad, sürüm, adres, atıf satırı, birim sayısı) salt okunur listeler; `birimler` birim arama ve ayrıntısı, `yayinlar` kalite kapısı raporu ve yayın eylemleridir. Çözüldü (10 Kasım 2026, [BÇ-12](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler)): `surah_alias` için sekizinci rota `kuyruk/sure-adi` açıldı; `quran_word_fix` ayrı rota almaz. Geliştirmede panel `http://127.0.0.1:5173` adresinden açılır; Vite `/api` isteklerini `http://127.0.0.1:5080` adresindeki API'ye aktarır ve `changeOrigin` kapalıdır (`Host` panelin kendi adresi kalır; API çerezi ve `DevAutoLogin` Host denetimi tarayıcıyla aynı kökeni görür).

### 1.1 `data/` klasörü

| Alt klasör | İçerik | Yedek |
|---|---|---|
| `raw/` | İçerik hattının `gelen/` altından aldığı kaynak dosyalar ve tarama görselleri; değişmez, yalnız hat yazar | Evet; boyutu yüzünden git dışındadır, hattın bütün çıktıları buradan yeniden üretilir |
| `gelen/` | Claude Code'un indirdiği kaynak dosyalar ve taramalar. Her kaynak `gelen/<kaynak>/<YYYY-AA-GG>/` altında yeni boş klasöre iner; adres ve tarih aşama dosyasının `.0` adımına yazılır, SHA-256 klasördeki `SHA256SUMS` dosyasındadır. `ingest` dosyaları `raw/` altına alır ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 2) | Hayır; kopyası `raw/` altındadır (özet orada `fetch.json` içindedir), adres kaynak kaydındadır |
| `staged/`, `reports/` | Hat modüllerinin ara çıktıları ve nitelik raporları | Hayır; yeniden üretilir |
| `ocr/` | Sayfa başına OCR çıktısı ve koordinatlar ([İçerik hattı](../04-icerik/02-icerik-hatti.md) §5) | Hayır; `raw/` taramalarından yeniden üretilir, model yanıtları `llm-cache/` altındadır |
| `gold/` | Altın metinler (OCR örneklemi, ör. `gold/elmalili-ocr/`) ve altın setler (bağlantı, kök); kişilerin elle hazırladığı ölçüm verisi | Evet; insan emeğidir ve yeniden üretilemez. Yedek betiği arşivler ([Yerel geliştirme](./04-yerel-gelistirme.md) §9) |
| `llm-cache/` | Yapay zekâ taslak yanıtlarının önbelleği | Evet; yeniden üretmek ücretlidir |
| `logs/` | Hat çalıştırma günlükleri (`{run_id}.jsonl`) | Hayır; tanı içindir |
| `packs/` | Yayınlayıcı çıktısı (`{release}/` altında paketler, kalite kapısı raporu) | Hayır; yeniden üretilir |
| `backups/` | `pg_dump` dosyaları ve `gold/` arşivleri | Evet; bilgisayar dışına da kopyalanır ([Yerel geliştirme](./04-yerel-gelistirme.md) §9) |

### 1.2 Test vektörü biçimi

Her dosya JSONL'dir: UTF-8, BOM yok, LF satır sonu, satır başına bir JSON nesnesi. Python, TypeScript ve C# koşucuları aynı dosyaları okur. Bazı dosyalar her dilde koşmaz: `hlc/hlc.jsonl` yalnız TypeScript'te, `manifest/schema.jsonl` ile `successors/successors.jsonl` TypeScript ve C#'ta koşar (hat yönlendirme okumaz); öteki koşucular açıkça atlar. `fts-query/query.jsonl` yalnız TypeScript'te koşar (sorgu kurucu `packages/search` içindedir; Python ve C# koşucuları dosyayı açıkça atlar), `normalize/tr-govde.jsonl` TypeScript ve Python'da koşar (C# gövdeleme yapmaz, açıkça atlar), `extract/` altındaki dosyalar yalnız Python'da koşar (çıkarım ve cümle sınırları yalnız hatta hesaplanır; `extract/meal.jsonl` K-49 madde 13, `extract/risale-cumle.jsonl` K-52 madde 8; TypeScript ve C# koşucuları gerekçeli atlama kaydıyla geçer, ör. `VectorCoverageTests.cs`), `mushaf-a/` altındaki iki dosya Python ve TypeScript'te koşar (hat ölçer, uygulama çizer; sunucu sayfa çizmediği için C# bilinçle atlar; [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)). `extract/risale-cumle.jsonl` sentetik cümlelerden oluşur ve Risale cümle ayırıcısının (`anchor/cumle.py`, `CUMLE_SURUMU` 1.0) sınırlarını kodlar; kod noktası aralığı yarı açıktır. Atlama gerekçeli listede durur (`pipeline/tests/vektor_dosyalari.py`, `server/tests/Mutalaa.Domain.Tests/VectorCoverageTests.cs`); biçim denetimi (`shared/test-vectors/scripts/check-lib.mjs`) her dosyayı kendi türüne göre sınar. Listede olmayan yeni `.jsonl` dosyası pytest ve xUnit'i kırar. Vektörlerin hesaplanan alanları (`codepoints`, `utf16`, `cp_to_utf16`, `sha256`) ve sınır satırları `uv run mutalaa export test-vectors` ile üretilir; anlamsal beklentiler elle yazılır ve gözden geçirilir ([İçerik hattı](../04-icerik/02-icerik-hatti.md) §4). `--check` kipi diskle karşılaştırır. Âyet sayısı dizisi `uv run mutalaa export ayet-sayilari` ile üretilir (A04). Normalizasyon vektörlerinde (`normalize/tr.jsonl`, `normalize/ar.jsonl`) `expected` tamamen elle yazılır; üreteç yalnız biçimi, `\u` kaçışını ve kimlik düzenini denetler (A05). İstisna: `ar.jsonl` içindeki `ar-tz-NNNN` satırları [Arama](../03-veri/05-arama-fts5.md) §1.5 Arapça tablosunun Tanzil Uthmani dilimleridir ve `uv run mutalaa export test-vectors --tanzil-ornekleri` ile baştan üretilir (`input` Tanzil baytları, `expected` tablonun `ar` sütunu, `note` kaynak ve çapa; A10.7). `fts-query/query.jsonl` içindeki `fq-ar-NNNN` satırları [Arama](../03-veri/05-arama-fts5.md) §3 tablosunun Arapça sorgularıdır ve `uv run mutalaa export test-vectors --fts-ornekleri [--check]` ile baştan üretilir; `fq-NNNN` satırları elle yazılır ve bayt bayt korunur. `tr-govde.jsonl` gövdeleyici (`stemTr`, Snowball) çıktısını kilitler; `fts-query` vektörlerindeki gövdeler ise girdideki `stems` eşlemesinden gelen sabit yer tutuculardır. İç kesme listesi kopyaları `uv run mutalaa export ic-kesme [--check]` ile üretilir. Bir normalizasyon kuralı değişmeden önce o kuralı gösteren vektör eklenir.

Kimlik önekleri: `tr-` ve `ar-` (`normalize/`, ayrı iki dizi; Tanzil'den kurulan Arapça satırlar `ar-tz-`); `an-` (`anchors/valid` ve `anchors/invalid` tek ortak dizi), `cm-` (`compare`), `ct-` (`contains`), `ro-` (`route`), `of-` (`offsets`), `ch-` (`content-hash`), `tg-` (`normalize/tr-govde`; TypeScript ve Python koşar, C# atlar), `fq-` (`fts-query`; yalnız TypeScript koşar; Arapça satırlar `fq-ar-`), `ex-` (`extract/meal.jsonl`; yalnız Python koşar), `rc-` (`extract/risale-cumle.jsonl`; yalnız Python koşar), `hlc-` (`hlc/hlc.jsonl`; yalnız TypeScript koşar), `sc-` (`successors/successors.jsonl`; TypeScript ve C# koşar), `ma-` (`mushaf-a/cizim.jsonl`) ve `my-` (`mushaf-a/yerlesim.jsonl`; ikisini Python ve TypeScript koşar). `manifest/schema.jsonl` satırları numara yerine durumu anlatan ad taşır (ör. `gecerli-…`, `imza-…`). Üretilen sınır satırları `an-s…` ve `an-u-…` kimliklidir. Hata önceliğini sınayan çok ihlalli satırlar `invalid` içindedir ([K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları)).

```json
{"id":"tr-0001","input":"Işık","expected":{"dar":"ışık","genis":"isik"},"note":"I → ı"}
{"id":"tr-0015","input":"IŞIK","expected":{"dar":"ışık","genis":"isik"},"note":"büyük harf I → ı (Test stratejisi 2)"}
{"id":"ar-0001","input":"بًب","expected":"بب","note":"U+064B (silme aralığının başı) silinir, harfler birleşir"}
```

Beklenen değerler [Arama](../03-veri/05-arama-fts5.md) ve [Çapa şeması](../03-veri/01-capa-semasi.md) kurallarından gelir; yukarıdaki satırlar gerçek vektörlerdir ve biçimi gösterir. `ar-0001` … `ar-0062` satırları sentetik `\u` dizileridir (Kur'an metni değildir; A05); `ar-tz-` satırlarının girdisi Tanzil Uthmani'nin baytlarıdır (A10.7). `note` isteğe bağlıdır; `expected` dosyaya göre bir değer ya da nesnedir (ör. Türkçe dosyada `dar` ve `genis`). `arama/olcum.jsonl` vektör değil, arama ölçüm kümesidir: satır alanları `id`, `kategori`, `sorgu`, `beklenen` ([Arama](../03-veri/05-arama-fts5.md) §6); vektör koşucuları bu klasörü okumaz. `offsets/` dosyası en az bir Temel Çok Dilli Düzlem (BMP) dışı karakter içerir, çünkü JavaScript ve C# dizeleri UTF-16'dır ve ofsetler kanonik metnin kod noktalarıdır. Tanzil metni NFC'ye çevrilmeden saklandığı için ([K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması)) `content-hash/` dosyası NFC olmayan bir Arapça dizi de içerir; böylece bir uygulamanın metni sessizce normalize etmesi testte yakalanır.

## 2. Bağımlılık kuralları

```mermaid
flowchart LR
  subgraph TS["TypeScript"]
    MOB["apps/mobile"] --> RC["reader-core"]
    MOB --> PL["player"]
    MOB --> UT["ui-tokens"]
    MOB --> CS["content-schema"]
    MOB --> SE
    EDI["apps/editor"] --> AN["anchors"]
    EDI --> SE["search"]
    EDI --> UT
    RC --> AN
    RC --> SE
    RC --> CS
    CS --> AN
    CS -.->|"yalnız devDependency (test)"| SE
    PL --> AN
  end
  subgraph NET[".NET"]
    API["Mutalaa.Api"] --> INF["Mutalaa.Infrastructure"]
    PUB["Mutalaa.Publisher"] --> INF
    INF --> DOM["Mutalaa.Domain"]
  end
  TV[("shared/test-vectors")] -.-> SE
  TV -.-> AN
  TV -.->|"yalnız devDependency (test)"| CS
  TV -.->|"yalnız devDependency (test)"| RC
  TV -.-> DOM
  TV -.-> PY["pipeline"]
  CS -.->|"sql/ DDL"| PUB
```

1. `apps/*` paketlere bağlanır; paketler uygulamalara bağlanmaz. Uygulamalar birbirine bağlanmaz.
2. `packages/*` içinde `react-native`, `expo-*`, `next` ve DOM API'si kullanılmaz. Platform işi arayüzle içeri verilir: `player` bir ses motoru arayüzü, `reader-core` bir SQL yürütücüsü alır.
3. `anchors` ve `search` yaprak pakettir; başka iç pakete bağlanmaz. Yaprak olmayan paketlerin yaprağa bağlanması serbesttir; `search` hiçbir iç pakete bağlanmaz, yani `content-schema → search` kenarı bu kuralı bozmaz. Test-only kenarlar: `content-schema`, Node `node:sqlite` FTS5 deneme düzeneği (A12.5) için `@mutalaa/search` ve `@mutalaa/test-vectors` paketlerine yalnız `devDependencies` ile bağlanır; çalışma zamanı bağımlılığı olamaz ve `tsconfig.build.json` yalnız `src` derler. `reader-core`, HLC ve `successors` vektörleri için `@mutalaa/test-vectors` paketine yalnız `devDependencies` ile bağlanır. `packages/anchors/test/graph.test.ts` izin verilen kenar listesini kilitler.
4. Döngüsel bağımlılık yasaktır.
5. `Mutalaa.Domain` başka projeye ve altyapı paketine (EF Core, Npgsql, AWS) bağlanmaz. `Mutalaa.Api` ile `Mutalaa.Publisher` birbirine bağlanmaz.
6. Hat modülleri veriyi `data/staged/` ve PostgreSQL üzerinden devreder. Ortak yardımcılar (`config`, `db`, `logs`) hat adımlarına bağlanmaz: yalnız yaprak modül `export/ortak.py` (hata türü, depo kökü, katı JSON) içe aktarılır ve `db` ayrıca `config`'e bağlanır. `normalize/` ve `anchor/` yaprak kitaplıktır (kural 3'ün Python karşılığı): kendi paketi dışında hiçbir hat modülünü (`export`, `cli`, `runctx`, `staged`, `zincir`, `adimlar`, `qa` …) içe aktarmaz. İki kural `tests/test_yaprak_kitapliklar.py` ile sınanır. Kaynağa özgü adım kodu `adimlar/` altındadır ve bu kitaplıkları kullanır. `staged.py` ve `zincir.py` yalnız `normalize`, `anchor` ve `qa` adımlarının ortak okuma ve zincir yardımcılarıdır; veritabanına dokunmaz. Ortak sabitler (`units.jsonl` ve `notice.txt` adları, SHA-256 ve `run_id` desenleri) yalnız `lineage.py` içinde tanımlıdır.
7. Diller arası sözleşmeler dört dosya türüdür: test vektörleri, OpenAPI belgesi (`server/Mutalaa.Api/openapi/v1.json`), manifest şeması (`packages/content-schema/manifest.schema.json`) ve paket DDL'i (`packages/content-schema/sql/`).

Editörün bugünkü bağımlılıkları yalnız `@mutalaa/anchors` ve `@mutalaa/search`'tür (`workspace:*`); diyagramdaki `ui-tokens` kenarı A22'den sonra bağlanır. `apps/editor/test/deps.test.ts` bunu kilitler: yalnız bu iki iç paket, dış paketlerin hepsi tam sürüm (`^` ve `~` yok), platform paketi (`react-native`, `expo`, `next`) ve `react-router-dom` yok, Radix yok (`radix-ui`, `@radix-ui/*`; taban kitaplık `@base-ui/react`), `src/api` altında yalnız `client.ts` ve `schema.d.ts`.

Editör testleri Vitest, Testing Library ve axe-core ile yazılır (jsdom ortamı); ağ taklidi için MSW kullanılmaz: `test/fake-api.ts` tipli `ok` ve `problem` yardımcılarıyla sahte `fetch` kurar ve işlenmemiş istek testi düşürür. Fikstürler üretilmiş API tipleriyle `satisfies` edilir ve metinleri sentetiktir. `color-contrast` ve `target-size` kuralları jsdom'da ölçülemediği için axe'te kapalıdır; kontrast elle denetlenir ([A15](../10-claude-code/asamalar/A15-editor-paneli.md)).

Denetim: TypeScript tarafında ESLint `no-restricted-imports` ve `no-restricted-syntax` ([Mobil mimari](../06-mobil/01-mobil-mimari.md) aynı kuralları kullanır; [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 9); .NET tarafında proje başvuruları ve Domain derlemesinin başvuru listesini sınayan bir mimari testi; Python tarafında içe aktarma testleri: `test_normalize_unit.py` (`normalize` paketi `export` ve `cli` içe aktarmaz), `test_export_vectors.py` (vektör üreteci `normalize` ve `anchor` içe aktarmaz) ve `test_tekil_tanimlar.py` (ortak sabitlerin tek tanımı, AST taraması).

## 3. Paylaşılan ve platforma özgü kod

| Konu | Paylaşılan (yer) | Platforma özgü |
|---|---|---|
| Çapa grameri | `packages/anchors`, `Mutalaa.Domain/Anchors`, `mutalaa_pipeline.anchor` | — |
| Normalizasyon ve FTS sorgusu | `packages/search`, `Mutalaa.Domain/Text`, `mutalaa_pipeline.normalize` | — |
| Paket şeması | `packages/content-schema/sql` | Bağlantı ve ATTACH yönetimi (`apps/mobile/src/db`) |
| Manifest tipi ve görünürlük kuralı | Şema `content-schema`; C# kuralı `Mutalaa.Domain/Releases` | `apps/mobile/src/packs/visibility.ts` |
| Okuma mantığı | `packages/reader-core` | Mushaf A, B, C çizimi, jestler, sayfalayıcı |
| Ses durum makinesi | `packages/player` | expo-audio motoru (mobil); HTMLAudioElement (web, sonra) |
| Tasarım jetonları | `packages/ui-tokens` | NativeWind teması, Tailwind teması |
| Arayüz bileşenleri | — | React Native Reusables (mobil); shadcn/ui (editör, web) |
| Dosya, indirme, depolama | — | expo-file-system (mobil) |

## 4. Araçlar

### 4.1 pnpm ve Turborepo

```yaml
# pnpm-workspace.yaml (özet)
packages:
  - apps/*
  - packages/*
  - shared/test-vectors

saveExact: true            # dış bağımlılıklar tam sürümle yazılır (editör testi kilitler)
overrides:
  'drizzle-orm>expo-sqlite': '-'
peerDependencyRules:
  allowedVersions:
    'openapi-typescript>typescript': '6'
    'eslint-plugin-jsx-a11y>eslint': '10'
minimumReleaseAgeExclude:
  - '@testing-library/user-event@14.6.9'
  # … ve A22'de alınan Expo SDK 58 yamaları
```

`saveExact` (A15) `pnpm add` komutunun `^` yazmasını önler; kilit dosyası yine tam sürümleri taşır. `peerDependencyRules.allowedVersions` iki eş bağımlılık uyarısını gerekçeyle kapatır: `openapi-typescript` 7.13.0 `typescript ^5.x` ister, depo `~6.0.3` kullanır (araç yalnız OpenAPI belgesini okur; `gen:api` ve CI "Editor API client is current" adımı sınar); `eslint-plugin-jsx-a11y` 6.10.2 eş bağımlılık olarak ESLint 9'a kadar yazar, depo ESLint 10 kullanır (kurallar A15.1'de ESLint 10'da çalıştı). `overrides` `drizzle-orm`'un isteğe bağlı `expo-sqlite` eş bağımlılığını kaldırır; yoksa `content-schema` üzerinden ikinci bir `expo` ve `react-native` kopyası gelir (A23). `minimumReleaseAgeExclude` pnpm 12'nin yeni sürümleri bekleten `minimumReleaseAge` ayarının istisnalarıdır: `@testing-library/user-event` 14.6.9 (A15 Tedarik) ve 22 Aralık 2026 tarihli Expo SDK 58 yamaları (A22). Yeni istisna ve kural gerekçesiyle yazılır.

`node_modules` düzeni pnpm'in izole varsayılanıdır ([K-32](../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen)); Expo SDK 54'ten beri izole kurulumu destekler. Metro ile sembolik bağ sorunu çıkarsa yedek, `pnpm-workspace.yaml` içine `nodeLinker: hoisted` yazmaktır ve `/karar` ister. `nodeLinker` ayarı `.npmrc` dosyasından okunmaz. `.npmrc` yalnız kimlik doğrulama, kayıt defteri ya da sertifika gerekirse açılır. Paket adları `@mutalaa/<klasör>` biçimindedir; iç bağımlılıklar `workspace:*` ile yazılır.

pnpm npm ile kurulur, Corepack kullanılmaz. Sürüm kök `package.json` içinde yalnız `devEngines.packageManager` ile tam sürüm olarak sabitlenir (A02'de 12.14.0); `packageManager` alanı yazılmaz (K-32).

```json
{
  "name": "mutalaa",
  "private": true,
  "devEngines": {
    "packageManager": { "name": "pnpm", "version": "<kurulu tam sürüm>" }
  },
  "scripts": {
    "build": "turbo run build",
    "dev:editor": "turbo run dev --filter=@mutalaa/editor --ui=stream",
    "dev:mobile": "pnpm --filter @mutalaa/mobile start",
    "lint": "turbo run lint",
    "typecheck": "turbo run typecheck",
    "test": "turbo run test",
    "format": "prettier --write ."
  }
}
```

```json
{
  "globalDependencies": ["tsconfig.base.json", "eslint.config.mjs", ".prettierrc.json"],
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "typecheck": { "dependsOn": ["^build"] },
    "lint": {},
    "test": { "dependsOn": ["^build"], "env": ["LANG", "LC_ALL"] },
    "dev": { "dependsOn": ["^build"], "cache": false, "persistent": true }
  }
}
```

`dev` görevi `^build` ister (A15): editör `@mutalaa/anchors` ve `@mutalaa/search` paketlerinin derlenmiş çıktısını kullanır; bu yüzden `pnpm dev:editor` önce bağımlı paketleri derler ve `--ui=stream` ile çıktıyı düz akıtır. Editörün `turbo.json` dosyası kökü genişletir (`"extends": ["//"]`) ve `build` görevine `env: ["VITE_*"]` ekler.

`turbo.json` içindeki `globalDependencies` ile kök yapılandırma dosyaları (`tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`) Turborepo önbelleğine girdi olur; ESLint, tsconfig ya da Prettier kuralı değişince önbellek geçersiz sayılır.

`test` görevi `env: ["LANG", "LC_ALL"]` bildirir. Bildirilmezse yerel ayar karşıtı koşu önbellekten gelir: A08'de `--dry=json` özetleri eski `turbo.json`'da `C.UTF-8` ve `tr_TR.UTF-8` için aynı çıktı (`LANG` yerleşik geçiş listesindeydi ama önbellek anahtarına girmiyor, `LC_ALL` ise süzülüyordu), yenisinde farklı çıktı. Bu yüzden `globalEnv: ["LANG"]` önerisi kalktı. Ayrıntı: [A08 aşama kaydı](../10-claude-code/asamalar/A08-ci-is-akislari.md#aşama-kaydı-2026-10-27).

`shared/test-vectors` bir çalışma alanı paketidir ve `build` görevi JSONL biçimini denetler. `search`, `anchors`, `content-schema` ve `reader-core` bu pakete geliştirme bağımlılığı olarak bağlanır (`content-schema` ayrıca `search` paketine yalnız geliştirme bağımlılığı olarak bağlanır, kural 3). Böylece bir vektör değişince Turborepo bu paketlerin test önbelleğini geçersiz sayar.

### 4.2 .NET

- `global.json` SDK'yı `10.0.100` ve `rollForward: latestFeature` ile sabitler. Aynı dosyada `"test": { "runner": "Microsoft.Testing.Platform" }` yazılıdır: `dotnet test` MTP kipinde koşar ve çözüm yolu `--solution` ile verilir (`dotnet test --solution server/Mutalaa.slnx`). Test projeleri `xunit.v3` 4.x kullanır; `Microsoft.NET.Test.Sdk` ve `xunit.runner.visualstudio` eklenmez ([K-33](../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)).
- `server/Directory.Build.props` ortak ayarları taşır (hedef `net10.0`, `Nullable`, uyarıların hata sayılması, kilit dosyası); içerik [Backend API](./05-backend-api.md) bölüm 2'dedir.
- `server/Directory.Packages.props` bütün NuGet sürümlerini tek yerde tutar.
- `dotnet-ef` yerel araçtır: `dotnet new tool-manifest` ve `dotnet tool install dotnet-ef` bir kez çalıştırılır; diğer geliştiriciler `dotnet tool restore` kullanır.
- Çözüm dosyası XML biçimli `Mutalaa.slnx`'tir; `.sln`'e geçilmez. Çözüldü (21 Ekim 2026, [K-33](../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)): `dotnet new sln` .NET 10'da `.slnx` üretir; `restore`, `build`, `test` ve `format` `.slnx` ile SDK 10.0.402'de çalışıyor. IDE desteği Doğrulanacak: kaynaklar çelişkili (VS Code C# Dev Kit için `dotnet.defaultSolution` ayarı gerekebilir; Rider ve Visual Studio 17.14+ destekler). Kullanıcının IDE'sinde ilk açılışta denenir.

### 4.3 uv

`pipeline/pyproject.toml` ve `mutalaa.toml` [İçerik hattı](../04-icerik/02-icerik-hatti.md) §3'tedir: Python `>=3.13,<3.14`, komut `mutalaa` (`mutalaa_pipeline.cli:app`), isteğe bağlı bağımlılık grupları `arapca` (CAMeL Tools), `turkce` (zeyrek) ve `gomme` (sentence-transformers). `uv sync --frozen --extra arapca` kilit dosyasından birebir kurar; komutlar `uv run mutalaa …` ile çalışır. Geliştirme araçları (`pytest`, `ruff`, `mypy`) geliştirme bağımlılığıdır.

## 5. Lint ve biçim

| Dil | Seçim | Gerekçe | Reddedilen |
|---|---|---|---|
| TypeScript | ESLint (düz yapılandırma) + Prettier | Depo ESLint 10 kullanır. React Hooks kuralları eklentiyle, katman, tek sahip ve Türkçe yerel ayar kuralları `no-restricted-imports` ile `no-restricted-syntax` seçicileriyle yazılır. Mobil uygulama kendi düz yapılandırmasını kullanır; `eslint-config-expo` eklentileri ESLint'in en çok 9'unu destekler ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 9) | Biome: tek ve hızlı araç, ama bu eklentilerin karşılığı yok. Faz 5'te yeniden değerlendirilir |
| C# | `dotnet format` + `.editorconfig` + .NET çözümleyicileri | SDK ile gelir. CA1304, CA1305, CA1307, CA1309, CA1310 ve CA1311 kültüre duyarlı çağrıları derlemede durdurur | StyleCop: ek kural seti gerekmiyor |
| Python | `ruff check` + `ruff format`; tip denetimi `mypy` | Tek araç; Black, isort ve flake8'in işini görür | Black (eski plan) |

```js
// eslint.config.mjs (özet)
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default defineConfig([
  { ignores: ['**/dist/**', '**/.expo/**', 'apps/mobile/android/**', 'apps/mobile/ios/**'] },
  tseslint.configs.recommended,
  {
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "CallExpression[callee.property.name=/^toLocale(Upper|Lower)Case$/][arguments.length=0]",
          message: "Yerel ayarı açıkça verin ya da packages/search içindeki kültürsüz eşlemeyi kullanın." },
        { selector: "CallExpression[callee.property.name='localeCompare'][arguments.length<2]",
          message: "Türkçe sıralama için Intl.Collator('tr'), diğer durumlarda sıralı karşılaştırma kullanın." },
      ],
    },
  },
  {
    files: ['packages/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['react-native', 'react-native-*', 'expo', 'expo-*', 'next', 'next/*'] }],
    },
  },
  prettier,
]);
```

**Windows tuzağı.** Proje yolundaki "İ" (U+0130, `MEHMET SAİD`) yüzünden kök yapılandırmada `files: ['packages/**/*.ts']` gibi glob'lar Windows'ta eşleşmez (Node `path.relative` sonucu glob ile uyuşmuyor). Bu yüzden kural kökte glob ile değil, her paketin kendi `eslint.config.mjs` dosyasında uygulanır: paket dosyası kökteki `baseConfig` ve `packageImportRules({leaf})` yardımcılarını `files: ['**/*.ts']` ile çağırır. Yeni paket açılırken kendi `eslint.config.mjs` dosyası unutulmamalıdır; yoksa paket kuralsız kalır. Ayrıntı: `windows-sorun` becerisi. Yukarıdaki özet kuralların içeriğini gösterir; `files` değerleri bu nedenle pakette `**/*.ts` olur.

**Uygulama kuralları (A15).** Kök `eslint.config.mjs` `baseConfig` ve `packageImportRules` yanında iki dışa aktarım daha verir; ikisi de mevcut davranışı değiştirmez:

- `localeRestrictedSyntax`: yukarıdaki iki yerel ayar seçicisinin listesi. `no-restricted-syntax` kuralı yenisi gelince eskisini değiştirir (birleştirmez); bu yüzden uygulama yapılandırması listeyi açarak (`...localeRestrictedSyntax`) kendi seçicilerini ekler.
- `appImportRules({ allow })`: `.ts` ve `.tsx` dosyalarında `react-native`, `expo-*`, `next` ve `react-router-dom` yasaktır; `@mutalaa/*` içinden yalnız `allow` listesindeki paketler alınabilir (editörde `@mutalaa/anchors` ve `@mutalaa/search`). Node modülleri (`node:*`, `fs`, `path` …) yalnız test ve yapılandırma dosyalarında serbesttir.

`apps/editor/eslint.config.mjs` bunlara react-hooks 7, react-refresh (`allowExportNames`: `loader`, `Component`, `ErrorBoundary`, `HydrateFallback`, `handle`) ve jsx-a11y önerilen kümesini ekler. Test ve `src/i18n/` dışındaki `.ts` ve `.tsx` dosyalarında yerel ayar seçicileri, `.normalize(` çağrısı (Kanonik metin istemcide normalize edilmez, K-26) ve `\d` düzenli ifadesi yasaktır (`[0-9]` kullanılır). `.tsx` dosyalarında ayrıca JSX içine sabit metin ile `aria-label`, `title`, `placeholder` ve `alt` içinde sabit metin yazmak yasaktır: görünen metin `src/i18n/tr*.ts` dosyalarından gelir. `src/components/ui/` (shadcn'in yazdığı dosyalar) için `react-refresh/only-export-components` ve `jsx-a11y/label-has-associated-control` kapalıdır.

Windows'taki yol kayması yalnız `files` glob'larını değil, kökteki `ignores: ['**/dist/**', …]` kalıbını da etkiler (A15'te deneyle görüldü): `eslint .` derleme çıktısını da tarardı. Bu yüzden editörün `lint` betiği hedefleri açıkça verir (`eslint src test vite.config.ts vitest.config.ts eslint.config.mjs`). Kuralların kendisi `eslint --stdin --stdin-filename src/a.tsx` ile örnek kodlar üzerinde sınanabilir (A15'te 23 örnek vaka).

Mobil uygulama (`apps/mobile/eslint.config.mjs`) bu yapılandırmanın `baseConfig` değerine React Hooks, katman ve tek sahip kurallarını, sabit renk ve sabit metin yasağını ekler; `eslint-config-expo` kullanılmaz ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 9). Prettier ayarı: `{ "printWidth": 100, "singleQuote": true, "trailingComma": "all", "endOfLine": "lf" }`.

```ini
# .editorconfig (özet)
root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
indent_style = space
indent_size = 2
trim_trailing_whitespace = true

[*.{cs,csproj,props,py}]
indent_size = 4

[*.cs]
dotnet_diagnostic.CA1304.severity = error
dotnet_diagnostic.CA1305.severity = error
dotnet_diagnostic.CA1307.severity = error
dotnet_diagnostic.CA1309.severity = error
dotnet_diagnostic.CA1310.severity = error
dotnet_diagnostic.CA1311.severity = error

[*.{ps1,cmd}]
end_of_line = crlf
```

```gitattributes
# .gitattributes
* text=auto eol=lf
*.ps1 text eol=crlf
*.cmd text eol=crlf
*.db binary
*.png binary
*.jpg binary
*.ttf binary
*.otf binary
*.woff2 binary
*.mp3 binary
```

Python için `pyproject.toml` içinde `[tool.ruff] target-version = "py313"`, `line-length = 100`, `[tool.ruff.lint] select = ["E", "F", "W", "I", "UP", "B", "SIM", "RUF"]` ve `[tool.ruff.format] line-ending = "lf"` yazılır.

## 6. Git kuralları

- **Gövde tabanlı geliştirme.** `main` her zaman derlenir; CI yeşil olmadan birleştirme yapılmaz. GitHub Free planında özel depoda dal koruması ve kurallar (rulesets) yoktur (docs.github.com "gated features" sayfası, okuma 27 Ekim 2026; kaynak: [A08 aşama kaydı](../10-claude-code/asamalar/A08-ci-is-akislari.md#aşama-kaydı-2026-10-27)); uygulamada kural: PR yeşil görülmeden birleştirilmez. Dallar kısa ömürlüdür (en çok iki gün): `feat/…`, `fix/…`, `docs/…`, `chore/…`. Birleştirme "squash" ile yapılır. Yarım kalan özellik derleme türü bayrağıyla gizlenir ([Mobil mimari](../06-mobil/01-mobil-mimari.md), `flags.ts`).
- **Conventional Commits.** Biçim `<tür>(<kapsam>): <özet>`; dil İngilizce (araçlar ve eski plan ile aynı). Türler: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `data`. Kapsamlar: `mobile`, `editor`, `web`, `api`, `server` (`Mutalaa.Domain`, `Mutalaa.Infrastructure` ve çözüm geneli), `publisher`, `pipeline`, `anchors`, `content-schema`, `search`, `reader-core`, `player`, `ui-tokens`, `test-vectors`, `infra`, `docs`, `kit` (`CLAUDE.md` ve `.claude/`; [K-31](../00-ozet/02-karar-defteri.md#k-31--geliştirme-aracı-claude-code)). Squash birleştirmede PR başlığı commit mesajı olur. Başlığın biçimini [pr-title.yml](../../.github/workflows/pr-title.yml) denetler; kural [scripts/ci/pr-title.mjs](../../scripts/ci/pr-title.mjs) içindedir ve yukarıdaki tür ve kapsam listeleriyle birebir aynıdır (kit testi iki listeyi eşit tutar). Özet en çok 72 karakterdir, küçük harf (ya da rakam) ile başlar ve noktayla bitmez; Dependabot başlıkları için uzunluk sınırı yoktur. Dependabot başlıkları var olan kapsamları kullanır: `build(infra)` (npm), `build(pipeline)` (uv), `ci(infra)` (GitHub Actions).
  ```
  feat(publisher): write gate report next to packs
  fix(search): map dotted capital I before lowercasing
  ```
- **Etiketler.** Uygulama sürümleri `mobile-vX.Y.Z` etiketiyle işaretlenir. İçerik yayınları Git etiketiyle izlenmez; `release` tablosunda ve manifest geçmişinde izlenir.
- **PR kontrol listesi.** Test eklendi mi; normalizasyon değiştiyse test vektörü eklendi mi; şema değiştiyse göç eklendi mi; OpenAPI belgesi güncel mi; gizlilik ve erişilebilirlik etkisi düşünüldü mü (eski planın listesinden uyarlandı: `quran-app-docs/00-baslangic/04-contributing.md`).

## 7. CI iş akışları (GitHub Actions)

İş akışlarının tek kaynağı [.github/](../../.github/) klasörüdür; bu belge YAML kopyası tutmaz, kopya eskirdi ve koddan ayrışırdı. Tablo yalnız özet verir; ayrıntı dosyadadır. Her iş akışında `pull_request` ve (varsa) `push` aynı `paths` listesini kullanır; `push` yalnız `main` içindir. Aşama kaydı: [A08](../10-claude-code/asamalar/A08-ci-is-akislari.md#aşama-kaydı-2026-10-27).

| Dosya | Tetikleyici | `paths` özeti | İşler |
|---|---|---|---|
| [ci-ts.yml](../../.github/workflows/ci-ts.yml) | `pull_request`, `push` (`main`), elle | `apps/**`, `packages/**`, `shared/test-vectors/**`, `shared/data/**`, `scripts/ci/**`, `server/Mutalaa.Api/openapi/**`, kök TypeScript yapılandırma ve kilit dosyaları, kendi dosyası | Matris `LANG` = `C.UTF-8` ve `tr_TR.UTF-8` (`fail-fast: false`). Her ayakta etkin yerel ayar günlüğe yazılır. `C.UTF-8` ayağı: `turbo run lint typecheck test build` (editör `vite build` dahil), `scripts/ci` testleri, ESLint, `prettier --check .`, pnpm bağımlılık listesi (kapı değil), `expo install --check` (`apps/mobile` varsa), editör API istemcisi güncel mi (`apps/editor` varsa). `tr_TR.UTF-8` ayağı: `turbo run test` |
| [ci-dotnet.yml](../../.github/workflows/ci-dotnet.yml) | `pull_request`, `push` (`main`), elle | `server/**`, `shared/test-vectors/**`, `shared/data/**`, `packages/content-schema/enums.json`, `packages/content-schema/manifest.schema.json`, `packages/content-schema/sql/**`, `packages/content-schema/test/fixtures/manifest-ornek.json`, `docs/03-veri/02-editoryal-veritabani.md`, `global.json`, `.editorconfig`, `.config/dotnet-tools.json`, `scripts/ci/**`, kendi dosyası | `dotnet tool restore`, `restore --locked-mode`, `format --verify-no-changes`, `build -c Release`, `test` (Testcontainers ile PostgreSQL), normalizasyon ortamı günlüğü, OpenAPI belgesi güncel mi (belge varsa), NuGet bağımlılık listesi (kapı değil) |
| [ci-pipeline.yml](../../.github/workflows/ci-pipeline.yml) | `pull_request`, `push` (`main`), elle | `pipeline/**`, `shared/test-vectors/**`, `shared/data/**`, `packages/content-schema/enums.json`, `packages/content-schema/sql/20-arama.sql`, `docs/03-veri/05-arama-fts5.md`, `pnpm-workspace.yaml`, üretilen kopyalar (`ic-kesme.ts`, `ayet-sayilari.ts`, `IcKesme.g.cs`, `AyetSayilari.g.cs`), sunucunun şema görüntüsü (`editoryal-sema.sql`), kendi dosyası | Matris `ubuntu-24.04` ve `windows-2025` (`fail-fast: false`): `uv sync --locked`, ortam günlüğü, `ruff check`, `ruff format --check`, `mypy`, `pytest`, `mutalaa sources check`. Yalnız Linux: `mutalaa export test-vectors --check` ve bağımlılık listesi (`pip-licenses`; kapı değil). `database` işi (yalnız `ubuntu-24.04`): `postgres:18` servisi, sunucunun şema görüntüsünün yüklenmesi ve `pytest -m veritabani` (`MUTALAA_DEGISMEZLIK_ZORUNLU=1`: veritabanı yoksa test atlanmaz, başarısız olur) |
| [nightly.yml](../../.github/workflows/nightly.yml) | `schedule` (günlük 02:17 UTC), elle | Yok | `ubuntu-24.04`: `uv sync --locked`, `mutalaa sources check`, `pytest -m degismezlik -rs -q`; pytest çıkış kodu (boş seçimde `5` dahil) ve çıktıda en az bir `N passed` (N ≥ 1) aranır, yalnız atlayan ya da hiçbir şey seçmeyen koşu işi düşürür. Tanzil verisi CI'da indirilmez; yalnız fikstür testleri koşar, gerçek veri koşusu yereldedir (`scripts/nightly.ps1 [-ExportPg]`). Sonraki gece işleri bu dosyaya eklenir ([BÇ-42](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler)) |
| [ci-workflows.yml](../../.github/workflows/ci-workflows.yml) | `pull_request`, `push` (`main`), elle | `.github/**` | actionlint (ShellCheck ve pyflakes ile); resmî Docker imajı `rhysd/actionlint:1.7.12`, özet (digest) ile sabit |
| [pr-title.yml](../../.github/workflows/pr-title.yml) | `pull_request` (`opened`, `edited`, `synchronize`, `reopened`) | Yok (her PR) | PR başlığı `scripts/ci/pr-title.mjs` ile denetlenir (§6); başlık yalnız ortam değişkeninden okunur |
| [eas-build.yml](../../.github/workflows/eas-build.yml) | Elle (`workflow_dispatch`) ve `mobile-v*` etiketi | Yok | EAS Build (`--no-wait`); mağazaya gönderim (`eas submit`) yoktur, elle yapılır |

Bağımlılık güncellemesi için [dependabot.yml](../../.github/dependabot.yml) vardır (Teknoloji yığını §4.2). Yerel yardımcılar [scripts/ci/](../../scripts/ci/) altındadır: `list-licenses.mjs` (bağımlılık listesi), `pr-title.mjs` ve `node --test` testleri.

**Ortak kurallar**

- **Eylemler tam commit SHA'sı ve sürüm yorumuyla sabittir.** Sürümler A08.1'de GitHub depolarının sürüm sayfalarından okundu (27 Ekim 2026): `actions/checkout` v7.0.1, `pnpm/action-setup` v6.1.0, `actions/setup-node` v7.1.0, `actions/setup-dotnet` v6.0.0, `astral-sh/setup-uv` v10.3.2, `expo/expo-github-action` 9.0.1. `setup-uv` v8'den beri kayan ana sürüm etiketi (`v10`) yayımlamıyor, bu yüzden SHA zorunludur. Kaynaklar: [checkout](https://github.com/actions/checkout/releases), [pnpm/action-setup](https://github.com/pnpm/action-setup/releases), [setup-node](https://github.com/actions/setup-node/releases), [setup-dotnet](https://github.com/actions/setup-dotnet/releases), [setup-uv](https://github.com/astral-sh/setup-uv/releases), [expo-github-action](https://github.com/expo/expo-github-action/releases). Güncellemeleri Dependabot (`github-actions`) önerir.
- **Runner'lar sabittir:** `ubuntu-24.04` ve `windows-2025`. `ubuntu-latest` 19 Ekim ile 19 Kasım 2026 arasında Ubuntu 26.04'e geçiyor (GitHub changelog, 17 Eylül 2026); sabitleme geçişin bir PR'ı habersiz kırmasını önler.
- **En az izin ve güvenli tetikleyici.** İş akışı düzeyinde `permissions: contents: read` (`pr-title.yml` iş akışı düzeyinde `{}` verip işte `contents: read` açar). `pull_request_target` kullanılmaz. Her `actions/checkout` adımında `persist-credentials: false` vardır (v7'de varsayılan hâlâ `true`). Sırlar yalnız `secrets` bağlamından okunur; `EXPO_TOKEN` yalnız `eas-build.yml` içindedir.
- **Eşzamanlılık.** `concurrency` grubu iş akışı adı ve PR için `github.ref`, `main` için commit SHA'sıdır: PR'da yeni itme eskisini iptal eder, `main`'de her commit kendi koşusunu tamamlar. `pr-title.yml` PR başına iptal eder.
- **`fail-fast: false`** ve her işte `timeout-minutes` (2 ila 25 dakika) vardır; matrisin bir ayağı kırmızı olunca diğeri iptal edilmez, takılan iş saatlerce sürmez.
- **Betik enjeksiyonu.** PR başlığı ve girdi değerleri komut satırına gömülmez; `env:` ile verilir (`pr-title.yml`, `eas-build.yml`).
- **Telemetri kapalı:** `TURBO_TELEMETRY_DISABLED`, `TESTINGPLATFORM_TELEMETRY_OPTOUT`, `DOTNET_CLI_TELEMETRY_OPTOUT`.
- **Kilit dosyaları birebir kullanılır:** `pnpm install --frozen-lockfile`, `dotnet restore --locked-mode`, `uv sync --locked` (`ci-pipeline.yml` ayrıca `UV_LOCKED=1` tanımlar).
- **Henüz var olmayan uygulamalar.** `@mutalaa/mobile`, `@mutalaa/editor` ve OpenAPI belgesine bağlı adımlar `if: hashFiles('…') != ''` koşuluyla ilgili dosya oluşana kadar atlanır.

**ci-ts**

- pnpm sürümünü eylem kök `package.json` içindeki `devEngines.packageManager` alanından okur; `version` girdisi verilmez (K-32 ile uyumlu). Node sürümü `.nvmrc`'den gelir.
- Yerel ayar karşıtlığı yalnız Linux'ta görülür (Windows'ta Node iki koşuda da `tr-TR`). `packages/anchors` ve `packages/search` Vitest kurulum dosyaları (`test/global-setup.ts`) koşu başında `locale=` ve `unicode=` yazar; Windows dışında `tr_TR` istenip ICU Türkçe çözmediyse test hata verir, böylece `tr_TR.UTF-8` ayağı sessizce İngilizce koşamaz.
- Turborepo `test` görevi `env: ["LANG","LC_ALL"]` bildirir (§4.1); `tr_TR.UTF-8` ayağı `C.UTF-8` ayağının önbelleğinden gelmez.
- Bağımlılık listesi: `pnpm licenses list -r --json --prod | node scripts/ci/list-licenses.mjs pnpm`; yalnız listeler, derlemeyi durdurmaz. Ayrıntı: [Teknoloji yığını §3](./02-teknoloji-yigini.md#3-kitaplık-notları-ve-bağımlılık-listesi).

**ci-dotnet**

- `dotnet test --solution server/Mutalaa.slnx -c Release --no-build` birleşimi çalışır (MTP kipi, [K-33](../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform); [dotnet test belgesi](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test)). A08 kapanışında (27 Ekim 2026) yerelde 1755 testin 1755'i geçti. `--no-build` `--no-restore`'u da içerir. SDK 10'da hiç test koşmayan bir proje bütün koşuyu 8 koduyla düşürür.
- xunit.v3 testi tek başına çalıştırılıp çıktısı görülmek istenirse: `dotnet <test dll> -diagnostics -showLiveOutput -method <test adı>`. İş akışı bunu normalizasyon ortamı günlüğü için kullanır (globalleşme kipi ve kültür; A05).
- `setup-dotnet` `global.json` içindeki SDK'yı kurar; NuGet önbelleği `packages.lock.json` dosyalarına bağlıdır.
- Bağımlılık listesi: `nuget-license` yerel araçtır (`.config/dotnet-tools.json`); test projeleri dışlanır; çıktı `list-licenses.mjs nuget` ile listelenir. Ayrıntı: Teknoloji yığını §3.

**ci-pipeline**

- Python sürümünü `setup-uv` kurmaz; `uv` `pipeline/.python-version` dosyasından 3.13'ü ister ve gerekirse indirir. `uv` sürümü `0.13.1` olarak sabittir (`version` girdisi).
- `PYTHONUTF8` bilerek verilmez; kodlama hataları Windows ayağında görünür. Yerelde `PYTHONUTF8=0` koşusu tercih edilen kodlamayı `cp1254`'e düşürür; GitHub Windows ayağının `cp1252`'sinin tam karşılığı değildir, asıl kanıt CI'dır.
- `mypy` ruff'tan sonra, `pytest`'ten önce koşar.
- `database` işi servis kapsayıcısı kullandığı için yalnız Ubuntu'da koşar. Şema, .NET testlerinin EF modeliyle eşit tuttuğu `server/tests/Mutalaa.Api.Tests/Snapshots/editoryal-sema.sql` dosyasından `postgres:18` kapsayıcısıyla yüklenir; testler `pipeline/.env` dosyasındaki `MUTALAA_DB_URL` ile servis veritabanına bağlanır (dosya iş içinde yazılır, değer CI'ya özgüdür). Yerelde aynı sınama için geçici bir kapsayıcı kullanılabilir.

**ci-workflows**

- Yerel eşdeğeri: `MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/repo" -w /repo rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667 -color`. Şema denetimi için `uvx check-jsonschema@0.39.0 --builtin-schema vendor.github-workflows <dosya>` ve `vendor.dependabot` kullanılabilir (A08 aşama kaydı).

**eas-build**

- Yalnız elle ya da `mobile-v*` etiketiyle başlar. Etiket itmek ücretli bir üretim derlemesi başlatır (profil girdisi yoksa `production`); CLAUDE.md kural 11 gereği bu kullanıcının kararıdır. `apps/mobile/package.json` yoksa iş, sırrı görecek adımdan önce durur. `eas-cli` 28.5.0 sabittir (`latest` yok; `eas.json` `cli.version` ile aynı); `EXPO_TOKEN` yalnız `secrets.EXPO_TOKEN` olarak geçer.

Gömülü `core` denetimi EAS'in derleme kancasında çalışır. `apps/mobile/package.json` içindeki `eas-build-post-install` betiği `node scripts/fetch-core.mjs --eas` komutunu çağırır. `internal` ve `production` profillerinde betik profilin `MANIFEST_URL` değerinden manifesti okur, imzasını derleme türünün açık anahtarıyla doğrular, `core` paketini indirir, sha256'yı doğrular ve `assets/db/core.db` ile `assets/db/core.json` çiftini yazar. `MANIFEST_URL` yoksa ya da manifest imzasız veya imzası tutmuyorsa derleme durur; değer EAS'ta canlı depoyla ([İ-18](../10-claude-code/06-insan-adimlari.md)) tanımlanır. `development` profilinde (`APP_FLAVOR=dev`) `MANIFEST_URL` yerel SeaweedFS'i gösterir ve EAS bulutu ona ulaşamaz; kanca bu profilde indirme yapmaz, `core` yerel Metro'dan gelir ([Yerel geliştirme](./04-yerel-gelistirme.md) §6 adım 7), dosya yoksa sentetik yer tutucu yazılır ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 7). Kanca `expo prebuild`'den sonra çalıştığı için `app.config.ts` bu dosyaları okumaz. `.easignore` yoktur ve `requireCommit: true` korunur: arşiv yalnız commit edilmiş içeriktir (K-56 madde 8). CI aynı denetimi yapıt üzerinde `verify --flavor public --embedded-core …` ile yineler ([Yayın süreci](../07-yayin/01-yayin-sureci.md) §5). Mağazaya gönderim (`eas submit`) bu denetimler geçtikten sonra elle yapılır.

## 8. Açık sorular

1. ~~pnpm `node-linker=hoisted` yerine izole kurulum Expo SDK 57'de çalışıyor mu?~~ Çözüldü (21 Ekim 2026, [K-32](../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen)): izole düzen varsayılandır ([Expo monorepo kılavuzu](https://docs.expo.dev/guides/monorepos/)); SDK 58'e özel tablo yok. Çözüldü (22 Aralık 2026, A21): izole düzen SDK 58'de çalıştı, `nodeLinker: hoisted` gerekmedi ([A21](../10-claude-code/asamalar/A21-mobil-iskelet.md)).
2. `Mutalaa.slnx` kullanılan IDE'de ve `dotnet format`'ta sorunsuz mu? Çözüldü (21 Ekim 2026, [K-33](../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)): `dotnet format` ve komut satırı araçları `.slnx` ile çalışıyor (10.0.402). IDE kısmı Doğrulanacak: kaynaklar çelişkili, kullanıcının IDE'sinde ilk açılışta denenir (VS Code C# Dev Kit için `dotnet.defaultSolution` ayarı gerekebilir).
3. EAS'in ücretsiz planındaki aylık derleme sınırı Faz 2 temposuna yetiyor mu? Sınır doğrulandı (27 Ekim 2026, A08.1): ücretsiz planda ayda 15 Android ve 15 iOS derleme; kota aşılınca ücret çıkmaz, derleme durur ([expo.dev/pricing](https://expo.dev/pricing), [Planlar ve faturalama](https://docs.expo.dev/billing/plans)). Faz 2 temposuna yetip yetmediği A21 ve A33 planında değerlendirilir (iki aşama dosyasına not düşüldü).

## İlgili dosyalar

- [Genel mimari](./01-genel-mimari.md) · [Teknoloji yığını](./02-teknoloji-yigini.md) · [Yerel geliştirme](./04-yerel-gelistirme.md) · [Backend API](./05-backend-api.md)
- [Mobil mimari](../06-mobil/01-mobil-mimari.md) · [İçerik hattı](../04-icerik/02-icerik-hatti.md)
- [Çapa şeması](../03-veri/01-capa-semasi.md) · [İçerik paketleri](../03-veri/03-icerik-paketleri.md) · [Arama](../03-veri/05-arama-fts5.md)
- [Test stratejisi](../07-yayin/03-test-stratejisi.md) · [Karar defteri](../00-ozet/02-karar-defteri.md)
