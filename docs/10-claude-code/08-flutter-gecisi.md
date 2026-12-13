# Flutter geçişi: köprü planı, görsel kimlik ve yeni aşamalar

> **Sürüm:** 1.0 · **Tarih:** 11 Aralık 2026 · **Durum:** Onaylanacak
> **Bağlı kararlar:** K-09, K-24, K-28, K-29, K-30, K-31; yeni K-32 (Flutter geçişi), K-33 (görsel kalite kapısı)

Bu dosya mobil uygulamanın React Native + Expo yerine Flutter ile yapılması kararını, A00–A20 tamamlanmışken geçişin nasıl yapılacağını ve mobil görünüm için eklenen tasarım aşamalarını tanımlar. Claude Code bu dosyayı okuyarak planlama belgelerini ve kiti günceller. Uygulama kodu bu güncellemede yazılmaz.

---

## 0. Geçiş yöntemi

**Karar: A00–A20 yeniden başlatılmaz.** Bu aşamaların çıktıları (depo, yerel altyapı, çapa grameri, normalizasyon, editoryal veritabanı, CI, içerik hattı, Tanzil, Kur'an yapısı, arama indeksi, yayınlayıcı, API, editör, meal, kelime katmanı, bağlantılar, hadis, Risale altyapısı) mobil teknolojisinden bağımsızdır ve Flutter'la aynen çalışır. Bu aşamalara Flutter'ın eklediği işler tek bir köprü aşamasında toplanır: **A41 · Flutter köprüsü**.

Neden yeniden başlatma değil:
- Tamamlanan aşamaların hiçbiri React Native koduna dayanmıyor; değişen yalnız ortak sözleşmelere eklenen Dart ayağı.
- Yeniden başlatmak insan turlarını (OCR düzeltme, altın setler, editör onayları) ve ilerleme kaydını boş yere bozar.
- Eksikler küçük ve listelenebilir: Dart çalışma alanı, Dart vektör koşucuları, Flutter CI, SQLite ikili denetimi, imza vektörleri, araç kurulumu.

**Yeni aşamalar ve yerleri**

| No | Aşama | Faz | Önkoşul | Nereye girer | İnsan adımı |
|---|---|---|---|---|---|
| A41 | Flutter köprüsü (A00–A20'nin Flutter ekleri) | 2 | A20 ve A00–A13 | A20'den sonra, A21'den önce | İ-01 (Flutter araçları) |
| A42 | Görsel kimlik ve tasarım dili | 2 | A21 | A21'den sonra, A22'den önce | İ-29 (tasarım yönü seçimi) |
| A43 | Görsel cila ve tasarım denetimi | 2 | A24 … A32 | A32'den sonra, A33'ten önce | İ-30 (son görsel onay) |

`/asama` becerisi aşama adlarını `A` + iki hane olarak okuduğu için yeni aşamalar A41, A42, A43 numaralarını alır; sıraları numaralarıyla değil önkoşullarıyla belirlenir. Önkoşul değişiklikleri: **A21 → A41**, **A22 → A42**, **A33 → A43** (öncekilere ek olarak).

**Güncel sıra (A20'den sonra):** A41 → A21 → A42 → A22 → A23 → A24 → A25 → (A28, A29, A30, A27) → A26 → A31 → A32 → A43 → A33 → A34. A26 ve A31 lisans ve içerik durumuna göre öne alınabilir.

Bu dosyanın 2. bölümünden sonraki "Faz 0–1: eklenen adımlar" kısmında A00, A02, A04, A05, A06, A08, A12 ve A13 için yazılan ekler **A41'de yapılır**; o aşama dosyalarına yalnız "Flutter ekleri A41'de yapıldı" notu düşülür, geçmiş kayıtları değiştirilmez.

---

## 1. A41 · Flutter köprüsü

**Amaç:** Tamamlanmış A00–A20'nin üstüne Flutter'ın gerektirdiği araçları, Dart çalışma alanını, Dart test vektörü koşucularını ve Flutter CI'yi eklemek. Aşama bitince A21 doğrudan başlayabilir.

**Okunacak belgeler:** bu dosya (tamamı), Proje yapısı §1–§2, Arama §1, Çapa şeması §11, İçerik paketleri §2 ve §8, Yerel geliştirme §1.

### Adımlar

1. **A41.1 · Ortam (`arastirmaci`, kullanıcı).**
   - Kullanıcı kurar (İ-01 güncellemesi): FVM, Flutter kararlı sürüm (bugün 3.50.2 / Dart 3.14.2; kurulum günü doğrulanır), Android Studio (Android SDK, emülatör, JDK 17), Windows Geliştirici Modu (eklentiler sembolik bağlantı ister), uzun yol desteği.
   - Yol kararı (`/karar`): proje `C:\dev\mutalaa` gibi boşluksuz, ASCII ve OneDrive dışı bir yola taşınır. Kullanıcı klasöründeki boşluk ve "İ" Gradle'ı ve pub önbelleğini bozabilir. Taşıma kullanıcı tarafından yapılır; Claude Code yalnız denetim listesini ve `git` uzak adresini doğrular.
   - Ortam değişkenleri: `PUB_CACHE=C:\dev\pub-cache`, `GRADLE_USER_HOME=C:\dev\gradle`.
   - **Bitti sayılır:** `fvm flutter doctor -v` Android araç zincirinde hata vermiyor (iOS satırı Windows'ta beklenen uyarıdır); sürüm tablosu A00 raporuna eklendi.
2. **A41.2 · Dart çalışma alanı (A02 eki).**
   - Kök `pubspec.yaml` (`name: mutalaa_workspace`, `environment.sdk: ^3.14.0`, `workspace:`), `.fvmrc`, kök `analysis_options.yaml` (`flutter_lints` + katı tip ayarları), `.gitignore` eklemeleri (`.dart_tool/`, `build/`, `.fvm/`, `*.iml`, `android/local.properties`, `ios/Pods/`, `apps/mobile/assets/db/*.db`, `apps/mobile/config/*.local.json`).
   - Paketler: `packages_dart/mutalaa_anchors`, `mutalaa_search`, `mutalaa_reader_core`, `mutalaa_player`, `mutalaa_ui_tokens`.
   - TypeScript `packages/reader-core` ve `packages/player`: içleri boşsa kaldırılır; kod varsa korunur ve README'ye "Web (A38) içindir; mobil Dart karşılığını kullanır" yazılır. Karar `/karar` ile (K-32).
   - **Bitti sayılır:** `fvm dart pub get` ve her pakette duman testi yeşil; `pnpm turbo run lint typecheck test` hâlâ yeşil.
3. **A41.3 · Dart vektör koşucuları (A04, A05, A06 ekleri).**
   - `mutalaa_anchors`: `parse`, `format`, `compare`, `contains`, `toRoute` / `fromRoute`, `contentHash`, `snapSpan`; `anchors/`, `content-hash/`, `offsets/` vektörleri. Ofsetler kod noktasıdır (`runes`); NFC olmayan dizi bayt bayt korunur.
   - `mutalaa_search`: Türkçe `dar` / `genis` katlama, Arapça normalizasyon, FTS5 sorgu kurucu, `trLower` / `trUpper` açık eşlemeyle; `normalize/` ve `fts-query/` vektörleri. Paket içinde `toLowerCase()` / `toUpperCase()` yasak (mimari testi).
   - `shared/data/ayet-sayilari.json` dördüncü kopya olarak `mutalaa_anchors/lib/src/generated/`; A10'daki karşılaştırma dört kopyayı denetler.
   - Ortak enum şemasından Dart enum dosyası (`mutalaa_reader_core/lib/src/generated/enums.dart`).
   - **Bitti sayılır:** dört dilde (TS, C#, Python, Dart) bütün vektör testleri yeşil.
4. **A41.4 · İmza vektörleri (A13 eki).** `shared/test-vectors/manifest-imza/`: geçerli, imzasız, imzası bozuk, bilinmeyen `kid` örnekleri ve açık anahtar; Yayınlayıcının mevcut imzalama koduyla üretilir. Dart (`cryptography`, Ed25519) ve TS doğrulama testleri. Kitaplık seçimi `/karar`. **Bitti sayılır:** iki dilde imza testleri yeşil.
5. **A41.5 · SQLite ikili denetimi (A12 eki).** Bir Dart testi `sqlite3` paketinin gömdüğü SQLite'ı açar: `sqlite_version()`, `PRAGMA compile_options` (FTS5), A13'ün ürettiği gerçek `dev` `core` paketinde şema nitelemeli FTS5 `MATCH`, A12'nin kullandığı her özelliğin (ör. `trigram`, `unicode61` seçenekleri) varlığı, `PRAGMA query_only` ile ATTACH, `SQLITE_MAX_ATTACHED`. Uyumsuzluk çıkarsa paket şeması değil önce karar (`/karar`). **Bitti sayılır:** rapor `.tmp/a41/sqlite.md`; uyumsuzluk yok ya da kararla kapandı.
6. **A41.6 · CI (A08 eki).** `.github/workflows/ci-flutter.yml` (tetikleyici: `apps/mobile/**`, `packages_dart/**`, `shared/test-vectors/**`, `packages/content-schema/**`, `pubspec.*`; adımlar: Flutter kurulumu `.fvmrc`'den, `dart pub get`, `dart format --set-exit-if-changed`, `flutter analyze`, `flutter test`, `LANG` matrisi `C.UTF-8` ve `tr_TR.UTF-8`). `apps/mobile` henüz yoksa uygulama adımları `hashFiles` ile atlanır. `eas-build.yml` varsa silinir; `codemagic.yaml` A21'de yazılır. Dependabot'a `pub`. `EXPO_TOKEN` sırrını kullanıcı GitHub'dan siler (İ-16). **Bitti sayılır:** `ci-flutter.yml` yeşil; iş akışlarında `EXPO_TOKEN` ve `eas` geçmiyor.

### Kabul ölçütleri
- [ ] `fvm flutter doctor` Android'de temiz; yol kararı karar defterinde.
- [ ] Dart çalışma alanı kuruldu; beş Dart paketi duman testiyle.
- [ ] Vektör testleri dört dilde yeşil; imza testleri iki dilde yeşil.
- [ ] SQLite ikili raporu yazıldı; gerçek `dev` `core` paketinde FTS5 sorguları Dart'ta çalışıyor.
- [ ] `ci-flutter.yml` yeşil; EAS ve Expo izleri iş akışlarında yok.

---

## 2. A42 · Görsel kimlik ve tasarım dili

**Amaç:** Mütâlaa'nın mobil görünümünü sıradan bir Material uygulaması olmaktan çıkarıp şık, modern ve özgün bir kimliğe kavuşturmak. "Sade Osmanlı" dili (K-24: kâğıt yüzeyler, İznik paleti, altın yalnız süste, metin önde) korunur ve derinleştirilir. Aşama kodlanmış prototiplerle çalışır: kararlar gerçek cihazda, gerçek Arapça ve Türkçe metinle verilir.

**Önkoşul:** A21 (Flutter iskeleti; fontlar ve temalar çalışıyor). **İnsan adımı:** İ-29 (yön seçimi ve onayı).

**Okunacak belgeler:** Tasarım sistemi (tamamı), Okuma deneyimi, Mobil ekranlar, K-24, K-25 (ilkeler), Erişilebilirlik kontrol listesi.

### Tasarım ilkeleri (bu aşamanın ölçütü)
1. **Metin sahnenin sahibidir.** Arayüz okurken geri çekilir; araç çubukları dokununca gelir, okurken kaybolur.
2. **Özgünlük süsten değil ritimden gelir.** Kâğıt dokusu, cetvel çizgileri, tipografik oranlar ve hareket dili uygulamayı tanınır kılar; gereksiz süs yoktur.
3. **Her süs bir anlam taşır** (K-24): sure başı unvanı, cüz ve hizb işareti, secde, hatim tezhibi.
4. **Hiçbir ekran Material varsayılanı gibi görünmez.** Bileşenler Material'ın davranışını kullanır, görünüşü Mütâlaa'nındır.
5. **Güzel olan erişilebilir olandır.** %200 yazı, Gece teması, ekran okuyucu ve Hareketi Azalt her tasarım kararının içindedir, sonradan eklenmez.
6. **Özgün çizim.** Motifler, simgeler ve süsler ekipçe vektör olarak çizilir (`CustomPainter` ya da SVG). Başka uygulamaların görselleri, fontların lisanssız süsleri ve hazır tezhip görüntüleri kullanılmaz.

### Adımlar

1. **A42.1 · Referans ve gözlem panosu (`arastirmaci`).**
   - En az 10 okuma ve Kur'an uygulamasının okuma, arama, not ve dinleme ekranları incelenir (ör. Quran.com, Tarteel, Diyanet Kur'an-ı Kerim, Apple Books, Kindle, Readwise Reader). Her biri için "alınacak ilke" ve "kaçınılacak hata" yazılır; görsel kopyalanmaz.
   - Osmanlı kitap sanatından kaynak: tezhip, cetvel, unvan sayfası, hatayi ve rumi motifleri, ebru, İznik çini düzenleri; müze ve akademik kaynaklarla.
   - **Bitti sayılır:** `docs/01-urun/05-gorsel-kimlik-arastirmasi.md` kaynaklarıyla.
2. **A42.2 · Üç tasarım yönü, kodlanmış prototip.**
   - Üç farklı yön, aynı içerikle:
     - **Kâğıt ve Mürekkep:** klasik kitap; geniş kenar boşlukları, ince cetvel çizgileri, mürekkep tonlu tipografi, hafif kâğıt dokusu.
     - **Çini:** İznik renkleri daha cesur; başlık alanlarında ve kartlarda geometrik girih ızgarası, belirgin çini mavisi ve turkuaz vurgular.
     - **Gece Kütüphanesi:** derin lacivert ve mürekkep karası yüzeyler, altın süs çizgileri, katmanlı yüzeyler ve hafif bulanık (blur) alt sayfalar.
   - Her yönde 7 ana ekran: Oku (Mushaf + Meal), Kelime kartı, Bağlantılar paneli, Ara, Kütüphane, Defterim, Dinleme sayfası ve mini oynatıcı.
   - Prototipler geliştirici menüsünde `ayarlar/gelistirici/tasarim-yonleri` altında, gerçek `core` metniyle; Kâğıt, Âhar ve Gece temalarında.
   - Görüntüler: 3 yön × 7 ekran × 3 tema, telefon ve tablet (`.tmp/a42/`); ayrıca kısa ekran kaydı (sayfa çevirme, kart açılışı).
   - **Bitti sayılır:** görüntüler ve kayıtlar hazır; `arayuz-denetcisi` her yön için güçlü ve zayıf yanları yazdı.
3. **A42.3 · Yön seçimi (İ-29).** Kullanıcı bir yön seçer ya da yönlerden parça birleştirir. Seçim ve gerekçe `/karar` ile K-24 güncellemesi olarak yazılır. Seçilmeyen prototipler silinir.
4. **A42.4 · Tipografi sistemi.**
   - Arapça: Amiri Quran (izin gelirse KFGQPC Hafs); 10 kademede punto ve satır aralığı (2,0–2,3), harekelerin çakışmadığı en küçük satır yüksekliği cihazda ölçülür.
   - Türkçe okuma: Literata (optik boyut ekseni varsa kademeye bağlı); arayüz: IBM Plex Sans. Rol tablosu (başlık, alt başlık, gövde, meal, dipnot, etiket, sayı) ve ritim (4 pt taban ızgarası).
   - Özel tipografik öğeler: **âyet numarası madalyonu** (Arap-Hint ya da Latin rakam seçeneği, tema renkleriyle), **sure başı unvanı** (sure adı, iniş yeri, âyet sayısı; özgün çerçeve), **besmele** yerleşimi, cüz ve hizb kenar işaretleri, secde işareti.
   - Karışık yön: Türkçe paragraf içinde Arapça dizi, dipnot ve âyet adresi kuralları.
   - **Bitti sayılır:** tipografi vitrini 10 kademede ve üç temada; %200 yazıda taşma yok.
5. **A42.5 · Motif ve süsleme kitaplığı.**
   - `lib/design/ornaments/` altında `CustomPainter` ile: cetvel çizgisi (tek, çift, altın), köşe süsü, sure başı unvanı, cüz/hizb gülü, secde işareti, bölüm ayracı, hatim tamamlama tezhibi, boş durum motifleri.
   - Her motif tema jetonlarıyla boyanır, ölçeklenir, `ExcludeSemantics` ile ekran okuyucudan gizlenir ve tek bir yoğunluk ayarına uyar (Ayarlar: "Süsleme: Sade · Zengin", öneri).
   - **Bitti sayılır:** motif vitrini; her motifin anlamı ve kullanım yeri tabloda.
6. **A42.6 · Hareket dili.**
   - Hareket jetonları: süreler (`anlik`, `kisa` 120 ms, `orta` 220 ms, `uzun` 360 ms; öneri) ve eğriler; yay (spring) fiziği alt sayfalar ve kart için.
   - İmza hareketleri: sayfa çevirmede hafif gölge ve paralaks (isteğe bağlı kâğıt kıvrılması yalnız ayarla), kelime kartının kelimeden doğarak açılması (paylaşılan eksen), vurgunun okuma yönünde mürekkep gibi dolması, takip modunda yumuşak kaydırma, hatim tamamlamada tezhibin çizilerek belirmesi.
   - Hareketi Azalt açıkken her hareketin solma ya da anlık karşılığı; dokunsal geri bildirim haritası (seçim, vurgu, sayfa sonu).
   - Bütçe: her animasyon profil kipinde 60 fps; kare düşmesi ölçülür.
   - **Bitti sayılır:** hareket vitrini ve ekran kayıtları; profil ölçümü `.tmp/a42/hareket.md`.
7. **A42.7 · Bileşen tasarımları.** Özgün sekme çubuğu ve simgeler, mini oynatıcı, eylem çubuğu, çip, kart, alt sayfa tutamacı, segment, yazı boyutu kaydırıcısı, arama alanı, liste satırı, boş durum, yükleniyor (iskelet yerine mürekkep dolumu), hata ve çevrimdışı durumları, bildirim (toast). Her biri için durumlar: normal, basılı, odak, devre dışı, seçili; üç tema.
8. **A42.8 · Simgeler, uygulama simgesi, açılış ekranı.** 24 pt ızgarada özgün simge takımı (çizgi kalınlığı jetonla); uygulama simgesi (Android uyarlanabilir + iOS; `dev` ve `internal` için ayırt edici renk bandı); açılış ekranı (`flutter_native_splash`, tema rengiyle, logo); mağaza görsellerinin dili (A34'te kullanılır).
9. **A42.9 · Belgeler ve jetonlar.** `04-tasarim-sistemi.md` sürüm 2.0 (seçilen yön, tipografi, motif, hareket, bileşenler); `tokens.json`'a hareket, yükselti, motif ve tipografi jetonları; `03-mobil-ekranlar.md` ekran şablonları; **görsel kalite kapısı** (bölüm 4) K-33 olarak.

### Kabul ölçütleri
- [ ] İ-29 onayı karar defterinde (K-24 güncellemesi, K-33).
- [ ] Tipografi, motif, hareket ve bileşen vitrinleri üç temada; telefon ve tablet görüntüleri onaylı.
- [ ] Bütün renk çiftleri WCAG AA; %200 yazıda taşma yok; Hareketi Azalt karşılıkları var.
- [ ] Animasyonlar profil kipinde 60 fps.
- [ ] Hiçbir hazır görsel ya da lisansı belirsiz süs kullanılmadı (`lisans-denetcisi`).

---

## 3. A43 · Görsel cila ve tasarım denetimi

**Amaç:** A24–A32'de yazılan bütün ekranları seçilen görsel kimliğe göre tek tek parlatmak; tutarsızlıkları kapatmak; uygulamayı iç dağıtımdan önce "bitmiş" görünür hale getirmek.

**Önkoşul:** A24 … A32. **İnsan adımı:** İ-30 (son görsel onay).

### Adımlar
1. **A43.1 · Envanter.** Bütün rotalar ve durumlar (boş, yükleniyor, hata, çevrimdışı, paket eksik, lisans gizli) listelenir; her biri için görüntü üç tema × iki boyut (%100, %200) × telefon/tablet.
2. **A43.2 · Kalite kapısı taraması.** `arayuz-denetcisi` her görüntüyü bölüm 4'teki listeyle puanlar; bulgular önem sırasıyla `.tmp/a43/bulgular.md`.
3. **A43.3 · Düzeltme turları.** Bulgular kapanana kadar; her tur sonrası görüntüler yenilenir.
4. **A43.4 · Mikro etkileşimler.** Dokunma geri bildirimi, geçişler, kaydırma fiziği, klavye ve odak sırası, dokunsal geri bildirim; Hareketi Azalt karşılıkları.
5. **A43.5 · Altın görüntü testleri.** Her ekranın üç temada altın testi (`matchesGoldenFile`, Linux CI'de üretilir); sonraki değişiklikler görsel geriye gidişte CI'yi durdurur.
6. **A43.6 · Son onay (İ-30).** Kullanıcı gerçek cihazda bir okuma oturumu yapar (okuma, arama, not, dinleme) ve onaylar; istekler bir tur daha düzeltilir.

### Kabul ölçütleri
- [ ] Kalite kapısında engelleyici ve yüksek önemli bulgu yok.
- [ ] Bütün ekranlar için altın testler CI'de.
- [ ] İ-30 onayı yazılı.

---

## 4. Görsel kalite kapısı (K-33)

A21'den sonraki her mobil aşamanın "Bitti sayılır" şartına eklenir; `arayuz-denetcisi` ekran görüntülerini bu listeyle denetler.

1. Renk yalnız jetondan; Material varsayılan mor/gri tonları hiçbir yerde yok.
2. Tipografi yalnız rol tablosundan; satır uzunluğu okuma metninde 45–75 karakter (telefonda kenar boşluğu jetonu).
3. Boşluklar 4 pt ızgarasında; aynı türdeki öğeler aynı boşlukla.
4. Köşe, gölge ve çizgi jetonları tutarlı.
5. Boş, yükleniyor, hata ve çevrimdışı durumları tasarlanmış (motif, açıklama, tek net eylem).
6. Kâğıt, Âhar ve Gece temalarında kontrast AA; Gece'de saf siyah ya da saf beyaz yok.
7. %200 yazıda taşma, kesilme ve üst üste binme yok; tablet yatayda iki sütun düzeni.
8. Sağdan sola Arapça bloklar, madalyonlar ve kenar işaretleri doğru tarafta.
9. Hareket jetonlu, 60 fps, Hareketi Azalt karşılıklı.
10. Dokunma hedefleri 44×44 pt; her jestin görünür düğmesi var.
11. Süs yalnız anlam taşıdığı yerde (K-24); ekran okuyucudan gizli.
12. Her ekranda tek bir ana eylem göze çarpıyor; ikincil eylemler geri çekilmiş.

---

## 5. Yeni ve değişen insan adımları

| No | İş | Aşama |
|---|---|---|
| İ-01 (güncel) | FVM ve Flutter, Android Studio (zorunlu), Windows Geliştirici Modu, `PUB_CACHE` ve `GRADLE_USER_HOME`, projeyi ASCII yola taşıma, Maestro CLI; EAS CLI çıkar | A41 |
| İ-15 (güncel) | Codemagic kişisel hesabı ve GitHub bağlantısı; Apple Developer; Google Play Console; imza anahtarlarının Codemagic'e girilmesi. Expo hesabı çıkar | A21 (iOS isteğe bağlı), A33, A34 |
| İ-16 (güncel) | GitHub'dan `EXPO_TOKEN` sırrını silmek; Codemagic GitHub uygulamasına depo izni | A41 |
| İ-27 (güncel) | Sentry DSN'ini `apps/mobile/config/*.local.json`'a ve Codemagic ortamına yazmak | A32 |
| İ-29 (yeni) | Üç tasarım yönünden birini seçmek ya da birleştirmek; tipografi ve motif önerilerini onaylamak | A42 |
| İ-30 (yeni) | Gerçek cihazda son görsel onay | A43 |

---

## 6. Yeni kararlar

- **K-32 · Flutter geçişi:** Mobil uygulama Flutter (FVM ile sabit kararlı sürüm) + Dart ile yazılır. A00–A20 yeniden başlatılmaz; Flutter ekleri A41'de yapılır. Ortak mantık TS (editör, web) ve Dart'ta (mobil) iki kez yazılır; sözleşme `shared/test-vectors`'tır. TS `reader-core` ve `player` A38'e ertelenir. Web Next.js'te kalır. OTA yoktur.
- **K-33 · Görsel kalite kapısı:** Bölüm 4'teki liste her mobil aşamanın kabul şartıdır. Görsel kimlik A42'de seçilir, A43'te bütün ekranlara uygulanır ve altın görüntü testleriyle korunur.

---

## 7. Geçiş planının ayrıntısı

Aşağıdaki bölümler yığın seçimini, mimari uyarlamayı, değişecek dosyaların listesini ve A21–A40'ın Flutter'a göre yeniden yazılmış adımlarını verir. İki düzeltmeyle okunur:
- "Faz 0–1: eklenen adımlar" altındaki işler A41'de yapılır (bölüm 1).
- A22 artık A42'de seçilen görsel kimliği uygular: `tokens.json` A42.9'daki jetonlarla, bileşen kitaplığı A42.7'deki tasarımlarla kurulur; A22'nin "Vitrin" adımı A42 vitrinlerini kalıcı hale getirir.

### Özet

Mobil uygulama React Native + Expo yerine Flutter 3.50 (Dart 3.14) ile yazılacak. Arka uç, veritabanı, içerik hattı, yayınlayıcı, paket biçimi, çapa şeması, lisans kapısı ve Kurul süreci olduğu gibi kalıyor. Değişen yalnız `apps/mobile` ve onun dokunduğu ortak sözleşmeler, CI, insan adımları ve Claude Code kiti.

Aşama numaraları (A00–A40) korunuyor, böylece belgeler arasındaki bağlantılar kırılmıyor. A21–A34 baştan Flutter'a göre yazıldı. A00, A02, A04, A05, A08, A12, A13, A35, A36, A38, A39 ve A40'ta küçük ama zorunlu değişiklikler var. Öteki aşamalar aynen geçerli.

**Değişmeyenler**

- ASP.NET Core 10 API, EF Core 10, PostgreSQL 18, Python 3.13 içerik hattı, `Mutalaa.Publisher`.
- İçerik paketleri (SQLite + FTS5), imzalı manifest, `dev` / `internal` / `public` derleme türleri ve görünürlük kuralı.
- Editör paneli (React + Vite) ve web (Next.js 16). Web'i Flutter'a taşımıyoruz; arama motoru görünürlüğü için Next.js daha uygun.
- Ürün kararları, ekranlar, okuma deneyimi, tasarım sistemi değerleri, performans bütçeleri ve erişilebilirlik kuralları.

**Flutter'ın bu projeye kazandırdıkları**

- Mushaf A'nın sayfa başına fontları `FontLoader` ile paketteki BLOB'dan doğrudan yükleniyor. React Native'de bu ayrı köprü işi gerektiriyordu.
- Metin seçiminde `SelectionArea` ve `SelectionListener` seçilen aralığın ofsetini veriyor. React Native'de açık soru olan MM-15 büyük ölçüde kapanıyor (A25.1'de doğrulanacak).
- Mushaf B'nin koyu temada ters çevrilmesi `ColorFiltered` ile platformdan bağımsız çalışıyor.
- Sağdan sola sayfalayıcı `PageView(reverse: true)` ile tek satır; dizin dönüşümü gerekmiyor.
- `just_audio` kesintisiz oynatma listesini bugün veriyor. Expo'da bu, SDK 58'i bekliyordu.
- OTA (EAS Update) yok. Her değişiklik mağaza ikilisiyle gidiyor; Kurul'un "onaylı sürüm" kuralıyla daha kolay uyumlu.

**Bedeli**

- Ortak mantık (çapa, normalizasyon, okuyucu çekirdeği, oynatıcı) artık iki dilde: web ve editör için TypeScript, mobil için Dart. Ortak test vektörlerine dördüncü bir koşucu (Dart) ekleniyor; sözleşme yine vektörlerde.
- iOS derlemesi için EAS yerine Codemagic kullanılıyor (kişisel hesapta ayda 500 ücretsiz macOS dakikası).
- Android artık yerelde derlenecek. Proje yolundaki boşluk, Türkçe karakter ve OneDrive Gradle'ı bozabildiği için depo A00'da `C:\dev\mutalaa` gibi bir yola taşınıyor.

### Flutter yığını

Seçim ölçütü: çevrimdışı önce, tek geliştirici, Windows bilgisayar, az bağımlılık, lisansı açık paketler. Sürümler 11 Aralık 2026'da pub.dev ve resmî sayfalardan okundu; kesin sürümler A21.1'de kilit dosyasına yazılır.

| Katman | Eski (React Native) | Yeni (Flutter) | Neden |
| --- | --- | --- | --- |
| Çatı | Expo SDK 57/58, RN 0.86, Hermes | Flutter 3.50.x kararlı (3.50.2, 5 Aralık 2026), Dart 3.14; sürüm FVM ile `.fvmrc` dosyasına sabit | Güncel kararlı sürüm ([Flutter sürümleri](https://flutterreleases.com/flutter-versions/)) |
| Arayüz bileşenleri | NativeWind v4, RN Reusables | Material 3, `material_ui` paketi; renkler `ThemeExtension` ile `ui-tokens`'tan | 3.50'de `package:flutter/material.dart` yerine `material_ui` geldi ([Flutter 3.50](https://devopen.io/flutter-3-50-release-date/)); ek arayüz kitaplığı gerekmiyor |
| Alt sayfa | @gorhom/bottom-sheet | Yerleşik `showModalBottomSheet` + `DraggableScrollableSheet`, tek `SheetHost` | Ek paket yok |
| Jest ve animasyon | Reanimated 4, Gesture Handler | Yerleşik `GestureDetector`, `AnimationController` | Ek paket yok |
| Yönlendirme | Expo Router | `go_router` (`StatefulShellRoute.indexedStack`: beş sekme + mini oynatıcı) | Derin bağlantı ve sekme yığınları hazır |
| Durum | Zustand + TanStack Query | Riverpod 3 (`flutter_riverpod` 3.4.x), kod üretimsiz `Notifier` / `AsyncNotifier` | Tek araç hem arayüz durumu hem sorgu önbelleği ([flutter\_riverpod](https://pub.dev/packages/flutter_riverpod/versions)) |
| Anahtar-değer | react-native-mmkv | `shared_preferences` (`SharedPreferencesWithCache`) | Açılışta bir kez yüklenir, sonra eşzamanlı okunur |
| İçerik veritabanı | expo-sqlite | `sqlite3` 3.x doğrudan; salt okunur açılış, ATTACH yöneticisi | Varsayılan ikilide `SQLITE_ENABLE_FTS5` açık ([sqlite3 hook seçenekleri](https://pub.dev/documentation/sqlite3/3.3.1/topics/hook-topic.html)) |
| Kullanıcı ve cihaz veritabanı | Drizzle ORM | `drift` 2.35.x (`sqlite3` 3.x üstünde); şema `.drift` SQL dosyalarında | Canlı sorgu (`watch`), sürümlü göç ve göç testi üretimi ([drift](https://pub.dev/packages/drift/versions/2.34.2/changelog)) |
| Ses | expo-audio + XState | `just_audio` 0.10.x + `audio_service` 0.18.x; durum makinesi saf Dart (`mutalaa_player`) | Kesintisiz liste, kilit ekranı, arka plan ([just\_audio](https://pub.dev/packages/just_audio), [audio\_service](https://pub.dev/documentation/audio_service/latest/)) |
| İndirme | expo-file-system | `background_downloader` 9.x + `path_provider` + `crypto` (sha256) | Arka planda indirme, duraklatma ve sürdürme ([background\_downloader](https://pub.dev/packages/background_downloader)) |
| Ağ | fetch + netinfo | `dio` (manifest, API) + `connectivity_plus` | Yeniden deneme ve zaman aşımı tek yerde |
| Manifest imzası | @noble/ed25519 | `cryptography` (Ed25519 doğrulama) | Doğrulanacak (A23.1) |
| Fontlar | expo-font | `pubspec.yaml` ile gömülü; Mushaf A için çalışma anında `FontLoader` | — |
| Görsel (Mushaf B) | expo-image | `Image.file` + `InteractiveViewer` + `ColorFiltered` | Ters çevirme ve yakınlaştırma yerleşik |
| Metinler | `t()` + `tr.ts` | `flutter gen-l10n`, `lib/l10n/app_tr.arb`; `trLower` / `trUpper` `mutalaa_search` içinde | Dart'ın `toLowerCase()` işlevi Türkçe I/ı kuralını bilmez |
| Hata izleme | @sentry/react-native | `sentry_flutter` (sürüm A21.1'de) | Aynı gizlilik kuralları |
| Test | Jest, Testing Library | `flutter_test`, altın görüntü testleri, `integration_test`, `mocktail` | — |
| Uçtan uca | Maestro | Maestro (değişmedi); öğeler `Semantics(identifier:)` ile bulunur | Flutter 3.19+ ile destekli ([Maestro Flutter](https://docs.maestro.dev/platform-support/flutter)) |
| Derleme | EAS Build | Android: yerelde `flutter build`; iOS ve sürüm derlemeleri: Codemagic | Ayda 500 ücretsiz macOS M2 dakikası ([Codemagic](https://docs.codemagic.io/billing/pricing/)) |
| İç dağıtım | EAS internal | Google Play iç test kanalı + TestFlight | Ek servis yok |
| OTA | EAS Update | Yok (v1) | İçerik zaten OTA ile gitmiyordu; kod da gitmeyecek |
| Lint | ESLint sınır kuralları | `flutter_lints` + mimari testi (içe aktarma yönünü tarayan Dart testi) | Ek eklenti gerekmez |

**Reddedilenler:** Bloc (Riverpod tek başına yetiyor, daha az kalıp kod), Isar ve Hive (FTS5 ve ATTACH yok), sqflite (ATTACH ve FTS5 sürümü platforma bağlı), MMKV (gereksiz yerel bağımlılık), Shorebird (v1'de OTA yok; Kurul kuralı), Flutter Web (web Next.js'te kalıyor).

### Mimari uyarlama

Temel ilke değişmiyor: diller arası sözleşme dört dosya türüdür (test vektörleri, OpenAPI, manifest şeması, paket DDL'i). Flutter bu sözleşmelere beşinci bir tüketici olarak bağlanır.

#### Depo yapısı

```
mutalaa/
├─ apps/
│  ├─ mobile/                 Flutter uygulaması (mutalaa_mobile)
│  │  ├─ lib/app/             go_router ağacı, kabuk, sağlayıcılar; iş mantığı tutmaz
│  │  ├─ lib/features/        reader, crossref, audio, search, library, notebook,
│  │  │                       settings, storage, onboarding
│  │  ├─ lib/data/            ContentDb (sqlite3 + ATTACH), UserDb ve DeviceDb (drift)
│  │  ├─ lib/packs/           manifest istemcisi, imza, görünürlük, kurulum, uzlaştırma
│  │  ├─ lib/core/            env, bayraklar, hata türleri, telemetri, ağ, kv, l10n
│  │  ├─ assets/db/           gömülü core-<sürüm>.db (git dışı)
│  │  ├─ assets/fonts/        Literata, IBM Plex Sans, Amiri Quran, Amiri, Noto Naskh Arabic
│  │  ├─ config/              dev.json, internal.json, public.json (--dart-define-from-file)
│  │  ├─ tool/fetch_core.dart core paketini indirir, imza ve sha256 doğrular
│  │  ├─ integration_test/    cihaz testleri
│  │  ├─ e2e/                 Maestro akışları (*.yaml)
│  │  ├─ android/ ios/        flavor'lar: dev, internal, prod
│  │  └─ pubspec.yaml · analysis_options.yaml · l10n.yaml · codemagic.yaml
│  ├─ editor/                 React + Vite (değişmedi)
│  └─ web/                    Next.js 16, Faz 5 (değişmedi)
├─ packages/                  TypeScript: anchors, search, ui-tokens, content-schema
├─ packages_dart/             Dart: mutalaa_anchors, mutalaa_search, mutalaa_reader_core,
│                             mutalaa_player, mutalaa_ui_tokens
├─ packages/content-schema/   sql/ (paket DDL), sql/user/*.drift, manifest.schema.json
├─ pubspec.yaml               Dart çalışma alanı kökü (pub workspaces)
├─ .fvmrc                     Flutter sürümü
└─ server/ · pipeline/ · shared/ · docs/ · .github/   (değişmedi; CI'ye ci-flutter.yml eklenir)
```

- Dart paketleri kökteki `pubspec.yaml` içinde `workspace:` listesiyle tek çalışma alanıdır; tek `pubspec.lock`. Melos isteğe bağlıdır (A02.1'de karar).
- pnpm çalışma alanı yalnız TypeScript'i yönetir. Turborepo Flutter'ı çalıştırmaz; Flutter işleri ayrı CI akışındadır.
- `packages/reader-core` ve `packages/player` (TypeScript) artık A02'de açılmaz. Web (A38) gerekirse onları aynı test vektörleriyle o zaman açar.

#### Paylaşılan mantık: TypeScript ve Dart

| Mantık | TypeScript (editör, web) | Dart (mobil) | Ortak sözleşme |
| --- | --- | --- | --- |
| Çapa grameri | `packages/anchors` | `mutalaa_anchors` | `shared/test-vectors/anchors/*` |
| Normalizasyon, FTS sorgusu | `packages/search` | `mutalaa_search` | `normalize/*`, `fts-query/*` |
| İçerik özeti, ofsetler | `packages/anchors` | `mutalaa_anchors` | `content-hash/*`, `offsets/*` |
| Okuyucu çekirdeği, sonuç parçası, HLC | A38'de gerekirse | `mutalaa_reader_core` | yeni: `snippet/*`, `hlc/*` vektörleri |
| Oynatıcı makinesi | A38'de gerekirse | `mutalaa_player` | yeni: `player/*` senaryo vektörleri |
| Tasarım jetonları | `packages/ui-tokens` (üretilmiş) | `mutalaa_ui_tokens` (üretilmiş) | tek kaynak `packages/ui-tokens/tokens.json` |
| Kullanıcı veritabanı şeması | — | drift `.drift` dosyalarından | `packages/content-schema/sql/user/*.drift` (A36'da sunucu da okur) |
| Manifest tipi | `content-schema` | `mutalaa_reader_core/manifest` | `manifest.schema.json` (Dart testi şemaya karşı doğrular) |

Dart dizeleri de UTF-16'dır. Kod noktası ofsetleri `runes` ile hesaplanır; `offsets/` vektörleri bunu yakalar. Düzenli ifadeler `RegExp(..., unicode: true)` ile yazılır.

#### Bağımlılık yönü

`app → features → (data, packs, core) → packages_dart/*`. `packages_dart/*` içinde `flutter` içe aktarılmaz (yalnız `mutalaa_ui_tokens` hariç). Platform işi arayüzle verilir: `mutalaa_player` bir `AudioEngine`, `mutalaa_reader_core` bir `SqlExecutor` alır. Denetim `test/architecture_test.dart` ile yapılır: dosyaların `import` satırlarını tarar, ters yönde hata verir.

#### Veri katmanı

| Dosya | Erişim | Not |
| --- | --- | --- |
| `core-<sürüm>.db` + ATTACH edilen metin paketleri | `sqlite3` tek bağlantı, `OpenMode.readOnly`, `PRAGMA query_only` | Ayrı bir arka plan isolate'inde; ATTACH sınırı (varsayılan 10) A23.1'de ölçülür |
| Mushaf ve ses paketleri | Paket başına salt okunur bağlantı, LRU | Değişmedi |
| `user.db` | drift, WAL, `watch()` canlı sorgu | Şema `.drift` SQL; göç testleri `drift_dev schema` ile üretilir |
| `device.db` | drift, WAL | Senkrona girmez |
| Tercihler | `shared_preferences` + Riverpod `Notifier` | Senkrona girenler ayrıca `user.db` `setting` |

Açılış sırası aynıdır: tercihler → gömülü `core` kopyası (yalnız ilk açılışta ya da yeni sürümde, `rootBundle`'dan belge klasörüne) → drift göçleri → içerik bağlantısı → son sayfa. Ekran, veritabanları hazır olmadan `DbGate` arkasında bekler.

#### Ses

`mutalaa_player` XState makinesinin Dart karşılığıdır: `sealed class` durumlar, olay kuyruğu, saf işlev geçişleri. Ses sistemi §5'teki durumlar, olaylar ve "öğe bitince karar" kuralı aynen taşınır. Motor `just_audio` ile âyet başına dosyadan oluşan listeyi `setAudioSources` ile çalar; kilit ekranı ve bildirim `audio_service` `BaseAudioHandler` ile tek tutamaçtan yönetilir. Tekrar ve bekleme çarpanı makinede kalır. Vurgu ilerlemesi `positionStream` ile 100 ms'de bir okunur.

#### Derleme türleri

|  | `dev` | `internal` | `public` |
| --- | --- | --- | --- |
| Flutter flavor | `dev` | `internal` | `prod` |
| Yapılandırma | `config/dev.json` | `config/internal.json` | `config/public.json` |
| Uygulama kimliği | `app.mutalaa.dev` | `app.mutalaa.internal` | `app.mutalaa` |
| Derin bağlantı şeması | `mutalaa-dev` | `mutalaa-internal` | `mutalaa` |
| Nerede derlenir | Yerel (Android), Codemagic (iOS) | Codemagic | Codemagic |
| Dağıtım | `flutter install` / APK | Play iç test + TestFlight | Mağaza (elle gönderim) |
| Sentry | Kapalı | Açık | Açık |

Bayrak matrisi (`flags.dart`) ve görünürlük kuralı (`visibility.dart`) TypeScript'teki ile birebir aynıdır. `flutter build` komutu `--flavor` ve `--dart-define-from-file` birlikte alır; flavor ile yapılandırma dosyasının eşleşmediği derleme açılışta durur.

### Değişmesi gereken yerler

Geçiş üç katmanda yapılır: karar defteri, planlama belgeleri ve Claude Code kiti. Hepsi A21'den önce, tek bir "Flutter geçişi" commit'iyle (`docs(mobile): switch mobile plan to Flutter`) güncellenir; böylece `/asama A21` başladığında Claude Code yeni yığını okur.

#### Karar defteri

| Karar | Eski | Yeni |
| --- | --- | --- |
| K-09 Mobil teknoloji | React Native + Expo SDK 57/58, Expo Router | Flutter 3.50.x + Dart 3.14, FVM ile sabit; `go_router`; geliştirme Windows'ta, iOS Codemagic'te |
| K-28 Ses | expo-audio + XState | `just_audio` + `audio_service`; saf Dart durum makinesi (`mutalaa_player`) |
| K-29 Mobil arayüz | NativeWind, RN Reusables, bottom-sheet, Reanimated; Zustand, TanStack Query, MMKV | Material 3 (`material_ui`) + `ThemeExtension`; Riverpod 3; `shared_preferences`; `sqlite3` + `drift` |
| K-30 Çıkarılanlar | — | Ekle: Expo, EAS Build/Update, NativeWind, Drizzle, XState (mobil), MMKV, Metro, Jest (mobil) |
| K-32 (yeni) Flutter geçişi | — | Neden, kapsam, korunan sözleşmeler, Dart test vektörü koşucusu, TS `reader-core` ve `player` paketlerinin A38'e ertelenmesi |
| K-31 Claude Code | Kit ve aşamalar | Aşama numaraları korunur; kit Flutter komutlarına göre güncellenir |

#### Planlama belgeleri

| Belge | Bölüm | Yapılacak |
| --- | --- | --- |
| `00-ozet/01-urun-ozeti.md` | Teknoloji özeti | React Native → Flutter |
| `00-ozet/03-sozluk.md` | Terimler | Geliştirme derlemesi, EAS, Metro, Hermes çıkar; flavor, isolate, FVM, Codemagic ekle |
| `01-urun/03-mobil-ekranlar.md` | §2 rota ağacı, §7 derin bağlantılar | `.tsx` dosya ağacı yerine `go_router` yol tablosu; tek yakalayıcı rota `/:capa(.*)` |
| `01-urun/04-tasarim-sistemi.md` | §10 uygulama | NativeWind `vars()` yerine `tokens.json` → Dart `ThemeExtension` ve TS CSS değişkenleri üreticisi |
| `02-mimari/01-genel-mimari.md` | Mobil kutusu, akış şemaları | Expo → Flutter |
| `02-mimari/02-teknoloji-yigini.md` | §1, §2.1, §3, §4, §5 | Yukarıdaki yığın tablosu; Dart lisans denetimi; yükseltme politikası (Flutter kararlı kanalı, üç ayda bir) |
| `02-mimari/03-proje-yapisi.md` | §1, §2, §3, §4, §5, §7, §8 | Dizin ağacı, Dart çalışma alanı, bağımlılık kuralları, `ci-flutter.yml`, `eas-build.yml` yerine `codemagic.yaml` |
| `02-mimari/04-yerel-gelistirme.md` | §1 araçlar, §5 env, §6 adımlar, §10 | Flutter SDK, FVM, Android Studio zorunlu; `PUB_CACHE` ve `GRADLE_USER_HOME` ASCII yolda; `.env` yerine `config/*.json` |
| `03-veri/01-capa-semasi.md` | §11 API | Dart ikizi `mutalaa_anchors` aynı imzalarla |
| `03-veri/03-icerik-paketleri.md` | İstemci doğrulaması, §8 | `fetch_core.dart`; Mushaf A BLOB'larının `Uint8List` ile okunması |
| `03-veri/04-kullanici-verisi-ve-senkron.md` | Şema, HLC, istemci | Drizzle → drift `.drift`; HLC Dart'ta (`mutalaa_reader_core/sync`) |
| `03-veri/05-arama-fts5.md` | Cihaz motoru | expo-sqlite → `sqlite3` 3.x; FTS5 varsayılan ikilide; `trigram` desteği A12.1'de bu ikiliye göre |
| `06-mobil/01-mobil-mimari.md` | Tamamı | Yeniden yazılır (bölüm başlıkları korunur, kod örnekleri Dart'a) |
| `06-mobil/02-ses-sistemi.md` | §2, §4, §5 | expo-audio → `just_audio` / `audio_service`; makine Dart'a |
| `06-mobil/03-depolama-yoneticisi.md` | §2–§5 | `background_downloader`, drift tabloları |
| `07-yayin/01-yayin-kapisi-ve-kurul.md` | §5 | EAS kancası → Codemagic ön derleme adımı + CI'de `verify` |
| `07-yayin/02-kvkk-ve-gizlilik.md` | §2.2 | `sentry_flutter` ayarları |
| `07-yayin/03-test-stratejisi.md` | §9, §13, §14 | Jest → `flutter_test`, altın görüntü; Maestro kalır; iOS akışları Codemagic'te |
| `08-yol-haritasi/01-fazlar.md`, `03-riskler.md` | Faz 2, riskler | Expo riskleri çıkar; Flutter riskleri eklenir (bu belgenin son bölümü) |
| `10-claude-code/04-asama-haritasi.md`, `05-ilerleme.md` | Tablo, önkoşullar | Aşama adları ve önkoşullar bu belgenin yeni planına göre |
| `10-claude-code/06-insan-adimlari.md` | İ-01, İ-15, İ-16, İ-21, İ-27 | Bkz. son bölüm |
| `10-claude-code/07-belge-celiskileri.md` | BÇ-11, BÇ-14, BÇ-15, BÇ-24, BÇ-25 | Flutter'da çözümleri değişir (aşağıda) |

**Açık soruların yeni hâli**

| No | Eski | Flutter'da |
| --- | --- | --- |
| MM-3, MM-4 | expo-font woff2 ve font boşaltma | `FontLoader` TTF/OTF yükler; boşaltma yok, bu yüzden etkin font kümesi aile adı döngüsüyle (±2 sayfa) sınırlanır. Ölçüm A26'da |
| MM-6 | `query_only` + ATTACH, URI | `sqlite3` `OpenMode.readOnly` ve URI destekler; A23.1'de doğrulanır |
| MM-7 | Mod B ters çevirme | `ColorFiltered` matris; kapanmaya yakın |
| MM-9 | Mini oynatıcı ve sekmeler | `StatefulShellRoute` kabuğunda sekme çubuğunun üstünde; kapandı |
| MM-10 | Sayfalayıcı kitaplığı | `PageView.builder(reverse: true)`; ölçüm A24'te |
| MM-11 | Hermes'te Türkçe harf | Dart'ta `toLowerCase` yerel ayar bilmez; açık eşleme zorunlu, vektör testiyle |
| MM-15 | Seçim ofseti | `SelectionListener` + `SelectedContentRange`; A25.1'de doğrulanır |
| BÇ-11, BÇ-25 | `development` profilinde gömülü core, Metro | Yerel derlemede `tool/fetch_core.dart --flavor dev` yerel SeaweedFS'ten indirir; Metro yok |
| BÇ-14 | Arama ölçümü sürüm kipi | `flutter run --release --flavor dev` ile yerelde ölçülür |
| BÇ-15 | iOS'ta Maestro | Codemagic macOS makinesinde simülatörle koşar |
| BÇ-24 | Tek yakalayıcı rota | `go_router` `redirect` + `/:capa(.*)`; biçim aynı |

#### Claude Code kiti

| Dosya | Yapılacak |
| --- | --- |
| `CLAUDE.md` | Yığın özeti, mobil komutları (`fvm flutter analyze`, `fvm flutter test`, `dart run build_runner build`), "Expo Go" ve EAS kuralları yerine Codemagic kuralı |
| `.claude/rules/mobil.md` | `apps/mobile/**/*.dart` için: renk kodu yok (yalnız jetonlar), metin yalnız ARB, `packages_dart` yönü, `Semantics(identifier:)` zorunluluğu, `toLowerCase` yasağı |
| `.claude/rules/paylasilan-paketler.md` | `packages_dart/**` ekle: `flutter` içe aktarma yasağı (ui-tokens hariç), vektör koşucusu şartı |
| `.claude/agents/mobil-gelistirici.md` | Flutter, Riverpod, drift, `just_audio` bilgisi; okuması gereken belgeler |
| `.claude/agents/arastirmaci.md`, `test-yazari.md`, `arayuz-denetcisi.md` | pub.dev ve docs.flutter.dev kaynakları; `flutter_test` ve altın görüntü kalıpları |
| `.claude/skills/mobil-ekran/SKILL.md` | Ekran görüntüsü akışı: `fvm flutter run --flavor dev` + `adb exec-out screencap`; Metro ve `adb reverse` adımları çıkar |
| `.claude/skills/windows-sorun/SKILL.md` | Gradle yol sorunları, `PUB_CACHE`, uzun yol, `flutter doctor` |
| `.claude/skills/paket-yayini/SKILL.md`, `test-vektoru/SKILL.md` | Dart koşucusu: `dart test packages_dart/...` |
| `.claude/settings.json` | İzinli: `fvm *`, `flutter analyze/test/pub/gen-l10n/build apk/run`, `dart *`; onaylı: `flutter build ipa`, Codemagic CLI; yasak: `eas *`, `npx expo *` satırları silinir; WebFetch: `docs.flutter.dev`, `api.flutter.dev`, `pub.dev`, `dart.dev`, `docs.codemagic.io` |
| `.claude/hooks/lib/metin.mjs` | `.dart` ve `.arb` dosyalarına BOM ve satır sonu denetimi |
| `.claude/hooks/test/*` | Yeni izin satırları için bekçi testleri |
| Commit kapsamları | `mobile` kalır; `dart-pkg` eklenir |

### Yeni 41 aşama (A00–A40)

Numaralar ve fazlar aynı kalır. "Yeniden" aşamanın Flutter için baştan yazıldığını, "Ek" eski aşamaya Flutter adımları eklendiğini, "Aynı" değişiklik olmadığını gösterir. A04 ve A05 bitmişse Dart ayakları A21.3'te tamamlanır.

| No | Aşama | Faz | Önkoşul | Değişiklik |
| --- | --- | --- | --- | --- |
| A00 | Ortam, klasör ve depo (Flutter araçları dahil) | 0 | — | Ek |
| A01 | Hukuk ve izin yazışma paketi | 0 | A00 | Aynı |
| A02 | Tek depo iskeleti (pnpm + Turborepo, Dart çalışma alanı, .NET, uv) | 0 | A00 | Ek |
| A03 | Yerel altyapı | 0 | A02 | Aynı |
| A04 | Çapa grameri ve ortak test vektörleri (TS, C#, Python, Dart) | 0 | A02 | Ek |
| A05 | Arama normalizasyonu (TS, C#, Python, Dart) | 0 | A04 | Ek |
| A06 | Lisans defteri v1 ve ortak enum şeması | 0 | A02 | Küçük: enumlar Dart'a da üretilir |
| A07 | Editoryal veritabanı | 0 | A03, A04, A06 | Aynı |
| A08 | CI iş akışları (`ci-flutter.yml`, Codemagic) | 0 | A05, A07 | Ek |
| A09 | Elmalılı OCR pilotu | 0 | A02, A06 | Aynı |
| A10 | Tanzil alımı | 1 | A05, A06, A07 | Aynı (test 5'in sahibi `mutalaa_reader_core`) |
| A11 | Kur'an yapısı ve sayfa eşlemesi | 1 | A10 | Aynı |
| A12 | Arama indeksi ve paket şeması | 1 | A05, A10 | Ek: SQLite özellikleri `sqlite3` Dart ikilisine göre |
| A13 | Yayınlayıcı ve yayın kapısı | 1 | A07, A12 | Ek: imza test vektörleri |
| A14 | API editör uçları | 1 | A07 | Aynı |
| A15 | Editör paneli | 1 | A14 | Aynı |
| A16 | Elmalılı meali | 1 | A09, A10, A15 | Aynı |
| A17 | Kelime katmanı | 1 | A10, A11 (A11.2), A15 | Aynı |
| A18 | Bağlantılar ve altın setler | 1 | A16, A17 | Aynı |
| A19 | Hadis hatları | 1 | A10, A15 | Aynı |
| A20 | Risale altyapısı (metinsiz) | 1 | A07, A13 | Aynı |
| A21 | Flutter iskeleti | 2 | A02, A04, A05 | Yeniden |
| A22 | Tasarım jetonları ve vitrin | 2 | A21 | Yeniden |
| A23 | Cihaz veri katmanı | 2 | A13, A21 | Yeniden |
| A24 | Okuyucu: Mushaf C ve sayfalayıcı | 2 | A23, A11 (A11.2, A11.4–A11.6) | Yeniden |
| A25 | Seçim, kelime kartı, Bağlantılar, derin bağlantı | 2 | A24 | Yeniden |
| A26 | Mushaf A | 2 | A24 | Yeniden |
| A27 | Ses sistemi | 2 | A24 | Yeniden |
| A28 | Arama ekranı | 2 | A12, A24 | Yeniden |
| A29 | Kütüphane ve Depolama yöneticisi | 2 | A23 | Yeniden |
| A30 | Defterim, hatim ve yedekleme | 2 | A23, A25 | Yeniden |
| A31 | Hadis ve Risale okuyucuları | 2 | A25, A19, A20 | Yeniden |
| A32 | Ayarlar, ilk açılış, erişilebilirlik, öz test | 2 | A24, A29 | Yeniden |
| A33 | Uçtan uca test, performans, iç dağıtım | 2 | A24 … A32 | Yeniden |
| A34 | Mağaza v1 yayın hazırlığı | 3 | A33 | Yeniden |
| A35 | Hesap ve KVKK | 4 | A34 | Ek (mobil adımları) |
| A36 | Senkron ve bağlantı oyları | 4 | A35 | Ek (HLC Dart'ta) |
| A37 | Elmalılı tefsir paketi | 4 | A16, A18 | Küçük (mobil bağlama) |
| A38 | Web (Next.js) | 5 | A34 | Ek (TS okuyucu parçaları burada açılır) |
| A39 | Takvim ve lisans olayları | 6 | A13 | Küçük (OTA yok) |
| A40 | Mushaf B | 6 | A24 | Ek (mobil adımı) |

**Önerilen sıra:** A00 → A01 → A02 → A04 → A06 → A03 → A05 → A07 → A08 (GitHub hazırsa) → A10 → A11 (A11.3 hariç) → A12 → A13 → A21 → A22 → A23 → A24 → A25 → (A28, A29, A30, A27) → A14 → A15 → A11.3 → A09 → A16 → A17 → A18 → A19 → A20 → A26 → A31 → A32 → A33 → A34. Paralel gruplar değişmedi: A22 ile A23; A26, A27, A28, A29 birbirinden bağımsız.

#### Faz 0–1: eklenen adımlar

**A00 · Ortam, klasör ve depo**

- A00.1 sürüm tablosuna eklenir: `fvm --version`, `fvm flutter --version`, `fvm flutter doctor -v`, `java -version` (Android Studio'nun JDK 17'si), `adb --version`. `eas --version` çıkar.
- A00'daki yol kararı değişir: öneri artık "Taşı". Proje `C:\dev\mutalaa` gibi boşluksuz, ASCII ve OneDrive dışı bir yola alınır. Neden: Android derlemesi artık bulutta değil, yerelde Gradle ile yapılıyor; kullanıcı klasöründeki İ harfi ve boşluk Gradle ve pub önbelleğini bozabiliyor.
- Ortam değişkenleri: `PUB_CACHE=C:\dev\pub-cache`, `GRADLE_USER_HOME=C:\dev\gradle`. Windows uzun yol desteği ve Geliştirici Modu açılır (Flutter eklentileri Windows'ta sembolik bağlantı ister).
- `.gitignore` eklemeleri: `.dart_tool/`, `build/`, `.fvm/`, `*.iml`, `android/local.properties`, `ios/Pods/`, `apps/mobile/assets/db/*.db`, `apps/mobile/config/*.local.json`.
- **Bitti sayılır:** `fvm flutter doctor` Android araç zincirinde hata vermiyor (iOS satırı Windows'ta beklenen uyarıdır); yol kararı `/karar` ile yazılı.

**A02 · Tek depo iskeleti**

- A02.1 doğrulamalarına eklenir: Dart pub workspaces (`workspace:` ve `resolution: workspace`) Flutter 3.50 ile; Melos'un gerekip gerekmediği.
- Kök `pubspec.yaml` (`name: mutalaa_workspace`, `environment.sdk: ^3.14.0`, `workspace:` listesi), `.fvmrc` (A21.1'de kesinleşen sürüm), kök `analysis_options.yaml` (`flutter_lints` + katı tip ayarları).
- Boş Dart paketleri: `packages_dart/mutalaa_anchors`, `mutalaa_search`, `mutalaa_reader_core`, `mutalaa_player`, `mutalaa_ui_tokens`; her birinde `test/` ve bir duman testi.
- TypeScript tarafta `reader-core` ve `player` açılmaz (K-32). Kalan dört paket: `anchors`, `search`, `ui-tokens`, `content-schema`.
- `apps/mobile` için yer tutucu A21'e kalır. `.npmrc` artık Metro'yu etkilemez; `node-linker` kararı yalnız editör ve web içindir.
- **Bitti sayılır:** kökte `fvm dart pub get` ve `fvm dart test packages_dart/mutalaa_anchors` geçiyor; `pnpm turbo run lint typecheck test` geçiyor.

**A04 · Çapa grameri ve ortak test vektörleri**

- Dördüncü koşucu: `packages_dart/mutalaa_anchors/test/vectors_test.dart` `anchors/`, `content-hash/` ve `offsets/` dosyalarını okur. `parse`, `format`, `compare`, `contains`, `toRoute` / `fromRoute`, `contentHash`, `snapSpan` Dart'ta yazılır.
- Dikkat: Dart dizeleri UTF-16'dır; ofsetler kod noktasıdır (`runes`). `content-hash/` dosyasındaki NFC olmayan dizi Dart'ta da bayt bayt korunmalı.
- `shared/data/ayet-sayilari.json` dördüncü kopya olarak `mutalaa_anchors/lib/src/generated/` altına üretilir; A10'daki karşılaştırma dört kopyayı denetler.
- **Bitti sayılır:** dört dilde vektör testleri yeşil.

**A05 · Arama normalizasyonu**

- `mutalaa_search`: Türkçe `dar` / `genis` katlama, Arapça hareke ve harf normalizasyonu, FTS5 sorgu kurucu; `trLower` ve `trUpper` açık eşlemeyle. `String.toLowerCase()` paket içinde yasak (lint kuralı yerine mimari testi).
- Vektör koşucusu `normalize/` ve `fts-query/` dosyalarını okur. Hermes ile ilgili notlar silinir; cihazdaki öz test (A32) Dart koşucusunu cihazda çalıştırır.
- **Bitti sayılır:** vektör testleri dört dilde yeşil.

**A06 · Lisans defteri ve enumlar:** ortak enum şemasından Dart enum dosyası da üretilir (`mutalaa_reader_core/lib/src/generated/enums.dart`), CI güncel mi diye bakar.

**A08 · CI**

- Yeni `.github/workflows/ci-flutter.yml`: tetikleyici `apps/mobile/**`, `packages_dart/**`, `shared/test-vectors/**`, `packages/content-schema/**`, `pubspec.*`. Adımlar: Flutter kurulumu (`.fvmrc`'den sürüm), `dart pub get`, `dart format --set-exit-if-changed`, `flutter analyze`, `dart run build_runner build` sonrası `git diff --exit-code` (drift kodu güncel mi), `flutter gen-l10n` sonrası diff, `flutter test` (paketler + uygulama), mimari testi. Matris `LANG=C.UTF-8` ve `tr_TR.UTF-8`.
- `eas-build.yml` yazılmaz. Yerine `apps/mobile/codemagic.yaml` (üç iş akışı: `ios-dev`, `internal`, `release`); yalnız elle ya da `mobile-v*` etiketiyle tetiklenir. Mağazaya gönderim adımı kapalıdır, elle yapılır.
- Dependabot'a `pub` ekosistemi eklenir (haftalık, gruplı). `EXPO_TOKEN` sırrı çıkar; Codemagic GitHub uygulamasıyla bağlanır, imza anahtarları Codemagic'in kendi sır deposunda durur.
- **Bitti sayılır:** `ci-flutter.yml` boş iskelette yeşil; iş akışlarında düz metin sır yok.

**A12 · Arama indeksi:** A12.1'deki "expo-sqlite derlemesindeki SQLite sürümü ve `trigram`" maddesi "`sqlite3` Dart paketinin gömdüğü SQLite sürümü ve `trigram`" olur. Paket yalnız bu ikilinin desteklediği özellikleri kullanır; sürüm `sqlite3_version()` ile bir Dart testinde okunur.

**A13 · Yayınlayıcı:** `shared/test-vectors/manifest-imza/` eklenir (geçerli, imzasız, imzası bozuk örnek manifestler ve açık anahtar). C# imzalar, Dart (A23) ve TypeScript doğrular. Yayınlayıcının kendisi değişmez.

#### Faz 2 · Mobil v1: A21–A27

Her mobil aşamada ortak kurallar: komutlar `fvm flutter …` ile çalışır; her ekran `Semantics(identifier:)` taşır (Maestro için); renk yalnız jetondan, metin yalnız ARB'den gelir; ekran görüntüsü `mobil-ekran` becerisiyle `dev` flavor'da alınır ve `arayuz-denetcisi` okur. Yeni yerel eklenti yalnız A21'de toplu kurulur; sonradan eklenecekse `/karar` ister.

##### A21 · Flutter iskeleti

Amaç: `apps/mobile` altında çalışan, üç flavor'lı, beş sekmeli, temalı ve testli Flutter iskeleti; Android'de yerelde açılır.

1. **A21.1 · Sürüm ve belge doğrulaması (`arastirmaci`).** Güncel kararlı Flutter ve Dart (bugün 3.50.2 / 3.14.2) `.fvmrc`'ye yazılır, K-09 güncellenir. Resmî belgeden doğrulanır: `material_ui` paketinin durumu ve `dart fix --code=migrate_design_widgets`; `go_router` `StatefulShellRoute` ve özel sekme çubuğu; Android `productFlavors` + iOS şemaları ile flavor kurulumu; `--dart-define-from-file`; `flutter gen-l10n` ayarı; `shared_preferences` `SharedPreferencesWithCache`; `sentry_flutter` başlatma, `beforeSend`, `beforeBreadcrumb`, ekran görüntüsü ve görünüm hiyerarşisinin kapatılması; asgari Android (`minSdk`) ve iOS sürümü; Codemagic kişisel plan sınırı. **Bitti sayılır:** sonuçlar kaynak bağlantısıyla `/belge-esitle` üzerinden belgelerde.
2. **A21.2 · Uygulamanın kurulması.** `fvm flutter create --org app.mutalaa --project-name mutalaa_mobile --platforms android,ios apps/mobile`; örnek kod silinir; kök `pubspec.yaml` `workspace:` listesine eklenir. v1'in bütün yerel eklentileri burada bir kez kurulur: `sqlite3`, `drift`, `just_audio`, `audio_service`, `background_downloader`, `path_provider`, `connectivity_plus`, `shared_preferences`, `sentry_flutter`, `app_links` (gerekirse), `share_plus`, `file_picker`. Saf Dart paketleri: `flutter_riverpod`, `go_router`, `dio`, `crypto`, `cryptography`, `intl`. Geliştirme: `flutter_lints`, `build_runner`, `drift_dev`, `mocktail`. **Bitti sayılır:** `fvm flutter pub get` ve `fvm flutter analyze` hatasız.
3. **A21.3 · Dart paketlerinin bağlanması.** `mutalaa_anchors` ve `mutalaa_search` A04 ve A05'te yazılmadıysa burada vektörlerle yazılır. Uygulama bunlara `path` / workspace bağımlılığıyla bağlanır. `test/architecture_test.dart`: `lib/core` → `lib/features` içe aktarımı, özellik içine derin içe aktarım ve `packages_dart` içinde `package:flutter` hata verir. **Bitti sayılır:** vektör testleri ve mimari testi yeşil.
4. **A21.4 · Rota ağacı, kabuk ve sekmeler.** `lib/app/router.dart`: `StatefulShellRoute.indexedStack` ile Oku, Kütüphane, Ara, Defterim, Ayarlar; her dalın kendi gezinme yığını. Kabuk: sekme çubuğu + üstünde boş `MiniPlayerSlot` (A27) + `ChipSlot` (A25). Kök düzeyinde tam ekran rotalar: `/not/:id`, `/hatim/yeni`, `/onboarding`. Hata: her dalda `errorBuilder` ve "Yeniden dene" / "Okumaya dön"; bilinmeyen yol için "Ara'da dene". `ayarlar/gelistirici` yalnız `gelistiriciMenusu` bayrağıyla; `public`'te `redirect` Ayarlar'a döner. Derin bağlantı rotası A25'e kalır. **Bitti sayılır:** rota testi her yolu çiziyor ve `public` bayrağıyla geliştirici rotası yönleniyor.
5. **A21.5 · Durum, tema ve fontlar.** `lib/core/kv.dart`: `shared_preferences` yalnız buradan. `SettingsNotifier` (Riverpod) eski `useSettings` alanlarıyla: `theme` (sistem, kagit, ahar, gece), `mushafRender` (C), `readingLayout` (mushaf\_meal), `turnDirection` (rtl), `arabicScale`, `turkishScale`, `reciterId`; sürümlü kayıt ve göç. Tema: `sistem` açıkta Kâğıt, koyuda Gece; `MediaQuery.platformBrightnessOf` dinlenir; renkler A22'ye kadar geçici jeton nesnesinden. Fontlar `assets/fonts/` altında, lisans dosyalarıyla; `pubspec.yaml` `fonts:` bölümünde. **Bitti sayılır:** tema testi ve tercih kalıcılığı testi yeşil; `lib/` içinde `Color(0x…)` yok (grep).
6. **A21.6 · Flavor'lar, bayraklar ve yapılandırma.** Android `productFlavors` (`dev`, `internal`, `prod`; `applicationId` sonekleri), iOS şemaları ve `xcconfig` dosyaları (iOS derlemesi Codemagic'te sınanır). `config/dev.json`, `internal.json`, `public.json`: `flavor`, `manifestUrl`, `sentryDsn` (gerçek DSN yalnız `config/*.local.json`'da, git dışı; Claude Code okumaz). `lib/core/env.dart` (`String.fromEnvironment`), `flags.dart` (MATRIX aynen; `paket` kuralı A23'e kadar `false`). Derin bağlantı şemaları `AndroidManifest.xml` intent filtresi ve `Info.plist` URL türleriyle. **Bitti sayılır:** yapılandırma testi üç flavor'da ad, kimlik ve şemayı doğruluyor; flavor ile config uyuşmazlığı açılışta duruyor.
7. **A21.7 · Metinler, telemetri ve testler.** `l10n.yaml`, `lib/l10n/app_tr.arb` (anahtarlar eski `tr.ts` ile aynı adlarla, ör. `tabOku`). `lib/core/telemetry.dart`: `dev`'de Sentry başlatılmaz; ötekilerde `sendDefaultPii: false`, ekran görüntüsü ve görünüm hiyerarşisi kapalı, oturum tekrarı yok, kırıntı ve olay ayıklaması eski kurallarla. Testler: bayrak matrisi, ARB anahtarları, `trLower('IŞIK') == 'ışık'`, `beforeSend` sonrası olayda not metni kalmaması. **Bitti sayılır:** `analyze` ve `test` yeşil.
8. **A21.8 · Yerel Android derlemesi ve görsel denetim.** `fvm flutter run --flavor dev --dart-define-from-file=config/dev.json` emülatörde; beş sekme ve bilinmeyen yol ekranının görüntüsü `.tmp/a21/` altına. iOS: Codemagic `ios-dev` iş akışıyla simülatör derlemesi kullanıcının onayıyla bir kez başlatılır (isteğe bağlı). **Bitti sayılır:** uygulama emülatörde açılıyor; 6 görüntü var; `arayuz-denetcisi` raporunda engelleyici bulgu yok.

Doğrulama:

```bash
cd apps/mobile
fvm flutter pub get
fvm dart format --set-exit-if-changed lib test
fvm flutter analyze
fvm flutter test
fvm flutter build apk --debug --flavor internal --dart-define-from-file=config/internal.json
grep -rnE "Color\(0x[0-9A-Fa-f]{6,8}\)" lib || echo "renk kodu yok"
adb shell am start -W -a android.intent.action.VIEW -d "mutalaa-dev://bilinmeyen-yol"
```

##### A22 · Tasarım jetonları ve vitrin

Amaç: tek kaynaktan iki dile jeton; Flutter teması; geliştirici vitrini.

1. **A22.1 · Doğrulamalar ve kararlar.** Tasarım sistemi değerleri aynen kalır. Simge takımı: Material Symbols ya da Lucide (Flutter paketi); lisansı `lisans-denetcisi` okur.
2. **A22.2 · `packages/ui-tokens/tokens.json` ve üretici.** Renk (dört tema), tip ölçeği, boşluk, köşe, hareket jetonları. `pnpm --filter @mutalaa/ui-tokens gen` iki çıktı yazar: TS (CSS değişkenleri, Tailwind teması; editör ve web) ve Dart (`packages_dart/mutalaa_ui_tokens/lib/src/generated/tokens.g.dart`). CI üretilmiş dosyaların güncelliğini denetler.
3. **A22.3 · Kontrast testi.** WCAG AA oranları dört temada; test Dart'ta ve TS'te aynı `tokens.json`'u okur.
4. **A22.4 · Flutter teması.** `MutalaaTokens extends ThemeExtension<MutalaaTokens>` (`lerp` ile tema geçişi); `ThemeData` Material 3 `ColorScheme` jetonlardan kurulur. Hareket jetonları `MediaQuery.disableAnimations` açıkken `anlik` olur.
5. **A22.5 · Vitrin.** `ayarlar/gelistirici/vitrin`: renkler, yazı tipleri (Arapça ve Türkçe örnek), düğmeler, alt sayfa, çip, ilerleme çubuğu, boş durum; dört temada.
6. **A22.6 · Altın görüntü testleri.** Vitrin bileşenleri için `matchesGoldenFile` testleri (Linux CI'de üretilir; Windows'ta yazı tipi farkı için `--update-goldens` yalnız CI işinde).

**Bitti sayılır:** üretici çıktıları güncel; kontrast testi yeşil; dört temada vitrin görüntüleri onaylı; `lib/` içinde jeton dışı renk yok.

##### A23 · Cihaz veri katmanı

Amaç: içerik bağlantısı, kullanıcı ve cihaz veritabanları, manifest, imza, görünürlük ve gömülü `core`.

1. **A23.1 · Doğrulamalar ve ölçümler.** `sqlite3` 3.x: `sqlite3.open(path, mode: OpenMode.readOnly)`, URI adı, `sqlite3_version()`, varsayılan ikilide FTS5 (kaynakta yazılı), `SQLITE_MAX_ATTACHED` (cihazda ölçülür), `PRAGMA query_only` ile ATTACH, şema nitelemeli FTS5 `MATCH`. drift: `.drift` dosyaları, `NativeDatabase.createInBackground`, `watch()`, `drift_dev schema dump` ve göç testi üretimi. `cryptography` Ed25519 doğrulaması A13 imza vektörlerine karşı; UUIDv7 üretimi (`uuid` paketi) ve güvenli rastgele kaynak (`Random.secure()`). Ağ: `connectivity_plus` ve ölçülü bağlantı bilgisi. Seçimler `/karar` ile.
2. **A23.2 · Şemalar, göçler ve HLC.** `packages/content-schema/sql/user/user.drift`: senkron sütunları (`id`, `hlc`, `updated_at`, `deleted_at`, `base_version`, `device_id`) ve `bookmark`, `highlight`, `note`, `reading_position`, `hatim`, `hatim_page`, `collection`, `setting`, `sync_state`. `apps/mobile/lib/data/device/device.drift`: `installed_pack`, `download_job`, `audio_file`. `mutalaa_reader_core/lib/src/sync/hlc.dart` (`tick`, `recv`; biçim `{12}-{4}-{16}`); yeni `shared/test-vectors/hlc/hlc.jsonl` (A36'da C# da koşar). Yazma yardımcısı tek işlemde UUIDv7, `hlc`, `updated_at`, `device_id` yazar. **Bitti sayılır:** şema testi her tabloda altı sütunu buluyor; HLC vektörleri yeşil.
3. **A23.3 · Bağlantılar ve açılış.** `lib/data/paths.dart` (`getApplicationSupportDirectory()/mutalaa/db`, `/packs`, `/tmp`; yedeklemeden hariç tutma iOS'ta Doğrulanacak). `ContentDb`: arka plan isolate'inde tek bağlantı, `query_only`, `maxAttached = 8`, takma ad `p_[a-z0-9_]`, yol her zaman parametre, okuma-yazma kilidi, LRU. `PackDb`: mushaf ve ses paketleri için ayrı salt okunur bağlantılar. `DbGate`: tercihler → gömülü `core` kopyası (`rootBundle.load('assets/db/core.db')` ile belge klasörüne, yalnız `core.json` sürümü değiştiyse) → drift göçleri → içerik bağlantısı. `validatePack()` ve açılış uzlaştırmasının kuyruktan bağımsız maddeleri eski tanımla. `lib/core/errors.dart`: `sealed class AppError` (offline, http, integrity, storageFull, packMissing, licenseBlocked, manifestInvalid, db, audio, unknown). **Bitti sayılır:** `ContentDb` ve `validatePack` testleri yeşil (testler `flutter test` altında, masaüstü SQLite ikilisiyle).
4. **A23.4 · Manifest, imza, görünürlük.** `lib/packs/manifest.dart`: `dio` ile `ETag`; `manifest.schema.json`'a uygun model (`json_serializable` ya da elle); son geçerli kopya `kv`'de. İmza: kanonik JSON + Ed25519, anahtar `kid` ile `assets/keys/manifest_keys.json`'dan. `visibility.dart` `isPackVisible` eski kuralla birebir. **Bitti sayılır:** görünürlük matrisi testi (4 × 3 × `kurul_gerekli` × `kurul_onay`) ve imza vektörleri yeşil.
5. **A23.5 · `tool/fetch_core.dart`.** Dart komut satırı: `--flavor`, `--manifest-url` ya da `--manifest-file`; imza, boyut ve sha256 doğrulaması; `assets/db/core.db` + `core.json` (sabit ad; BÇ-25 kapanır). `public` flavor'da `core` için `kurul_onay` boşsa sıfırdan farklı kodla durur. Yerelde `dev` için yerel SeaweedFS'ten; Codemagic'te derlemeden önceki adımda çalışır. **Bitti sayılır:** yerel `dev` manifestiyle 0 kodu; bozuk imzada sıfırdan farklı kod.
6. **A23.6 · Göç testleri ve cihaz denetimi.** drift `schema dump` + üretilmiş göç testleri; ilk sürümden sentetik fikstür. Geliştirici menüsünde "Veri katmanı" satırı (core sürümü, göçler, bağlı şema sayısı, manifest imza durumu). **Bitti sayılır:** göç testleri yeşil; görüntü onaylı.

##### A24 · Okuyucu: Mushaf C ve sayfalayıcı

1. **A24.1 · Doğrulamalar ve ön ölçümler.** Amiri Quran'ın Flutter'da (HarfBuzz) çizimi, U+06DD ile rakam birleşimi, `TextAlign.justify` sağdan sola davranışı; 604 sayfalık `PageView` ölçümü (profil kipinde).
2. **A24.2 · `mutalaa_reader_core`: model ve sorgular.** Sayfa, satır, kelime modelleri; sayfa ↔ âyet eşlemesi; seçim aralığı hesabı; içerik sorguları `SqlExecutor` arayüzüyle parametreli SQL. A10'un test 5'i (metin seçici) burada. **Bitti sayılır:** birim testleri yeşil.
3. **A24.3 · Mod C ve sayfa bileşenleri.** `AyahFlow`: `Text.rich` + `TextSpan` parçaları, kelime başına `TapGestureRecognizer` (kelime kartı A25), `textDirection: TextDirection.rtl`, satır yüksekliği 2,0–2,3; etkin âyet zemin tonu, etkin kelime zemin + alt çizgi. Sayfa bileşenleri `const` ve dar `select` ile yeniden çizilir; ses ilerlemesi sayfa durumuna girmez.
4. **A24.4 · Okuma biçimleri ve ayarlar.** Mushaf, Mushaf + Meal, Âyet âyet (âyet âyet her zaman Mod C metni; her âyet ayrı `Semantics` öğesi). Okuma ayarları alt sayfası.
5. **A24.5 · Sağdan sola sayfalayıcı ve konum.** `PageView.builder(reverse: turnDirection == rtl, itemCount: 604)`; ±2 sayfa ön ısıtma boşta; görünür "Önceki sayfa" / "Sonraki sayfa" düğmeleri (sağdan sola düzende "Sonraki" solda); Hareketi Azalt'ta `jumpToPage`; kullanıcı sürükleyince oynatıcıya `UserScrolled` (A27). Konum: sayfa durduktan 1 s sonra `reading_position` ve `kv` kopyası; atlama zinciri açıkken yazılmaz. Tablet yatay 900 px ve üstü: sağda mushaf, solda meal. **Bitti sayılır:** eşleme testleri ve konum koruma testi yeşil.
6. **A24.6 · Fihrist, tefsir iskeleti, görsel denetim.** **Bitti sayılır:** üç temada görüntüler onaylı; profil kipinde orta seviye Android'de çevirme başına en fazla 2 düşen kare (ön ölçüm).

##### A25 · Seçim, kelime kartı, Bağlantılar, derin bağlantı

1. **A25.1 · Doğrulamalar ve kararlar.** `SelectionArea` + `SelectionListener` ile seçili aralığın ofseti (MM-15); kısa dokunuşun (`TapGestureRecognizer`) seçimle birlikte çalışması; sistem "Kopyala" menüsü ve `contextMenuBuilder` ile eylem çubuğu. Çalışmazsa eski yol ("Seç" düğmesiyle iki dokunuş) korunur.
2. **A25.2 · Seçim modeli ve eylem çubuğu.** Seçim `mutalaa_reader_core`'da kelime çapasına çevrilir; eylemler: Dinle, Vurgula, Not, Yer imi, Bağlantılar, Kopyala, Paylaş. Kopyalama Tanzil Unicode metnini kopyalar.
3. **A25.3 · Kelime kartı.** Tek `SheetHost` (aynı anda tek alt sayfa, her sayfada "Kapat"); `kelime-kok` paketi varsa anlam, kök, lemma, sıklık, "Kökü incele"; yoksa bu satırlar boşluk bırakmadan gizlenir. Açılış < 100 ms.
4. **A25.4 · Bağlantılar paneli.** `DraggableScrollableSheet` içinde kendi geri yığını; hedef paketi yoksa "paket gerekli" etiketi.
5. **A25.5 · Geri dönüş yığını ve çip yuvası.** Okuyucu durumunda yığın; `ChipSlot` "↩ Okuduğun yere dön" / "Burada kal" ve "Okunan âyete dön" (ikisi asla birlikte değil).
6. **A25.6 · Derin bağlantılar.** `go_router` `/:capa(.*)` yakalayıcı + `redirect`: `fromRoute` (`q/2/255/3-7` → `q:2:255:3-7`), `?aralik=`; geçersiz adres yuvarlanmaz, Oku açılır ve "Bağlantı geçersiz" görünür. Android intent filtresi ve iOS URL şeması üç flavor'da ayrı. **Bitti sayılır:** derin bağlantı testleri ve `adb shell am start -d "mutalaa-dev://q/2/255"` cihaz denetimi geçiyor.

##### A26 · Mushaf A

1. **A26.1 · Lisans ve doğrulamalar.** MM-1 ve MM-2 eskisi gibi; `FontLoader` ile çalışma anında font yükleme, aile adının sayfaya özgü olması (`qpc_p001`), bellek davranışı.
2. **A26.2 · Mod A kodu.** `PackDb`'den `page_font` BLOB'u → `FontLoader('qpc_p$page')..addFont(Future.value(ByteData.sublistView(blob)))`; `page_line` ve `glyph_word` ile satır düzeni; isabet testi kelime dikdörtgenleriyle; glif katmanı `ExcludeSemantics`, üstünde âyet başına görünmez `Semantics` öğeleri (Türkçe adres etiketi + Arapça metin). Glif sayfası `TextScaler.noScaling`, büyütme `InteractiveViewer` ile. Etkin font kümesi ±2 sayfa.
3. **A26.3 · Bayrak, mod listesi, eksik paket.** Cüz paketi yoksa Mod C + "Bu cüzün Medine düzeni indirilmedi · İndir" şeridi.
4. **Bekleme noktası:** QF şartları ve lisans (İ-06).
5. **A26.4 · Cüz paketleri; A26.5 · Cihaz ölçümleri.** 604 sayfada bellek < 200 MB ortalama; çevirme bütçesi.

##### A27 · Ses sistemi

1. **A27.1 · Doğrulamalar ve seçenek kararı.** `just_audio`: `setAudioSources` ile kesintisiz liste, `setSpeed` (0,75–1,5) ve perde düzeltmesi platform davranışı, `positionStream` aralığı, `setClip`. `audio_service`: Android ön plan hizmeti izinleri (`FOREGROUND_SERVICE_MEDIA_PLAYBACK`), `androidStopForegroundOnPause`, iOS `UIBackgroundModes: audio`, kilit ekranı üst verisi. `just_audio_background` yerine `audio_service` (tekrar ve aralık özel denetim istediği için). Ses odağı ve kesintiler (`audio_session`).
2. **A27.2 · `mutalaa_player`: önce testler.** Ses sistemi §5'teki bağlam, olaylar, durumlar ve "öğe bitince karar" saf Dart'ta; `AudioEngine` arayüzü; sahte motorla senaryo testleri; yeni `shared/test-vectors/player/*.jsonl` (olay dizisi → beklenen durum dizisi), web gelince TS de koşar.
3. **A27.3 · `ses-test` fikstürü.** Sentetik kısa sesler, `test-` önekli.
4. **A27.4 · Motor, oturum, kuyruk çözücü.** `JustAudioEngine implements AudioEngine`; `MutalaaAudioHandler extends BaseAudioHandler` kilit ekranı ve bildirim; âyet başına dosya listesi (`audio/{hafiz}/{sss}{aaa}.mp3`); her âyette üst veri güncellenir; makine uygulama boyunca tek `Provider`.
5. **A27.5 · Mini oynatıcı, Dinleme sayfası, vurgu, takip.** Mini oynatıcı kabuktaki yuvada; kelime vurgusu dar abonelikle (yalnız değişen iki kelime); takip modu ve "Okunan âyete dön" çipi; uyku zamanlayıcısı.
6. **A27.6 · Cihaz denetimi.** Arka planda 30 dk çalma, kilit ekranı, telefon çağrısı kesintisi, kulaklık çıkarma, Android 14+ ön plan hizmeti.

**Bitti sayılır:** makine vektörleri yeşil; cihaz senaryoları `.tmp/a27/cihaz.md` notunda geçti.

#### Faz 2 · Mobil v1: A28–A33

##### A28 · Arama ekranı

1. **A28.1 · Önkoşul, doğrulamalar ve iki karar.** A12 paketinin FTS5 tabloları; `sqlite3` ikilisinde `trigram` sonucu; Arapça alt dize araması ve sonuç sıralaması kararları eskisi gibi.
2. **A28.2 · Sorgu yürütücü ve adla adres çözümü.** `mutalaa_search` sorgu kurucusu + `ContentDb` üzerinde şema nitelemeli `MATCH`; sorgu arka plan isolate'inde; "Bakara 255" gibi yazımlar sure adı çözücüsüyle çapaya. ATTACH sınırını aşan Risale paketlerinde gruplu sorgu ve birleştirme.
3. **A28.3 · Ara ekranı.** Yazarken 150 ms gecikmeli sorgu; kapsam çipleri (Kur'an, Meal, Tefsir, Hadis, Risale; görünmeyen paket listelenmez); sonuç parçası `snippet()` ile değil, kanonik metinden `mutalaa_reader_core` ile üretilir (yeni `snippet/` vektörleri); sonuca dokunuş A25'in atlama yoluyla gider.
4. **A28.4 · Son aramalar.** `kv`'de en çok 20; Gizli modda yazılmaz; "Verilerimi sil" temizler.
5. **A28.5 · Arama ölçümü.** `ayarlar/gelistirici/arama-olcumu`: `shared/test-vectors/arama/olcum.jsonl` kümesini koşar, p50 ve p95 gösterir. Ölçüm `fvm flutter run --release --flavor dev` ile yapılır (BÇ-14).

**Bitti sayılır:** orta seviye Android'de p95 < 50 ms (K-17); ölçüm kümesinin beklenen çapaları geliyor.

##### A29 · Kütüphane ve Depolama yöneticisi

1. **A29.1 · Önkoşul ve doğrulamalar.** `background_downloader`: `DownloadTask`, `pause` / `resume`, `taskStatusUpdates`, `taskProgressUpdates`, arka planda sürme, hücresel izin (`requiresWiFi`); boş disk alanı okuma (paket seçimi Doğrulanacak); `crypto` ile akışlı sha256.
2. **A29.2 · Kütüphane sekmesi.** Katalog görünür paketlerden; eser ve bölüm adları paketin `unit.parent_path` ve `label` alanlarından; `dev`'de lisans durumu rozeti.
3. **A29.3 · Depolama ekranı.** Kullanım çubuğu (yazılı değerlerle), Yalnız Wi-Fi ve otomatik temizlik ayarları, kuyruk, metin paketleri, 30 cüz ızgarası, hafızlar; boyutlar 1000 tabanlı ve Türkçe biçimli (`intl` `NumberFormat`); `core` satırı kilitli. Çubuk `Semantics(value:)` taşır.
4. **A29.4 · Kuyruk, doğrulama, kurulum, uzlaştırma.** `download_job` durum makinesi eski tanımla; `background_downloader` görevleri `download_job` satırına bağlanır (görev kimliği sütunu eklenir); ses işinde üçerli paralel dosya; geri çekilme (taban 5 s, tavan 10 dk, 6 deneme, ±%20); yer eşikleri (≥ 1 GB, 300 MB–1 GB uyarı, < 300 MB engel, < 100 MB her şey durur); sha256 tutmazsa bir kez baştan; kurulum `validatePack` → `packs/<paket>/<sürüm>/pack.db` → tek işlem → DETACH / ATTACH → eski klasör silinir.
5. **A29.5 · Silme, sabitleme, otomatik temizlik.** Tek dokunuşla `pending_delete` ve "Silindi · Geri al"; toplu silmede onay; 30/60/90 gün temizlik.
6. **A29.6 · Manifest güncellemeleri ve cihaz senaryoları.** En çok 6 saatte bir denetim; `min_app_version`; lisansı kalkan paket gizlenir ve silinmek üzere işaretlenir; `onPackUpdated` olayı (A30 yeniden çapalama). Senaryolar: indirme ortasında uygulamayı öldürme, uçak modu, Wi-Fi → hücresel, dolmak üzere disk.

**Bitti sayılır:** sahte indirici ve sahte dosya sistemiyle birim testleri; `internal` bayrağıyla `bekliyor` paket görünmüyor (widget testi); cihaz senaryoları `.tmp/a29/cihaz.md`'de.

##### A30 · Defterim, hatim ve yedekleme

1. **A30.1 · Önkoşul, doğrulamalar ve kararlar.** Not gösterimi için Markdown: `markdown` paketiyle ayrıştırıp yalnız gereken alt kümeyi kendi widget'larıyla çizmek (öneri; BÇ-16). Paylaşım `share_plus`, dosya seçme `file_picker`. Kullanıcı kararları eskisi gibi: `reading_day` tablosu, etkin hatim, yer imi yeri.
2. **A30.2 · Yer imi, vurgu, koleksiyon.** Yazma yardımcısıyla tek işlem; yumuşak silme ve "Geri al"; görünür birimlerin kayıtları drift `watch()` ile tek sorguda; vurgu zemin + 1,5 pt alt çizgi + kenar simgesi.
3. **A30.3 · Notlar.** `/not/:id` kök düzeyinde tam ekran; taslak kendiliğinden kaydedilir; `[[q:2:255]]` bağlantıları çip olarak çözülür.
4. **A30.4 · Defterim, hatim, ilerleme.** `SegmentedButton` ile bölümler; `HatimGrid` 30 cüz, `HatimBar` 604 sayfa; otomatik işaret 20 s; Gizli mod.
5. **A30.5 · Yedek.** `mutalaa-yedek` biçimi aynı; dışa aktarma `share_plus` ile dosya; içe aktarma `file_picker`, önizleme, birleştirme, idempotent.
6. **A30.6 · Yeniden çapalama (B-08).** Algoritma `mutalaa_reader_core`'da; sonuç yalnız `anchor_resolution` tablosuna.

**Bitti sayılır:** gidiş-dönüş, idempotentlik, Gizli mod ve B-08 testleri yeşil; üç temada görüntüler onaylı.

##### A31 · Hadis ve Risale okuyucuları

Akış eskisiyle aynıdır (lisans kapısı, dizin-önce görünüm, derin bağlantılar `h/…` ve `rn/…`). Flutter'a özgü olan: Türkçe paragraf içindeki her Arapça dizi ayrı `TextSpan` ve `TextDirection.rtl` ile; Risale'de sayfa çevirme yönü soldan sağa varsayılan; uzun metinlerde `ListView.builder` + `SelectionArea`. **Bitti sayılır:** `internal` bayrağında Risale metni hiçbir ekranda görünmüyor (test); `dev`'de görüntüler onaylı.

##### A32 · Ayarlar, ilk açılış, erişilebilirlik, öz test

1. **A32.1 · Doğrulamalar ve kararlar.** Sentry IP saklama ayarı ve bölge; Hareketi Azalt Android'de (`MediaQuery.disableAnimations` ve `AccessibilityFeatures`); dokunsal geri bildirim (`HapticFeedback`); açık kaynak lisans listesi (`LicenseRegistry` + `showLicensePage` ve `THIRD_PARTY_NOTICES`). Kararlar: "Hata raporları" varsayılanı, "Verilerimi sil" onayı.
2. **A32.2 · Ayarlar ağacı ve depo.** Ağaç değişmedi; yazı kademeleri (Türkçe 14…36 pt, Arapça 22…60 pt), artı/eksi düğmeli `FontSizeSlider` ve canlı önizleme; ayar göçü.
3. **A32.3 · Erişilebilirlik.** Okuma metni kademe × `MediaQuery.textScalerOf` ile en az %200; arayüz metni `TextScaler.clamp`; 44×44 pt hedef (`kMinInteractiveDimension` üstü); ekran okuyucu açıkken (`MediaQuery.accessibleNavigation`) "Erişilebilir metin modu" bir kez önerilir; âyet öğesi `Semantics(label:, customSemanticsActions:)` ile Dinle, Meali oku, Tefsir, Vurgula, Bağlantılar; Arapça öğede `Semantics` + `TextSpan(locale: Locale('ar'))`; sayfa değişince `SemanticsService.announce` (en çok saniyede bir).
4. **A32.4 · Kaynaklar ve lisanslar, Kurul bilgisi.** Paketlerin `attribution` tabloları + fontlar + hafızlar + Flutter'ın `LicenseRegistry`'si; çevrimdışı.
5. **A32.5 · Öz test ekranı.** Cihazda Dart vektör koşucusu (normalize, anchors, offsets, content-hash), `trLower`, FTS5 ve ATTACH yoklaması, font varlığı; sonuç tek ekranda geçti/kaldı.
6. **A32.6 · Hata raporu anahtarı.** Kapalıyken `Sentry.close()`; açılınca yeniden başlatma.
7. **A32.7 · İlk açılış tanıtımı.** `/onboarding`; Mod A indirme önerisi yalnız paket görünürse ve Wi-Fi'da.

**Bitti sayılır:** widget testleri etiket, rol ve eylemleri doğruluyor; %200 ve Gece görüntüleri onaylı; öz test cihazda tamamen geçiyor.

##### A33 · Uçtan uca test, performans, iç dağıtım

1. **A33.1 · Araçlar ve kararlar.** Maestro CLI (Windows'ta WSL ya da yerel; İ-01); iOS akışları Codemagic macOS makinesinde simülatörle (BÇ-15). `integration_test` cihaz testleri ayrıca kalır.
2. **A33.2 · Maestro akışları.** `apps/mobile/e2e/*.yaml`: ilk açılış, okuma ve sayfa çevirme, kelime kartı, vurgu ve not, arama, paket indirme ve silme, ses başlat/duraklat, derin bağlantı, ayarlar. Öğeler `id:` ile (`Semantics(identifier:)`), görünür metinle değil.
3. **A33.3 · Performans.** Profil kipinde (`fvm flutter run --profile`) DevTools zaman çizelgesi: sayfa çevirme 60 fps ve p95'te en fazla 2 düşen kare; soğuk açılış < 1,5 s (iPhone 12) ve < 2,5 s (düşük seviye Android); bellek ortalama < 200 MB; ikili boyutu `flutter build appbundle --analyze-size` ile (< 30 MB + `core`).
4. **A33.4 · Erişilebilirlik ölçümü.** TalkBack ve VoiceOver elle denetim listesi; `flutter test` içinde `meetsGuideline(androidTapTargetGuideline)`, `textContrastGuideline`, `labeledTapTargetGuideline`.
5. **A33.5 · İç dağıtım.** Codemagic `internal` iş akışı: `fetch_core.dart --flavor internal` → `flutter build appbundle --flavor internal` ve `flutter build ipa --flavor internal` → Google Play iç test kanalı ve TestFlight. İş akışı kullanıcının onayıyla tetiklenir. Kurul'un kapalı test cevabı (İ-02) gelene kadar dış test kullanıcısı alınmaz.
6. **A33.6 · B tablosu ve rapor.** Başarı ölçütlerinin ölçülen değerleri `.tmp/a33/rapor.md`'de.

**Bitti sayılır:** Maestro akışları Android'de yerelde, iOS'ta Codemagic'te yeşil; performans bütçeleri tutuyor ya da sapmalar `/karar` ile yazılı; iç test derlemesi iki mağazanın iç kanalında.

Doğrulama:

```bash
cd apps/mobile
fvm flutter test
fvm flutter test integration_test --flavor dev --dart-define-from-file=config/dev.json
fvm flutter build apk --release --flavor dev --dart-define-from-file=config/dev.json
maestro test e2e/
fvm flutter build appbundle --release --flavor internal --dart-define-from-file=config/internal.json --analyze-size
```

#### Faz 3–6: A34–A40

##### A34 · Mağaza v1 yayın hazırlığı

İçerik dondurma, Kurul başvuru dosyası, Kurul onayının sabitlenmesi, public yayın, imza ve yapıt taraması eskisi gibidir (A34.1–A34.4). Flutter'a özgü adımlar:

1. **İmza anahtarları.** Android yükleme anahtarı (Play App Signing) ve App Store Connect API anahtarı Codemagic'in şifreli değişkenlerinde; depoda ve Claude Code'un okuduğu hiçbir dosyada yok. Kullanıcı kendisi girer (İ-15).
2. **Üretim derlemesi.** Codemagic `release` iş akışı yalnız `mobile-v*` etiketiyle: `fetch_core.dart --flavor public` (core için `kurul_onay` boşsa durur) → `flutter build appbundle --release --flavor prod --obfuscate --split-debug-info=build/symbols` ve `flutter build ipa` aynı bayraklarla → Sentry'ye Dart sembolleri yüklenir → CI'de `verify --flavor public --embedded-core` yapıt üzerinde tekrarlanır.
3. **Açık kaynak bildirimleri.** `THIRD_PARTY_NOTICES` Dart bağımlılıklarından (`flutter pub deps --json` + lisans dosyaları) ve fontlardan üretilir; GPL, AGPL ya da ticari lisanslı paket derlemeyi durdurur.
4. **Mağaza metni, gizlilik etiketi, ekran görüntüleri.** Ekran görüntüleri `integration_test` + `takeScreenshot` ile `public` flavor'da üretilir (öneri).
5. **Gönderim.** Mağazaya gönderim elle yapılır; Codemagic'in yayımlama adımı kapalı kalır, Claude Code çalıştırmaz.
6. **Geri alma.** OTA olmadığı için geri alma yeni ikilidir; Play'de aşamalı yayın (%10 → %50 → %100), App Store'da aşamalı yayın açık.

**Bitti sayılır:** Kurul onayı, public yapıt taraması yeşil, iki mağazada inceleme onayı.

##### A35 · Hesap ve KVKK

Sunucu tarafı (Identity, hesap uçları, silme ve döküm) değişmez. Mobil adımlar:

- A35.1'de doğrulanır: `sign_in_with_apple`, `google_sign_in`, belirteç için `flutter_secure_storage`; OpenAPI'den Dart istemcisi üretimi (`openapi-generator` `dart-dio` ya da `swagger_parser`; seçim `/karar`). CI istemcinin güncelliğini denetler.
- Belirteçler yalnız güvenli depoda; `shared_preferences`'a, günlüğe ve Sentry'ye girmez.
- Ekranlar: Hesabım, giriş, aydınlatma metni, hesap silme. Görsel denetim yerel `dev` derlemesiyle; Maestro `hesap.yaml`.

##### A36 · Senkron ve bağlantı oyları

- HLC Dart'ta (`mutalaa_reader_core/sync`, A23'te yazıldı) ve C#'ta; ikisi de `shared/test-vectors/hlc/` vektörlerini koşar.
- İstemci: giden kutusu, döngü ve birleştirme Dart'ta; `outbox` tablosu drift göçüyle eklenir. Sunucunun `kullanici` şeması `packages/content-schema/sql/user/*.drift` dosyasındaki tablo tanımlarıyla karşılaştırılır (CI testi).
- Özellik tabanlı testler: Dart'ta `glados` (Doğrulanacak), .NET'te FsCheck. İki cihaz senaryosu iki emülatörle.

##### A37 · Elmalılı tefsir paketi

İçerik işi aynı. Mobil bağlama (A37.5): Kütüphane ve okuyucudaki tefsir iskeleti (A24.6) paketi okur; âyet öğesindeki "Tefsir" eylemi paket kuruluyken görünür.

##### A38 · Web (Next.js)

Web Next.js'te kalır. Mobil artık TypeScript paylaşmadığı için A38.2'de eklenir: `packages/reader-core` (yalnız web'in ihtiyacı: sonuç parçası, sayfa ↔ âyet eşlemesi) TypeScript'te açılır ve `snippet/` vektörlerini koşar. Web'de ses gerekirse `packages/player` aynı `player/` vektörleriyle açılır. `ui-tokens` TS çıktısı A22'den hazırdır.

##### A39 · Takvim ve lisans olayları

"EAS Update içerik taşımaz" kuralı "OTA yok" olur: `core` etkilenirse yeni uygulama sürümü gerekir (A34 yordamı), diğer paketler manifestle gider.

##### A40 · Mushaf B

A40.2'deki "React Native `filter` ve expo-image `tintColor`" doğrulaması kalkar. Koyu tema iki yolla çözülür: saydam zeminli mürekkep maskesi + `ColorFiltered(ColorFilter.mode(tokens.pageInk, BlendMode.srcIn))` ya da renk ters çevirme matrisi; seçim görsel biçimine göre. Görsel `Image.file`, yakınlaştırma `InteractiveViewer`, `ayah_box` katmanı aynı dönüşümle `Stack` içinde; bellekte en çok üç çözülmüş sayfa (`ResizeImage` + önbellek sınırı).

### İnsan adımları, riskler ve açık sorular

#### Değişen insan adımları

| No | Eski | Yeni | Gerektiği aşama |
| --- | --- | --- | --- |
| İ-01 | EAS CLI, isteğe bağlı Android Studio | FVM ve Flutter SDK, Android Studio (zorunlu; SDK, emülatör, JDK 17), Windows Geliştirici Modu, `PUB_CACHE` ve `GRADLE_USER_HOME` ASCII yolda, proje `C:\dev\mutalaa`'ya taşınır; Maestro CLI | A00, A21 |
| İ-15 | Expo hesabı ve `eas login`; Apple ve Google hesapları | Codemagic kişisel hesabı ve GitHub bağlantısı; Apple Developer (iOS derlemesi ve TestFlight için); Google Play Console; imza anahtarlarının Codemagic'e girilmesi | A21 (iOS isteğe bağlı), A33, A34 |
| İ-16 | GitHub deposu ve `EXPO_TOKEN` | GitHub deposu; `EXPO_TOKEN` yok. Codemagic GitHub uygulamasının depoya izni | A08 |
| İ-21 | Referans cihazlar | Aynı; ölçüm Flutter profil kipinde | A33 |
| İ-27 | Sentry hesabı, DSN | Aynı; DSN `config/*.local.json`'a ve Codemagic ortamına kullanıcı yazar | A32 |

Öteki insan adımları (Kurul, avukat, lisans yazışmaları, içerik turları) değişmez.

#### Riskler

| Risk | Etki | Önlem |
| --- | --- | --- |
| Windows'ta Gradle ve pub önbelleği yol sorunları (boşluk, İ, OneDrive) | Android yerelde derlenmez | A00'da projeyi ve önbellekleri ASCII yola taşı; `windows-sorun` becerisi |
| Ortak mantığın iki dilde ayrışması (TS ve Dart) | Web ve mobil farklı çapa ya da normalizasyon üretir | Tek kaynak test vektörleri; dört dilde CI; yeni kural önce vektörle |
| `material_ui` ayrışması 3.50'de yeni | Bileşen içe aktarmaları ve lint uyarıları | A21.1'de durum doğrulanır; gerekirse `package:flutter/material.dart` geçici kalır, `dart fix` ile göç |
| Arapça iki yana yaslamada keşide yok | Mushaf C sayfası Quran.com'dakinden farklı görünür | Mod C'de `justify` + satır sonu kuralları; asıl mushaf görünümü Mod A |
| iOS'u yerelde deneyememek | iOS hataları geç görülür | Her mobil aşamanın sonunda Codemagic `ios-dev` derlemesi (ayda 500 dk ücretsiz; aşılırsa dakika 0,095 $) |
| Ses arka planda Android 14+ ön plan hizmeti kuralları | Ses kesilir ya da mağaza reddi | A27.1 ve A27.6 cihaz denetimi; Play'de ön plan hizmeti beyanı (A34) |
| Paket ekosistemindeki tek bakımcılı eklentiler (`audio_service`, `background_downloader`) | Güncelleme gecikmesi | Motor ve indirici arayüz arkasında; yedek: `just_audio_background`, yerleşik `HttpClient` |
| `FontLoader` ile yüklenen font boşaltılamaz | 604 sayfada bellek büyür | Etkin aile kümesi ±2 sayfa; A26.5'te ölçüm; gerekirse glifleri `Canvas` ile çizme |

#### Açık sorular

1. Melos kullanılacak mı, yoksa pub workspaces ve basit betikler yeter mi (A02.1).
2. Simge takımı: Material Symbols ya da Lucide (A22.1).
3. OpenAPI'den Dart istemcisi üretme aracı (A35.1).
4. Dart'ta özellik tabanlı test kitaplığı (A36.1).
5. Boş disk alanını okuyan paket (A29.1).
6. Codemagic ücretsiz dakikasının Faz 2 temposuna yetip yetmediği; yetmezse GitHub Actions macOS koşucusu (A08, A33).

#### Sırada ne var

Bu plan onaylanınca belgeler ve kit tek commit'te güncellenir (K-09, K-28, K-29, K-30 ve yeni K-32; mobil belgeleri; A21–A34 aşama dosyaları; ajanlar, beceriler, kurallar, `settings.json`). Sonra `/asama A21` yeni yığınla başlar.

### Kaynaklar

- [Flutter sürümleri (3.50.2, Dart 3.14.2)](https://flutterreleases.com/flutter-versions/)
- [Flutter 3.50 değişiklikleri](https://devopen.io/flutter-3-50-release-date/)
- [sqlite3 derleme kancası seçenekleri (FTS5)](https://pub.dev/documentation/sqlite3/3.3.1/topics/hook-topic.html)
- [sqlite3\_flutter\_libs artık kullanılmıyor](https://pub.dev/packages/sqlite3_flutter_libs)
- [drift değişiklik günlüğü](https://pub.dev/packages/drift/versions/2.34.2/changelog)
- [drift SQLite eklentileri](https://drift.simonbinder.eu/docs/sql-api/extensions/)
- [flutter\_riverpod sürümleri](https://pub.dev/packages/flutter_riverpod/versions)
- [just\_audio](https://pub.dev/packages/just_audio)
- [audio\_service](https://pub.dev/documentation/audio_service/latest/)
- [background\_downloader](https://pub.dev/packages/background_downloader)
- [Maestro ve Flutter](https://docs.maestro.dev/platform-support/flutter)
- [Codemagic fiyatlandırma](https://docs.codemagic.io/billing/pricing/)
- [SelectionListener](https://api.flutter.dev/flutter/widgets/SelectionListener-class.html)
