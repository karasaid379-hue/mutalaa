# A24 · Okuyucu: Mushaf C, okuma biçimleri, sayfalayıcı

> **Sürüm:** 2.0 · **Tarih:** 25 Aralık 2026 · **Durum:** Onaylı · **Bağlı kararlar:** [K-57](../../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-47](../../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) · [K-42](../../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-56](../../00-ozet/02-karar-defteri.md#k-56--cihaz-veri-katmanı-a23) · [K-55](../../00-ozet/02-karar-defteri.md#k-55--tasarım-jetonları-ve-tasarım-vitrini-a22) · [K-54](../../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-07](../../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek) · [K-26](../../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-03](../../00-ozet/02-karar-defteri.md#k-03--tefsir-önce-elmalılı-meali) · [K-29](../../00-ozet/02-karar-defteri.md#k-29--mobil-arayüz-kitaplıkları) · [K-49](../../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi)
> **Faz:** 2 · Mobil v1 (iç test) · **Önkoşul:** [A23](./A23-cihaz-veri-katmani.md) · [A11](./A11-kuran-yapisi-ve-sayfa-eslemesi.md) (A11.2, A11.4–A11.6) · [İ-31](../06-insan-adimlari.md) · [İ-32](../06-insan-adimlari.md) · **İnsan adımı:** İ-33 (çizim kapısı; A24.3 ve A24.4'ün ekran kısmı), İ-34 (cihaz kabulü; A25'in önkoşulu)
> **Ajanlar:** `mobil-gelistirici` · `web-gelistirici` · `sunucu-gelistirici` · `test-yazari` · `metin-denetcisi` · `arayuz-denetcisi` · `inceleyici` · `belge-bekcisi` · **Beceriler:** `mobil-ekran` · `capa-gramer` · `metin-butunlugu` · `paket-yayini`
> **Başlat:** `/asama A24`

## Amaç
Kur'an okuyucusunun temeli kurulur: Mod C (akan Unicode metin), üç okuma biçimi (Mushaf, Mushaf + Meal, Âyet âyet), sağdan sola sayfalayıcı, okuma konumu, Fihrist ve tefsir görünümünün iskeleti. Okuyucu yalnız kanonik metni gösterir ve metni eksiksiz çizdiğini her sayfada denetler. Eski çapalar yeni paketlerde de açılır (yönlendirme, BÇ-51).

## Okunacak belgeler
- [Okuma deneyimi](../../01-urun/02-okuma-deneyimi.md): §1–§6
- [Mobil mimari](../../06-mobil/01-mobil-mimari.md): §4, §5, §7, §7.3, §7.4, §8, §9
- [Mobil ekranlar](../../01-urun/03-mobil-ekranlar.md): §2, §3, §4
- [Tasarım sistemi](../../01-urun/04-tasarim-sistemi.md): §6, §9
- [Çapa şeması](../../03-veri/01-capa-semasi.md): §6 yönlendirme, §8 ofsetler, §10 sayfa eşlemeleri
- [İçerik paketleri](../../03-veri/03-icerik-paketleri.md): §3.2, §8 · [Editoryal veritabanı](../../03-veri/02-editoryal-veritabani.md) (yönlendirme yazma yordamı)
- [Kullanıcı verisi](../../03-veri/04-kullanici-verisi-ve-senkron.md): §2 `reading_position`
- [Yayın süreci](../../07-yayin/01-yayin-sureci.md): §4 kapı · [Test stratejisi](../../07-yayin/03-test-stratejisi.md): §5, §9
- [Kaynaklar](../../04-icerik/01-kaynaklar.md#31-kuran-metni-fontlar-ve-mushaf-düzeni): §3.1

## Ölçülen gerçekler
Yerel `core` 2026.12.2 ve React Native 0.88.2 kaynağı, 25 Aralık 2026.

| Konu | Sonuç |
|---|---|
| Kelime dilimi | 77.429 kelimenin hepsinde `unit.text[char_start, char_end)` = `text_uthmani` |
| Kelimeleri boşlukla birleştirmek | Yalnız 3.503 / 6.236 âyette kaynağı verir; yasak yöntem |
| NFC | 5.782 âyeti değiştirir; çizim yolunda uygulanmaz |
| BMP dışı karakter, işaretle başlayan kelime | 0 ve 0 |
| Secde U+06E9 | 15; çapaları `quran_marker` ile aynı küme |
| U+0671 ile başlayan kelime | 10.772; satır başı kırpılmasının asıl yeri. U+0622 metinde yok |
| Besmele ön eki | 112 surede tam 4 belirteç ve tek boşluk; bu belirteçler `quran_word`'de yok. Fâtiha ve Tevbe'de ön ek uzunluğu 0 |
| `page_map` | 604 sayfa; boşluk, örtüşme ve bölünen âyet 0 |
| Birleşik meal | `meal:elmalili`'de 19, `meal:elmalili-sade`'de 0. 20:87 sayfa 317'nin son, 20:88 sayfa 318'in ilk âyeti |
| Meal onayı | 12.472 birimin hepsi onaysız |
| `unit.successors` | Hiçbir satırda dolu değil |
| Kod noktası kapsamı | 68 ayırt edici kod noktasının 68'i Amiri Quran'da da KFGQPC Hafs 3.0'da da var (`scripts/fonts/kod_noktasi_kapsami.py`) |

## Kapsam
**Yapılır**
- `packages/reader-core`: metin bölme ve bütünlük denetimi, `page_map` denetimi, meal sonucu, sorgular, konum hesabı, `resolveAnchor`; `packages/anchors`'a ofset dönüşüm haritası.
- Çapa yönlendirmesi: `unit_redirect`, paket şema sürümü 2, kapı kuralları, yazma yordamı.
- Mod C çizimi, sayfa bileşenleri, `FlatList` sayfalayıcı, konum yazımı, üç okuma biçimi, iki panelin eşliği, iki meal arasında gösterim.
- Tek `SheetHost`, "Aa" Okuma ayarları, "…" menüsünde "Kaynak", Fihrist, tefsir iskeleti, vitrin eki.

**Yapılmaz**
- Seçim, kopyalama, kelime kartı, Bağlantılar, geri dönüş yığını, derin bağlantı: [A25](./A25-secim-kelime-karti-baglantilar.md). Bu aşama yalnız `openWordCard(anchor)` çağrısını ve boş `returnStack` sözleşme alanını bırakır.
- Mod A (A26), Mod B (A40), ses ve takip (A27), adla adres ayrıştırma ve Ara (A28), yer imi, vurgu ve not (A25, A30).
- Ayar ekranları ve tam Kaynaklar listesi (A32), tefsir içeriği (A37), yan yana iki mushaf sayfası (v1.x), editörde yönlendirme ucu.

## Tedarik
Sürümler 25 Aralık 2026'da kilit dosyasından ve `expo install --check` çıktısından ("Dependencies are up to date") doğrulandı.

| Gerekli yapı | Seçilen kaynak | Alma yolu | Kanıt | Yedek aday |
|---|---|---|---|---|
| Sayfalayıcı | `FlatList` (React Native 0.88.2) | Çekirdek | K-57 madde 5; cihaz ölçümü İ-33 ve İ-34 | `react-native-pager-view` 9.0.7 (yerel modül; ücretli derleme ve `/karar` ister) |
| Alt sayfa (`SheetHost`) | İ-33'te seçilir: `@gorhom/bottom-sheet` 5.2.14 (JavaScript) ya da `@lodev09/react-native-true-sheet` 4.2.3 (yerel) | gorhom 25 Aralık'ta kuruldu, TrueSheet A21'de; yeni derleme gerekmez | Eş bağımlılıklar kurulu Gesture Handler 3.3.0 ve Reanimated 4.7.1 ile karşılanır | Öteki aday; seçilmeyen `package.json`'dan çıkarılır |
| Mod C yazı tipi | Amiri Quran 1.003, `google/fonts` `6c1dbe27…` (kayıt `amiri-quran-font`) | A21'de gömüldü | SHA-256 `e2a47644…455c`; 68 / 68; OFL 1.1 metni kaynak kaydında ve uygulamada | `@expo-google-fonts/amiri-quran` 0.4.1 |
| KFGQPC Hafs 3.0 (yalnız inceleme) | `https://qurancomplex.gov.sa/files/fonts/hafs-3.0.zip` (kayıt `kfgqpc-hafs-font`) | `data/gelen/kfgqpc-hafs-font/2026-12-25/` | Zip SHA-256 `db6329e4…5c29` (kurumun yayımladığı özetle aynı), TTF `c9dd7e71…c47a`; 68 / 68; U+FD3E ve U+FD3F yok | Resmî 2.2; `nuqayah/qpc-fonts` |
| Ekranı açık tutma | `expo-keep-awake` 58.0.4 | A21'de kurulu | Sürüm değişmez | — |
| Kur'an metni, `page_map`, meal | `core` paketi | A23'ün SQL yürütücüsü | "Ölçülen gerçekler" tablosu | Yok |

### Yazı tipi lisans incelemesi (K-42 madde 9)

| Yazı tipi | Sonuç | Dayanak |
|---|---|---|
| Amiri Quran | **Uygun** | SIL Open Font License 1.1: uygulamayla dağıtım serbest; lisans metni birlikte gider. Dosya değiştirilmez, tek başına satılmaz. Lisansın tam metni "Kaynak" ekranında gösterilir |
| KFGQPC Hafs 3.0 | **Belirsiz** | Yazı tipine gömülü iki metin çelişir: EULA (`name` 13) kopyalama ve dağıtım izni verir ama "Reproduced" sözüyle çoğaltmayı yasaklar; telif satırı (`name` 0) yazılı onay olmadan çoğaltmayı yasaklar. Zip'teki belgede lisans metni yok |

KFGQPC bu yüzden varsayılan olamaz ve paketlenmez. Karşılaştırma yapılmadan da aşama tamamlanır; geliştirme cihazında açmak bile bir kopyalamadır ve proje sahibinin ayrı kararıdır.

## P0 kapısı: Android 15+ satır başı kırpılması
React Native 0.88.2'de Android 15 (API 35) ve üstünde satır başındaki harfin taşan kısmı kesilebilir ([#58064](https://github.com/react/react-native/issues/58064)); `textAlign: 'right'` bunu çözmez.

| Yol | İçerik | Bedel |
|---|---|---|
| 1 (önce) | Mod C `Text`'i `selectable={false}` ve `overflow: 'visible'`; kapsayıcıda yazı boyutunun en az %10'u yan boşluk | Yeni derleme yok; Mod C'de sistem seçimi kalkar |
| 2 | Dört commit'lik yama ve React Native'in kaynaktan derlenmesi | Ücretli EAS derlemesi; önce maliyet söylenir ve onay alınır |
| 3 | Yalnız Android için kendi yerel metin görünümümüz | Yalnız 1 ve 2 başarısızsa |

**Yol 2'nin ayrıntısı:**
1. `patches/react-native@0.88.2.patch`, `pnpm-workspace.yaml` › `patchedDependencies`; sırayla `57f408012d5f44ea2d14fe0172609a705973c209` (#58072), `c5eb21123b6ce64b0290c19b1efead2d9d1793cc` (#58681), `7b6516eb110534ec0e898de8a98442bb6d10eb67` (#59167), `12e066bfbbfd3c12b279ed57ac5e22f6cbcee9ab` (#59504).
2. `expo-build-properties` › `android.buildReactNativeFromSource: true`; `prebuild-check` üretilen `settings.gradle` bloğunu denetler.
3. Bayrak aynı yamada `ReactNativeFeatureFlagsOverrides_RNOSS_Stable_Android` sınıfında açılır; sınama ekranı çalışan uygulamadaki değerini gösterir.
4. Gerileme listesi: `numberOfLines` ve kısaltılmış metin, kısaltılmış metnin TalkBack ile okunması (#59150), iç içe ve tıklanabilir `Text`, soldan sağa ayar ekranları, form ve düğme etiketleri, metin seçimi ve odak. Bunlar geçmeden bayrak açık bırakılmaz.

Expo SDK 59 kararlı olunca (React Native 0.89) seçim yeniden değerlendirilir ([K-09](../../00-ozet/02-karar-defteri.md#k-09--mobil-teknoloji)).

## Adımlar
### A24.0 · Kararlar, tedarik ve kapı ekranı
- Kararlar (K-57; K-42, K-46, K-47, K-54) ve BÇ-20, BÇ-38, BÇ-51 işlenir; yazı tipi indirilir ve lisansı incelenir.
- Geliştirici menüsüne "Çizim sınaması" ekranı:
  - Matris: Amiri Quran × üç hizalama × `overflow` açık ve kapalı × %100 ve %200. U+0671 ve lam-elif `core` metninden, U+0622 sentetik metinden gelir. Kutunun sağ kenarı ince çizgiyle işaretlenir, aynı kelime satır ortasında da çizilir.
  - Aynı satırlar düz ekranda, `FlatList` hücresinde ve dikey kaydırıcıda; `removeClippedSubviews` açık ve kapalı.
  - `onTextLayout` yalnız harfin satır başına düştüğünü bulur; çizimi kanıtlamaz. Kanıt cihazdaki ekran görüntüsüdür.
  - Kaydırma denemesi (A24.4 tablosu) ve iki alt sayfa adayı.
- **KFGQPC Metro koruması:** modül yalnız `MUTALAA_KFGQPC=1`, `APP_FLAVOR=dev` ve `NODE_ENV=development` birlikteyken çözülür; biri eksikse `null` veren yer tutucu gelir. Değişken CI'da, `internal`'da ya da `public`'te tanımlıysa Metro hata verir. `null` hiçbir zaman `Font.loadAsync`'e gitmez.
- **Bitti sayılır:** ekran ve koruma testleri yeşil; kullanıcıya İ-33 adımları verildi.

### A24.1 · `reader-core` ve metin bütünlüğü
- `packages/anchors`: metin başına bir kez kurulan kod noktası ↔ UTF-16 haritası; vekil çiftin ortası reddedilir.
- `segmentAyah`: kanonik metin, çizim parçaları ve çapa üç ayrı tiptir. Parçalar metni eksiksiz, sırayla ve örtüşmeden böler; hiçbir düğüm birleştirici işaretle başlamaz; bozulursa `TextIntegrityError`.
- Besmele: `s` = 1. âyetin ilk numaralı kelimesinin `char_start` değeri; besmele `[0, s − 1)`, ayıran boşluk `[s − 1, s)`. Ön ek tam dört belirteç değilse hata verilir. Fâtiha ve Tevbe'de `s = 0`.
- `page_map` denetimi (`hazir | eksik | bozuk`), meal sonucu (`normal | birlesik | birlesik_devam | eksik | bozuk`), konum hesabı, parametreli sorgular. Okuyucu sorgularına `search_text` ve arama tabloları girmez.
- `resolveAnchor`: `etkin | yonlendirildi | paket_yok | gorunur_degil | bulunamadi | bozuk (neden)`. Yönlendirme bütün hedefleri sırayla verir, her hedef kendi durumunu taşır; dallar birleşirse hedef bir kez görünür; döngü her dalda ayrı izlenir; tek hedefe kendiliğinden gidilmez.
- **Bitti sayılır:** aşağıdaki "Metin ve içerik" ölçütleri testle kanıtlı.

### A24.2 · Yönlendirme ve paket şema sürümü 2 (BÇ-51)
- Kural [K-47](../../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) madde 2–6'dır: `unit_redirect` tablosu, `successors` sözleşmesi, `scripts/sql/unit-redirect.sql`, kapı retleri, `PackInspector`'ın iki tabloyu okuması.
- `public` pakete girecek son satırlarda `approved = 0` kaldıysa yayın reddedilir; süzme çalıştığı sürece `public` `core` yayımlanabilir.
- Uygulama tarafı (`src/packs/validate.ts`):

| Şema | Paket türü | `unit_redirect` | Sonuç |
|---|---|---|---|
| 1 | Hepsi | Yok | Kabul |
| 2 | `core`, `metin`, `risale-kitap` | Var | Kabul |
| 2 | `core`, `metin`, `risale-kitap` | Yok | `integrity` |
| 2 | Öteki türler | Yok | Kabul |
| 2 | Öteki türler | Var | `integrity` |

- Sonra `publish --flavor dev`, `fetch:core` ve sentetik `core`'un yeniden üretimi; A20.5b aynı veritabanını kullandığı için önce çakışma denetlenir.
- **Bitti sayılır:** "Yönlendirme" ölçütleri testle kanıtlı; yeni `dev` `core` uygulama denetiminden geçti.

### A24.3 · Mod C ve Arapça çizim (İ-33 sonrası)
- `AyahFlow`, `SurahHeader`, `Besmele`, `AyahMarker`, `SecdeMarker`, `JuzMarker`, `PageView`. `lineHeight = fontSize × 2,2` (aralık 2,0–2,3).
- `SecdeMarker` simge çizmez, yalnız "Secde âyeti" metnini verir. Âyet numarası üretilen süstür, kanonik metne katılmaz. Sure adı `sure` tablosundan gelir; boşsa "2. sûre" yazılır.
- Yazı tipi yedeği: Amiri Quran yoksa Kur'an metni çizilmez, hata ve "Yeniden dene" görünür.
- Erişilebilirlik: kelime düğümü `accessibilityRole="text"` ve boş `onLongPress` alır; ekran okuyucu açıkken kelime düğümü kurulmaz.
- Yedeğe geçiş: TalkBack kelime kelime durursa, uzun basış kart açarsa ya da tek `Text` ile parçalı çizim arasında harf, hareke veya boşluk farkı görülürse âyet başına tek düğüm kullanılır.
- `testID`: `ayet-q:2:255`, `kelime-q:2:255:3`, `etkin-ayet-q:2:255`.

### A24.4 · Sayfalayıcı, kaydırma ve konum
- **Yatay:** `horizontal`, `pagingEnabled`, `data` 604 → 1, `initialScrollIndex`, `getItemLayout`, `windowSize={3}`, sayfa numarasından `key`, açıkça yazılmış `removeClippedSubviews`; `inverted` yok. Genişlik `onLayout` ile ölçülmeden liste kurulmaz. Sonraki sayfa soldan gelir.
- **Hareket** (İ-33'te yerel kaydırıcılarla ölçülür; bir satır bile tutmazsa Gesture Handler ile açık eksen kilidi eklenir):

| Hareket | Beklenen |
|---|---|
| Düz yatay / düz dikey | Yalnız sayfa / yalnız içerik oynar |
| 45 derece, hızlı çapraz | Eşiği ilk geçen eksen alır; ikisi birlikte oynamaz |
| Dikey momentum / yatay momentum | Öteki eksen kımıldamaz |
| Sayfanın üst ya da alt ucunda dikey sürükleme | Sayfa değişmez |

- **Dikey başlangıç:** sayfa değişimi hep baştan açılır; ayrılan sayfa görünmez olunca başa alınır. Âyete dönüş yalnız açılışta, döndürmede, yazı boyutu ve biçim değişimindedir.
- **Konum:** alanlar ve hesap [K-57](../../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 6'dır. Geri yükleme `k = min(n − 1, round(offset_ratio × n))`. Satır eşlemesinde süsler parça haritasıyla çıkarılır; kalan metin kanonik metinle aynı değilse âyetin başına gidilir.
- **Yazma:** `pager/settle.ts` durum makinesi; durunca 1 saniye, arka plana geçişte hemen. Tek bekleyen kayıt vardır. Önce `user.db`, başarılıysa MMKV. Uygulama aniden kapatılırsa kayıt garanti edilmez.
- Etiketli "Önceki sayfa" ve "Sonraki sayfa" düğmeleri her zaman görünür. Duyuru yalnız sayfa durunca ve son sayfa için. Odak modu ve "Ekranı açık tut".

### A24.5 · Okuma biçimleri ve ayarlar

| Genişlik | Mushaf | Mushaf + Meal | Âyet âyet |
|---|---|---|---|
| < 600 dp | Tek bölme | "Sayfa \| Meal" sekmesi | Tek sütun |
| 600–899 dp | Ortalı sütun | Ortalı sütunda sekme | Ortalı sütun |
| ≥ 900 dp | Ortalı tek sayfa | Sağda sayfa, solda meal | Ortalı sütun |

- İki panel, "Panelleri bağla" ve tek kayıt: K-57 madde 7.
- Yeni ayarlar `mealId` (varsayılan orijinal meal) ve `panelsLinked` (varsayılan açık); `SETTINGS_VERSION` 2, sürüm 1 kaydı varsayılanla tamamlanır.
- Onaysız meal `dev` ve `internal`'da rozetlidir, `public`'te yoktur. Meal yoksa boş durum kartı görünür, seçenek listelenmez, kayıtlı tercih değişmez.
- 20:87–88: birleşik paragraf yalnız sayfa 317'de, bir kez; sayfa 318'de "20:87 ile birlikte" bağlantısı.
- `page_map` eksikse açıklama, "Âyet âyet oku" düğmesi ve geliştirici günlüğü.
- "…" menüsünde "Kaynak": Tanzil atfı, bağlantısı, bildirimin tam metni ve Amiri Quran'ın OFL metni.
- Tek `SheetHost`; bütün hareketler `useReduceMotion()` ile.

### A24.6 · Fihrist ve tefsir iskeleti
- `oku/fihrist`: sure, cüz, sayfa ve "2:255" girişi (`packages/anchors` ile doğrulanır). Geçersiz giriş "Bu adres bulunamadı" der.
- `oku/tefsir/[sure]/[ayet]`: başlık, aralık, âyet çipleri, "indirilmedi" ve "hazırlanıyor" durumları. "Takip et" gerçek içerikle A37'de yeniden doğrulanır; A13'ün sentetik paketi yalnız bileşen testidir.

### A24.7 · İnceleme ve kapanış
- `inceleyici`, `metin-denetcisi` (kaynak gösterimi dahil), `arayuz-denetcisi`; `belge-bekcisi` ile belge eşitlemesi; İ-34 kontrol listesi.
- İki PR: önce kararlar, A24.1 ve A24.2; sonra okuyucu. Birleştirme kullanıcıdadır.

## Kabul ölçütleri
**Çizim kapısı (İ-33)**
- [ ] Glif çizimi API 35+ gerçek cihazda ekran görüntüsüyle doğrulandı: Amiri Quran, bütün hizalamalar, %100 ve %200, U+0671, U+0622, lam-elif. KFGQPC açılırsa aynı matristen geçer.
- [ ] `Text`, üst kapsayıcılar, `FlatList` hücresi ve dikey kaydırıcı ayrı ayrı denendi; `removeClippedSubviews` değeri seçildi ve kodda yazılı.
- [ ] Kaydırma tablosunun her satırı ölçüldü; yerel davranış ya da eksen kilidi seçildi.
- [ ] Yol 2 seçilirse: bayrak çalışan uygulamada `true`, kaynak derleme bloğu prebuild denetiminde var, gerileme listesi geçti.

**Metin ve içerik (otomatik)**
- [ ] 6.236 âyette eksiksiz bölme; kod noktası ↔ UTF-16 testleri; vekil çift ortası reddi.
- [ ] Besmele sınırı (112 sure, Fâtiha, Tevbe) ve yeniden birleşme; secde küme eşitliği ve tek gösterim.
- [ ] `page_map` denetimlerinin tümü; birleşme sayıları 19 ve 0; 20:87–88 tek gösterim ve bağlantı.
- [ ] Meal görünürlüğü üç derleme türünde; `public` pakete sızan onaysız satır yayını durduruyor; süzülmüş `public` `core` yayımlanıyor.
- [ ] Okuyucu sorgularında `search_text` ve arama tabloları yok (sorgu testleriyle).

**Yönlendirme (otomatik)**
- [ ] Hiçbir çapa hem `unit` hem `unit_redirect` tablosunda değil.
- [ ] Eksik alan üçlüsü, örtüşen aralık, yinelenen hedef, döngü reddediliyor; 8 geçiş kabul, 9 geçiş ret.
- [ ] Dallanan ve yeniden birleşen yönlendirme: sıra korunuyor, hedef bir kez, çözülemeyen dal görünür.
- [ ] Yazma betiği: ikinci çalıştırma 0 satır; tutmayan beklenti geri alınıyor; ters yönde geri dönüş çalışıyor.
- [ ] Şema matrisinin beş satırı; kurulu ama görünür olmayan paket ayrı raporlanıyor.

**Sayfalayıcı, konum ve paketleme (otomatik)**
- [ ] 604 → 1 eşlemesi, düğme yönleri, genişlik ve yön değişimi; ayrılan sayfanın dikey konumu sıfırlanıyor.
- [ ] Konum gidiş dönüşü farklı yazı boyutunda aynı karaktere iner; iki panelde sürücünün konumu yazılıyor, geri hareket yok.
- [ ] Eski kayıt yenisini ezmez; `user.db` hatasında MMKV değişmez; ayar göçü sürüm 0 ve 1'den geçer.
- [ ] KFGQPC üç `expo export` çıktısında, EAS arşivinde ve git dizininde yok; CI'da değişken tanımlıysa Metro duruyor. Amiri Quran `public` yapılandırmasında ve prebuild denetiminde var.

**Cihaz (İ-34; A25'in önkoşulu)**
- [ ] Hızlı kaydırmada sayfa ve içerik eşleşiyor, yeni sayfa bir an bile eski dikey konumda görünmüyor; %200'de metnin sonuna ulaşılıyor.
- [ ] Harekeler, satır sonu, küçük ekran, tablette iki panel. TalkBack; VoiceOver, iOS derlemesi olunca.
- [ ] Ölçüm formu: cihaz, sürüm, 50 sayfa süresi, takılma, bellek, ilk çizim, boş sayfa.

## Doğrulama
```bash
pnpm --filter @mutalaa/anchors test
pnpm --filter @mutalaa/reader-core test
pnpm --filter @mutalaa/content-schema test
pnpm --filter @mutalaa/mobile test
pnpm --filter @mutalaa/mobile run verify
pnpm lint && pnpm typecheck
dotnet test --solution server/Mutalaa.slnx
dotnet format server/Mutalaa.slnx --verify-no-changes
uv --directory pipeline run mutalaa sources check
uv run --no-project --with fonttools==4.69.1 python -I scripts/fonts/kod_noktasi_kapsami.py data/gelen/amiri-quran-font/2026-11-10/AmiriQuran-Regular.ttf
```

## Dikkat
- İçerik etiği: Kur'an metni, besmele, sure adı ve meal elle yazılmaz; yalnız `core`'dan okunur. Testlerde sentetik metin "Deneme" diye başlar.
- Ofsetler kod noktasıdır; dönüşüm yalnız `packages/anchors` ile. `String.slice` çapa ofsetiyle doğrudan kullanılmaz.
- Arayüz soldan sağadır; `I18nManager` çevrilmez.
- GitHub deposu herkese açıktır: commit edilen yazı tipi dağıtılmış olur.
- Şema 2 bütün paketlerin özetini değiştirir; sonraki `dev` yayınında hepsi yeni sürüm alır. En çok 1'i okuyan A23 uygulaması yeni paketleri reddeder.
- Yazı tipi dosyaları ve zip veridir; içlerindeki hiçbir şey çalıştırılmaz.
- Uygulamayı cihazda çalıştırmak ve ekran görüntüsü almak kullanıcıdadır (CLAUDE.md, çalışma düzeni 3).

## İnsan adımları
- **İ-33 · Çizim kapısı.** Android 15 ya da üstü gerçek cihaz gerekir; İ-32'de kullanılan telefon API 33'tür ve bu adıma yetmez. A24.3'ü ve A24.4'ün ekran kısmını bekletir; öteki adımlar sürer.
- **İ-34 · Cihaz kabulü.** A24'ü bekletmez, A25'in önkoşuludur.
- Ayrıntı: [İnsan adımları](../06-insan-adimlari.md).

## Çıktılar
- `packages/reader-core/src/`: `segment`, `queries`, `page-map`, `meal`, `position`, `resolve`; `packages/anchors/src/offsets.ts`
- `packages/content-schema/sql/13-yonlendirme.sql`; `scripts/sql/unit-redirect.sql`; Yayınlayıcı kapı ve denetim değişiklikleri
- `apps/mobile/src/features/reader/`: `mushaf-c/`, `pager/`, `components/`, `sheets/`, `hooks/`; `features/dev-tools` altında sınama ekranı
- `scripts/fonts/kod_noktasi_kapsami.py`; güncellenen `pipeline/sources/kfgqpc-hafs-font.toml`

## Elle başlatma istemi
```text
docs/10-claude-code/asamalar/A24-okuyucu-mushaf-c.md dosyasındaki aşamayı yürüt. Önce önkoşulları ve planı göster, onayımı bekle.
```

## İlgili dosyalar
- [Aşama haritası](../04-asama-haritasi.md) · [İlerleme](../05-ilerleme.md) · Önceki: [A23](./A23-cihaz-veri-katmani.md) · Sonraki: [A25](./A25-secim-kelime-karti-baglantilar.md)
- [Kaynaklar](../../04-icerik/01-kaynaklar.md) · [A21](./A21-mobil-iskelet.md) · [Belge çelişkileri](../07-belge-celiskileri.md)
