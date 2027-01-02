# Aşama haritası

> **Sürüm:** 1.14 · **Tarih:** 30 Aralık 2026 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) · [K-55](../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22) · [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-51](../00-ozet/02-karar-defteri.md#k-51--bağlantı-katmanı-ofsetli-tabloların-korunması-otomatik-türkçe--kök-onayı-değerlendirme-setleri-ve-yayın-kapısı) · [K-08](../00-ozet/02-karar-defteri.md#k-08--platform-sırası) · [K-31](../00-ozet/02-karar-defteri.md#k-31--geliştirme-aracı-claude-code) · [K-38](../00-ozet/02-karar-defteri.md#k-38--kaynak-edinimi-dijital-öncelikli-kanıtla-yükseltme) · [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi) · [K-50](../00-ozet/02-karar-defteri.md#k-50--yapay-zekâ-işlerinin-proje-sonuna-ertelenmesi-hazır-anlam-adayları-qac-sözlüğü-ve-kelime-anlamı-görünürlüğü)

Bu dosya [Fazlar](../08-yol-haritasi/01-fazlar.md) planını Claude Code'un yürütebileceği aşamalara böler. Her aşamanın kendi dosyası vardır ve `/asama <no>` ile başlatılır. Bir aşama tek oturumda bitmek zorunda değildir; aşama dosyasındaki adımlar (`A07.1`, `A07.2` …) tek oturumluk iştir. A09–A40 aşamalarının (A39 hariç) ilk adımı `.0` numaralı tedarik adımıdır (`A09.0`): gerekli yapılar araştırılır, aşamanın `## Tedarik` bölümüne yazılır ve indirilir; öteki adımların numaraları kaymaz ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük)). Aşamaların durumu [İlerleme](./05-ilerleme.md) dosyasında, Claude Code'un yapamadığı işler (hesap, altyapı, editör emeği) [İnsan adımları](./06-insan-adimlari.md) dosyasındadır.

## 1. Aşamalar

| No | Aşama | Faz | Önkoşul | İnsan adımı |
|---|---|---|---|---|
| [A00](./asamalar/A00-ortam-ve-depo.md) | Ortam, klasör ve depo hazırlığı | 0 | — | İ-01 |
| [A01](./asamalar/A01-devre-disi.md) | Devre dışı | 0 | — | — |
| [A02](./asamalar/A02-tek-depo-iskeleti.md) | Tek depo iskeleti (pnpm + Turborepo, .NET çözümü, uv) | 0 | A00 | — |
| [A03](./asamalar/A03-yerel-altyapi.md) | Yerel altyapı: Docker Compose, PostgreSQL 18, SeaweedFS | 0 | A02 | İ-01 (Docker Desktop) |
| [A04](./asamalar/A04-capa-ve-test-vektorleri.md) | Çapa grameri ve ortak test vektörleri | 0 | A02 | — |
| [A05](./asamalar/A05-arama-normalizasyonu.md) | Arama normalizasyonu (TS, C#, Python) | 0 | A04 | — |
| [A06](./asamalar/A06-kaynak-kayitlari-ve-enumlar.md) | Kaynak kayıtları ve ortak enum şeması | 0 | A02 | — |
| [A07](./asamalar/A07-editoryal-veritabani.md) | Editoryal veritabanı (EF Core 10 + PostgreSQL 18) | 0 | A03, A04, A06 | — |
| [A08](./asamalar/A08-ci-is-akislari.md) | CI iş akışları (GitHub Actions) | 0 | A05, A07 | İ-16 |
| [A09](./asamalar/A09-elmalili-ocr-pilotu.md) | Elmalılı OCR pilotu ve yol seçimi (OCR motorları ve hazır metin adayları, K-38). **Ertelendi (K-49; S-15)** | 0 | A02, A06 | İ-09, İ-10, İ-17 (gerekmiyor) |
| [A10](./asamalar/A10-tanzil-alimi.md) | Tanzil alımı ve değişmezlik testleri | 1 | A05, A06, A07 | — |
| [A11](./asamalar/A11-kuran-yapisi-ve-sayfa-eslemesi.md) | Kur'an yapısı: sure adları, cüz, secde, sayfa eşlemesi | 1 | A10 | İ-23 |
| [A12](./asamalar/A12-arama-indeksi-ve-paket-semasi.md) | Arama indeksi ve paket şeması | 1 | A05, A10 | — |
| [A13](./asamalar/A13-yayinlayici-ve-kalite-kapisi.md) | Yayınlayıcı ve kalite kapısı (ilk `dev` `core`) | 1 | A07, A12 | — |
| [A14](./asamalar/A14-api-editor-uclari.md) | API editör uçları | 1 | A07 | — |
| [A15](./asamalar/A15-editor-paneli.md) | Editör paneli (sekiz rota; A14 liste öğesi ve kesin JSON sayısı düzeltmesi dahil) | 1 | A14 | — |
| [A16](./asamalar/A16-elmalili-meali.md) | Elmalılı mealleri: orijinal ve sadeleştirilmiş, hazır metin yolu, inceleme kuyruğu, iki tur araçları | 1 | A10, A15 | İ-11 (aşamayı bekletmez) |
| [A17](./asamalar/A17-kelime-katmani.md) | Kelime katmanı: `quran_word`, `kelime-kok`, hazır anlam adayları (yapay zekâ taslağı yok, K-50; S-16) | 1 | A10, A11 (A11.2), A15 | İ-12 |
| [A18](./asamalar/A18-baglantilar-ve-altin-setler.md) | Bağlantılar (`xref`) ve değerlendirme setleri | 1 | A16 (A16.4 yeterli), A17 | İ-12 (aday kalan eşlemeler), İ-13 (isteğe bağlı) |
| [A19](./asamalar/A19-hadis-hatlari.md) | Hadis hatları | 1 | A10, A15 | İ-11, İ-14 |
| [A20](./asamalar/A20-risale-altyapisi.md) | Risale altyapısı ve metni | 1 | A07, A13 | İ-24, İ-28 |
| [A21](./asamalar/A21-mobil-iskelet.md) | Mobil iskelet | 2 | A02, A04 | İ-15 (`eas init` ve derleme), İ-30 (cihaz kabulü; A21 teknik tamam olunca İ-30 bitene kadar `engelli`, A22'yi bekletir) |
| [A22](./asamalar/A22-tasarim-vitrini.md) | Tasarım vitrini ve `ui-tokens` | 2 | A21, İ-30 | İ-22 (durdurmaz), İ-31 (görsel kabul; A22 kod ve testlerle kapanır, İ-31 A24'ü bekletir) |
| [A23](./asamalar/A23-cihaz-veri-katmani.md) | Cihaz veri katmanı | 2 | A13, A21 | İ-32 (Android cihaz kabulü; A23 kod ve testlerle kapanır, İ-32 A24'ü bekletir) |
| [A24](./asamalar/A24-okuyucu-mushaf-c.md) | Okuyucu: Mushaf C, okuma biçimleri, sayfalayıcı | 2 | A23, A11 (A11.2, A11.4–A11.6), İ-31, İ-32 | İ-33 (çizim kapısı; A24.3 ve A24.4 ekranı), İ-34 (cihaz kabulü; A24 kod ve testlerle kapanır, İ-34 A25'i bekletir) |
| [A25](./asamalar/A25-secim-kelime-karti-baglantilar.md) | Seçim, kelime kartı, Bağlantılar paneli, geri dönüş | 2 | A24, İ-34 | İ-35 (meal seçimi denemesi; yerel seçimin açılmasını bekletir), İ-36 (cihaz kabulü; A25 kod ve testlerle biter, İ-35 ve İ-36 bitene kadar `engelli`; A30, A31 ve A33'ü bekletir) |
| [A26](./asamalar/A26-mushaf-a.md) | Mushaf A (Medine düzeni) | 2 | A24 | İ-37 (ön ölçüm; A26.2 ve sonrasını bekletir), İ-38 (Android kabulü; A26 bitene kadar `engelli`, dolayısıyla A33 de bekler) |
| [A27](./asamalar/A27-ses-sistemi.md) | Ses sistemi: hazır kayıtlar, ayna, çevrimiçi öncelikli dinleme, isteğe bağlı indirme | 2 | A24, A13, A29 (A29.4; yalnız ses indirmesi için) | İ-18 (canlı ayna), İ-15 (iOS denemesi) |
| [A28](./asamalar/A28-arama-ekrani.md) | Arama ekranı | 2 | A12, A24 | — |
| [A29](./asamalar/A29-kutuphane-ve-depolama.md) | Kütüphane ve Depolama yöneticisi | 2 | A23 | — |
| [A30](./asamalar/A30-defterim-ve-ilerleme.md) | Defterim, hatim ve yedekleme | 2 | A23, A25 | — |
| [A31](./asamalar/A31-hadis-ve-risale-okuyuculari.md) | Hadis ve Risale okuyucuları | 2 | A25, A19, A20 | — |
| [A32](./asamalar/A32-ayarlar-erisilebilirlik-oz-test.md) | Ayarlar, ilk açılış, erişilebilirlik, kaynaklar, öz test | 2 | A24, A29 | İ-27 |
| [A33](./asamalar/A33-uctan-uca-test-ve-ic-dagitim.md) | Uçtan uca testler, performans, iç dağıtım | 2 | A24 … A32 | İ-21, İ-39 (iOS'ta Mushaf A görünürlüğünü bekletir) |
| [A34](./asamalar/A34-magaza-yayini.md) | Mağaza v1 yayın hazırlığı | 3 | A33 | İ-11 (meal turları), İ-15, İ-18, İ-27 |
| [A35](./asamalar/A35-hesap-ve-gizlilik.md) | Hesap ve gizlilik | 4 | A34 | İ-20 |
| [A36](./asamalar/A36-senkron.md) | Senkron ve bağlantı oyları | 4 | A35 | İ-20 (canlıya açılış) |
| [A37](./asamalar/A37-elmalili-tefsir-paketi.md) | Elmalılı tefsir paketi | 4 | A16 (A16.4 yeterli), A18 | İ-11 |
| [A38](./asamalar/A38-web.md) | Web (Next.js) | 5 | A34 | İ-18 |
| [A39](./asamalar/A39-devre-disi.md) | Devre dışı | 6 | — | — |
| [A40](./asamalar/A40-mushaf-b.md) | Mushaf B (Türk hattı) | 6 | A24 | — |

Faz numaraları: 0 Hazırlık, 1 İçerik hattı, 2 Mobil v1 (iç test), 3 Mağaza v1, 4 v1.x, 5 Web, 6 Ek içerik ([Fazlar](../08-yol-haritasi/01-fazlar.md)). A01 ve A39 numaraları kullanılmaz; önkoşulları ve bağımlıları yoktur.

## 2. Bağımlılıklar

```mermaid
flowchart LR
  A00 --> A02
  A02 --> A03
  A02 --> A04 --> A05
  A02 --> A06
  A03 --> A07
  A04 --> A07
  A06 --> A07
  A05 --> A08
  A07 --> A08
  A02 --> A09
  A06 --> A09
  A05 --> A10
  A06 --> A10
  A07 --> A10
  A10 --> A11
  A10 --> A12
  A05 --> A12
  A07 --> A13
  A12 --> A13
  A07 --> A14 --> A15
  A10 --> A16
  A15 --> A16
  A10 --> A17
  A11 --> A17
  A15 --> A17
  A16 --> A18
  A17 --> A18
  A10 --> A19
  A15 --> A19
  A07 --> A20
  A13 --> A20
  A04 --> A21
  A02 --> A21
  A21 --> A22
  A21 --> A23
  A13 --> A23
  A23 --> A24
  A22 -->|İ-31| A24
  A11 --> A24
  A24 --> A25
  A24 --> A26
  A24 --> A27
  A13 --> A27
  A29 --> A27
  A24 --> A28
  A12 --> A28
  A23 --> A29
  A23 --> A30
  A25 --> A30
  A25 --> A31
  A19 --> A31
  A20 --> A31
  A24 --> A32
  A29 --> A32
  A32 --> A33
  A33 --> A34
  A34 --> A35 --> A36
  A16 --> A37
  A18 --> A37
  A34 --> A38
  A24 --> A40
```

A33'ün önkoşulu A24 ile A32 arasındaki bütün aşamalardır; grafikte yalnız A32 gösterildi. Önkoşulda parantez içinde adım yazılıysa (ör. "A11 (A11.2)") o aşamanın yalnız bu adımlarının bitmiş olması yeter; `/asama` ve `/durum` bunu ilerleme notundan okur.

## 3. Kritik yol ve paralellik

- **Tedarik ve kalite belirler.** Her aşama tedarikle başlar: gerekli yapılar internette ve GitHub'da araştırılır, `## Tedarik` bölümüne yazılır ve Claude Code tarafından indirilir. Hiçbir aşama dış bir cevabı, onayı ya da tarihi beklemez. Kritik yolu önkoşul aşamaları ile editoryal kalite (editör onayı, Yayınlayıcı kalite kapısı) belirler ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük)).
- **Mobil uzun içerik işlerini beklemez.** A13 ilk `dev` `core` paketini Tanzil metni, A11'in yapı verisi (kelime bölmesi, sayfa eşlemesi, cüz ve secde) ve açıkça sentetik `test-` fikstürleriyle üretir. Mobil aşamaları (A21 sonrası) buna dayanır. Meal (A16), kelime katmanı (A17), bağlantılar (A18), hadis (A19) ve Risale (A20) hazır oldukça paketler yeniden yayımlanır.
- **Editör emeği gereken aşamalar yarıda bırakılabilir.** A11 (İ-23), A16 (İ-11 meal turları aşamayı kapatmayı da A18, A19 ve A37'yi de bekletmez; `public` yayını ve Faz 1 çıkışı için sürer, [K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi) madde 12), A17 (İ-12; İ-17 gerekmez, K-50), A18 (İ-12; İ-13 isteğe bağlı örneklem denetimidir ve hiçbir şeyi bekletmez, K-51), A19 (İ-11, İ-14) ve A20 (İ-24, İ-28) araç ve kuyruğu kurar; editör turu, editör denetimi ya da hesap ve anahtar adımı yalnız kendisine bağlı alt adımı bekletir. Aşamanın kalanı ve başka aşamalar sürer; Claude Code devam için sormaz. Kalan iş yalnız o insan adımını bekliyorsa İlerleme dosyasında durum `engelli` olur; Not sütununa biten adımlar ve beklenen insan adımı yazılır (ör. "A19.0–A19.3 tamam; İ-11 hadis turları bekleniyor"). A11'de sure adlarının onayı (A11.3) İ-23'e bağlıdır ve A15 panelinin `kuyruk/sure-adi` rotasından (A14'ün karar uçlarıyla) verilir; A17 ve A24 yalnız A11'in yapı adımlarına dayanır.
- **Cihaz kabulü A22'yi bekletir.** A21 teknik olarak bitince İlerleme'de `engelli` olur ("teknik tamam; İ-30 bekleniyor"); A22 İ-30 bitmeden başlamaz ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 8). Bu, emülatör doğrulamasının aşamayı bekletmediği genel kuralın (CLAUDE.md çalışma düzeni 3) altı istisnasından biridir.
- **Görsel kabul A24'ü bekletir.** A22 kod ve otomatik testlerle `tamam` olur; İ-31 `bekliyor` kalır. A23 beklemez; A24 İ-31 bitmeden başlamaz ([K-55](../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22) madde 8). Bu, aynı genel kuralın ikinci istisnasıdır.
- **Veri katmanının cihaz kabulü A24'ü bekletir.** A23 kod ve otomatik testlerle `tamam` olur; İ-32 (Android) `bekliyor` kalır ve A24 İ-32 bitmeden başlamaz ([K-56](../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) madde 1). Bu, aynı genel kuralın üçüncü istisnasıdır. iOS listesi A24'ü bekletmez.
- **Okuyucunun iki cihaz adımı.** İ-33 (Android 15+ çizim kapısı) yalnız A24.3'ü ve A24.4'ün ekran kısmını bekletir; A24'ün kalanı sürer. İ-34 (okuyucunun cihaz kabulü) A25'in önkoşuludur; A24 kod ve otomatik testlerle `tamam` olur ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 12). Bu, aynı genel kuralın dördüncü istisnasıdır.
- **Seçim ve kelime kartının cihaz kabulü A30, A31 ve A33'ü bekletir.** A25 kod ve otomatik testlerle biter ama İ-35 ve İ-36 yapılana kadar `engelli` kalır ("teknik tamam; cihaz kabulü bekleniyor"; [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 11). A28 ve A29 beklemez. Bu, aynı genel kuralın beşinci istisnasıdır.
- **Mushaf A'nın iki cihaz adımı.** İ-37 (telefonda ön ölçüm) A26.2 ve sonrasını bekletir. A26 kod ve testlerden sonra İ-38 (Android kabulü) geçene kadar `engelli` kalır ("teknik tamam; İ-38 bekleniyor"; [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)); A33 bunu bekler, öteki aşamalar beklemez. iOS listesi (İ-39) A33'te yürütülür. Bu, aynı genel kuralın altıncı istisnasıdır.
- **Paralel yürütülebilecek gruplar** (önkoşulları tamamsa): A03 ile A04 ile A06; A14 ile A12; A22 ile A23; A26, A28, A29 birbirinden bağımsızdır; A27 A29.4 bitince başlar (ses indirmesi A29 kuyruğunu kullanır).
- **Önerilen sıra:** A00 → A02 → A04 → A06 → A03 → A05 → A07 → A10 → A11 (A11.3 hariç) → A12 → A13 → A21 → A22 → A23 → A24 → A25 → (A28, A29, A30, A27) → A14 → A15 → A11.3 (sure adları) → A16 → A17 → A18 → A19 → A20 → A26 → A31 → A32 → A33 → A08 (GitHub hazır olunca daha önce) → A34. Bu sıra bir öneridir; `/durum` başlanabilecek aşamaları önkoşula göre listeler.

## 4. Fazların çıkış ölçütleriyle eşleşme

| Faz çıkış ölçütü ([Fazlar](../08-yol-haritasi/01-fazlar.md)) | Aşama |
|---|---|
| Kaynak kayıtları geçerli: `sources check` hatasız biter | A06 |
| Vektör testleri üç dilde CI'da yeşil | A04, A05, A08 |
| Elmalılı için hazır metin yolu K-49 ile seçildi (OCR ve A09 ertelendi; S-15) | K-49 |
| Yerel ortam tek komutla kalkıyor | A03 |
| `core` aynı girdiyle aynı içerik özetini üretiyor; değişmezlik ve kalite kapısı testleri yeşil; `public` manifest onaysız birim, insan onayı isteyen türde aday bağlantı ve `test-` önekli kaynak içermiyor | A10, A13 |
| Orijinal Elmalılı meali iki düzeltme turundan geçti (tur 1 ve tur 2; sadeleştirilmiş mealin turları fazı bekletmez). Turlar A16'nın kapanışını bekletmez; A18, A19 ve A37 bunlarla başlar ve ilerler, turlar `public` yayının ve Faz 1 çıkışının şartıdır | A16 (araçlar), İ-11 (turlar) |
| Her otomatik bağlantı kapısı (tür ve alt tür: `kok/tr_lemma`, `kok/xref`, `lemma`, `benzer_ayet/sozluksel`, `benzer_ayet/alim`) için kapı raporu ve `xref_gate` satırı var; kapılar değerlendirme setleriyle (`altin`, `silver`, `sentetik`) geçildi | A18 |
| Maestro akışları yeşil; arama p95 < 50 ms (K-17); erişilebilirlik tamam | A28, A32, A33 |
| `public` kuru çalıştırması 0 ile bitiyor; terfide içerik özetleri iç kanalda test edilen yayınla aynı (P-14); `public` yapıt taraması yeşil; mağazada yayında | A34 |

## İlgili dosyalar

- [Claude Code rehberi](./README.md) · [İlerleme](./05-ilerleme.md) · [İnsan adımları](./06-insan-adimlari.md) · [Çalışma düzeni](./02-calisma-duzeni.md)
- [Fazlar](../08-yol-haritasi/01-fazlar.md) · [Kapsam ve fazlar](../01-urun/01-kapsam-ve-fazlar.md) · [Karar defteri](../00-ozet/02-karar-defteri.md)
