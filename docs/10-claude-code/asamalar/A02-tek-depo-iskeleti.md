# A02 · Tek depo iskeleti (pnpm + Turborepo, .NET çözümü, uv)

> **Sürüm:** 1.5 · **Tarih:** 22 Aralık 2026 · **Durum:** Taslak · **Bağlı kararlar:** [K-09](../../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji) · [K-10](../../00-ozet/02-karar-defteri.md#k-10--arka-uç) · [K-12](../../00-ozet/02-karar-defteri.md#k-12--i̇çerik-hattı-python) · [K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen) · [K-33](../../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform) · [K-34](../../00-ozet/02-karar-defteri.md#k-34--typescript-tek-sürüm-60x) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-50](../../00-ozet/02-karar-defteri.md#k-50--yapay-zekâ-işlerinin-proje-sonuna-ertelenmesi-hazır-anlam-adayları-qac-sözlüğü-ve-kelime-anlamı-görünürlüğü)
> **Faz:** 0 · Hazırlık · **Önkoşul:** [A00](./A00-ortam-ve-depo.md) · **İnsan adımı:** —
> **Ajanlar:** `web-gelistirici` · `sunucu-gelistirici` · `hat-gelistirici` · `arastirmaci` · `inceleyici` · **Beceriler:** `windows-sorun` · **Tahmini oturum:** 2–3
> **Başlat:** `/asama A02`

## Amaç
Üç dilin tek depoda kurulduğu, derlendiği ve test edildiği boş iskelet hazırlanır: pnpm + Turborepo çalışma alanı, `server/` altında .NET çözümü, `pipeline/` altında uv projesi. Sonraki aşamalar bu iskelete kod ekler. Bu aşama içerik ya da iş mantığı yazmaz; her parça yer tutucu testle yeşil olur.

## Okunacak belgeler
- [Proje yapısı](../../02-mimari/03-proje-yapisi.md): tamamı (§1 dizin ağacı, §2 bağımlılık kuralları, §4 araçlar, §5 lint ve biçim, §6 Git kuralları, §8 açık sorular)
- [Teknoloji yığını](../../02-mimari/02-teknoloji-yigini.md): §4 sürüm sabitleme ve yükseltme; §2.2–§2.4 (paket adları)
- [Backend API](../../02-mimari/05-backend-api.md): §2 çözüm yapısı ve `Directory.Build.props`
- [İçerik hattı](../../04-icerik/02-icerik-hatti.md): §2 paket yapısı, §3 kurulum ve yapılandırma
- [Yerel geliştirme](../../02-mimari/04-yerel-gelistirme.md): §10.1, §10.2, §10.4 (Windows ve yerel ayar tuzakları)

## Kapsam
**Yapılır**
- Kök araç dosyaları: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`, `.nvmrc`, `global.json`, `.config/dotnet-tools.json`. `.npmrc` açılmaz; yalnız kimlik doğrulama, kayıt defteri ya da sertifika gerekirse açılır ([K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen)).
- Altı boş TypeScript paketi (`packages/anchors`, `content-schema`, `search`, `reader-core`, `player`, `ui-tokens`) ve `shared/test-vectors` çalışma alanı paketi.
- `server/` çözümü: dört proje, üç test projesi, `Directory.Build.props`, `Directory.Packages.props`, kilit dosyaları.
- `pipeline/` uv projesi: `pyproject.toml`, `uv.lock`, `.python-version`, `mutalaa.toml`, `src/mutalaa_pipeline/`, `sources/` (kaynak kayıtları klasörü; A06 doldurur), `prompts/`, `tests/`.
- `.gitignore` dosyasına eksik derleme çıktısı satırları (yalnız ekleme).

**Yapılmaz**
- `apps/mobile` (A21), `apps/editor` (A15), `apps/web` (A38).
- `docker-compose.yml`, `.env.example`, `infra/`, `scripts/` (A03). `.github/workflows/` (A08).
- Çapa, normalizasyon, kaynak kayıtları ve enum'lar (A04, A05, A06); EF Core ve göçler (A07).
- `.gitattributes`, `.editorconfig` ve `.gitignore` dosyalarını baştan yazmak: A00'da açıldılar, burada yalnız eksik satır eklenir.

## Tedarik
| Gerekli yapı | Seçilen kaynak (ad, adres, sürüm ya da commit, biçim) | Alma yolu | Eksiksizlik kanıtı | Yedek aday |
|---|---|---|---|---|
| pnpm çalışma alanı ve TypeScript araçları | pnpm 12.14.0 (npm ile kurulur, Corepack yok; [pnpm.io/installation](https://pnpm.io/installation), [K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen)); Node 24 (`.nvmrc`); TypeScript 6.0.x ([K-34](../../00-ozet/02-karar-defteri.md#k-34--typescript-tek-sürüm-60x)); `turbo`, `eslint`, `typescript-eslint`, `eslint-config-prettier`, `prettier`, `vitest` | `pnpm add -Dw`; sürümler kurulum günü `pnpm-lock.yaml` dosyasına yazılır, elle sürüm yazılmaz | `pnpm install --frozen-lockfile` hatasız; kök dışında yedi `@mutalaa/*` paketi; `pnpm turbo run build lint typecheck test` yeşil | `nodeLinker: hoisted` (yalnız Metro sorun çıkarırsa; `/karar` ister) |
| .NET çözümü araçları | .NET SDK `10.0.100` (`rollForward: latestFeature`; kurulu 10.0.402); `dotnet-ef` yerel araç; `xunit.v3` 4.x (4.0.2, Microsoft.Testing.Platform; [xunit.v3 4.0.0](https://xunit.net/releases/v3/4.0.0), [dotnet test belgesi](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test)) | `dotnet tool install dotnet-ef` ve `.config/dotnet-tools.json`; paket sürümleri yalnız `server/Directory.Packages.props` içinde | `dotnet restore --locked-mode`, `dotnet build` ve `dotnet test --solution server/Mutalaa.slnx` yeşil; mimari testi geçiyor | `xunit.v3.mtp-off` + `xunit.runner.visualstudio` (VSTest; [K-33](../../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)'te elendi) |
| Python içerik hattı araçları | Python 3.13 (`uv python pin 3.13`); uv; Typer; hatchling; `pytest`, `ruff`, `mypy` | `uv python install 3.13` (gerekirse), `uv add`, `uv add --dev pytest ruff mypy`; kilit `uv.lock` | `uv sync --locked` hatasız; `pytest`, `ruff check`, `ruff format --check`, `mypy src` yeşil; `uv run mutalaa --help` 0 | — |

## Adımlar
### A02.1 · Doğrulanacaklar
- `arastirmaci` resmî kaynaktan bağlantısıyla raporlar:
  - ~~pnpm izole kurulumu Expo SDK 57'de (kararlıysa 58'de) Metro ile sorunsuz mu, yoksa `node-linker=hoisted` mı gerekir.~~ Çözüldü (21 Ekim 2026): izole düzen varsayılandır; Expo SDK 54'ten beri destekler. Kaynaklar [K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen) gerekçesindedir ([Expo monorepo kılavuzu](https://docs.expo.dev/guides/monorepos/)). SDK 58'e özel tablo yok; A21'de yeniden sınanır.
  - ~~`Mutalaa.slnx` biçiminin `dotnet format`'ta ve kullanıcının IDE'sinde desteği; `dotnet new sln` ile `.slnx` üretme yolu (Proje yapısı §4.2 ve §8 madde 2).~~ Çözüldü (21 Ekim 2026, [K-33](../../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)): `dotnet new sln` .NET 10'da `.slnx` üretir; `restore`, `build`, `test` ve `format` `.slnx` ile SDK 10.0.402'de çalışıyor, `.sln`'e geçiş gerekmedi. IDE desteği Doğrulanacak olarak kalır (kaynaklar çelişkili; VS Code C# Dev Kit için `dotnet.defaultSolution` ayarı gerekebilir): kullanıcının IDE'sinde ilk açılışta denenir.
  - ~~`xunit.v3` test projesi şablonu ve paket adları (Teknoloji yığını §2.2).~~ Çözüldü (21 Ekim 2026, [K-33](../../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)): `xunit.v3` 4.x Microsoft.Testing.Platform üzerinde koşar; `Microsoft.NET.Test.Sdk` ve `xunit.runner.visualstudio` eklenmez; `global.json` içinde `test.runner` = `Microsoft.Testing.Platform`. Kaynaklar: [xunit.v3 4.0.0](https://xunit.net/releases/v3/4.0.0), [dotnet test belgesi](https://learn.microsoft.com/en-us/dotnet/core/testing/unit-testing-with-dotnet-test), [xunit.v3 göç kılavuzu](https://xunit.net/docs/getting-started/v3/migration) (okuma 21 Ekim 2026).
- Kurulu araçlar okunur: `node --version` (24), `pnpm --version`, `dotnet --list-sdks` (10.0.1xx), `uv --version`. Eksik araç varsa İ-01'e dönülür ve kullanıcıya söylenir.
- **Bitti sayılır:** pnpm sorusu K-32 ile, `.slnx` (komut satırı tarafı) ve xunit soruları K-33 ile çözüldü; kalan IDE sorusu "Doğrulanacak" olarak yazıldı; araç sürümleri kayıtlı.

### A02.2 · pnpm çalışma alanı ve Turborepo (`web-gelistirici`)
- Kök `package.json` Proje yapısı §4.1'deki gibi (`name`, `private`, `devEngines`, `scripts`). Kurulu pnpm sürümü (12.14.0) yalnız `devEngines.packageManager` alanına tam sürüm olarak yazılır; `packageManager` alanı yazılmaz. pnpm npm ile kurulur, Corepack kullanılmaz ([K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen); [BÇ-28](../07-belge-celiskileri.md) çözüldü).
- `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `shared/test-vectors`; `nodeLinker` ayarı yok, düzen izole), `.npmrc` açılmaz (K-32), `turbo.json` (§4.1'deki `build`, `typecheck`, `lint`, `test`, `dev` görevleri), `.nvmrc` (`24`; A21'den beri `24.21.0`).
- Kök geliştirme bağımlılıkları `pnpm add -Dw` ile: `turbo`, `typescript`, `eslint`, `typescript-eslint`, `eslint-config-prettier`, `prettier`, `vitest`. Sürümler kurulum günü kilit dosyasına yazılır; elle sürüm yazılmaz (Teknoloji yığını §4.1).
- `eslint.config.mjs` Proje yapısı §5'teki özetle (yerel ayar kuralları, paketlerde `react-native`, `expo-*`, `next` yasağı). Ek olarak `packages/anchors` ve `packages/search` dosyalarında `@mutalaa/*` içe aktarımı yasaklanır (§2 kural 3; öneri).
- `.prettierrc.json`: `{ "printWidth": 100, "singleQuote": true, "trailingComma": "all", "endOfLine": "lf" }` (§5). `tsconfig.base.json`: `strict` açık ortak ayarlar (içerik dokümanda yok; öneri).
- **Bitti sayılır:** `pnpm install` hatasız; `pnpm-lock.yaml` oluştu.

### A02.3 · Paylaşılan paketler ve test vektörü paketi (`web-gelistirici`)
- Her paket: ad `@mutalaa/<klasör>`, `src/index.ts`, taban ayarı genişleten `tsconfig.json`, `build`, `typecheck`, `lint`, `test` betikleri, `test/` altında bir yer tutucu Vitest testi.
- İç bağımlılıklar §2'deki çizgeyle `workspace:*`: `content-schema → anchors`; `reader-core → anchors, search, content-schema`; `player → anchors`. `anchors`, `search` ve `ui-tokens` iç pakete bağlanmaz. Döngü yok.
- `shared/test-vectors/package.json` (`@mutalaa/test-vectors`): `build` betiği bir JSONL biçim denetleyicisi çalıştırır (öneri: `scripts/check.mjs`, isteğe bağlı klasör argümanıyla). Denetim: UTF-8, BOM yok, yalnız LF, son satır sonu var, her satır bir JSON nesnesi, dosya içinde benzersiz `id`. Vektör yoksa başarıyla biter. Klasörleri A04 ve A05 doldurur: `anchors/`, `offsets/`, `normalize/`, `content-hash/`, `fts-query/`.
- `anchors` ve `search` paketleri `@mutalaa/test-vectors` paketine geliştirme bağımlılığıyla bağlanır; vektör değişince Turborepo test önbelleğini geçersiz sayar (§4.1).
- Bozuk deneme dosyası Write aracıyla yazılmaz (biçim hook'u reddeder); `printf` ile ya da denetleyicinin kendi testinde `.tmp/` altında üretilir.
- **Bitti sayılır:** `pnpm turbo run build lint typecheck test` yedi çalışma alanı paketinde yeşil; denetleyici `.tmp/` altındaki temiz deneme dosyasını geçiriyor, yalnız BOM'lu ve yalnız CRLF'li deneme dosyalarını ayrı ayrı reddediyor.

### A02.4 · .NET çözümü (`sunucu-gelistirici`)
- Kökte `global.json` (`10.0.100`, `rollForward: latestFeature`, `"test": { "runner": "Microsoft.Testing.Platform" }`; [K-33](../../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)). `dotnet new tool-manifest` ve `dotnet tool install dotnet-ef` ile `.config/dotnet-tools.json` (Proje yapısı §4.2); araç sürümü bildirime yazılır.
- `server/Mutalaa.slnx` ve projeler: `Mutalaa.Domain` (sınıf kitaplığı), `Mutalaa.Infrastructure` (sınıf kitaplığı), `Mutalaa.Api` (boş ASP.NET Core), `Mutalaa.Publisher` (konsol). Test projeleri: `server/tests/Mutalaa.Domain.Tests`, `Mutalaa.Api.Tests`, `Mutalaa.Publisher.Tests` (adlar öneri; §1 "Domain, Api ve Publisher test projeleri").
- Başvurular §2'deki gibi: `Api → Infrastructure → Domain`, `Publisher → Infrastructure`. `Api` ile `Publisher` birbirine bağlanmaz; `Domain` hiçbir projeye ve altyapı paketine bağlanmaz.
- `server/Directory.Build.props`: `TargetFramework=net10.0`, `Nullable=enable`, `TreatWarningsAsErrors=true`, `RestorePackagesWithLockFile=true`; `InvariantGlobalization` açılmaz (Backend API §2). `server/Directory.Packages.props` merkezi sürüm yönetimi; paket sürümü yalnız burada. Test projeleri `xunit.v3` 4.x kullanır (sürüm yalnız `Directory.Packages.props` içinde; A02.4'te 4.0.2); `Microsoft.NET.Test.Sdk` ve `xunit.runner.visualstudio` eklenmez.
- Yer tutucu test bir mimari testidir: `Mutalaa.Domain` derlemesinin başvuruları arasında EF Core, Npgsql, AWS ve `Mutalaa.*` yoktur (Proje yapısı §2 son paragraf).
- `packages.lock.json` dosyaları üretilir ve depoya girer. `dotnet format server/Mutalaa.slnx --verify-no-changes` `.slnx` ile çalışıyor: temiz ağaçta çıkış 0, bilerek bozulan dosyada 2 (SDK 10.0.402, 21 Ekim 2026). `Mutalaa.sln`'e geçiş gerekmedi ([K-33](../../00-ozet/02-karar-defteri.md#k-33--net-test-çalıştırıcısı-xunitv3--microsofttestingplatform)).
- Test komutu `dotnet test --solution server/Mutalaa.slnx` (MTP kipi; eski `dotnet test server/Mutalaa.slnx` biçimi kullanılmaz). `--no-build` ile 5 test geçti.
- **Bitti sayılır:** `dotnet build` ve `dotnet test --solution server/Mutalaa.slnx` yeşil; `dotnet format … --verify-no-changes` çıkış 0; `dotnet restore --locked-mode` hatasız.

### A02.5 · Python içerik hattı (`hat-gelistirici`)
- `pipeline/pyproject.toml` İçerik hattı §3'teki gibi: ad, `requires-python = ">=3.13,<3.14"`, bağımlılıklar, `arapca`, `turkce`, `gomme` grupları, `mutalaa = "mutalaa_pipeline.cli:app"`, hatchling. Geliştirme araçları: `uv add --dev pytest ruff mypy`. Ruff ayarı Proje yapısı §5'teki gibi (`py313`, `line-length = 100`, kural seçimi, `line-ending = "lf"`).
- `uv python pin 3.13`, `uv lock`, `uv sync`. Python 3.13 yoksa `uv python install 3.13` çalışır.
- `pipeline/mutalaa.toml` İçerik hattı §3'teki gibi; `[llm] model` yer tutucu kalır (model kimliği Doğrulanacak; S-16'da doğrulanır).
- `src/mutalaa_pipeline/cli.py` (Typer uygulaması `app`) ve alt paketler `ingest`, `normalize`, `anchor`, `enrich`, `qa`, `export` (`__init__.py`). Yardımcı modüller (`config.py`, `runctx.py` …) onları kullanan aşamada eklenir. `sources/` ve `prompts/` klasörleri (boşken `.gitkeep` ile).
- Yer tutucu test: `pipeline/tests/test_cli.py`, `mutalaa --help` çıkış kodu 0.
- **Bitti sayılır:** `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .` ve `uv run mypy src` yeşil; `uv run mutalaa --help` çalışıyor.

### A02.6 · Son denetim
- `.gitignore` dosyasına eksikse eklenir: `node_modules/`, `dist/`, `.turbo/`, `*.tsbuildinfo`, `bin/`, `obj/`, `.venv/`, `__pycache__/`, `.pytest_cache/`, `.ruff_cache/`, `.mypy_cache/`, `coverage/`. A00'ın satırlarına dokunulmaz; yalnız kökteki veri satırı eski `data/` biçimindeyse `/data/` yapılır (yoksa `shared/data/` yok sayılır).
- `inceleyici`: bağımlılık kuralları (§2), paket adları, kilit dosyaları, gizli değer yokluğu.
- **Bitti sayılır:** `git status --porcelain` derleme çıktısı göstermiyor; Doğrulama bloğu baştan sona yeşil.

## Kabul ölçütleri
- [ ] `pnpm install --frozen-lockfile` hatasız; `pnpm -r ls --depth -1` çıktısında kök dışında yedi `@mutalaa/*` paketi var.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` ve `pnpm turbo run build` yeşil.
- [ ] `@mutalaa/test-vectors` denetleyicisi temiz dosyayı geçiriyor, BOM'lu ya da CRLF'li dosyada sıfırdan farklı kodla çıkıyor.
- [ ] `dotnet restore server/Mutalaa.slnx --locked-mode`, `dotnet build server/Mutalaa.slnx` ve `dotnet test --solution server/Mutalaa.slnx` yeşil; mimari testi geçiyor.
- [ ] `dotnet format server/Mutalaa.slnx --verify-no-changes` çalışıyor (K-33; `.sln` kararı gerekmedi).
- [ ] `global.json` içinde `test.runner` = `Microsoft.Testing.Platform`; test projelerinde `Microsoft.NET.Test.Sdk` ve `xunit.runner.visualstudio` yok.
- [ ] `cd pipeline && uv sync --locked` hatasız; `pytest`, `ruff check`, `ruff format --check`, `mypy src` yeşil; `uv run mutalaa --help` 0 ile çıkıyor.
- [ ] pnpm kararı (K-32) uygulanmış: kök `package.json` yalnız `devEngines.packageManager` taşıyor, `packageManager` alanı ve `.npmrc` yok. `.slnx` ve xunit sorularının cevabı (K-33) kaynak bağlantısıyla aşama kaydında; IDE desteği "Doğrulanacak" olarak kalıyor.
- [ ] `git status --porcelain` içinde `node_modules`, `bin`, `obj`, `.venv`, `dist` yok.

## Doğrulama
```bash
pnpm install --frozen-lockfile
pnpm -r ls --depth -1
pnpm lint && pnpm typecheck && pnpm test && pnpm turbo run build
pnpm --filter @mutalaa/test-vectors build
mkdir -p .tmp/vektor-deneme/temiz .tmp/vektor-deneme/bom .tmp/vektor-deneme/crlf
printf '{"id":"a","input":"x","expected":"x"}\n' > .tmp/vektor-deneme/temiz/v.jsonl
printf '\xef\xbb\xbf{"id":"a","input":"x","expected":"x"}\n' > .tmp/vektor-deneme/bom/v.jsonl
printf '{"id":"a","input":"x","expected":"x"}\r\n' > .tmp/vektor-deneme/crlf/v.jsonl
for d in temiz bom crlf; do node shared/test-vectors/scripts/check.mjs ".tmp/vektor-deneme/$d"; echo "$d çıkış: $?"; done   # temiz 0; bom ve crlf 0 dışı
dotnet tool restore
dotnet restore server/Mutalaa.slnx --locked-mode
dotnet format server/Mutalaa.slnx --verify-no-changes --no-restore
dotnet build server/Mutalaa.slnx --no-restore
dotnet test --solution server/Mutalaa.slnx --no-build
uv --directory pipeline sync --locked && uv --directory pipeline run ruff check . && uv --directory pipeline run ruff format --check . && uv --directory pipeline run mypy src && uv --directory pipeline run pytest && uv --directory pipeline run mutalaa --help
git status --porcelain
```

## Dikkat
- Sürüm uydurulmaz. Dokümanın verdiği sabitler (`10.0.100`, Node 24, Python 3.13) dışındaki sürümler kurulum günü kilit dosyasına yazılır.
- `node_modules` düzeni izole (varsayılan) kalır; `.npmrc` açılmaz ve `nodeLinker` `.npmrc` dosyasından okunmaz. Metro ile sorun çıkarsa yedek `pnpm-workspace.yaml` içine `nodeLinker: hoisted` yazmaktır; bu değişiklik `/karar` ister ([K-32](../../00-ozet/02-karar-defteri.md#k-32--pnpm-kurulumu-sürüm-sabitleme-ve-düzen)). Mobil (A21) gelince yeniden sınanır.
- `devEngines.packageManager` ile `packageManager` birlikte yazılmaz; birlikte verilince pnpm 12 davranışı belgelenmemiştir (K-32 Not).
- Paketlerde `react-native`, `expo-*`, `next` ve DOM API'si kullanılmaz; `anchors` ve `search` yapraktır (§2). Ayrıntı: `.claude/rules/` altındaki paylaşılan paket kuralı.
- `Mutalaa.Domain` EF Core, Npgsql ve AWS paketlerine bağlanmaz; NuGet sürümü yalnız `Directory.Packages.props`'tadır. CA1304…CA1311 `.editorconfig`'te hata düzeyindedir; kültüre duyarlı çağrı derlemeyi durdurur.
- Python: dosyalar `encoding="utf-8"` ile açılır. Claude Code oturumunda `PYTHONUTF8=1` ayarlıdır; CI'da bilerek verilmez (A08).
- Windows: proje yolu boşluk, Türkçe karakter ve OneDrive içerir. Komutlarda göreli yol kullanılır. `node_modules`, `bin/obj` ve `.venv` proje klasöründe oluşur; A00'daki OneDrive kararına uyulur. Ayrıntı: `windows-sorun`.
- Tekrar kullanılacak denetimler paket içinde (ya da `scripts/` altında) dosya olarak yazılır ve proje dışı yol kullanmaz; satır içi kod (`node -e`, `python -c`) ve betikler onaysız çalışır (CLAUDE.md Windows notları).
- Commit: Conventional Commits, İngilizce; ör. `build(infra): scaffold pnpm, dotnet and uv workspaces`.

## İnsan adımları
- Yok. Araçlardan biri eksikse İ-01'e dönülür ([İnsan adımları](../06-insan-adimlari.md)).

## Çıktılar
- Kök: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `eslint.config.mjs`, `.prettierrc.json`, `.nvmrc`, `global.json`, `.config/dotnet-tools.json`, `.gitignore` eki
- `packages/{anchors,content-schema,search,reader-core,player,ui-tokens}/` ve `shared/test-vectors/` (`package.json`, biçim denetleyicisi)
- `server/Mutalaa.slnx`, `server/Directory.Build.props`, `server/Directory.Packages.props`, `server/Mutalaa.{Domain,Infrastructure,Api,Publisher}/`, `server/tests/Mutalaa.{Domain,Api,Publisher}.Tests/`, `packages.lock.json` dosyaları
- `pipeline/pyproject.toml`, `uv.lock`, `.python-version`, `mutalaa.toml`, `src/mutalaa_pipeline/`, `sources/`, `prompts/`, `tests/test_cli.py`

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A02-tek-depo-iskeleti.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · Önceki: [A00](./A00-ortam-ve-depo.md) · Sonraki: [A03](./A03-yerel-altyapi.md)
