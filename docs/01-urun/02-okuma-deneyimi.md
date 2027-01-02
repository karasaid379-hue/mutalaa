# Okuma Deneyimi

> **Sürüm:** 1.11 · **Tarih:** 1 Ocak 2027 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) · [K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) · [K-03](../00-ozet/02-karar-defteri.md#k-03--tefsir-önce-elmalılı-meali) · [K-04](../00-ozet/02-karar-defteri.md#k-04--hadis-kaynakları) · [K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek) · [K-16](../00-ozet/02-karar-defteri.md#k-16--senkron-çakışma-çözümü) · [K-25](../00-ozet/02-karar-defteri.md#k-25--i̇lkeler) · [K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-27](../00-ozet/02-karar-defteri.md#k-27--tek-bağlantı-tablosu) · [K-28](../00-ozet/02-karar-defteri.md#k-28--ses) · [K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme)

Bu dosya okurun gördüğünü ve yaptığını tanımlar. Uygulama ayrıntısı [Mobil mimari](../06-mobil/01-mobil-mimari.md), rota ve ekran listesi [Mobil ekranlar](./03-mobil-ekranlar.md), görsel kurallar [Tasarım sistemi](./04-tasarim-sistemi.md) dosyasındadır.

## 1. İlkeler

1. Lügat, seçim, vurgu ve ses metni değiştirmez; metnin üstünde ayrı katman olarak durur.
2. Her konum bir çapadır (K-26). Biçim, çizim yolu, tema ya da ekran yönü değişince aynı âyet ya da paragraf görünür kalır. Feyzü'l-Furkân okurlarının en belirgin şikâyeti yerin kaybolmasıdır ([App Store](https://apps.apple.com/app/id378448713)).
3. Uzun okuma tam sayfada yapılır. Kelime, lügat ve dipnot modal olmayan alt sayfada açılır. Alt sayfalar üst üste binmez ve "Kapat" düğmesi taşır ([NN/g](https://www.nngroup.com/articles/bottom-sheet/)).
4. Her jestin görünür bir düğme karşılığı vardır ([Apple HIG Erişilebilirlik](https://developer.apple.com/design/human-interface-guidelines/accessibility)).
5. Yazı boyutu, kopyalama ve okuma kontrolleri sürümden sürüme korunur ([İslam ve İhsan](https://www.islamveihsan.com/diyanet-kuran-portali.html)).

## 2. Okuma biçimleri

Biçimler Quran.com'un üç okuma tercihine karşılık gelir ([QuranReader.ts](https://github.com/quran/quran.com-frontend-next/blob/production/types/QuranReader.ts)). Biçim, mushaf çizim yolundan (A, B, C) ayrı bir eksendir.

| Biçim | Gösterdiği | Arapça | Meal | Uygun olduğu iş |
|---|---|---|---|---|
| **Mushaf** | Yalnız Arapça sayfa | A, B ya da C | Âyete dokununca eylem çubuğunda | Basılı mushaf gibi okuma, hatim |
| **Mushaf + Meal** | Sayfa ve o sayfanın meali | A, B ya da C | Dar ekranda sekme ya da altyazı, 900 dp ve üstünde karşı sayfa | Anlayarak okuma |
| **Âyet âyet** | Dikey âyet listesi | Her zaman Unicode (Mod C yazı tipi) | Her âyetin altında | Kelime çalışması, ekran okuyucu |

Çizim yollarının yetenekleri ve uygulaması [Mobil mimari §7](../06-mobil/01-mobil-mimari.md#7-mushaf-çizimi) dosyasındadır. A'da kelime seçimi ve kelime kartı vardır, B'de yalnız âyet seçimi vardır, C her zaman kullanılabilir ve büyütünce yeniden akar. A satırları basılı Medine mushafıyla aynı yerde böler; harf biçimleri ve kelime aralıkları baskıyla birebir değildir ([K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)). Kopyalama ve arama üç yolda da Tanzil metnini kullanır.

**Varsayılanlar** ([Mobil mimari](../06-mobil/01-mobil-mimari.md#15-açık-sorular-ve-doğrulanacaklar) MM-13 sorusunu kapatır):
- Çizim yolu C'dir: indirme gerektirmez. Mod A da indirme gerektirmez; "Mushaf çizimi" ayarından seçilir.
- Okuma biçimi Mushaf + Meal'dir; ürünün temel vaadi budur. Mobil mimarideki `readingLayout` varsayılanı `mushaf_meal` olur.
- Telefonda meal gösterimi "Sayfa | Meal" sekmesidir.

**Biçim değiştirme.** Üst çubuktaki "Aa" düğmesi Okuma ayarları alt sayfasını açar: biçim, mushaf çizimi, meal, "Panelleri bağla" (yalnız iki panel yan yanayken), tema, Arapça ve Türkçe boyut. "Mushaf çizimi" iki seçeneklidir: Akan metin (varsayılan) ve Medine düzeni (A26). "Âyet âyet" biçiminde ve Medine düzeni çizilemediğinde görünmez. Medine düzeni seçiliyken Arapça boyutun yerinde kısa açıklama durur: satırlar sabittir, sayfa "Büyüt" ile yakınlaşır. Mod B seçeneği A40'ta eklenir. Değişiklik arkada anında görünür; ekrandaki ilk âyetin çapası korunur. Mod A kullanılamadığında ve Mod B derlemede görünmediğinde davranış [Mobil mimari §7.4](../06-mobil/01-mobil-mimari.md#74-mod-seçimi-ve-eksik-paket) dosyasındadır; okuma hiçbir zaman beklemez.

## 3. Seçim

Seçim her zaman çapaya çevrilir ([Çapa şeması](../03-veri/01-capa-semasi.md)).

| Metin | Seçim birimi | Örnek çapa |
|---|---|---|
| Kur'an Arapçası (A, C, Âyet âyet) | Kelime aralığı | `q:2:255:3-7` |
| Kur'an Arapçası (B) | Âyet ya da âyet aralığı | `q:2:255` |
| Türkçe metin (meal, tefsir, hadis çevirisi, Risale) | Kelime sınırına genişletilmiş karakter aralığı | `meal:elmalili:2:255@12-40` |
| Hadis Arapçası | Aynı | `h:tecrid:15@30-58` |

Kur'an vurguları kelime aralığıyla saklanır; aynı vurgu A'da ve C'de aynı kelimelerde, B'de âyet kutusunun kenarında işaret olarak görünür (K-07). Birden çok âyete yayılan seçim âyet başına bir çapadır (OD-1; **Çözüldü (28 Aralık 2026):** [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 1). Sıralama, sınır ve sayfa çevirme kuralları aynı maddededir. Kayıtlarda böyle bir seçim birim başına satıra bölünür ve `group_id` ile bağlanır ([Kullanıcı verisi §2](../03-veri/04-kullanici-verisi-ve-senkron.md#2-şema-userdb)).

**Mod C: "Seç" kipi.** Mod C'de ve Âyet âyet biçiminin Arapça metninde işletim sisteminin metin seçimi yoktur ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 9); uzun basış bir şey açmaz. Aralık üst çubuktaki **"Seç"** düğmesiyle kurulur: başlangıç kelimesine, sonra bitiş kelimesine dokunulur ([Mobil mimari §7.3](../06-mobil/01-mobil-mimari.md#73-mod-c--akan-unicode)). Kopyalama eylem çubuğundaki "Kopyala" ile yapılır. Dokunma kuralları [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 2'dedir. Kip A25'te gelir.

**Türkçe metinler.** Meal metninde de aralık "Seç" kipiyle kurulur ve kelime sınırına genişletilir; kip iki platformda yazılır. İşletim sisteminin yerel seçimi (`TextInput`) kullanılmaz: cihaz denemesi [İ-35](../10-claude-code/06-insan-adimlari.md) (29 Aralık 2026) geçmedi ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 3). ~~React Native `Text` seçilen aralığın ofsetini bildirmez (Doğrulanacak).~~ **Çözüldü (28 Aralık 2026):** `Text` seçim aralığı bildirmez, `TextInput` bildirir ([A25 Tedarik](../10-claude-code/asamalar/A25-secim-kelime-karti-baglantilar.md#tedarik)). Tefsir ve Risale metni için hedef, uzun basışla sistem seçimidir; K-58 bunları kapsamaz; A31 (Risale) ve A37 (tefsir) sırasında kesinleşir (Doğrulanacak). Yerel seçim kanıtlanana kadar bu metinlerde de aralık "Seç" kipiyle kurulur. Kısa dokunuş Kur'an kelimesinde kelime kartını, Risale kelimesinde lügat kartını açar.

**Mod A: kelime aralığı.** Her kelime ayrı bir dokunma hedefidir; âyet sonu işaretine dokunmak o âyeti seçer.
1. İlk kelimeye uzun basılır (350 ms). Kelime vurgulanır. Tutamaç yoktur.
2. Parmak kaldırılmadan son kelimeye sürüklenir. Aralık okuma yönünde (sağdan sola, yukarıdan aşağı) uzar; geri gelince kısalır.
3. Parmak kalkınca eylem çubuğu açılır. İkinci parmak seçimi bırakır ve yakınlaştırmayı başlatır.

Jest gerektirmeyen yol üst çubuktaki **"Seç"** düğmesidir: "Başlangıç kelimesine dokun" → "Bitiş kelimesine dokun". Her adımda "Vazgeç" görünür. Glif isabet alanı satır yüksekliğine ve en az 48 genişliğe büyütülür.

**Mod B: yalnız âyet.** Âyet kutusuna dokunmak âyeti seçer, kutuları tonlar ve eylem çubuğunu açar. "Seç" âyet aralığı kurar. Kelime kartı yoktur; "Kelimeler" düğmesi âyeti Âyet âyet biçiminde açar.

**Eylem çubuğu** okuyucunun altında, sayfa düğmelerinin üstünde durur; alt sayfa sayılmaz. Büyük yazıda kaydırılır, ekranın en çok %40'ını kaplar ve meal önizlemesi gizlenir. A25'teki eylemler: Bağlantılar · Kopyala (Unicode metin ve adres; glif kodu asla kopyalanmaz) · Paylaş (metin ve içinde `mutalaa://q/2/255` gibi bir bağlantı) · Tefsir · Kelime kartı (yalnız tek kelime seçiliyken) · Vazgeç. Sonra eklenenler: Vurgula (beş adlı renk, [Tasarım sistemi](./04-tasarim-sistemi.md#23-vurgu-renkleri)), Not ve Yer imi (âyet, satır ya da paragraf) A30'da; Dinle A27'de; Kaynak kopyala (İSNAD; biçim kuralı Doğrulanacak) sonraki sürümde (OD-8); Kelimeler yalnız B'de. A25 yer imi için yer ayırır, düğme A30'a kadar görünmez. Kopyalanan ve paylaşılan metin ile bağlantı biçimi [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 4'tedir. Âyet sonu işaretine dokunmak âyeti seçip aynı çubuğu açar; âyetin bütün araçlarına tek dokunuşla ulaşılır.

**"…" menüsü** okuyucunun üst çubuğundadır ve sayfanın eylemlerini taşır: "Bu sayfaya yer imi" ve "Kaynak" (Tanzil atfı, bağlantısı ve bildirimi; Kur'an yazı tiplerinin lisans metinleri). Yer imi böylece hem seçimden hem sayfadan konur ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 11). "Kaynak" A24'te geldi; yer imi düğmeleri A30'da gelir.

## 4. Ekran düzenleri

| Genişlik | Mushaf | Mushaf + Meal | Âyet âyet |
|---|---|---|---|
| < 600 dp (telefon) | Tek bölme | "Sayfa \| Meal" sekmesi | Tek sütun |
| 600–899 dp (tablet dikey) | Ortalı sütun | Ortalı sütunda sekme | Ortalı sütun |
| ≥ 900 dp (tablet yatay) | Ortalı tek sayfa | Açık kitap: sağda sayfa, solda meal | Ortalı sütun |

Ortalı sütunun en geniş hâli Türkçe metinde 32 em'dir (satır başına yaklaşık 60–75 karakter), Arapça mushaf sayfasında 20 em'dir; Âyet âyet sütunu ikisinden geniş olanı alır. Ekran döndüğünde, yazı boyutu ya da biçim değiştiğinde ve panel kapandığında okunan karakter geri yüklenir ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 6).

**Büyük yazı.** Sistem yazı ölçeği 1,5 ve üstündeyken iki panel tek sütuna iner; geniş ekranda da "Sayfa | Meal" sekmesi görünür. Üst çubuk iki satıra bölünür: başlık ayrı satırdadır. Sayfa düğmeleri de iki satıra bölünür: sayfa numarası ayrı satıra geçer ve ok simgeleri kalkar. Böylece hiçbir sözcük ortasından bölünmez.

**Yakınlaştırma (Mod A).** Medine düzeninde sayfa numarasının iki yanında büyüteç simgeli "Küçült" ve "Büyüt" düğmeleri durur (1–3 kat, yarım adım); iki parmak aynı işi yapar. Ok simgeleri bu düzende kalkar; dar ekranda düğmeler iki satıra geçer. Büyükken sürükleme sayfayı taşır, çevirmez. Yeni sayfa normal boyutta açılır. Ekran okuyucu açıkken bu iki düğme görünmez.

```
+--------------------------------------+
| Bakara · Cüz 3 · s. 42 Fihrist Aa Seç …|  Odak modunda gizlenir; Seç A25'te
| [ Sayfa | Meal ]                     |  yalnız Mushaf + Meal
|          (mushaf sayfası)            |
| < Sonraki sayfa    42   Önceki >     |  sağdan sola düzende "Sonraki" solda
| [ <- Okuduğun yere dön (Bakara 255) ]|  tek çip yuvası (bölüm 9, kural 9)
| > Bakara · 255 · Okuyucu adı         |  mini oynatıcı
| Oku | Kütüphane | Ara | Defterim | Ayarlar |
+--------------------------------------+
```

**Telefonda meal** Tanzil'in üç gösterimine karşılık gelen üç yolla görünür ([Tanzil](https://tanzil.net:443/docs/quran_navigator)): "Sayfa | Meal" sekmesi (vavtv'nin Kur'an ve Meal sekmeleri, [vavtv](https://www.vavtv.com.tr/kurani-kerim)); sayfanın altında etkin âyetin meali altyazı şeridi (dinlerken kullanışlı); Mushaf biçiminde âyete dokununca eylem çubuğunun üstünde mealin ilk satırları. A24'te üçünden yalnız sekme vardır.

**Tablet yatay.** Sol sayfanın başında "Meal | Tefsir" sekmesi vardır; ikisi de etkin âyeti izler (tefsir içeriği A37). Mushaf biçimi v1'de tek sayfadır; iki sayfanın [s2][s1] düzeni v1.x'tedir ([QuranInfo.kt](https://github.com/quran/quran_android/blob/main/common/data/src/main/java/com/quran/data/core/QuranInfo.kt)).

**Odak modu.** İçeriği aşağı kaydırınca ya da sayfada kelime olmayan bir yere dokununca üst çubuk, "Sayfa | Meal" sekmesi ve alt sekme çubuğu gizlenir; tek dokunuş geri getirir. Gizliyken kelimeye, meal kaydına ya da bağlantıya yapılan ilk dokunuş yalnız çubukları getirir. Sayfa düğmeleri hep görünür. Ekran açık kalır.

**Sayfa çevirme yönü.** Mushafta varsayılan sağdan soladır: sonraki sayfa soldan gelir. Diyanet ise sağ ok tuşunu "sonraki sayfa"ya bağlar ([Diyanet](https://kuran.diyanet.gov.tr/mushaf)); bu yüzden Ayarlar › Mushaf'ta yön ayarı bulunur. Risale ve meal kitaplarında yön soldan sağadır. Etiketli "Önceki sayfa" ve "Sonraki sayfa" düğmeleri her zaman görünür ([Apple HIG RTL](https://developer.apple.com/design/human-interface-guidelines/right-to-left)). Uygulama: [Mobil mimari §8](../06-mobil/01-mobil-mimari.md#8-sağdan-sola-sayfalayıcı).

**Sayfa içinde kaydırma** ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 3 ve 5). Mod C basılı satır düzenini kopyalamaz; satırlar ekran genişliğine göre kırılır ve sığmayan sayfa kendi içinde dikey kayar. Bir hareket tek eksene aittir: ya sayfa çevirir ya içeriği kaydırır. Sayfa değişince, ileri ya da geri, yeni sayfa baştan açılır.

**Sayfa bilgisi eksikse** (`page_map`; [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 4). Mushaf biçimi kapanır; kısa bir açıklama ve "Âyet âyet oku" düğmesi görünür, okuma konumu korunur. Biçim kendiliğinden değişmez. Âyet âyet biçiminde sayfanın yerini sure içinde 20 âyetlik bölümler alır; bölüm sure sınırını aşmaz. Düğmeler "Önceki âyetler" ve "Sonraki âyetler" olur.

## 5. Meal hizalama

- **Birim âyettir.** Meal bölmesi açık sayfadaki âyetleri sırasıyla, "2:255" etiketiyle listeler (`meal:elmalili:2:255`).
- **İki yönlü eşleme.** Sayfadaki âyete dokunmak meal paragrafını işaretler ve görünür kılar. Meal paragrafına dokunmak âyeti sayfada tonlar: A'da kelime zemini, B'de âyet kutuları, C'de metin zemini.
- **Panelleri bağla** (varsayılan açık): 900 dp ve üstünde iki bölme âyet çapasına göre bağlıdır ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 7). Dokunulan bölme sürücüdür; öteki, etkin âyet değişince aynı âyete hizalanır. Kapalıyken bölmeler bağımsız kayar; etkin âyet işareti iki tarafta kalır. İki durumda da tek okuma konumu kaydı vardır: bağlıyken sürücünün, kapalıyken son dokunulan bölmenin konumu.
- **Birleşik meal.** Birden çok âyet tek paragrafta çevrilmişse paragraf bir kez, onu taşıyan âyette gösterilir. Öteki âyette "20:87 ile birlikte" biçimli bir bağlantı vardır; paragraf başka sayfadaysa bağlantı oraya götürür ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 8). Orijinal mealde (`meal:elmalili`) 19 birleşik birim vardır, sadeleştirilmişte (`meal:elmalili-sade`) yoktur.
- **Meal seçimi** (`mealId`; varsayılan orijinal meal). Pakette olmayan meal seçenek olarak listelenmez, kayıtlı seçim silinmez. Seçili meal içerikte yoksa öteki meal gösterilir; tercih değişmez. Hiç meal yoksa boş durum kartı görünür. Onaysız meal `dev` ve `internal` derlemede "doğrulanmamış" rozeti taşır, `public` derlemede yoktur.
- **Sayfa sınırı.** ~~Medine düzeninde bölünen âyet olup olmadığı Doğrulanacak.~~ **Çözüldü (25 Aralık 2026):** bölünen âyet yoktur; 604 sayfanın hepsi âyet başında başlar, âyet sonunda biter ([K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24); [Çapa şeması §10](../03-veri/01-capa-semasi.md#10-sayfa-eşlemeleri)).
- **Âyet âyet öğesi:** âyet numarası, Arapça, meal ve yer imi, not, vurgu, secde işaretleri.

## 6. Tefsir görünümü

Elmalılı tefsiri `tf:elmalili:{sure}-{ilk}-{son}:p{n}` paragraflarından oluşur; her bölüm bir âyet aralığını kapsar. Âyete bağlı olmayan bölümler `tf:elmalili:mukaddime:p4` biçimindedir. İçerik v1.x'te gelir (K-03); görünüm v1'de yazılır.

- **Telefon:** Eylem çubuğundaki "Tefsir" tam ekran bir sayfa açar. Başlıkta "Elmalılı · Bakara 255–257" ve kapsanan âyetlerin çipleri durur; etkin âyetin çipi işaretlidir.
- **Tablet:** Sol sayfadaki "Tefsir" sekmesi.
- **Takip et** (varsayılan açık): Etkin âyet sesle ya da meal dokunuşuyla değişince görünüm onu kapsayan bölüme geçer. Elle kaydırınca takip kapanır ve çip yuvasında "Etkin âyete git (Bakara 256)" çıkar (bölüm 9, kural 9).
- **Paket yok:** "Elmalılı tefsiri indirilmedi · İndir (boyut)". Derlemede yoksa: "Tefsir hazırlanıyor".
- Tefsirdeki Arapça âyet alıntıları iktibas kartını açar (bölüm 12).

Rapor telefonda tefsirin uzun basışla açılmasını önerir. A'da uzun basış seçime ayrıldığı, C'de bir şey açmadığı için tefsir eylem çubuğundan açılır.

## 7. Kelime kartı

Kısa dokunuş A'da, C'de ve Âyet âyet biçiminde kelime kartını açar. Kart modal olmayan bir alt sayfadır ve tek `SheetHost` içinde açılır ([Mobil mimari §4](../06-mobil/01-mobil-mimari.md#4-rotalar-expo-router)). Kart alt sayfanın %40 konumundadır. Okuyucu, kelime kartın üstünde görünür kalacak biçimde kayar. Açılış bütçesi 100 ms'dir (öneri).

**İsteğe bağlı paket kuralı** ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 5). Kart hiçbir isteğe bağlı pakete bağımlı değildir. `kelime-kok` yoksa kelime, konum ve eylemler çalışır; kök, lemma ve anlam gizlenir; panel `core` bağlantılarını ve "Kelime bilgisi paketi yüklü değil · İndir" satırını gösterir. Kartın Arapça metni `unit.text` dilimidir.

| Satır | İçerik | Kaynak | Veri yoksa |
|---|---|---|---|
| 1 | Arapça kelime (büyük, Unicode), "Bakara 255 · 3. kelime" | Tanzil (`unit.text` dilimi) | Uygulanmaz |
| 2 | Türkçe kelime anlamı | Onaylı lemma anlamı ([K-19](../00-ozet/02-karar-defteri.md#k-19--kuran-kelime-anlamları)); `kelime-kok` paketi | Paket var, lemmanın anlam satırı yoksa "Anlam henüz onaylanmadı"; `dev` ve `internal` derlemelerinde taslak "doğrulanmamış" rozetiyle (K-25, K-42); `public`'te uygulama onaysız anlamı ayrıca reddeder. Paket yoksa satır gösterilmez |
| 3 | Kök harfleri (ح ي ي), "Bu kök Kur'an'da N yerde geçer" | `kelime-kok` paketi (QAC) | Paket kurulu değilse satır gösterilmez; kart Arapça kelimeyi, konumunu ve eylemleri gösterir ([Kapsam ve fazlar §3](./01-kapsam-ve-fazlar.md#3-i̇çerik-seti)). |
| 4 | Lemma ve kısa morfoloji satırı | `kelime-kok` paketi (QAC) | Satır gösterilmez |
| 5 | ▶ Kelimenin sesi | Ses paketi ve kelime zamanlaması | Satır gizlenir |

**Eylemler:** Kökü incele (`kelime-kok` varsa) · Bu kelime nerede geçiyor? · Âyetin tefsiri (tefsir ekranını açar) · Kopyala · Not/Vurgu ekle (A30). "Yer imi" A30'a kadar gösterilmez.

Kart yukarı çekilince ya da "Bu kelime nerede geçiyor?" seçilince aynı alt sayfa Bağlantılar paneline dönüşür; ikinci sayfa açılmaz. "Kökü incele" paneli Kur'an grubu ve kök süzgeciyle açar. Başka kelimeye dokunmak içeriği değiştirir. "Kapat" ve Android geri tuşu kartı kapatır. Paneli küçültünce aynı kelimenin kartına dönülür ve panelin iç yığını korunur; alt sayfa kapanınca silinir ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 5).

## 8. Bağlantılar paneli

**Giriş ve çözümleyici.** Panel eylem çubuğundan, kelime kartından, lügat ve iktibas kartından açılır. Bağlantılar cihaza önceden hesaplanmış gelir; model çalıştırılmaz. Seçim nereden yapılırsa yapılsın aynı çözümleyici çalışır: Arapça kelime kök ve lemmaya, Kur'an ifadesi iktibas tablosuna, Türkçe kelime Türkçe → kök sözlüğüne, Türkçe ifade FTS5 ifade sorgusuna, Risale'deki Arapça ibare iktibas tespitiyle âyete gider ([Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md)). Kelime, kelime aralığı, kök ve lemma sorgularında kök ve lemma sonuçları yalnız `word_morph`'tan, öteki türler `xref_idx`'ten gelir; âyetin tamamında bütün türler `xref_idx`'tendir ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 6).

**Yerleşim.** Telefonda alt sayfanın büyük konumu (ekranın yaklaşık %90'ı), tablette sol sayfa. Başlıkta seçimin özeti ("sabr · kök ص ب ر · Bakara 2:153"), zincir varsa kırıntı izi ve "Kapat" durur.
- Gruplar sabit sırayla gelir: **Kur'an, Meal, Tefsir, Hadis, Risale-i Nur, Kitaplar.** Boş grup gizlenir; Kitaplar kitaplar gelene kadar görünmez. Kur'an grubunda kök sonuçları lemma çipleriyle süzülür; `kelime-kok` paketi yoksa kök sonuçları gelmez ve "Kelime bilgisi paketi yüklü değil · İndir" satırı görünür.
- Paket cihazda yoksa grup başlığında "Paketi indir (boyut)" durur; paket derlemede hiç yoksa grup gizlenir.
- Grup içinde sıra: sınıf (onaylı ve doğrulanmış sözlük, yüksek, orta, düşük), lemma kökten önce, puan, metin sırası ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 6). Grupta önce 3 satır görünür; "Tümünü göster (N)" 20'şer yükler. "Metin sırası" düğmesi mushaf ya da kitap sırasına geçirir. Puanları birleştiren "Önerilen" listesi (RRF) v1.x'tedir; gelince grupların başında durur ([Bağlantı modeli §7](../05-capraz-referans/01-baglanti-modeli.md#7-önerilen-listesi)).
- Boş sonuç: "Bu seçim için bağlantı bulunamadı · Tam ifadeyi ara" (Ara sekmesini açar). "Tam ifadeyi ara" A28'den önce gösterilmez; A28 ekler ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 5).

**Sonuç satırı** okunabilir adres ("Sözler › 10. Söz › 3. Hakikat ¶4"), eşleşen aralığı vurgulanmış kısa alıntı, gerekçe çipi ve güven etiketi taşır; Risale satırı seçili baskının sayfasını da verir. Dokunuş hedefe atlar (bölüm 9); uzun basış satırı yerinde genişletip önizler. Meal grubunda yalnız okuyucuda gösterilen mealin satırları vardır; Mushaf biçiminde (ekranda meal yokken) meal satırı ve okuyucusu henüz olmayan hedeflerin satırı atlamaz, metni yerinde açar ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 6). Onaysız birim "doğrulanmamış" rozeti taşır. Aynı hedef birim tek satırdır. Satırda en çok iki gerekçe görünür, kalanı "+N"dir. Açılış yeri ve birleştirme kuralı [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 6'dadır.

**Gerekçe çipleri:** `atif` "açık atıf" · `iktibas` "doğrudan iktibas %100" (kapsama oranı) · `ima` "îmâ (metin verilmeden)" · `kok` "aynı kök ص ب ر" · `lemma` "aynı kelime" · `konu` "konu: Haşir" · `benzer_ayet` "benzer âyet" · `anlamsal` "anlamca yakın · makine önerisi" (faz atanmadı) · âyet ↔ meal ve tefsir aralığı "bu âyetin tefsiri (255–257)" · FTS5 eşleşmesi "aynı ifade".

**Güven etiketleri** metin olarak yazılır. Koşulların ve eşiklerin tek kaynağı [Bağlantı modeli §6](../05-capraz-referans/01-baglanti-modeli.md#6-puanlama) tablosudur; aşağıdaki tablo oradaki sınıfları ekranda yazılan etiketlere bağlar.

| Etiket | Anlamı | Koşul (Bağlantı modeli §6 sınıfı) | Görünüm |
|---|---|---|---|
| **kesin** | İnsan onaylı ya da çapadan türetilen | Onaylı: `status = 'onayli'`; ayrıca âyet ↔ meal ve tefsir aralığı | Dolu rozet |
| **yüksek** | Güçlü kanıtlı otomatik | Yüksek güven: otomatik, `confidence ≥ 0,90` | Çerçeveli rozet |
| **orta** | Makul kanıtlı otomatik | Orta güven: otomatik, `0,70 ≤ confidence < 0,90` | İnce çerçeve, "otomatik" |
| **düşük** | Zayıf kanıt: kısa ifade, kalıp söz | Düşük güven: otomatik, `0,50 ≤ confidence < 0,70` | Kesik çizgi; "Daha fazla (otomatik) · N" altında katlı |

`word_morph`'tan gelen kök ve lemma sonuçları bu tablonun dışındadır: "doğrulanmış sözlük" etiketi taşır. Bağ onaylı sözlükten gelir; dilbilimsel kesinlik iddiası yoktur. Onaylı `xref_idx` satırında "kesin" kalır ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 6).

`anlamsal` satırlar "Makine önerisi" rozetiyle her zaman katlıdır. İç derlemede onay isteyen türdeki `aday` satır "Aday" rozetiyle açık görünür. `red` ve `confidence < 0,50` satırlar gösterilmez. Eski plan 0,6 altını gizliyordu (`quran-app-docs/04-okuma/03-risale-i-nur-okuyucu.md`); bu tasarım 0,50–0,70 arasını katlar ve okura bırakır. Yapay zekâ kaynaklı bağlantı "doğrulanmamış" rozeti taşır (K-25). Bağlantı oyu (beğen, beğenme) ve hata bildirimi sunucu gerektirdiği için v1.x'tedir.

## 9. Atla ve dön

İncelenen araçların hiçbirinde açık bir geri dönüş yığını yok ([araştırma raporu](../09-kaynakca.md)). Yığın uygulama düzeyindedir ve `useReader` deposunda durur ([Mobil mimari §5](../06-mobil/01-mobil-mimari.md#5-durum-yönetimi)). Kayıt `{ rota, yer, sayfa, seçim, panel, gerekçe }` alanlarını taşır; `yer` A24'ün `{ çapa, oran, görünüm }` tipidir ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 8). Gerekçe atlamanın nedenidir ("Kök: ح ي ي", "Açık atıf").

```mermaid
flowchart LR
  O["Başlangıç: Bakara 255"] -- "Kök: ح ي ي" --> A["Âl-i İmrân 2"]
  A -- "Açık atıf" --> R["Sözler › 10. Söz ¶4"]
  R -. "Okuduğun yere dön" .-> O
```

1. Her atlamadan önce bulunulan konum yığına yazılır. Atlama: derin bağlantı, panel sonucu, başka sayfadaki birleşik meal. Fihrist, sayfa çevirme ve kaydırma atlama değildir. Başarısız ya da aynı yere giden istek zinciri değiştirmez ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 8 ve 9).
2. **Kırıntı izi** panelin başında ve zincir açıkken okuyucunun üst çubuğu altında görünür: "Bakara 255 › Kök: ح ي ي › Âl-i İmrân 2". Konuma dokunmak oraya döner ve üstündeki kayıtları siler; gerekçeye dokunmak o konumdaki paneli aynı durumla açar.
3. **"↩ Okuduğun yere dön (Bakara 255)" çipi** zincir açık olduğu sürece her okuyucu ekranında durur. Dokunuş doğrudan başlangıca döner ve zinciri siler. Dönüş yalnız konumu getirir: seçim temizlenir, alt sayfa kapanır. Fihrist ya da bağlantıyla başlangıç yerini seçmek zinciri kapatır; kaydırarak başlangıca varmak kapatmaz.
4. Çipin yanındaki **"Burada kal"** önce bulunulan yeri yeni okuma konumu olarak yazar. Yazılırsa zinciri siler; yazılamazsa çip kalır ve hata söylenir.
5. Zincir açıkken `reading_position` yazılmaz; yalnız "Burada kal" yazar ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 7). Bu kural mobil mimarideki "sayfa durduktan 1 saniye sonra yaz" kuralını sınırlar. "Burada kal" denmeden uygulama kapanırsa son kayıtlı konum açılır; bu bilinçlidir. Zincir kapanınca bulunulan yer hemen yazılır.
6. Android geri tuşu sırası alt sayfa, seçim, zincir, yönlendiricidir. Zincirde bir adım geri gider; başlangıca varınca zincir kapanır. iOS kenar kaydırması yönlendiricinin yığınını izler; geri dönüş yığını etkilenmez, çip görünür kalır.
7. Zincir bellektedir ve başlangıç dahil en çok 12 kayıttır; aşılınca en eski ara kayıt düşer.
8. Derin bağlantı da bir atlamadır. Kayıt varsa ve yer farklıysa eski konum başlangıç olur; sıcak açılışta bulunulan konum başlangıçtır; kayıt yoksa çip çıkmaz ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10; [Mobil ekranlar §7](./03-mobil-ekranlar.md#7-derin-bağlantılar)).
9. **Tek çip yuvası.** Okuyucu ekranının altında, mini oynatıcının hemen üstünde tek bir çip yuvası vardır. Öncelik sırası:
   1. Atlama zinciri açıkken "↩ Okuduğun yere dön" ve "Burada kal".
   2. Zincir yokken ve takip kapalıyken, çalan âyet ekranda değilse "Okunan âyete dön"; tefsir görünümünde "Etkin âyete git".

   İki çip hiçbir zaman üst üste ya da yan yana gösterilmez. Zincir açıkken çalan âyete Dinleme sayfasındaki "Okunan âyete git" düğmesiyle gidilir; bu geçiş bir atlama sayılır ve yığına yazılır. Zincir bitince yuva ses çipine geçer.

## 10. Sesli takip

Durum makinesi [Ses sistemi](../06-mobil/02-ses-sistemi.md) dosyasındadır.

**Mini oynatıcı** sekme çubuğunun üstünde durur: ▶/❚❚, "Bakara · 255", okuyucu adı, aralık ilerleme halkası. Dokunuş Dinleme sayfasını (modal olmayan alt sayfa) açar; çalma yoksa gizlenir.

| Denetim | Seçenekler |
|---|---|
| Okuyucu | Liste (kayıt: murattal ya da mücevved), 5 saniyelik ön dinleme, sık kullanılanlar, "Cihazda" rozeti |
| Kapsam | Bu âyet · âyet aralığı · sayfa · sure · cüz (Tanzil "Play Scope") |
| Tekrar | Her âyeti ×1, 2, 3, 5, 10 · aralığı ×1, 2, 3, 5, 10 |
| Âyet arası bekleme | Kapalı · 0,5× · 1× · 1,5× · 2× âyet süresi ([Ses sistemi §5.1](../06-mobil/02-ses-sistemi.md#51-bağlam); [Quran.com `delayMultiplier`](https://github.com/quran/quran.com-frontend-next/blob/production/src/xstate/actors/repeatMachine/repeatMachine.ts)) |
| Hız | 0,75–1,5, perde düzeltmeli ([expo-audio](https://docs.expo.dev/versions/latest/sdk/audio/)) |
| Kur'an + meal | Âyet, sure ya da sayfa sonunda meal ([Diyanet](https://kuran.diyanet.gov.tr/mushaf)); v1.x, sesli meal kaydı gerekir |
| Uyku zamanlayıcısı | 15 · 30 · 60 dk · aralık bitince |

- **Vurgu.** Çalan âyet zemin tonu ve kenar çizgisiyle, çalan kelime alt çizgiyle işaretlenir. Kelime vurgusu yalnız kelime zamanlaması olan okuyucularda yapılır (QUD v4.0.0; [K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme)). A'da kelimeler, B'de âyet kutuları, C'de metin parçaları, Âyet âyet'te âyet öğesi işaretlenir.
- **Takip et.** Çalan âyet sayfadan çıkınca sayfa çevrilir ya da liste kayar. Elle kaydırınca takip kapanır ve çip yuvasında "Okunan âyete dön" çıkar; atlama zinciri açıksa yuvayı geri dönüş çipi tutar (bölüm 9, kural 9). Hareketi Azalt açıkken doğrudan atlanır.
- **Oynatma birimi.** Çalma birimi okuyucunun kaydına ait sure dosyasıdır; çalan âyet ve kelime zamanlama verisinden belirlenir ([K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme)). Varsayılan motor `PlaylistEngine`dir (`expo-audio` oynatma listesi, her sure bir parça); yedek motor `SingleEngine`dir. Ayrıntı [Ses sistemi](../06-mobil/02-ses-sistemi.md).
- **Arka plan ve kilit ekranı.** Kilit ekranında sure ve okuyucu adı görünür; sonraki ve önceki düğmeleri sureler arasında geçer (expo-audio'da âyet düzeyinde kilit ekranı düğmesi yok; [K-41](../00-ozet/02-karar-defteri.md#k-41--ses-sistemi-hazır-kayıtlar-ayna-ve-çevrimiçi-öncelikli-dinleme)). Sure bitince sonraki sure çalar ("Sonraki sureye geç", varsayılan açık); Nâs'ın sonunda "Bütün Kur'an'ı tekrarla" kapalıysa çalma durur. Android'de kilit ekranı kontrolü etkin değilse ses yaklaşık 3 dakika sonra kesilir ([expo-audio](https://docs.expo.dev/versions/latest/sdk/audio/)). Telefon görüşmesi ve kulaklık çıkarılması çalmayı duraklatır.
- **Ses yoksa.** İlk kullanımda hiçbir şey indirmeden çevrimiçi dinlenir. Bağlantı yoksa yalnız indirilmiş sureler çalınabilir; indirilmemiş surede "Bu sure indirilmedi · İndir" görünür. Sure ya da okuyucunun bütün Kur'an'ı Dinleme sayfasından indirilir ([Ses sistemi](../06-mobil/02-ses-sistemi.md) §11).

## 11. Hadis okuyucu

Kütüphane › Hadis › Tecrîd-i Sarîh › kitap › bâb › hadis. Adresler: `h:tecrid:15`, `ht:naim:tecrid:15`, `h:buhari:52`.

- **Telefon dikey:** Arapça üstte (sağdan sola, Amiri ya da Noto Naskh Arabic), Türkçe altta (Literata). Üst çubukta "Arapça | Türkçe | İkisi".
- **Yatay ve tablet:** İki sütun; Arapça sağda, Türkçe solda, satırlar hadis başında hizalı. Düzen mushaf ve meal açık kitabıyla aynıdır.
- **Başlık:** "Tecrîd-i Sarîh · 15", "Buhârî · 52" çipi, "Tercüme: Babanzâde Ahmed Naim" ya da "Tercüme: Kâmil Miras" (hadisin ciltine göre).
- **Kütüb-i Sitte:** Arapça ve Türkçe yan yana (`HadithPair`; `h:{koleksiyon}:N` ↔ `ht:{ceviri}:{koleksiyon}:N`, K-53 madde 3). Tecrîd'de karşılığı olan hadiste ek olarak "Tecrîd'deki tercümesine git".
- Arapça metindeki âyet iktibasları çini mavisi alt çizgiyle işaretlidir ve iktibas kartını açar. v1'de yapay zekâ çevirisi yoktur. Hadis derecesi gösterimi Açık soru.

## 12. Risale-i Nur okuyucu

Kütüphane › Risale-i Nur › kitap › bölüm ağacı › paragraf. Adres `rn:sozler:soz-10:hakikat-3:p4`, cümle düzeyinde `:s2`. Metin kelimesi kelimesine gösterilir; kısaltma, sadeleştirme ve yapay zekâ özeti yoktur (K-25, K-30). Editör onayından geçen paragraflar `public` derlemeye girer; onaysızlar iç derlemelerde "doğrulanmamış" rozetiyle görünür ([K-42](../00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük)).

**Metin.** Paragraflar soldan sağa akar (Literata). Her Arapça dizi ayrı parça olarak sağdan sola yazılır, Amiri ya da Noto Naskh Arabic ile çizilir ([W3C](https://www.w3.org/International/articles/inline-bidi-markup/)) ve Türkçe boyuttan %10–20 büyük tutulur; bu, Apple'ın "sağdan sola metni yaklaşık 2 punto büyütme" notuna dayanan bir çıkarımdır ([Apple HIG RTL](https://developer.apple.com/design/human-interface-guidelines/right-to-left)). Haşiye işaretleri lâl rengindedir ve kısa bir alt sayfa açar. "(Bakara Sûresi, 255)" gibi açık atıflar dokunulabilir. Ayarlar › Okuma'da baskı seçilirse kenarda "s. 61" işaretleri görünür (`page_map`); "Sayfaya git" o baskının sayfa numarasını kabul eder. Baskı listesi [Risale hazırlığı](../04-icerik/05-risale-hazirligi.md) dosyasındadır.

**Lügat yoğunluğu.** Kindle Word Wise zor kelimelerin yanına kısa tanım koyar, yoğunluğu kaydırıcıyla ayarlatır ve dokunulan kelimede tam kart açar ([Amazon](https://press.aboutamazon.com/2014/11/new-features-for-kindle-e-readers-now-available)).

| Ayar | Kısa anlam gösterilen kelimeler |
|---|---|
| Kapalı | Hiçbiri; dokunuş kartı açar |
| Az | Yalnız en zor kelimeler |
| Orta | Zor ve orta zorluktaki kelimeler |
| Çok | Lügatte karşılığı olan bütün kelimeler |

- Zorluk, Külliyat'taki sıklıktan ve lügatte karşılık olup olmamasından hesaplanır. Sıklık Kelime-Frekans deposunun verisinden gelir; anlam sütunu kullanılmaz ([Kelime-Frekans](https://github.com/alitekdemir/Risale-i-Nur-Kelime-Frekans)). Kademe eşikleri öneridir, okur testiyle ayarlanır.
- Kısa anlam kelimeden hemen sonra küçük punto ve ikincil renkle yazılır. Kelimenin üstüne yerleştirme (ruby) Doğrulanacak. Kısa anlam metne eklenmez, kopyalanmaz, çapa ofsetini değiştirmez.
- **Lügat kartı:** baş kelime, anlam, köken (Arapça, Farsça, Türkçe), varsa Arapça kök ve "Kur'an'da bu kök", Külliyat'tan bir örnek. Anlamlar Redhouse 1890 ([HathiTrust](https://catalog.hathitrust.org/Record/001771732)) gibi sözlüklerden ve özgün tanımlardan gelir, editör onayından geçer ([Kaynaklar](../04-icerik/01-kaynaklar.md) §3.6).

**İbare kartı.** Arapça diziye dokunmak iktibas kartını açar; eski planın "Tam âyete git / Karşılaştır" penceresi korunur. Âyet iktibasında âyet adresi, Unicode metin, Elmalılı meali, "Âyete git" ve "Karşılaştır" görünür. Hadiste `h:` adresi ve varsa Türkçesi görünür. Eşleşme yoksa "Kaynak bulunamadı" ve Bağlantılar paneline geçiş.

## 13. Erişilebilirlik

Kurallar [Tasarım sistemi §9](./04-tasarim-sistemi.md#9-erişilebilirlik-kontrol-listesi), uygulama [Mobil mimari §13](../06-mobil/01-mobil-mimari.md#13-erişilebilirlik-uygulaması) dosyasındadır.

- **Unicode katmanı.** A'da çizim katmanı, B'de görsel ekran okuyucudan gizlenir. Her âyet tek erişilebilir öğedir: Türkçe etiket ("Bakara Sûresi, 255. âyet") ve Arapça Unicode metin. Android'de Mod A yalnız Türkçe adresi ve "Arapça metin bu sürümde seslendirilmiyor" bilgisini verir ([K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)). Mod A'da âyet öğesine basmak âyeti seçer, öğe yerinde kalır ve "… seçildi" duyurulur; kelime öğeleri yalnız "Seç" ile gelir. Öğe eylemleri: Dinle, Meali oku, Tefsir, Vurgula, Bağlantılar; Tefsir yalnız tefsir paketi kuruluyken görünür.
- **Erişilebilir metin modu** (Âyet âyet + Unicode) ekran okuyucu açıkken bir kez önerilir. Kıraat sesi Arapçayı duymanın birincil yoludur.
- **Yazı boyutu.** Arapça ve Türkçe ayrı ayarlanır ([Quran.com styles.ts](https://github.com/quran/quran.com-frontend-next/blob/production/src/redux/slices/QuranReader/styles.ts)); okuma metni en az %200 büyür. A'nın sayfası 1–3 kat yakınlaştırılır; yazı boyutu ayarı A'da kapalıdır ve Akan metne yönlendirir.
- **Hareket, hedef, renk.** Hareketi Azalt açıkken geçişler animasyonsuzdur. Dokunma hedefi iOS'ta 44×44 pt, Android'de 48×48 dp'dir; uygulamada 48 kullanılır ([K-54](../00-ozet/02-karar-defteri.md#k-54--mobil-iskelet-a21) madde 7). Her jestin düğmesi vardır. Yakınlaştırma hiçbir ekranda kapatılmaz ([eRisale](https://www.erisale.com/) kapatır). Renk tek başına anlam taşımaz.

## 14. Riyâsız ilerleme

İlerleme varsayılan olarak kişisel ve gizlidir; liderlik tablosu yoktur (K-25). Okuma hedefine talep vardır ([e-Diyanet yorumu](https://play.google.com/store/apps/details?id=tr.gov.diyanet.mobileapp.dib&hl=tr)), ama hedefler yumuşak ve isteğe bağlı kalır.

- **Hatim.** Aynı anda birden çok hatim (kişisel, Ramazan ya da okurun verdiği adla). Her hatimde 30 cüzlük ızgara ve 604 sayfalık çubuk. Sayfa ekranda 20 saniye kaldıktan sonra çevrilince okunmuş işaretlenir (öneri); okur otomatik işaretlemeyi kapatıp elle işaretleyebilir. Senkronda okunan sayfalar küme birleşimiyle birleşir ([K-16](../00-ozet/02-karar-defteri.md#k-16--senkron-çakışma-çözümü)). Tamamlama ekranında ince tezhip çerçevesi bulunur; ekran sayı paylaşmayı önermez.
- **Risale.** Kitap başına yüzde ve kaldığın yer.
- **Seri** varsayılan kapalıdır. Açılırsa "Bu hafta 4 gün okudun." gibi yumuşak dille gösterilir. "Serini kaybetmek üzeresin!" gibi uyarı, kayıp korkusuna dayanan bildirim ve karşılaştırma ("Arkadaşlarından öndesin") yoktur.
- **Gizli mod** açıkken okuma geçmişi, otomatik hatim işaretlemesi ve seri kaydı tutulmaz; mevcut kayıtlar gizlenir, silinmez.
- **Paylaşım** içerik kartıdır (âyet ya da vecize); okunan sayfa sayısı paylaşılmaz.

## 15. Açık sorular

| No | Soru | Sahibi |
|---|---|---|
| OD-1 | ~~İki âyete yayılan seçimin çapası~~ **Çözüldü (28 Aralık 2026):** âyet başına bir çapa | [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) |
| OD-2 | Türkçe metinde yerel seçimin ofsetini almak. Mod C **çözüldü** (25 Aralık 2026): "Seç" kipi, [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 9. Meal **çözüldü** (29 Aralık 2026): "Seç" kipi; yerel seçim [İ-35](../10-claude-code/06-insan-adimlari.md)'te geçmedi ([K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 3). Tefsir ve Risale açık | [Mobil mimari](../06-mobil/01-mobil-mimari.md) |
| OD-3 | ~~Medine düzeninde iki sayfaya bölünen âyet var mı~~ **Çözüldü (25 Aralık 2026):** yoktur | [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) |
| OD-4 | ~~Güven etiketlerinin kesin eşikleri~~ **Çözüldü (19 Ekim 2026):** koşullar ve eşikler Bağlantı modeli §6'dakilerdir; bölüm 8 onları ekrandaki etiketlere bağlar. | [Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md#6-puanlama) |
| OD-5 | Lügat kısa anlamının kelime üstünde (ruby) gösterimi | Prototip |
| OD-7 | Hadis derecesi verisi | [Hadis hazırlığı](../04-icerik/04-hadis-hazirligi.md) |
| OD-8 | "Kaynak kopyala" için İSNAD biçim kuralı | Sonraki sürüm |
| OD-9 | Hatim otomatik işaretleme süresi | Okur testi |

## İlgili dosyalar

- [Kapsam ve fazlar](./01-kapsam-ve-fazlar.md) · [Mobil ekranlar](./03-mobil-ekranlar.md) · [Tasarım sistemi](./04-tasarim-sistemi.md)
- [Mobil mimari](../06-mobil/01-mobil-mimari.md) · [Ses sistemi](../06-mobil/02-ses-sistemi.md) · [Depolama yöneticisi](../06-mobil/03-depolama-yoneticisi.md)
- [Çapa şeması](../03-veri/01-capa-semasi.md) · [Kullanıcı verisi ve senkron](../03-veri/04-kullanici-verisi-ve-senkron.md) · [Arama](../03-veri/05-arama-fts5.md)
- [Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md) · [İktibas tespiti](../05-capraz-referans/02-iktibas-tespiti.md) · [Kök ve lemma](../05-capraz-referans/03-kok-ve-lemma.md)
- [Hadis hazırlığı](../04-icerik/04-hadis-hazirligi.md) · [Risale hazırlığı](../04-icerik/05-risale-hazirligi.md) · [Kelime anlamları](../04-icerik/06-kelime-anlamlari.md)
- [Karar defteri](../00-ozet/02-karar-defteri.md) · [Sözlük](../00-ozet/03-sozluk.md) · [Kaynakça](../09-kaynakca.md)
