# Mobil Ekranlar

> **Sürüm:** 1.12 · **Tarih:** 1 Ocak 2027 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) · [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek) · [K-09](../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji) · [K-15](../00-ozet/02-karar-defteri.md#k-15--hesap-ve-senkron-v1xte) · [K-18](../00-ozet/02-karar-defteri.md#k-18--depolama-yöneticisi-v1de) · [K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları) · [K-29](../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) · [K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme) · [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21)

Bu dosya mobil uygulamanın sekmelerini, rotalarını, ekranlarını, alt sayfalarını, ilk açılışını, ayarlarını, derin bağlantılarını ve gezinme kurallarını tanımlar. Rota ağacının temeli [Mobil mimari §4](../06-mobil/01-mobil-mimari.md#4-rotalar-expo-router) dosyasıdır; bu dosya o ağaca yalnız ekleme yapar ve eklemeleri işaretler. Okuma davranışı [Okuma deneyimi](./02-okuma-deneyimi.md), görünüş [Tasarım sistemi](./04-tasarim-sistemi.md) dosyasındadır.

## 1. Alt sekmeler

| Sekme | Kök ekran | İçerik |
|---|---|---|
| **Oku** | Kaldığın yerdeki Kur'an okuyucusu | Mushaf A/B/C, üç okuma biçimi, kelime kartı, Bağlantılar paneli, geri dönüş yığını, Fihrist |
| **Kütüphane** | Eser kataloğu | Elmalılı tefsiri, Hadis (Tecrîd-i Sarîh, Kütüb-i Sitte), Risale-i Nur; paket görünürlüğüne göre |
| **Ara** | Birleşik arama | Kapsam süzgeci, son aramalar, sonuçlar |
| **Defterim** | Kişisel çalışma | Yer imleri, vurgular, notlar, koleksiyonlar, hatim ve ilerleme |
| **Ayarlar** | Ayar listesi | Görünüm, okuma, mushaf, okuyucu ve dinleme, depolama, ilerleme ve gizlilik, erişilebilirlik, kaynaklar |

- Sekme simgeleri her zaman yazılı etiketle birlikte görünür.
- Mini oynatıcı sekme çubuğunun üstünde durur ([Mobil mimari §4](../06-mobil/01-mobil-mimari.md#4-rotalar-expo-router)).
- Odak modunda sekme çubuğu gizlenir; sayfaya tek dokunuş geri getirir ([Okuma deneyimi §4](./02-okuma-deneyimi.md#4-ekran-düzenleri)).
- Etkin sekmenin simgesine yeniden dokunmak o sekmenin kök ekranına döner. Oku sekmesinde bu, okuyucu ekranına dönmektir; okunan yer ve geri dönüş zinciri değişmez (bölüm 8).

## 2. Rota ağacı

`+` ile işaretli satırlar bu dosyanın mobil mimari ağacına eklediği rotalardır. Rota dosyası yalnız bir özellik bileşenini çağırır; iş mantığı `src/features/*` içindedir.

```
apps/mobile/src/app/
├─ _layout.tsx                              kök Stack: sağlayıcılar, açılış kapısı, hata sınırı
├─ index.tsx                             +  `/` → `/oku`
├─ [...capa].tsx                         +  çapa derin bağlantısı; başka her yol "Bulunamadı"
├─ onboarding/index.tsx                     ilk açılış; dört adım tek ekranda (bölüm 5)
├─ (tabs)/
│  ├─ _layout.tsx                           beş sekme + mini oynatıcı
│  ├─ oku/_layout.tsx                    +  Stack
│  ├─ oku/index.tsx                         Kur'an okuyucu (kaldığın yer)
│  ├─ oku/fihrist.tsx                    +  sure listesi, cüz ızgarası; "2:255" ve sayfa numarası alanı
│  ├─ oku/tefsir/[sure]/[ayet].tsx       +  telefonda tam ekran tefsir; Kütüphane'dekiyle aynı bileşen
│  ├─ kutuphane/_layout.tsx              +  Stack
│  ├─ kutuphane/index.tsx                   eser kataloğu
│  ├─ kutuphane/tefsir/index.tsx         +  tefsir içindekiler (sureler, mukaddime)
│  ├─ kutuphane/tefsir/[sure]/[ayet].tsx    tefsir okuyucu
│  ├─ kutuphane/hadis/index.tsx          +  koleksiyonlar
│  ├─ kutuphane/hadis/[koleksiyon]/index.tsx +  kitap ve bâb listesi
│  ├─ kutuphane/hadis/[koleksiyon]/[no].tsx hadis okuyucu
│  ├─ kutuphane/risale/index.tsx         +  kitaplar
│  ├─ kutuphane/risale/[kitap]/index.tsx +  bölüm ağacı
│  ├─ kutuphane/risale/[kitap]/[...bolum].tsx  Risale okuyucu
│  ├─ ara/index.tsx                         arama
│  ├─ defterim/_layout.tsx               +  Stack
│  ├─ defterim/index.tsx                    bölümlü liste: yer imi, vurgu, not, koleksiyon, hatim
│  ├─ defterim/koleksiyon/[id].tsx       +  koleksiyon ayrıntısı
│  ├─ defterim/hatim/[id].tsx            +  hatim ayrıntısı: 30 cüz ızgarası, 604 sayfa çubuğu
│  ├─ ayarlar/_layout.tsx                +  Stack
│  ├─ ayarlar/index.tsx
│  ├─ ayarlar/gorunum.tsx                   tema, yazı boyutları, yazı tipi
│  ├─ ayarlar/okuma.tsx                  +  biçim, meal gösterimi, takip, odak, Risale ayarları
│  ├─ ayarlar/mushaf.tsx                    çizim yolu, sayfa çevirme yönü
│  ├─ ayarlar/okuyucu.tsx                   okuyucu ve dinleme varsayılanları
│  ├─ ayarlar/depolama/index.tsx            Depolama yöneticisi
│  ├─ ayarlar/depolama/[packId].tsx         paket ya da okuyucu kaydı ayrıntısı
│  ├─ ayarlar/ilerleme.tsx               +  ilerleme ve gizlilik, yedek
│  ├─ ayarlar/erisilebilirlik.tsx        +
│  ├─ ayarlar/kaynaklar.tsx                 kaynaklar: atıf satırları ve açık kaynak bağımlılık listesi
│  ├─ ayarlar/hakkinda.tsx               +  sürüm, derleme türü, ilkeler
│  ├─ ayarlar/gelistirici/index.tsx      +  yalnız dev ve internal
│  ├─ ayarlar/gelistirici/vitrin.tsx     +  Tasarım vitrini
│  ├─ ayarlar/gelistirici/veri-katmani.tsx + Veri katmanı ve cihaz sınaması
│  ├─ ayarlar/gelistirici/cizim-sinamasi.tsx + İ-33 çizim sınaması
│  ├─ ayarlar/gelistirici/meal-secimi.tsx + İ-35 meal seçimi denemesi
│  ├─ ayarlar/gelistirici/baglanti-olcumu.tsx + Bağlantılar süresi ölçer (A25, İ-36)
│  ├─ ayarlar/gelistirici/mushaf-a.tsx    + Mushaf A sınaması: satır ölçümü, örnek sayfalar, başarım (A26, İ-37)
│  ├─ ayarlar/gelistirici/arama-olcumu.tsx + arama süresi ölçer (öneri; A28)
│  └─ ayarlar/gelistirici/oz-test.tsx    +  öz test, yalnız dev (öneri; A32)
├─ not/[id].tsx                          +  not düzenleyici, tam ekran modal (id = "yeni" ya da UUIDv7)
├─ hatim/yeni.tsx                        +  hatim oluştur, modal
├─ [...capa].tsx                            derin bağlantı: bütün çapa türleri için tek yakalayıcı rota (bölüm 7)
└─ sayfa/[no].tsx                        +  mushaf sayfası; çapa değildir (bölüm 7)
```

Ağaç hedef ağaçtır. Şu rotalar henüz yoktur: `ayarlar/gelistirici/arama-olcumu` (A28), `ayarlar/gelistirici/oz-test` (A32) ve `sayfa/[no]` (aşaması atanmadı; A25'te yazılmaz, [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10). Kök yığında `unstable_settings.anchor` `(tabs)`'tir; iç yığınlarda `anchor` yoktur. `not/[id]` tam ekran modal, `hatim/yeni` modaldır.

Hizalama notları:
- **Çözüldü (19 Ekim 2026):** not düzenleyici kök düzeyinde modal `not/[id].tsx`'tir ([Mobil mimari §4](../06-mobil/01-mobil-mimari.md#4-rotalar-expo-router)). Not okuyucudan açıldığında sekme değişmez; uzun yazı alt sayfaya konmaz ([NN/g](https://www.nngroup.com/articles/bottom-sheet/)).
- Derin bağlantı çapa türü başına ayrı rota değildir. Kök düzeyindeki tek yakalayıcı rota (`[...capa].tsx`) yolu `fromRoute` ile çapaya çevirir ([Çapa şeması §11](../03-veri/01-capa-semasi.md#11-packagesanchors-api)).
- Bağlantılar paneli, kelime kartı, lügat kartı, Okuma ayarları ve Dinleme sayfası rota değildir. Tek `SheetHost` içinde açılan alt sayfalardır (bölüm 4).

## 3. Ekran envanteri

### 3.1 Ortak durum kuralları

Her ekran bu kuralları izler; tabloda yalnız ekrana özgü durum yazılıdır.

| Durum | Davranış |
|---|---|
| Yükleniyor | İçerik yerel SQLite'tan gelir. 150 ms'den kısa sürerse bir şey gösterilmez, uzarsa iskelet satırlar görünür (öneri). Dönen çark yalnız indirme ve dışa aktarma gibi uzun işlerde kullanılır. |
| Boş | Boş durum kartı: tek cümle ve tek eylem. Ebru motifi yalnız burada ve tanıtımda kullanılır. |
| Hata | Satır içi kart: "Bir sorun oluştu" ve "Yeniden dene". Kullanıcının yazdığı kaybolmaz. Hata türleri [Mobil mimari §11](../06-mobil/01-mobil-mimari.md#11-hata-ve-çevrimdışı-davranış). |
| Çevrimdışı | Cihazdaki içerik tam çalışır. Ağ isteyen eylem "İnternet bağlantısı yok. İndirilen içerik okunabilir." der; indirme kuyruğa alınır. |
| Derlemede yok | Paket bu derlemenin manifestinde değilse eserin bölümü Kütüphane'de ve Bağlantılar panelinde yer almaz. |

### 3.2 Ekranlar

| Ekran (rota) | Amaç | Ana bileşenler | Ekrana özgü durumlar |
|---|---|---|---|
| Tanıtım (`onboarding`) | Tema, okuma biçimi, isteğe bağlı paketler | Adım göstergesi, tema kartları, mushaf kartları, StorageRow listesi | Çevrimdışı: paket adımı "Sonra indir" der; tanıtım yine biter |
| Kur'an okuyucu (`oku`) | Kaldığın yerden okuma | ReaderTopBar, SegmentedControl "Sayfa · Meal", PageView, AyahMarker, SelectionToolbar, PageNavButtons (Medine düzeninde "Büyüt" ve "Küçült" ile), BackChip | Medine düzeninin yazı tipi açılamazsa Akan metin ve kısa açıklama; `core`'da satır tabloları yoksa ya da bozuksa açıklamasız Akan metin; B derlemede yoksa seçenek yok. `page_map` eksikse açıklama ve "Âyet âyet oku" düğmesi; meal yoksa boş durum kartı; metin bütünlüğü bozuksa ya da Kur'an yazı tipi yoksa hata ve "Yeniden dene" ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24)) |
| Fihrist (`oku/fihrist`) | Sure, cüz, sayfa numarası ya da "2:255" ile gitme | "Kapat"; "Âyet adresi" ve "Sayfa numarası" alanları, her birinde "Git"; "Sureler \| Cüzler"; SurahRow listesi ya da cüz ızgarası. 604 satırlık sayfa listesi yoktur | Geçersiz adres: alanın altında "Bu adres bulunamadı". `page_map` yoksa sayfa alanı görünmez; cüz başları yoksa cüz sekmesi görünmez |
| Tefsir (`oku/tefsir/…`, `kutuphane/tefsir/…`) | Etkin âyeti izleyen Elmalılı tefsiri | Âyet çipleri, paragraf listesi, FollowChip. A24'te iskelet: "Kapat", başlık, çipler ve paket durumu; paragraflar ve "Takip et" içerikle A37'de gelir, uygulama içinden giriş henüz yoktur | Paket yok: "İndir (boyut)" (Depolama'yı açar). Derlemede yok ya da metni henüz gösterilemiyor: "Tefsir hazırlanıyor" |
| Kütüphane (`kutuphane`) | Eserlere giriş | Eser kartları, paket durum rozeti | Hiç isteğe bağlı paket yoksa: "Paketleri Depolama'dan indirebilirsin" |
| Tefsir içindekiler (`kutuphane/tefsir`) | Sure ve mukaddime listesi | Liste, okuma ilerlemesi | Paket yok: indirme kartı |
| Hadis koleksiyonları, kitap ve bâb listesi | Tecrîd-i Sarîh ve Kütüb-i Sitte gezinmesi | Liste, arama alanı | Koleksiyon paketi yok: indirme kartı |
| Hadis okuyucu (`kutuphane/hadis/[koleksiyon]/[no]`) | Arapça ve Türkçe yan yana | HadithPair, başlık çipleri, "Arapça · Türkçe · İkisi" | Kütüb-i Sitte de Arapça ve Türkçe (`h:{koleksiyon}:N` ↔ `ht:{ceviri}:{koleksiyon}:N`, K-53 madde 3); Tecrîd'de karşılığı varsa ek olarak "Tecrîd'deki tercümesine git" |
| Risale kitapları ve bölüm ağacı | Kitap › bölüm gezinmesi | Kitap kartları, bölüm ağacı, kitap ilerlemesi | Paket yok: indirme kartı |
| Risale okuyucu (`kutuphane/risale/[kitap]/[...bolum]`) | Paragraf okuma, lügat, ibare kartı | Paragraf listesi, LugatGloss, CitationLink, FootnoteMarker | Paket yok: indirme kartı ([Okuma deneyimi §12](./02-okuma-deneyimi.md#12-risale-i-nur-okuyucu)) |
| Ara (`ara`) | Bütün paketlerde arama | SearchField, ScopeChips, SearchResultRow, son aramalar | Boş sorgu: son aramalar. Sonuç yok: "Tam ifade için tırnak kullan". Paket eksik: "Bu kapsamın paketi yok · İndir" |
| Defterim (`defterim`) | Kişisel kayıtlar | SegmentedControl, kayıt listeleri, HatimBar | Boş: "Bir âyete dokun, Vurgula'yı seç" |
| Koleksiyon, hatim ayrıntısı | Kaydı görüntüleme ve düzenleme | Liste, HatimGrid, HatimBar | Silinmiş kayıt: "Bu kayıt silindi · Geri al" |
| Not düzenleyici (`not/[id]`) | Not yazma ve `[[q:2:255]]` bağlantısı | Metin alanı, NoteLinkChip, bağlı çapa başlığı | Kapatırken taslak kendiliğinden kaydedilir |
| Hatim oluştur (`hatim/yeni`) | Ad ve isteğe bağlı bitiş tarihi | Form | Aynı adla hatim varsa uyarı |
| Ayarlar ve alt ekranları | Bölüm 6 | SettingsRow, Switch, SegmentedControl, Slider | Değişiklik önizleme bölgesinde anında görünür |
| Depolama (`ayarlar/depolama`) | Paketler, sesler, kuyruk ([Depolama yöneticisi](../06-mobil/03-depolama-yoneticisi.md)) | Alan özeti, StorageRow, DownloadQueue | Yer yetersiz: temizlik önerisi; hücresel ağ ve "Yalnız Wi-Fi": indirme bekler |
| Kaynaklar (`ayarlar/kaynaklar`) | Her kaynağın atıf satırı ve açık kaynak bağımlılık listesi ([Yayın süreci](../07-yayin/01-yayin-sureci.md) §6) | Kaynak listesi (paketlerin `attribution` tablosundan: ad, sürüm, atıf satırı, kaynak bağlantısı, varsa `notice_text`), bağımlılık listesi | Çevrimdışı açılır |
| Tasarım vitrini (`ayarlar/gelistirici/vitrin`) | Bileşenleri üç tema ve üç boyutta gösterir | [Tasarım sistemi §11](./04-tasarim-sistemi.md#11-tasarım-vitrini) | `public` derlemede rota yönlendirilir |
| Veri katmanı (`ayarlar/gelistirici/veri-katmani`) | `core` sürümü, göçler, bağlı paketler, son manifest ve ağ durumu; cihaz sınaması ([A23](../10-claude-code/asamalar/A23-cihaz-veri-katmani.md) A23.6) | Bilgi satırları, "Manifesti yeniden denetle", "Cihaz sınamasını çalıştır", "JSON raporunu kopyala" | Yer tutucu `core`: "Sentetik yer tutucu" uyarısı. `public` derlemede rota yönlendirilir |
| Bulunamadı (`[...capa]`) | Çözülemeyen adres | Açıklama, "Ara'da dene", "Okumaya dön" | Uygulanmaz |

## 4. Alt sayfalar ve pencereler

Tek `SheetHost` aynı anda tek alt sayfa açar. Yeni sayfa eskisinin yerini alır, üst üste yığılmaz; her sayfada "Kapat" düğmesi vardır ([Mobil mimari §4](../06-mobil/01-mobil-mimari.md#4-rotalar-expo-router)). Başlık ve "Kapat", içerik kayarken yerinde kalır. Android geri tuşu önce alt sayfayı kapatır.

| Ad | Tür | Açan | Yükseklik | Not |
|---|---|---|---|---|
| Kelime kartı → Bağlantılar | Modal olmayan alt sayfa | Kelimeye dokunuş, "Bağlantılar" | %40 → %90 | Aynı sayfa büyür; panelin kendi iç geri yığını vardır |
| Lügat, ibare, haşiye kartı | Modal olmayan alt sayfa | Risale'de dokunuş | İçerik kadar, en çok %50 | Genişleyince Bağlantılar'a döner |
| Okuma ayarları | Modal olmayan alt sayfa | Üst çubuktaki "Aa" | %60 → %90 | Değişiklik arkada anında görünür. "Mushaf çizimi: Akan metin / Medine düzeni" yalnız Medine düzeni çizilebiliyorsa görünür (A26) |
| Okuyucu menüsü | Modal olmayan alt sayfa | Üst çubuktaki "…" | İçerik kadar | "Bu sayfaya yer imi" (A30) ve "Kaynak" (A24): Tanzil atfı, bağlantısı ve bildirimi, Amiri Quran'ın ve DigitalKhatt Old Madina'nın lisans metni. Tam liste Ayarlar › Kaynaklar'dadır |
| Kaynak | Modal olmayan alt sayfa | Menüdeki "Kaynak" | %60 → %90 | Menünün yerini alır |
| Dinleme | Modal olmayan alt sayfa | Mini oynatıcı | %90 | Okuyucu listesi ve aralık seçici aynı sayfanın iç görünümleridir |
| Seçim eylem çubuğu | Alt araç çubuğu (sayfa düğmelerinin üstünde) | Seçim | Uygulanmaz | Alt sayfa sayılmaz; alt sayfayla birlikte görünebilir. "Yer imi" seçilen âyete, satıra ya da paragrafa konur (yeri A25, kaydı A30) |
| Not düzenleyici | Tam ekran modal rota | Eylem çubuğu, Defterim | Tam ekran | Uzun yazı alt sayfaya konmaz |
| Hatim oluştur | Modal rota | Defterim | Form sayfası | |
| Paket indirme onayı | İletişim kutusu | Paket gerektiren eylem | Uygulanmaz | Boyut, ağ türü, "Yalnız Wi-Fi" durumu |
| Silme onayı | İletişim kutusu ya da "Geri al" çubuğu | Silme | Uygulanmaz | Kullanıcı kaydı yumuşak silinir ve "Geri al" sunulur. Paket tek dokunuşla silinir; satır ekrandan çıkılana kadar "Silindi · Geri al" gösterir ([K-18](../00-ozet/02-karar-defteri.md#k-18--depolama-yöneticisi-v1de)). İletişim kutusu yalnız toplu silmede ve başka paketi etkileyen silmede çıkar ([Depolama yöneticisi §1.1](../06-mobil/03-depolama-yoneticisi.md#11-tek-dokunuşla-silme)) |

## 5. İlk açılış

`core` uygulamaya gömülü olduğu için okuma ilk saniyeden çalışır. Tanıtım dört adımdır ve her adımda "Atla" vardır. "Atla, varsayılanlarla aç" bütün adımları geçer. Tanıtım tamamlandı bilgisi MMKV'de durur; Ayarlar › Hakkında › "Tanıtımı yeniden göster" onu yeniden açar.

```mermaid
flowchart LR
  H[Hoş geldin] --> T[Tema ve yazı boyutu] --> M[Mushaf ve okuma biçimi] --> P[İsteğe bağlı paketler] --> O[Oku: Fâtiha ya da derin bağlantı hedefi]
```

1. **Hoş geldin.** Uygulamanın adı ve tek cümlelik tanımı. Üç söz: "Reklam yok. Hesap gerekmez. Notların cihazında kalır."
2. **Tema ve yazı boyutu.** Kâğıt, Âhar, Gece ve Sistem kartları canlı örnekle görünür: Fâtiha'nın ilk âyeti ve Elmalılı meali. Altında Arapça ve Türkçe boyut kaydırıcıları vardır; yaşlı okur boyutu ilk dakikada ayarlar.
3. **Mushaf ve okuma biçimi.** Çizim kartları: A "Medine düzeni" (indirme gerekmez; yalnız Mod A bu derlemede ve platformda açıksa), C "Akan metin · büyütünce yeniden akar · en erişilebilir" (önceden seçili). B paketi derlemede yoksa gösterilmez. Altında okuma biçimi seçimi; Mushaf + Meal önceden seçilidir ([Okuma deneyimi §2](./02-okuma-deneyimi.md#2-okuma-biçimleri)). Ekran okuyucu açıksa bu adım "Erişilebilir metin modu"nu önerir.
4. **İsteğe bağlı paketler.** Bu derlemede görünen paketler boyutlarıyla listelenir: hadis, tefsir ve Risale paketleri (görünüyorsa), bir okuyucunun bütün Kur'an'ı (ses; isteğe bağlı, sonradan da indirilebilir). "Yalnız Wi-Fi ile indir" varsayılan açıktır. "Şimdi değil" geçerli bir seçimdir; seçilen paketler tanıtımdan sonra kuyrukta iner.

Tanıtım bitince Oku sekmesi Fâtiha'da açılır. Uygulama bir derin bağlantıyla ilk kez açıldıysa tanıtım kısa yoldan (yalnız 1. adım) geçer ve hedef açılır (öneri).

## 6. Ayarlar ağacı

`(c)` işaretli ayarlar cihaza özgüdür ve yalnız MMKV'de durur. Diğerlerinin senkrona girip girmediği [Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) dosyasında belirlenir ([Mobil mimari §5](../06-mobil/01-mobil-mimari.md#5-durum-yönetimi)). Varsayılanlar öneridir.

```
Ayarlar
├─ Görünüm (ayarlar/gorunum)
│  ├─ Tema: Sistem* | Kâğıt | Âhar | Gece          * açıkta Kâğıt, koyuda Gece
│  ├─ Arapça yazı boyutu: 10 kademe (varsayılan 5)  (c)
│  ├─ Türkçe yazı boyutu: 10 kademe (varsayılan 5)  (c)
│  └─ Türkçe yazı tipi: Literata (v1.x: Source Serif 4, Noto Serif)
├─ Okuma (ayarlar/okuma)
│  ├─ Okuma biçimi: Mushaf | Mushaf + Meal* | Âyet âyet
│  ├─ Meal: Orijinal* | Sadeleştirilmiş              pakette olmayan meal listelenmez
│  ├─ Telefonda meal: Sekme* | Etkin âyet altyazısı
│  ├─ Panelleri bağla: Açık
│  ├─ Tefsir etkin âyeti izlesin: Açık
│  ├─ Odak modu: kaydırınca çubukları gizle: Açık
│  ├─ Ekranı açık tut: Açık  (c)
│  └─ Risale: Lügat yoğunluğu Kapalı | Az* | Orta | Çok · Baskı sayfa numaraları Kapalı* | [baskı]
├─ Mushaf (ayarlar/mushaf)
│  ├─ Çizim yolu: A | B | C*                        görünmeyen seçenek listelenmez
│  ├─ Sayfa çevirme yönü: Sağdan sola* | Soldan sağa
│  ├─ Secde âyetlerini işaretle: Açık
│  └─ Tecvid renkleri (v1.x)
├─ Okuyucu ve dinleme (ayarlar/okuyucu)
│  ├─ Varsayılan okuyucu · Tekrar · Âyet arası bekleme · Hız · Sonraki sureye geç · Bütün Kur'an'ı tekrarla · Hücresel veride akış
│  ├─ Takip et: Açık · Kelime vurgusu (zamanlama varsa): Açık
│  └─ Kur'an + meal (v1.x)
├─ Depolama (ayarlar/depolama)  (c)
│  ├─ Alan özeti · Paketler · Okuyucu sesleri · İndirme kuyruğu (duraklat/sürdür)
│  └─ Yalnız Wi-Fi ile indir: Açık · Güncellemeleri denetle
├─ İlerleme ve gizlilik (ayarlar/ilerleme)
│  ├─ Hatim sayfalarını otomatik işaretle: Açık · Seri gösterimi: Kapalı
│  ├─ Okuma geçmişi: Açık · Gizli mod: Kapalı
│  ├─ Hata raporları (Sentry, kişisel veri yok): varsayılan Açık (K-54)
│  ├─ Verilerimi dışa aktar · İçe aktar (dosya)
│  └─ Verilerimi sil: kullanıcı veritabanı, ayarlar ve son aramalar; paketlere dokunmaz (Gizlilik §2.7)
├─ Erişilebilirlik (ayarlar/erisilebilirlik)
│  ├─ Erişilebilir metin modu · Büyük dokunma alanları (Mod A)
│  └─ Hareketi azalt: Sistem* | Açık | Kapalı · Dokunsal geri bildirim: Açık
├─ Kaynaklar (ayarlar/kaynaklar): atıf satırları ve açık kaynak bağımlılık listesi
├─ Hakkında (ayarlar/hakkinda): sürüm, derleme türü, içerik sürümleri, ilkeler (K-25), tanıtımı yeniden göster
└─ Geliştirici (yalnız dev ve internal): Tasarım vitrini, veri katmanı, çizim sınaması, çapa denetleyici, arama süresi ölçer, güven eşiklerini göster, öz test (yalnız dev; Test stratejisi §2)
```

Hizalama notları:
- **Çözüldü (19 Ekim 2026):** `theme` tipi `sistem` değerini taşır ([Mobil mimari §5](../06-mobil/01-mobil-mimari.md#5-durum-yönetimi)).
- **Çözüldü (19 Ekim 2026):** yazı boyutu deposu çarpan tutar (`arabicScale`, `turkishScale`); kaydırıcı kademeleri bu çarpanlara eşlenir ([Tasarım sistemi §3.2](./04-tasarim-sistemi.md#32-roller-ve-boyutlar), Mobil mimari §5).
- **Çözüldü (21 Aralık 2026):** hata raporu varsayılan açıktır ve çalışma anında kapatılabilir; kullanıcı bilgilendirmesi şarttır (ME-4; [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 4; metin [Gizlilik](../07-yayin/02-gizlilik.md), ekran A32).

## 7. Derin bağlantılar

Şema derleme türüne göre değişir: `mutalaa` (public), `mutalaa-internal`, `mutalaa-dev` ([Mobil mimari §10](../06-mobil/01-mobil-mimari.md#10-derleme-türleri-ve-özellik-bayrakları)).

**Biçim kuralı** ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10): [Çapa şeması §11](../03-veri/01-capa-semasi.md#11-packagesanchors-api) `toRoute` kuralı geçerlidir: yol, çapadaki `:` ayraçlarının `/` ile yazılmış hâlidir; karakter aralığı (`@120-184`) `?aralik=` sorgusuna gider. Çapa bölümleri küçük harf ASCII ve tire taşıdığı için dönüşüm iki yönlüdür. Bütün türleri kök düzeyindeki tek yakalayıcı rota (`[...capa].tsx`) çözer. Biçim kesinleşti; MM-14 ve ME-1 kapandı (28 Aralık 2026). Arayüz durumu sorgu parametresiyle verilir.

A25 yalnız Kur'an adreslerini açar. Öteki türler hedef ekranının aşamasında eklenir (`ara` A28'de).

| Bağlantı | Açılan |
|---|---|
| `mutalaa://q/2/255` | Oku, Bakara 255, geçerli biçim |
| `mutalaa://q/2/255/3` | Kelime seçili, kelime kartı açık |
| `mutalaa://q/2/255/3-7` | Kelime aralığı seçili |
| `mutalaa://q/2/285-286` | Âyet aralığı: ilk âyette açılır ve seçili gelir; 50 âyeti aşarsa seçilmez, uyarı verilir |
| `mutalaa://q/2/255?panel=baglantilar` | Bağlantılar paneli açık |
| `mutalaa://sayfa/42` | Mushaf sayfası 42. Çapa değildir; ayrı rotadır ve A25'te yoktur |
| `mutalaa://meal/elmalili/2/255` | Mushaf + Meal, meal paragrafı işaretli |
| `mutalaa://tf/elmalili/2-255-257/p3` | Tefsir paragrafı |
| `mutalaa://rn/sozler/soz-10/hakikat-3/p4?aralik=120-184` | Risale paragrafı, aralık işaretli |
| `mutalaa://h/tecrid/15` · `mutalaa://ht/naim/tecrid/15` | Hadis okuyucu, Arapça ya da Türkçe odaklı |
| `mutalaa://ara?q=sabır&kapsam=kuran` | Ara, sorgu dolu |

Çözüm kuralları:
1. `?panel=baglantilar` rotada ayrılır ve paneli bağlantıdaki çapayla açar. Yol `packages/anchors` ile doğrulanır.
2. Geçerli hedef bir atlamadır. Açılış sırası zamanlayıcıya değil duruma bağlıdır: bağlantı bekletilir, okuyucu konumu okuduktan sonra işlenir. Okuyucu hazır olmadan iki bağlantı gelirse sonuncusu açılır. Kayıt varsa ve yer farklıysa eski konum başlangıç olur; sıcak açılışta bulunulan konum başlangıçtır. Kayıt yoksa "↩ Okuduğun yere dön" çipi çıkmaz ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10; [Okuma deneyimi §9](./02-okuma-deneyimi.md#9-atla-ve-dön)).
3. Olmayan sure, âyet ya da kelime (`q/2/300`) en yakın âyete yuvarlanmaz. Oku açılır ve "Bağlantı geçersiz" uyarısı görünür. Çapa öneki olmayan yol "Bulunamadı" ekranında kalır.
4. Hedefin paketi cihazda yoksa indirme önerisi açılır; derlemede hiç yoksa Oku açılır ve "Bu içerik bu sürümde yok" uyarısı görünür. Çapa yönlendirilmişse bütün hedefler sırayla sunulur; tek hedefe kendiliğinden gidilmez ([Çapa şeması §6](../03-veri/01-capa-semasi.md#6-kararlılık-kuralları)).
5. `fromRoute` bugün yalnız üç yerel şemayı çözer ([K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları)). Web gelince `https://…/kuran/2/255` biçiminin bu çözücüye nasıl bağlanacağı web rotalarıyla birlikte A38'de kesinleşir ([belge çelişkileri](../10-claude-code/07-belge-celiskileri.md) BÇ-36). Evrensel bağlantılar alan adı seçilince kurulur ([Sonra yapılacaklar](../08-yol-haritasi/02-sonra-yapilacaklar.md)).

## 8. Gezinme kuralları

Geri dönüş yığını uygulama düzeyindedir ve `useReader` deposunda durur. Yönlendirici yalnız doğru ekranı gösterir. Davranışın okura görünen tarafı [Okuma deneyimi §9](./02-okuma-deneyimi.md#9-atla-ve-dön) dosyasındadır.

1. **Hedefin açıldığı yer.** Kur'an hedefi Oku sekmesinde açılır: konum `useReader`'a yazılır, `router.navigate('/oku')` çağrılır. Tefsir, hadis ve Risale hedefleri Kütüphane rotalarında açılır. Telefonda okuyucudan açılan tefsir Oku yığınına itilir (`oku/tefsir/…`); sekme değişmez.
2. **Atlama kaydı.** Atlama: derin bağlantı, panel sonucu, başka sayfadaki birleşik meal. Her atlamadan önce `{ rota, yer, sayfa, seçim, panel, gerekçe }` yığına yazılır; `yer` `{ çapa, oran, görünüm }` tipidir. Fihrist, sayfa çevirme, kaydırma ve biçim değişimi atlama sayılmaz. Başarısız ya da aynı yere giden istek zinciri değiştirmez ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 8 ve 9).
3. **Geri tuşu sırası (Android):** alt sayfayı kapat → seçimi temizle → geri dönüş yığınında bir adım geri git → yönlendiricide geri git → Oku kökünde uygulamayı arka plana al. Başlangıca varınca zincir kapanır. Uygulama tek ve sabit bir dinleyici kullanır; TrueSheet'e `onBackPress` verilmez.
4. **iOS kenar kaydırması** yönlendiricinin yığınını izler. Geri dönüş yığını etkilenmez ve çip görünür kalır.
5. **"↩ Okuduğun yere dön"** başlangıç kaydının rotasına gider, çapa ve oranı geri yükler, yığını temizler. Dönüş yalnız konumu getirir: seçim temizlenir, alt sayfa kapanır. Zincir başka sekmede başladıysa o sekmeye geçer. Fihrist ya da bağlantıyla başlangıç yerini seçmek de zinciri kapatır; kaydırarak başlangıca varmak kapatmaz. Zincir kapanınca bulunulan yer hemen yazılır.
6. **"Burada kal"** önce bulunulan yeri yazar, yazılırsa zinciri siler; yazılamazsa çip kalır ve hata söylenir. Bulunulan yer Kur'an ise `reading_position` olur; Risale ya da hadis ise o kitabın kaldığın yeri olur.
7. **Zincir açıkken** `reading_position` yazılmaz; süre dolması, arka plana geçiş ve Fihrist de buna dahildir ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 7).
8. **Sekme değişimi** her sekmenin yönlendirici yığınını korur. Geri dönüş çipi bütün okuyucu ekranlarında görünür; Ara, Defterim ve Ayarlar ekranlarında görünmez. Çip, okuyucunun tek çip yuvasında ses çipinden önce gelir; iki çip birlikte görünmez ([Okuma deneyimi §9](./02-okuma-deneyimi.md#9-atla-ve-dön)).
9. **Derinlik sınırı:** zincir başlangıç dahil en çok 12 kayıttır. Aşılınca en eski ara kayıt düşer ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 8).
10. **Alt sayfalar rota değildir.** Bağlantılar panelinin iç adımları (kelime → kök → lemma) panelin kendi yığınındadır. Panel kapanınca bu iç yığın silinir; atlama yığını kalır.
11. **Paketi olmayan hedefe** atlanmaz. Sonuç satırında "paket gerekli" etiketi ve indirme önerisi görünür.

```mermaid
sequenceDiagram
  participant U as Okur
  participant P as Bağlantılar paneli
  participant S as useReader yığını
  participant R as Yönlendirici
  U->>P: Âl-i İmrân 2 sonucuna dokun
  P->>S: push {/oku, q:2:255, ofset, "Kök: ح ي ي"}
  P->>R: navigate('/oku') ve konum q:3:2
  U->>R: Risale atfına dokun
  R->>S: push {/oku, q:3:2, ofset, "Açık atıf"}
  R->>R: navigate('/kutuphane/risale/sozler/soz-10/hakikat-3/p4')
  U->>S: "Okuduğun yere dön"
  S->>R: navigate('/oku') ve q:2:255 ofsetiyle; yığın temizlenir
```

## 9. Açık sorular

| No | Soru | Sahibi |
|---|---|---|
| ME-1 | Çözüldü (28 Aralık 2026): derin bağlantı biçimi `toRoute`'tur; A25 Kur'an adreslerini açar, öteki türler hedef ekranının aşamasındadır (MM-14) | [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10; [Çapa şeması §11](../03-veri/01-capa-semasi.md#11-packagesanchors-api) |
| ME-2 | Çözüldü (22 Aralık 2026): mini oynatıcı `expo-router/js-tabs` `tabBar` yuvasındadır; cihaz denemesi İ-30 | [Mobil mimari §4](../06-mobil/01-mobil-mimari.md#4-rotalar-expo-router) (MM-9) |
| ME-3 | Çözüldü (22 Aralık 2026): rota yönlendirilir, Metro çözücüsü kodu `public` paketinden çıkarır; gerçek paket testiyle kanıtlanır | [Mobil mimari §10](../06-mobil/01-mobil-mimari.md#10-derleme-türleri-ve-özellik-bayrakları), [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) |
| ME-4 | Çözüldü (21 Aralık 2026): hata raporu varsayılan açık, kapatılabilir | [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21), [Gizlilik](../07-yayin/02-gizlilik.md) |
| ME-5 | İlk açılışı derin bağlantıyla yapan okurun tanıtımı | Okur testi |

## İlgili dosyalar

- [Kapsam ve fazlar](./01-kapsam-ve-fazlar.md) · [Okuma deneyimi](./02-okuma-deneyimi.md) · [Tasarım sistemi](./04-tasarim-sistemi.md)
- [Mobil mimari](../06-mobil/01-mobil-mimari.md) · [Ses sistemi](../06-mobil/02-ses-sistemi.md) · [Depolama yöneticisi](../06-mobil/03-depolama-yoneticisi.md)
- [Çapa şeması](../03-veri/01-capa-semasi.md) · [Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) · [İçerik paketleri](../03-veri/03-icerik-paketleri.md)
- [Yayın süreci](../07-yayin/01-yayin-sureci.md) · [Gizlilik](../07-yayin/02-gizlilik.md) · [Test stratejisi](../07-yayin/03-test-stratejisi.md)
- [Karar defteri](../00-ozet/02-karar-defteri.md) · [Sözlük](../00-ozet/03-sozluk.md)
