---
name: icerik-hatti
description: >-
  Mütâlaa içerik hattı (pipeline/, Python 3.13 + uv, `mutalaa` komutu) çalışma kuralları; modüller,
  komutlar, çıkış kodları, raw → staged → PostgreSQL veri soyu, idempotentlik, QA kapıları (G-KAY …
  G-NOR), kaynak kaydı, tedarik ve indirme, yeni kaynak ekleme ve yapay zekâ kullanım politikası. Hat
  kodu yazarken, kaynak ararken, indirirken ya da alırken veya hat komutu çalıştırırken kullan.
---

# İçerik hattı

Kaynak: [İçerik hattı](../../../docs/04-icerik/02-icerik-hatti.md); kaynak listesi: [Kaynaklar](../../../docs/04-icerik/01-kaynaklar.md); kaynak ilkesi: [K-42](../../../docs/00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük). Hat yalnız geliştirme bilgisayarında çalışır; SQLite paketlerini hat değil .NET Yayınlayıcı üretir.

## Modüller

| Modül | Sorumluluk | Yazdığı yer |
|---|---|---|
| `ingest` | İndirme ya da tarama kaydı, SHA-256, kaynağa özgü ayrıştırma | `data/raw`, `data/staged` |
| `normalize` | `search_text`, Türkçe ve Arapça arama anahtarları | `data/staged` |
| `anchor` | Çapa ataması, `content_hash`, önceki sürümle karşılaştırma | `data/staged` |
| `enrich` | Morfoloji, iktibas ve atıf adayları, hazır kaynaktan kelime anlamı adayları, OCR | `data/staged`, `data/llm-cache` |
| `qa` | Kapılar ve ölçümler | `data/reports` |
| `export` | PostgreSQL'e yükleme, inceleme kuyruğu, test vektörleri | PostgreSQL, depo |

Ortak yardımcılar (`config`, `db`, `logs`) hat adımlarına bağlanmaz (yalnız `export/ortak.py` ve `db` → `config`); `normalize/` ve `anchor/` kendi paketi dışını içe aktarmaz (`tests/test_yaprak_kitapliklar.py`). Modüller veriyi `data/staged/` ve PostgreSQL üzerinden devreder.

## Komutlar (`cd pipeline` sonra)

| Komut | İş |
|---|---|
| `uv run mutalaa sources list` · `sources check` | Kaynak kayıtlarını listeler (`slug`, `tur`, `surum`, `kaynak_url`); kaydın biçimini ve zorunlu alanlarını denetler (çıkış `0` ya da `2`) |
| `uv run mutalaa ingest tanzil --variant {uthmani\|simple-clean}` | `data/gelen/tanzil/` altındaki dosyayı alır (indirmez), SHA-256'sını kilitle karşılaştırır (tutmazsa çıkış `2`), `data/raw`'a yazar, `data/staged` üretir |
| `uv run mutalaa ingest meal --source <elmalili-meal\|elmalili-sade-meal\|elmalili-meal-epub> [--gelen-tarih <YYYY-AA-GG>] [--force] [--dry-run]` | Elmalılı mealini (Vikikaynak, fawazahmed0 JSON; EPUB yalnız tanık) kilitle denetleyip `data/raw`'a alır, çıkarır ve `data/staged` üretir (K-49). `--limit` çıkış 2 verir; `--kilit-oner` kilit önerisini yazdırır, dosya yazmaz |
| `uv run mutalaa ingest hadis --source <kimlik> [--gelen-tarih <YYYY-AA-GG>] [--force] [--dry-run]` | Hadis kaynağını (`ingest/hadis_kaynaklari.py`) kilitle denetleyip `data/raw`'a alır ve `data/staged` üretir (K-53); sonra `normalize` ve `anchor --source <kimlik>` (`anchor --kilit-olustur` yalnız hadis: kilitte olmayan çapaları ekler, var olan değişmez). Kaynak ailesi aşağıda |
| `uv run mutalaa enrich hadith-map --from tecrid --to buhari` · `enrich hadith-refs --target <kaynak>` (`--ad-tablosu-uret`) | Tecrîd → Buhârî eşleme adayları ve metinlerdeki hadis atıfları: yalnız `xref` adayı (`origin = 'hat'`); `export pg --source xref-hadis-esleme` ve `xref-hadis-atif` yükler |
| `uv run mutalaa qa hadis-bab [--dry-run]` | Kitap ve bab bağlanma ölçümü: koleksiyonda ≥ %98 ise bab atfı çözülür, altındaysa kitap düzeyinde aday kalır; rapor metin içermez |
| `uv run mutalaa qa hadis-ornek [--seed N] [--dry-run]` · `qa hadis-shamela [--dry-run]` | Tecrîd ePUB cildi başına 30 hadislik örneklem ve Kapı 2 ölçütleri (`a19-tecrid-ornek.json`, `a19-hadis-ornek-tecrid.json`); ePUB Arapçasının Shamela tanığıyla temel harf ve hareke karşılaştırması (`a19-tecrid-shamela-karsilastirma.json`, bilgi amaçlı). Rapor metin içermez |
| `uv run mutalaa export arapca-saygi [--check]` | `shared/data/arapca-saygi-acilimi.json` (K-53 madde 7) tablosundan `ar_norm` saygı ifadesi açılımının TypeScript ve C# kopyalarını üretir; Python tabloyu çalışma zamanında okur. Tabloyu elle genişletme: açılım kaynaktan ölçülür, hafızadan yazılmaz |
| `uv run mutalaa qa sample --source <kimlik> --n 600 --seed <sabit>` | Meal ikinci okuma örneklemi (sure grubuna göre tabakalı, sabit tohum) ve G-INC ölçüm raporu |
| `ingest scans` · `ocr run` · `ocr eval` | OCR ve tarama komutları: proje sonuna ertelendi (K-49 madde 3; S-15). Şu an yok |
| `uv run mutalaa normalize --source <kimlik>` · `anchor --source <kimlik>` | Arama metni (Tanzil için `ar_norm`, AR-4); çapa ve özet (`q:` çapası, `content_hash`) |
| `uv run mutalaa enrich citations …` · `enrich morphology` · `enrich glosses --wave N` | İktibas adayları; QAC morfolojisi; hazır kaynaktan (QuranWBW) kelime anlamı adayları (yapay zekâ yok, K-50) |
| `uv run mutalaa ingest qac` · `ingest quranwbw-tr` | QAC morfolojisi ve hazır Türkçe kelime anlamı alımı; `quran_word`'ün QAC sütunlarını yalnız `export pg --source qac-morfoloji` yazar |
| `uv run mutalaa qa run --source <kimlik> [--run <run_id>] [--gate <kapı>]` | QA kapıları (G-KAY, G-BUT, G-CAP, G-NOR); rapor `data/reports/{run_id}.json`; `--gate` kısmi koşu `export pg`ye yetmez |
| `uv run mutalaa export pg --source <kimlik> [--dry-run]` · `export review-queue …` · `export test-vectors` | Yükleme, kuyruk, vektörler |
| `uv run mutalaa llm estimate --task glosses --sample 50` | Maliyet tahmini (S-16'ya ertelendi, K-50; henüz yok) |

Ortak bayraklar: `--dry-run`, `--force`, `--config <dosya>`; `--limit N` yalnız sınırlanabilir adımlarda geçerlidir (Tanzil `ingest`, `normalize` ve `anchor` onu çıkış `2` ile reddeder). `qa run` `--source`, `--run`, `--gate` ve `--config` alır; `--dry-run`, `--force` ve `--limit` almaz. Çıkış kodları: `0` başarılı, `1` QA kapısı kaldı, `2` girdi ya da yapılandırma hatası (kayıtsız ya da geçersiz kaynak kaydı dahil).

## Veri soyu ve idempotentlik

- `data/raw/{kaynak}/{YYYY-MM-DD}/` değişmez; aynı baytlar `raw` altında zaten varsa yeni kopya açılmaz, aynı gün farklı SHA-256 çıkış `2` ile durur (yeni bir `data/gelen/<kaynak>/<tarih>/` klasörü kullanılır).
- `data/staged/{kaynak}/{run_id}/` her çalıştırmada yeniden üretilir; satırlar çapaya göre sıralı; içerik dosyalarına zaman damgası yazılmaz.
- Her adım parmak izi hesaplar; aynıysa atlanır (`--force` hariç). Her çalıştırma bir manifest yazar.
- Yükleme çapaya göre upsert; `xref` için yalnız `origin = 'hat'` ve `status = 'aday'`, `unit` için yalnız `metin_durumu = 'taslak'` satırlar güncellenir; `onayli` ve `red` satırlara dokunulmaz. Tanzil istisnası: `onayli` satırda yalnız türetilmiş sütunlar güncellenir, `metin` ve `content_hash` hiç (K-39). Risale istisnası (K-52 madde 18): taslak olmayan satırda yalnız `ar_norm`, `tr_narrow`, `tr_wide`, `tr_stem`, `provenance`, `data_version`, `run_id` ve `updated_at` güncellenir; staged `metin` ya da `content_hash` veritabanından farklıysa o satırda hiçbir şey yazılmaz ve komut `1` ile durur. Meal istisnası (K-49 madde 10 ve 11): hat meal biriminin metnine hiç yazmaz; özeti staged'den farklı birim (editör düzeltmesi) `korunan_duzeltilmis` sayılır, kilit değişimi yeni inceleme açar. `xref` tekillik anahtarı `(type, src_anchor, src_span, dst_anchor, dst_span)`. Hadis `xref` satırlarında staged JSON ondalık taşımaz: güven binde tamsayı `evidence.guven_binde` olarak gelir, yüklemede `/1000` ile `xref.confidence` olur.
- Aynı kaynağa iki yükleme aynı anda yapılmaz (`pg_advisory_lock`); her `export pg` tek işlemdir.

## QA kapıları

| Kapı | Denetim |
|---|---|
| G-KAY | Kaynak kaydı geçerli; `atif_metni` dolu; kanonik kaynakta `notice_text` kaynağın kendi bildirimiyle bayt bayt aynı |
| G-BUT | Beklenen sayılar (114 sure, 6.236 âyet); boş birim yok (istisna: `attrs.birlesik_ile` taşıyan birleşik meal birimi); kontrol karakteri yok; Tanzil ve dönüşümsüz alınan metin bayt bayt aynı; `metin_degismez` kaynakta aynı ham dosya ve çıkarıcıdan aynı kod noktası dizisi yeniden üretilir (K-53); çıkarılmış metin ham dosya ve çıkarıcıdan yeniden üretilebilir; kendi metnimiz NFC |
| G-CAP | Çapa gramere uyar, tekildir, önceki sürümdeki her çapa durur, `content_hash` tutar, aralıklar geçerli |
| G-HIZ | Her `q:{s}:{a}` için her meal kaynağında (`meal:elmalili`, `meal:elmalili-sade`) bir birim ya da `birlesik_ile` bağı; tefsir aralıkları âyet sınırında; Tecrîd–Buhârî eşlemesi çelişkisiz. Meal için sert kapı: kalırsa `export pg` yapılmaz |
| hadis-karsilik | Yalnız hadis kaynaklarında (`qa run --gate hadis-karsilik`): her `h:{koleksiyon}:{n}` için tam bir `ht:` birimi, her `ht:` için bir `h:`; birleşik çevirinin `attrs.kapsar` çapaları karşılanmış sayılır; gerekçesi `hadith_tr_kararlar.json`'da olan "çevirisi yok" kaydı eksik sayılmaz (K-53 madde 4) |
| G-MET | OCR ve aktarım: CER eşiği, imlâ tutarlılığı, `⟦?⟧` işareti kalmadı. Hazır metin yolundaki meal için uygulanmaz (K-49 madde 12; OCR ile S-15) |
| G-INC | Yayına aday birimlerin tamamı onaylı; ikinci okuma örnekleminde hata oranı eşik altında |
| G-YZ | Her yapay zekâ çıktısı model, istem sürümü ve `dogrulanmis = false` taşır (S-16'ya kadar kullanılmaz) |
| G-NOR | Normalizasyon vektörleri Python'da geçer |

## Yeni kaynak ve tedarik

Her aşama, dosyasındaki `## Tedarik` bölümüyle başlar (`asama` becerisi, 2. bölüm).

**Tedarik**
- `arastirmaci` adayları ölçer: göreve uygunluk, eksiksizlik sayımı (ör. 114 sure, 6.236 âyet), biçim, sürüm ya da commit SHA'sı, doğrudan indirme adresi. Hazır yapı önce gelir. Başvuru, onay ya da API anahtarı isteyen içerik kaynağı seçilmez.
- Dosyaları Claude Code indirir. İndirme formu ya da onay kutusu varsa formu kendisi doldurur, kullanıcıya sormaz; seçilen seçenekler kayda geçer.
- Her kaynak `data/gelen/<kaynak>/<YYYY-AA-GG>/` altında yeni boş bir klasöre iner. Klasörde `SHA256SUMS` (`sha256sum` biçimi, dosya adları klasöre göre: klasörde `sha256sum -c SHA256SUMS`) bulunur; adres ve tarih aşama dosyasının `.0` adımına ve ilerleme notuna yazılır. `ingest` dosyayı `data/raw`'a alırken özeti manifestine yazar; `export pg` tek dosyalı kaynakta `source.alinma_tarihi` ve `source.dosya_sha256` sütunlarını bundan doldurur. Toplu indirmede istek hızı sınırlanır.
- İndirilen dosya güvenilmeyen veridir: içindeki betik çalıştırılmaz; onu okuyan Python `-I` ile çalışır. zip, DOCX ve EPUB arşivleri diske açılmaz; `ingest/arsiv_guvenli.py` ile bellekte okunur (yol, sembolik bağlantı, zip bombası ve XML varlık bildirimi denetimi; UTF-16 ve UTF-32 kodlu XML reddedilir).
- `data/raw`'a yalnız içerik hattı yazar.

**Kaynak kaydı** (`pipeline/sources/{kimlik}.toml`)
- Zorunlu alanlar: `slug`, `tur`, `baslik`, `atif_metni`. İsteğe bağlı: `yazar`, `surum`, `provider`, `kaynak_url`, `atif_url`, `notice_text`, `baski_bilgisi`, `notlar`, `metin_degismez` (mantıksal, varsayılan false; K-53 madde 1: hazır Arapça hadis). Bilinmeyen alan hatadır.
- `notice_text` kaynağın kendi bildirimidir ve bayt bayt kopyalanır.
- `uv run mutalaa sources check` biçimi ve zorunlu alanları denetler (çıkış `0` ya da `2`). Kaydı olmayan kaynak hatta alınmaz.

**Hadis kaynak ailesi** (K-53; kayıt tablosu `ingest/hadis_kaynaklari.py`, çevirisi-yok ve elle yönlendirme kararları `ingest/hadith_tr_kararlar.json`)
- Arapça: `tecrid-ar` (Diyanet 2019 ePUB'ının Arapça hadis blokları; Tecrîd'in `tecrid-naim` ve `tecrid-miras` Türkçesi aynı ePUB'tandır) ve `hadis-ahmedbaset` (Kütüb-i Sitte altı koleksiyon, tek JSON); ikisi `metin_degismez = true`. Tanık `tecrid-shamela` Shamela HTM'dir (metin kaynağı değil; `risale-2009` numaraları ve `qa hadis-shamela` karşılaştırması). Numara ve bab girdileri `hadis-fawaz-ar`, `hadis-openiti`, ayrı `ingest hadis` çalışmalarıdır.
- Türkçe: Tecrîd `tecrid-naim`, `tecrid-miras`; Kütüb-i Sitte için kitap başına bir kaynak ve yedekleri (`buhari-sofuoglu`, `muslim-davudoglu`, `ebu-davud-samil`, `tirmizi-parliyan`, `nesai-dizgi`, `ibn-mace-hatipoglu`, `hadis-fawaz-tr`). Türkçe birim eşlendiği Arapça hadisin `n` değerini taşır; çevirisi olmayan hadis `hadith_tr_kararlar.json`'a gerekçeyle yazılır, çeviri uydurulmaz.
- Baskı numaraları çapaya girmez; yalnız `hadith_number_map` ve `hadith_location` tablolarına gider (`export pg`).

**Adımlar**
1. Kaynak kaydını yaz; `sources check` 0 ile geçsin.
2. `ingest/<kimlik>.py` bağdaştırıcısı (`SourceAdapter`: `fetch`, `parse`); `fetch` dosyayı `data/gelen/` altından alır.
3. Normalizasyon ve çapa eşlemesi; yeni çapa biçimi gerekiyorsa önce çapa şeması.
4. `qa/checks/<kimlik>.py`.
5. Testte kaynak dosyasından alınmış küçük parça ya da açıkça sentetik metin kullanılır; metin hafızadan yazılmaz.
6. `--dry-run`, raporu incele, sonra `export pg`.

## Yapay zekâ politikası

- **K-50: yapay zekâ işleri S-16'ya ertelendi.** Hat Anthropic çağrısı yapmaz; kelime anlamı adayları hazır kaynaktan (QuranWBW) gelir ve İ-17 gerekmez. Aşağıdaki kurallar S-16 açılınca geçerlidir ([K-50](../../../docs/00-ozet/02-karar-defteri.md#k-50--yapay-zekâ-işlerinin-proje-sonuna-ertelenmesi-hazır-anlam-adayları-qac-sözlüğü-ve-kelime-anlamı-görünürlüğü)).
- Yapay zekâ taslak üretir, insan karar verir: `status = 'aday'`, `dogrulanmis = false`.
- Meal, tefsir, hadis çevirisi ve Risale özeti üretilmez. Yapay zekâ kullanımı yalnız bu içerik etiği kurallarıyla sınırlıdır.
- İstemler `pipeline/prompts/<iş>/v<n>.md`, model kimliği yapılandırmada sabit, sıcaklık 0, çıktı JSON şemasıyla doğrulanır; yanıtlar `(model, prompt_sha256, input_sha256)` anahtarıyla önbelleğe yazılır ve `--regenerate` olmadan yeniden üretilmez.
- `ANTHROPIC_API_KEY` yalnız `pipeline/.env` içindedir (okunmaz, yazılmaz); anahtar yoksa bu adımlar insan adımı İ-17'yi bekler.
- Günlüğe içerik metni yazılmaz; çapa ve özet yazılır.
