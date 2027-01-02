# Çapa Şeması

> **Sürüm:** 1.18 · **Tarih:** 30 Aralık 2026 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) · [K-57](../00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) · [K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) · [K-51](../00-ozet/02-karar-defteri.md#k-51--bağlantı-katmanı-ofsetli-tabloların-korunması-otomatik-türkçe--kök-onayı-değerlendirme-setleri-ve-yayın-kapısı) · [K-47](../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) · [K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması) · [K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları) · [K-07](../00-ozet/02-karar-defteri.md#k-07--mushaf-görünümü-üç-seçenek) · [K-27](../00-ozet/02-karar-defteri.md#k-27--tek-bağlantı-tablosu) · [K-16](../00-ozet/02-karar-defteri.md#k-16--senkron-çakışma-çözümü) · [K-38](../00-ozet/02-karar-defteri.md#k-38--kaynak-edinimi-dijital-öncelikli-kanıtla-yükseltme) · [K-43](../00-ozet/02-karar-defteri.md#k-43--kuran-yapı-verisi-kelime-numarası-işaret-tablosu-ve-aday-satırları) · [K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi)

Her metin birimi tek bir gramere göre kalıcı bir adres (çapa) alır. Vurgular, notlar, yer imleri, `xref` bağlantıları, sayfa eşlemeleri, derin bağlantılar ve arama sonuçları bu adresle çalışır. Eski plan aynı içerik için en az beş uyumsuz biçim kullanıyordu (`2:255`, `quran:2:255`, `sozler:32:612`, `risale:sozler:13:para:42`). Bu dosya hepsinin yerini alır (`quran-app-docs/03-veri-modeli/03-polymorphic-content-ref.md`, `quran-app-docs/03-veri-modeli/02-tam-sql-ddl.md`).

## 1. Birim türleri

| Birim | Biçim | Örnek | Çapanın gösterdiği metin |
|---|---|---|---|
| Kur'an âyeti | `q:{sure}:{ayet}` | `q:2:255` | Tanzil Uthmani âyet metni |
| Kur'an kelimesi | `q:{sure}:{ayet}:{kelime}` | `q:2:255:3` | Âyet metninde `quran_word.char_start`–`char_end` |
| Kur'an kelime aralığı | `q:{sure}:{ayet}:{ilk}-{son}` | `q:2:255:3-7` | İlk ve son kelime dahil |
| Kur'an âyet aralığı | `q:{sure}:{ilk}-{son}` | `q:2:255-257` | Ardışık âyetlere başvuru; kendi metni yoktur |
| Meal | `meal:{meal}:{sure}:{ayet}` | `meal:elmalili:2:255`, `meal:elmalili-sade:2:255` | Âyetin meal metni; `elmalili` orijinal, `elmalili-sade` sadeleştirilmiş güncel meal ([K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi) madde 1) |
| Tefsir paragrafı | `tf:{eser}:{sure}-{ilk}-{son}:p{n}` | `tf:elmalili:2-255-257:p3` | Paragraf metni; çapa kapsanan âyetleri de taşır |
| Âyete bağlı olmayan tefsir bölümü | `tf:{eser}:{bolum}:p{n}` | `tf:elmalili:mukaddime:p4` | Paragraf metni |
| Risale paragrafı | `rn:{kitap}(:{bolum})*:p{n}` | `rn:sozler:soz-10:hakikat-3:p4` | Paragraf metni |
| Risale cümlesi | `rn:…:p{n}:s{cumle}` | `rn:sozler:soz-10:hakikat-3:p4:s2` | Paragraf içindeki cümle aralığı |
| Hadis (Arapça) | `h:{koleksiyon}:{no}` | `h:buhari:52`, `h:tecrid:15` | Hadis metni; çapa hadisin kalıcı kimliğidir, baskı numarası değildir ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 2) |
| Hadis çevirisi | `ht:{ceviri}:{koleksiyon}:{no}` | `ht:naim:tecrid:15` | Çeviri metni; `{no}` eşlendiği Arapça hadisin numarasıdır (K-53 madde 3) |
| Kitap (sonra) | `k:{kitap}(:{bolum})*:p{n}` | `k:kisas-i-enbiya:hz-ibrahim:p2` | Paragraf metni |
| Konu düğümü | `konu:{slug}` | `konu:tevhid` | Metin taşımaz; `konu` bağlantılarının hedefi (v1.x) |
| Kesin aralık | `{çapa}@{başlangıç}-{bitiş}` | `rn:sozler:soz-10:hakikat-3:p4@120-184` | Kanonik metinde kod noktası aralığı; başlangıç dahil, bitiş hariç |

Kur'an tarafında hazır anahtarlar var. QUL kelimeleri `sure:âyet:kelime` biçiminde anahtarlar, örneğin `2:3:5` ([QUL lemma](https://qul.tarteel.ai/resources/morphology/75)). Aralık tutmanın gerekçesi Blue Letter Bible deneyimidir. Bağlantılar yalnız ilk kelimeye bağlıyken kullanıcı bağlantının hangi ifadeye ait olduğunu göremiyordu; 2024'te 66 binden fazla kayıt tüm ifadeyi kapsayacak biçimde düzeltildi ([BLB blog](https://blogs.blueletterbible.org/blb/2024/11/19/updated-tsk/)).

## 2. Biçimsel gramer (EBNF)

```ebnf
/* W3C EBNF gösterimi. Tırnak içindeki dizgiler aynen yazılır. */
capa_ref     ::= kuran | konu | metin_capa ( "@" ofset "-" ofset )? | risale_cumle
kuran        ::= "q:" sayi ":" ( sayi ( ":" sayi ( "-" sayi )? )? | sayi "-" sayi )
konu         ::= "konu:" slug
metin_capa   ::= meal | tefsir | risale | hadis | hadis_ceviri | kitap
meal         ::= "meal:" slug ":" sayi ":" sayi
tefsir       ::= "tf:" slug ":" ( sayi "-" sayi "-" sayi | bolum ) ":" para
risale       ::= "rn:" bolum ( ":" bolum )* ":" para
risale_cumle ::= risale ":" cumle
hadis        ::= "h:" slug ":" sayi
hadis_ceviri ::= "ht:" slug ":" slug ":" sayi
kitap        ::= "k:" bolum ( ":" bolum )* ":" para
para         ::= "p" sayi
cumle        ::= "s" sayi
sayi         ::= [1-9] [0-9]*
ofset        ::= "0" | sayi
slug         ::= [a-z] [a-z0-9]* ( "-" [a-z0-9]+ )*
bolum        ::= slug - ayrilmis
ayrilmis     ::= ( "p" | "s" ) [0-9]+
```

Gramere uyan bir dizgi şu anlam kurallarını da sağlamalıdır:

1. `sure` 1–114 arasındadır. `ayet` o surenin âyet sayısını aşmaz; toplam 6.236 âyet vardır ([PyPI ijaza](https://pypi.org/project/ijaza/)). Üç uygulama 114 elemanlı âyet sayısı dizisini gömülü taşır. Dizi hafızadan yazılmaz; Tanzil üst veri dosyasından üretilen `shared/data/ayet-sayilari.json` dosyasından gelir ([Kaynaklar](../04-icerik/01-kaynaklar.md) §3.1).
2. `kelime` âyetin kelime sayısını aşmaz. Bu denetim içerik verisiyle (`quran_word`) yapılır; ayrıştırıcı yapmaz.
3. Kelime aralığında ve âyet aralığında `ilk < son`. Tek kelime `q:2:255:3`, tek âyet `q:2:255` yazılır; `q:2:255:3-3` ve `q:2:255-255` kanonik sayılmaz. Âyet aralığı yapısı gereği tek sure içindedir ve `son` o surenin âyet sayısını aşmaz.
4. Tefsir âyet aralığında `ilk ≤ son` olur ve iki uç her zaman yazılır (`2-255-255`). Aralık sure sınırını geçmez; kaynak geçerse hat bölümü ikiye ayırır.
5. Kesin aralık yarı açıktır: başlangıç dahil, bitiş hariç, `[başlangıç, bitiş)` (K-26). `başlangıç < bitiş ≤ metin uzunluğu` koşulu birim metniyle denetlenir.
6. `@` Kur'an, konu ve cümle çapalarına eklenmez (gramer bunu yapısal olarak dışarıda bırakır). Âyet aralığı ve konu çapası birer başvurudur; kendi metinleri ve `content_hash` değerleri yoktur. Kur'an'da kesin aralık kelime aralığıyla yazılır. Mod A'da dokunma ve vurgu kelime düzeyindedir ve bir vurgu üç modda da aynı yeri göstermelidir (K-07). Cümle çapası paragraf üzerindeki bir aralığın adıdır; aynı aralığı ikinci bir yoldan yazmak kanonik biçimi bozar.
7. `p` ya da `s` ile başlayıp yalnız rakamla süren adlar (`p4`, `s12`) bölüm adı olamaz.
8. Slug en çok 64 karakter, bölüm derinliği en çok 8, çapanın tamamı en çok 256 karakterdir. Bölüm derinliği yolun uzunluğudur ve kitabı da sayar, çünkü EBNF'de kitap da bir `bolum`'dur: `rn:sozler:soz-10:hakikat-3:p4` çapasının derinliği 3'tür. Bir sayı alanı en çok 2.147.483.647 olur (K-35); sınır pratikte paragraf, cümle, hadis numarası ve ofsette işler, çünkü sure, âyet ve kelime en çok üç hanedir (bölüm 3). Bu sınır JavaScript'in tam sayı kesinliğini ve C# `int`'ini korur.
9. Çapa yalnız küçük harf ASCII içerir. "Bakara 255" ya da "2:255" gibi insan yazımları ayrı bir ayrıştırıcıyla çapaya çevrilir (bölüm 12).

EBNF yapıyı gösterir. Hane sayısı ve aralık bitişi için bölüm 3'teki desenler daha dardır ve bağlayıcıdır (K-35).

**Hata önceliği (K-35).** Bir dizgi birden çok kuralı bozuyorsa denetimler şu sırayla yapılır ve ilk bozulan denetimin kodu döner. Üç dil aynı sırayı izler.

1. `[a-z0-9:@-]` dışında bir karakter varsa `BICIM`.
2. Toplam uzunluk 256'yı aşarsa `UZUNLUK`. Uzunluk karakter kümesi denetiminden sonra ölçülür; dizgi bu noktada yalnız ASCII olduğu için üç dilde aynı sayılır.
3. Dizgi bölüm 3'teki desene uymuyorsa `BICIM`.
4. Bir slug 64 karakteri, derinlik 8'i ya da bir sayı alanı 2.147.483.647'yi aşarsa `UZUNLUK`.
5. Anlam denetimleri sırayla: `SURE_ARALIGI`, `AYET_ARALIGI`, `TERS_ARALIK`, `KANONIK_DEGIL`.

## 3. Doğrulama düzenli ifadeleri

```text
SAYI = [1-9][0-9]*
K3   = [1-9][0-9]{0,2}                 (sure, âyet, kelime; üst sınırlar anlam denetiminde)
SLUG = [a-z][a-z0-9]*(?:-[a-z0-9]+)*
SEG  = (?![ps][0-9]+(?::|@|$))[a-z][a-z0-9]*(?:-[a-z0-9]+)*
ARA  = (?:@(?<bas>0|[1-9][0-9]*)-(?<bit>[1-9][0-9]*))?

q    ^q:(?<sure>K3):(?:(?<ayet>K3)(?::(?<ilk>K3)(?:-(?<son>K3))?)?|(?<ayet_ilk>K3)-(?<ayet_son>K3))$
konu ^konu:(?<konu>SLUG)$
meal ^meal:(?<meal>SLUG):(?<sure>K3):(?<ayet>K3)ARA$
tf   ^tf:(?<eser>SLUG):(?:(?<sure>K3)-(?<ilk>K3)-(?<son>K3)|(?<bolum>SEG)):p(?<p>SAYI)ARA$
rn   ^rn:(?<yol>SEG(?::SEG)*):p(?<p>SAYI)(?::s(?<s>SAYI)|ARA)$
h    ^h:(?<koleksiyon>SLUG):(?<no>SAYI)ARA$
ht   ^ht:(?<ceviri>SLUG):(?<koleksiyon>SLUG):(?<no>SAYI)ARA$
k    ^k:(?<yol>SEG(?::SEG)*):p(?<p>SAYI)ARA$
```

- **Desen önce gelir (K-35).** Bu desenler bölüm 2'deki EBNF'den dardır ve bağlayıcıdır. Sure, âyet ve kelime en çok üç hanedir (`K3`); aralık bitişi 0 olamaz (`bit` grubu `[1-9][0-9]*`). Bu yüzden `q:1000:1`, `q:2:255:1000`, `…@0-0` ve `…@5-0` `BICIM` verir; `UZUNLUK` ya da anlam denetimine sıra gelmez.
- Yer tutucular yerine konarak her tür için tek desen derlenir. Önek (`q:`, `konu:`, `meal:`, `tf:`, `rn:`, `h:`, `ht:`, `k:`) türü belirlediği için desenler çakışmaz. `rn` deseninde `yol` grubunun ilk parçası kitaptır. `q` desenindeki grup adları ayrıdır, çünkü eski JavaScript motorları aynı adı iki dalda kabul etmez.
- `\d` kullanılmaz. .NET'te ve Python 3'ün `str` desenlerinde `\d` başka yazı sistemlerinin rakamlarını da eşler; `[0-9]` yalnız ASCII rakamı kabul eder.
- Python'un `re` modülünde adlı grup `(?P<ad>…)` yazılır. .NET'te `RegexOptions.CultureInvariant` kullanılır, `IgnoreCase` kullanılmaz.
- `SEG` içindeki olumsuz ileri bakış JavaScript, Python ve .NET motorlarının üçünde de çalışır.

## 4. Örnekler

| Girdi | Tür | Ayrıştırma |
|---|---|---|
| `q:1:1` | âyet | sure 1, âyet 1 |
| `q:2:255:3-7` | kelime aralığı | sure 2, âyet 255, kelime 3–7 |
| `q:2:255-257` | âyet aralığı | Bakara 255–257 |
| `konu:tevhid` | konu düğümü | v1.x |
| `meal:elmalili:2:255@10-48` | meal + aralık | kod noktası [10, 48) |
| `tf:elmalili:2-255-257:p3` | tefsir | 2:255–257'yi kapsayan bölümün 3. paragrafı |
| `tf:elmalili:2-255-255:p1` | tefsir | tek âyetlik bölüm |
| `tf:elmalili:mukaddime:p4` | tefsir bölümü | âyetten bağımsız bölüm |
| `tf:elmalili:sure-2-giris:p1` | tefsir bölümü | sure girişi (adlandırma önerisi) |
| `rn:sozler:soz-10:hakikat-3:p4:s2` | Risale cümlesi | 4. paragrafın 2. cümlesi |
| `rn:sozler:soz-10:hasiye-1:p1` | Risale haşiyesi | adlandırma önerisi, bölüm 5 |
| `h:tecrid:15` · `ht:naim:tecrid:15` | hadis · çeviri | aynı hadisin Arapçası ve Türkçesi (aynı numara aynı hadis; K-53 madde 3) |
| `k:kisas-i-enbiya:hz-ibrahim:p2` | kitap | sonraki faz |

| Geçersiz girdi | Hata kodu | Neden |
|---|---|---|
| `q:115:1` | `SURE_ARALIGI` | Sure 114'ü aşıyor |
| `q:2:287` | `AYET_ARALIGI` | Bakara 286 âyettir |
| `q:2:255:7-3` | `TERS_ARALIK` | `ilk > son` |
| `q:2:255:3-3`, `q:2:255-255` | `KANONIK_DEGIL` | Tek kelime ya da tek âyet aralık olarak yazılmış |
| `q:2:257-255` | `TERS_ARALIK` | Âyet aralığında `ilk > son` |
| `konu:tevhid@0-5` | `BICIM` | Konu çapasına `@` eklenmez |
| `q:02:255`, `Q:2:255` | `BICIM` | Baştaki sıfır; büyük harf |
| `q:2:255@0-10` | `BICIM` | Kur'an çapasına `@` eklenmez |
| `rn:sozler:p4:p5` | `BICIM` | `p4` ayrılmış ad |
| `rn:sözler:p1` | `BICIM` | ASCII dışı harf |
| `tf:elmalili:2-255:p3` | `BICIM` | Tefsir aralığının iki ucu zorunlu |
| `meal:elmalili:2:255@48-10` | `TERS_ARALIK` | `başlangıç ≥ bitiş` |
| `h:muslim:2564a` | `BICIM` | Alt numara desteklenmiyor (Açık soru ÇŞ-3, bölüm 13) |

## 5. Slug kuralları

- Dönüşüm: `ç→c, ğ→g, ı→i, İ→i, ö→o, ş→s, ü→u, â→a, î→i, û→u`. Kesme işareti silinir. Boşluk ve noktalama tireye döner, ardışık tireler teke iner, baştaki ve sondaki tire atılır.
- Sıra adları `{tür}-{sayı}` kalıbıyla, sayı rakamla yazılır: "Onuncu Söz" → `soz-10`, "Üçüncü Hakikat" → `hakikat-3`, "Yirmi Dokuzuncu Lem'a" → `lema-29`.
- Önerilen kök sluglar (kesin listeler ilgili hazırlık dosyalarında):
  - Meal ve tefsir: `elmalili`.
  - Risale kitapları: Türkçe kitapta eser adı: `sozler`, `mektubat`, `lemalar`, `sualar`, `mesnevi-i-nuriye`, `isaratul-icaz`, … ([Risale hazırlığı](../04-icerik/05-risale-hazirligi.md)). 93 kitap vardır (87 Risale ve 6 evrad) ve liste `shared/data/risale-kitaplar.json` dosyasındadır ([K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) madde 1).
  - Osmanlıca Risale kitabı `{slug}-osmanlica`, Arapça Risale kitabı `{slug}-arapca` olur ([K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) madde 4; ör. `sozler-arapca`, `mesnevi-i-nuriye-arapca`). Türkçe karşılığı olmayan kitapta eser adı ve `-arapca` kullanılır. Kitap düzeyinde `dil` (`tr`, `ota`, `ar`) ve `yon` (`rtl`) bilgisi çapada değil, `risale-kitaplar.json` dosyasında ve paket bilgisinde durur; paket kimliği `risale-{slug}` olarak türer (ör. `risale-sozler-osmanlica`).
  - Evrad kitabı (RNK `evr` rafı; K-52 madde 4 ve 16) dilinden bağımsız eksiz eser adı alır: `hizbul-hakaik`, `cevsenul-kebir`, `hizbul-kuran`, `tesbihat` (`ar`, `rtl`); `mealli-cevsen`, `celcelutiye` (`tr`, `ltr`). `rn:` burada yalnız teknik yoldur; bu kitaplar Risale külliyatının kitabı sayılmaz. Âyetleri `q:` birimi değildir.
  - Hadis: `buhari`, `muslim`, `ebu-davud`, `tirmizi`, `nesai`, `ibn-mace`, `tecrid`; çeviri: `naim`, `miras` ve Kütüb-i Sitte Türkçesi için mütercim soyadından türeyen adlar (`sofuoglu`, `parliyan`, `hatipoglu` …; öneri). Koleksiyon adları ve Tecrîd çevirileri kesinleşti (K-53 madde 5); Kütüb-i Sitte çeviri adları Açık soru ([Hadis hazırlığı](../04-icerik/04-hadis-hazirligi.md)).
  - Hadis kimliği ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 2): `h:{koleksiyon}:{n}` ve `ht:{ceviri}:{koleksiyon}:{n}` bir kez verilir ve hiçbir baskı numarası değişince yeniden numaralanmaz. `n` ilk atamada koleksiyonun taban numaralamasına eşit başlar, sonra baskıdan bağımsızdır. Tabanda numarası olmayan ya da kesirli kayıt var olan kimliği kaydırmaz; kesirli kayıt tabanın son numarasından sonra yeni numara alır. Taban: Tecrîd'de Diyanet 2019 ePUB sırası (1–2189), Buhârî ve dört Sünen'de basılı neşir numarası, Müslim'de Darussalam tam sayısı (madde 5). Baskı numaraları yalnız `hadith_number_map`'te durur ([Editoryal veritabanı](./02-editoryal-veritabani.md) §11). Türkçe birim eşlendiği Arapça hadisin numarasını taşır; birleşik Türkçe metin kapsadığı ilk Arapça numarayı alır, ötekiler `attrs.kapsar` ile bağlanır (madde 3). Kaynak başına kilit dosyası çapa → (sistem, numara, `content_hash`) listesini tutar; yeniden alımda kilitteki çapa başka hadise gider ya da kaybolursa G-CAP kırmızıdır.
- Haşiye: bağlı olduğu bölümün altında `hasiye-{n}` bölümü açılır, örneğin `rn:sozler:soz-10:hasiye-1:p1`; `n` bölümdeki atıf sırasıdır. Ana paragraftaki haşiye işareti `marks` alanında bu çapayı gösterir ([Editoryal veritabanı](./02-editoryal-veritabani.md)).
- Risale bölüm kalıpları (`mutalaa_pipeline.anchor.risale`): sıralı `soz-{n}`, `mektup-{n}`, `lema-{n}`, `sua-{n}`, `makam-{n}`, `hakikat-{n}`, `nukte-{n}`, `mesele-{n}`, `isaret-{n}`, `hasiye-{n}`, `parca-{n}`, `ukde-{n}` ve `sure-{n}` (`n` başında sıfır olmayan pozitif tam sayı: `soz-01` kalıp sayılmaz); sabit `mukaddime`, `zeyl`, `hatime`. Kalıp dışı adlar (`giris` gibi) slug kurallarına uyduğu sürece geçerlidir.
- `slug_turet` kuralları: her karakter önce açık harf eşlemesinden geçer (yukarıdaki dönüşüm; büyük ve küçük harf için ayrı giriş, `str.lower()` yok); tabloda olmayan karakter NFD ile ayrılır ve ayrık birleşen işaretler (ör. `I` + U+0307, U+0302) atılır; kesme işareti (`'`, `` ` ``, U+2019, U+02BC, U+02BB, U+2018, U+00B4) silinir; boşluk ve noktalama tire olur, ardışık tireler teke iner, baştaki ve sondaki tire atılır; sonuç 64 karakteri aşarsa son tire sınırında kesilir (tire yoksa sert kesim). Kardeş çakışmasında `-2` eki, sonra `-3`, ek de 64 karakter sınırına sığdırılır.
- Risale adres ayrıntıları ([K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) madde 12): Lâhika parçasında kaynaktaki numara kullanılır, yoksa `parca-{n}`; Cevşen ukdesi `ukde-{n}`, Hizbü'l-Kur'an'da sure bölümü sure numarasıyla `sure-{n}` olur; aynı üst bölümün altında iki kardeş aynı slug'ı verirse ikincisine `-2` eki eklenir ve çakışma rapora yazılır; slug 64 karakterde kesilir; `dizin` kitap slug'ı olamaz (`risale-dizin` paketiyle çakışır). Bu kurallar ilk `dev` yayınından önce kesinleşir; ondan sonra çapalar yeniden numaralanmaz (K-26, K-47).
- **Risale bölüm adı türetme kuralı** (`mutalaa_pipeline.ingest.risale_rnk_staged.bolum_agaci` ve `anchor/risale.py`; [K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) madde 12). Bölüm adı kaynak içindekilerin başlığından şu sırayla üretilir:
  1. Başlık sayılı bir kalıba uyuyorsa kalıp adı verilir (`soz-{n}`, `mektup-{n}`, `lema-{n}`, `sua-{n}`, `makam-{n}`, `hakikat-{n}`, `nukte-{n}`, `mesele-{n}`, `isaret-{n}`, `ukde-{n}` ve sabit `mukaddime`, `zeyl`, `hatime`; sıra sayısı Türkçe sıra sözcüğünden ya da rakamdan okunur). `sure-{n}` yalnız evrad kitabında "{n}-{sure adı}" başlığından üretilir (1 ≤ n ≤ 114; sure adı okunmaz). `hasiye-{n}` başlıktan değil dipnot sırasından, `parca-{n}` aşağıdaki kuraldan gelir.
  2. Kalıp dışı başlıktan `slug_turet` ile slug türetilir (en çok 64 karakter; uzun başlık son tire sınırında kesilir). Türetilen ad bir kalıp adıyla ya da kalıp adı artı kardeş ekiyle (`soz`, `soz-2`) karışabiliyorsa (kalıp tür sözcüğünün kendisi, örneğin tek sözcüklük `soz` başlığı) `bolum-` öneki alır (`bolum-soz`), çünkü kardeş eki (`-2`) kalıp adıyla karışırdı.
  3. Lâhika kitaplarında (Barla, Kastamonu, Emirdağ 1 ve 2; Osmanlıca karşılıkları dahil) kalıp dışı başlık `parca-{n}` olur: `n` başlığın tamamı kanonik bir sayıysa kaynaktaki numaradır ("12", "12."), değilse kardeş sırasıdır.
  4. Başlıktan slug türetilemiyorsa (örneğin Latin harfi olmayan, yani Arap harfli ya da harfsiz başlık) `bolum-{n}` verilir; `n` aynı üst bölümün altındaki türetilemeyen kardeşlerin sırasıdır (1'den; [BÇ-76](../10-claude-code/07-belge-celiskileri.md#1-karar-bekleyenler)).
  5. Aynı üst bölümün altında iki kardeş aynı adı verirse ikincisine `-2` (sonra `-3` …) eki eklenir ve çakışma rapora yazılır. Kardeşlik anahtarı (etkin üst bölüm, kitap parçası) olduğundan tek RNK dosyasından bölünen üç kitap (`sunuhat`, `tuluat`, `isarat`) birbirine `-2` eki yaptırmaz.
  6. Daraltma: ilk düzey bir düğümün başlığından türeyen slug kitap slug'ıyla aynıysa düğüm ayrı bölüm olmaz; altındakiler doğrudan kitabın altına girer.
  7. Evrad kitabında içindekiler düğümünün `txt`'de başlık satırı yoksa bölüm yine açılır: sayfa başından, Hizbü'l-Kur'an'da sayfa içinde sure başından (`ingest/risale_rnk_bolum_yedegi.py`; [K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) madde 16). Ad yukarıdaki kurallarla üretilir.
  Bu kurallar ilk `dev` yayınından önce kesinleşir; ondan sonra çapalar yeniden numaralanmaz ve silinmez ([K-26](../00-ozet/02-karar-defteri.md#k-26--kalıcı-adresler-çapa-şeması), [K-47](../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği)). Slug 64 karakterden uzunsa kesilir; derinlik (kitap dahil) en çok 8'dir.
- Bir slug verildikten sonra değişmez. Yanlış bir slug düzeltilecekse yeni çapalar açılır, eskiler yönlendirmeyle kullanım dışı kalır (bölüm 6).

## 6. Kararlılık kuralları

1. Bir çapa bir kez verilir ve hep aynı birimi gösterir. Hiçbir sürüm çapaları yeniden numaralamaz; kullanılmış numara ya da ad başka birime verilmez.
2. `p{n}` bir kimliktir. Okuma sırası `unit.ord` sütunundadır ve her sürümde yeniden hesaplanabilir. Okuyucunun gösterdiği paragraf numarası (¶) `ord` sırasından türetilir.
3. Çapa silinmez. Kullanım dışı kalır (`status = 'kullanim_disi'`) ve `successors` alanında yönlendirme taşır.
4. Her yayında yayınlayıcı, önceki yayının bütün çapalarının (`unit` ve `unit_redirect` tablolarının birleşimi) o derlemenin kapsamına girmiş bir birim olduğunu ya da açık geri çekilme kaydı taşıdığını (`status = 'kullanim_disi'` ve dolu `successors`) doğrular ([K-47](../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) madde 2). Yalnız `etkin` durum yetmez: taslağa dönmüş ya da süzülmüş birim `public` pakette yoktur ve geri çekilme kaydı da taşımıyorsa yayın reddedilir (çıkış 2, gerekçe `capa-kayboldu`). Bu denetim Yayınlayıcı kalite kapısının adımlarından biridir ([Yayın süreci](../07-yayin/01-yayin-sureci.md) §4). Yayımlanmış bir yönlendirme sonraki yayında kaybolmaz.
5. Yönlendirme istemciye paketle taşınır ([K-47](../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) madde 3). Geri çekilen birim pakette `unit_redirect` satırıdır, `unit` tablosuna girmez. Bölünen birim etkin kalır, taşınan aralığını `unit.successors` sütununda taşır. Aynı çapa iki tabloda birden bulunamaz ([İçerik paketleri](./03-icerik-paketleri.md) §3.2).

| Olay | Çapa | Yönlendirme |
|---|---|---|
| Metin düzeltmesi (yazım, editör düzeltmesi) | Aynı kalır; `content_hash` değişir, `rev` artar | Gerekmez; kullanıcı kayıtları yeniden çapalanır (bölüm 9) |
| Paragraf bölünmesi | İlk parça eski çapayı tutar; ikinci parça kitaptaki en büyük numaranın bir fazlasını alır | Eski çapanın `[k, son)` aralığı yeni çapaya, `delta = -k` |
| Paragraf birleşmesi | Öndeki çapa kalır; arkadaki kullanım dışı olur | Arkadakinin tamamı öndekine, `delta = öndekinin eski uzunluğu + ayırıcı` |
| Silme | Kullanım dışı | Komşu birime gezinme yönlendirmesi; aralık eşlemesi yok |
| Bölüm yeniden adlandırma | Yeni çapalar açılır | Eski çapaların hepsi birebir yönlendirilir |

```json
[{ "anchor": "rn:sozler:soz-10:hakikat-3:p27", "from": 312, "to": 640, "delta": -312 }]
```

**`successors` sözleşmesi** ([K-47](../00-ozet/02-karar-defteri.md#k-47--yayın-kapsamı-tutarlılığı-sarkan-bağlantı-ve-çapa-sürekliliği) madde 4). Değer sıralı bir JSON dizisidir; istemci hedefleri bu sırayla gösterir.

| Alan | Anlamı |
|---|---|
| `anchor` | Zorunlu. Geçerli ve kanonik hedef birim; `@` aralığı taşımaz |
| `from`, `to` | Eski metindeki `[from, to)` aralığı; Unicode kod noktası (bölüm 8) |
| `delta` | Aralığın hedefteki kayması: eski `i` konumu hedefte `i + delta` olur |

- **Üçlü bölünmez.** `from`, `to` ve `delta` ya birlikte vardır ya birlikte yoktur. Yoksa öge yalnız gezinmedir: hedef birime gidilir, aralık taşınmaz.
- **Bulunduğu yer anlamını belirler.** `unit_redirect` satırında birim artık yoktur ve bütün hedefler onun yerine geçer. Etkin birimin `unit.successors` sütununda birim yerindedir; yalnız listelenen aralık başka birime taşınmıştır.
- **Sınırlar.** Yazarken `0 ≤ from < to ≤ eski metin uzunluğu`, `0 ≤ from + delta` ve `to + delta ≤ hedef uzunluğu` aranır. Bölünmede eski uzunluk bölünmeden önceki metnindir.
- **Bölme sondan yapılır.** Taşınan aralıklar kalan metnin uzunluğundan önce başlamaz ve en büyük `to` eski uzunluktur. İstemci aralığı yalnız birimin sonunu aşınca arar; ortadan taşınan bir parça yanlış metni gösterirdi. Denetimi yazma betiği yapar: kapı eski uzunluğu bilmez.
- **Âyet hedefi.** `q:` hedefine aralık yazılmaz; böyle bir öge yalnız gezinmedir.
- **Kapı şunları reddeder:** yönlendirilmiş `q:` birimi (geri çekilen ya da bölünen Kur'an âyeti; âyet çapaları sabittir, alt kod `ayet-sabit`), boş liste, geçersiz ya da kapsam dışı hedef, aynı listede yinelenen hedef, örtüşen kaynak aralığı, eksik alan üçlüsü, döngü, 8 geçişten uzun zincir (8 geçiş geçerlidir, 9 değildir).
- **Sonu aşan aralık yayını durdurmaz.** Hedef metin sonradan kısaldıysa `to + delta` sonu aşabilir. Kapı raporuna uyarı yazılır; istemci o aralığı yalnız gezinmeye indirir.

Kayıt veritabanına [Editoryal veritabanı](./02-editoryal-veritabani.md#41-yönlendirme-yazma-yordamı) §4.1'deki yordamla yazılır.

**İstemcide çözüm.** `resolveAnchor` (`packages/reader-core`) bir çapayı kurulu paketlerde arar ve şu sonuçlardan birini döndürür:

| Sonuç | Anlamı |
|---|---|
| `etkin` | Birim kurulu pakette vardır. Birim bölünmüşse ve istenen aralık taşınmışsa aralığın yeni yerleri `moved` listesinde birlikte verilir |
| `yonlendirildi` | Birim geri çekilmiştir; bütün hedefler (`targets`) sırayla verilir |
| `paket_yok` | Çapanın paketi kurulu değildir |
| `gorunur_degil` | Paket bu derleme türünde görünmez (`installed_pack.state_reason = 'not_visible'`) |
| `bulunamadi` | Paket kuruludur ama çapa ne `unit` ne `unit_redirect` tablosundadır |
| `bozuk` | Nedeniyle verilir: geçersiz çapa (`capa`), sözleşmeye uymayan kayıt (`yonlendirme`), `dongu`, 8 geçişten uzun zincir (`derinlik`) |

- `targets` ve `moved` içinde her hedef kendi durumunu taşır; çözülemeyen hedef ötekileri gizlemez. Dallar aynı adres ve aralıkta birleşirse hedef bir kez, ilk göründüğü sırada verilir.
- Döngü ve 8 geçiş sınırı her dalda ayrı izlenir.
- Tek bir hedefe kendiliğinden gidilmez. Sonuçların ekrandaki karşılığı derin bağlantıyla birlikte A25'te yazılır.

Kur'an âyet çapaları sabittir. Kelime numaraları QAC konumuna sabitlenir. Kelime sayısı kaynağa göre değişiyor: QAC 77.429, Vikipedi 77.430, QUL 77.432 ([QAC SSS](https://corpus.quran.com/faq.jsp); [Wikipedia](https://en.wikipedia.org/wiki/Quranic_Arabic_Corpus); [QUL kaynaklar](https://qul.tarteel.ai/resources)).

**Kelime numarası ([K-43](../00-ozet/02-karar-defteri.md#k-43--kuran-yapı-verisi-kelime-numarası-işaret-tablosu-ve-aday-satırları) madde 1).** `q:{s}:{a}:{k}` içindeki `k` QAC ve QPC1 konumudur. Eşleme tablosu yoktur: Tanzil Uthmani metni bu konuma kurala göre bölünür (`pipeline/src/mutalaa_pipeline/anchor/quran.py`, `kelimelere_bol`). Kural:

1. Belirteçler yalnız boşlukla (U+0020) ayrılır; boş belirteç sayılmaz.
2. Yalnız U+06D6–U+06ED karakterlerinden oluşan belirteç (durak ve secde işaretleri) kelime değildir ve numara almaz.
3. Sure 2–114'ün (9 hariç) 1. âyetinde ilk dört belirteç besmeledir ve numara almaz. Sure 1'in 1. âyeti besmeledir; kelimeleri sayılır.
4. Tanzil'de bitişik iki belirtecin QAC ve QPC1'de tek kelime olduğu dört âyet kodda sabit `BIRLESTIRME` listesiyle birleştirilir: 2:181 (3. belirteç), 8:6 (4.), 13:37 (8.), 37:130 (3.). Sıra, 1–3. kuralların uygulanmasından sonraki 1 tabanlı kelime-belirteci sırasıdır; birleşen kelimenin aralığı iki belirteci ve aradaki boşluğu kapsar. Listedeki her değişiklik `/karar` ister.

Bölme yalnız aralık hesaplar: metni kopyalamaz, normalize etmez (K-26). Kelime metni `ayet_metni[char_start:char_end]` dilimidir. A11 bölmeyi QPC1 düzeniyle, A17 QAC ile sınar; fark çıkarsa G-BUT kırmızı olur ve bölme düzeltilir. QUL ve QUD kelime numaraları bu karardan bağımsızdır ve açık kalır (ÇŞ-1, A27'de ses kaynağı seçilince ele alınır).

## 7. Kanonik metin ve `content_hash`

Kanonik metin, birimin kelimesi kelimesine düz metnidir. Biçimlendirme, dil işaretleri ve haşiye işaretleri metne gömülmez; `unit.marks` alanında kod noktası ofsetleriyle durur. Metnin nereden geldiğine göre üç kural vardır (K-26; üçüncüsü K-38 ile eklendi; değişmez hazır metin K-53 ile ayrıldı):

| Metin | Kanonik metin | Örnek |
|---|---|---|
| Kaynaktan alınan metin | Kaynağın dağıttığı hâliyle saklanır. NFC dahil hiçbir dönüşüm uygulanmaz. Tanzil'de birim metni kaynak dosyanın bayt bayt aynen bir parçasıdır. Kaynak kaydı `metin_degismez = true` taşıyan hazır metinde ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 1) korunan şey ham dosyanın kod çözümünden sonra sürümlü çıkarıcının ürettiği Unicode kod noktası dizisidir, dosya baytları değildir: windows-1256 HTM ya da JSON okunup UTF-8 saklandığında baytlar zaten değişir. Bayt koruması ham dosyada (`data/gelen/`, `data/raw/`, `SHA256SUMS`) ve birimin `provenance` alanında (ham dosya özeti, kaynak kodlaması, çıkarıcı adı ve sürümü) durur. Bu metin düzeltilmez. | Tanzil Uthmani ve Simple Clean (bayt bayt); `tecrid-ar` ve `hadis-ahmedbaset` hazır Arapça hadis metni (kod noktası dizisi) |
| Kendi ürettiğimiz metin | İlk kayıtta bir kez kanonikleştirilir, sonra bir daha değiştirilmez. | Elmalılı ve Risale transkripsiyonları, kelime anlamları |
| Çıkarılmış metin ([K-38](../00-ozet/02-karar-defteri.md#k-38--kaynak-edinimi-dijital-öncelikli-kanıtla-yükseltme), madde 3) | `metin_degismez` taşımayan kaynaktan çıkarılan metindir. Ham dosya değişmez, çıkarıcı sürümü sabittir, dönüşüm deterministiktir. Çıkarılan metne aşağıdaki ilk kayıt adımları uygulanır; `provenance` dosya özetini, dosya içi konumu ve çıkarıcı sürümünü taşır. Kod A16'da yazılır (`ingest meal`; [K-49](../00-ozet/02-karar-defteri.md#k-49--elmalılı-mealleri-hazır-metin-yolu-ve-ocrın-proje-sonuna-ertelenmesi) madde 7 ve 13): ilk kayıt adımları (NFC dahil) ayrıştırmada bir kez uygulanır; konum `provenance` içindedir ve `@` ofseti değildir; çıkarım vektörünü yalnız Python tüketir. | Elmalılı mealleri (Vikikaynak wikitext, fawazahmed0 JSON); Türkçe hadis metinleri (`tecrid-naim`, `tecrid-miras`, Kütüb-i Sitte Türkçesi); HTML, EPUB ya da metin katmanlı PDF'ten alınan hazır metin |

HTML, EPUB ya da PDF'ten çıkarılan metin kaynak dosyanın birebir dilimi değildir; bu yüzden ilk iki satırın hiçbirine uymaz. İlk iki kural değişmez.

Kendi ürettiğimiz metinde ilk kayıt adımları şu sırayla uygulanır (K-35):

1. Şu karakterler silinir: U+FEFF, U+00AD, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069, U+061C. U+200C ve U+200D korunur.
2. Unicode NFC.
3. Satır sonu ve boşluk:
   - CRLF ve tek CR U+000A olur.
   - U+0020 ve U+0009 dizileri tek U+0020'ye iner.
   - Metnin başı ve sonu yalnız U+0020, U+0009 ve U+000A'dan kırpılır. Dillerin hazır `trim`, `strip` ve `Trim` işlevleri kullanılmaz, çünkü U+00A0'ı da keserler.
   - U+00A0 metnin kenarında da korunur. U+2028, U+2029 ve U+0085'e dokunulmaz.
4. Kesme işaretleri, harekeler ve düzeltme işaretleri basılı kaynaktaki gibi yazılır.

Sıranın gerekçesi: silme NFC'den önce gelir, çünkü NFC'den sonra silinen bir karakter NFC olmayan bir dizi bırakabilir. Kırpma silmeden sonra gelir, çünkü önce kırpılıp sonra silinen bir karakter metnin başında boşluk bırakabilir.

```python
content_hash = hashlib.sha256(kanonik_metin.encode("utf-8")).hexdigest()  # 64 küçük harf onaltılık
```

- Tanzil metni kaynak dosyadaki hâliyle, bayt bayt saklanır. NFC şedde ile harekenin sırasını değiştirdiği için Tanzil metnine uygulanmaz.
- Arama için normalize edilmiş metin ayrı sütunlarda durur ve kanonik metnin yerine geçmez ([Arama](./05-arama-fts5.md)).
- Hat, kaynaktan alınan her birim için `kaynak_dosyası[başlangıç:bitiş] == unit.text` eşitliğini QA adımında doğrular. `metin_degismez` kaynakta eşitlik kod çözümünden sonraki metin üzerinde kurulur: aynı ham dosya ve çıkarıcı aynı kod noktası dizisini üretmezse G-BUT kırmızıdır (K-53 madde 1).
- Özet yalnız içerik hattında hesaplanır. Cihaz özeti yeniden hesaplamaz; paketteki `unit.content_hash` değerini kopyalar.
- `metin_degismez` kaynakta kenardaki boşluk da kod noktası dizisinin parçasıdır: `tecrid-ar` kaynağının 76 birimi sonda tek boşluk taşır, bu boşluk korunur ve `content_hash`'e girer. Okuyucu, paket üretimi ve arama katmanı bu metni kırpmaz; kırparsa özet ve ofset uyumu bozulur ([Hadis hazırlığı](../04-icerik/04-hadis-hazirligi.md) §4). Türkçe hadis çıkarıcıları NBSP'yi boşluğa çevirip kenar boşluğunu `strip()` ile kırpar (`CIKARICI_SURUMU = "1"`); metnin sonradan değişmesi yeni çıkarıcı sürümü ister.

## 8. Ofsetler

- Ofset, kanonik metindeki Unicode kod noktası sırasıdır; 0'dan başlar, aralık yarı açıktır. Tanzil metninde kod noktaları kaynakta nasılsa öyle sayılır.
- Python `str` kod noktasıyla indeksler. JavaScript ve C# UTF-16 birimiyle indeksler. Dönüşüm yalnız `packages/anchors` üzerinden yapılır (`cpToUtf16`, `utf16ToCp`); geçersiz konumda bu işlevler hata verir (bölüm 11, K-35).
- Sınır hizalama: başlangıç bir birleşen işaretin (Unicode `Mn`) üstüne düşerse geriye, bitiş bir `Mn` öncesine düşerse ileriye kayar. Böylece bir harf harekesinden ayrılmaz. Kural üç dilde aynı test vektörleriyle sınanır.
- Hat, içerikte BMP dışı karakter olup olmadığını raporlar (Doğrulanacak). Yoksa iki ofset sayısı eşittir; dönüşüm yine API'den geçer, çünkü not metinleri BMP dışı karakter içerebilir.
- Mod C'de yapılan Kur'an seçimi kelime sınırlarına genişletilir ve `q:{s}:{a}:{ilk}-{son}` olarak saklanır. Dönüşüm `quran_word.char_start` ve `char_end` ile yapılır.
- Depolama tablolarında (`xref`, `xref_idx`) uç birim düzeyindedir. Kur'an ucunda kelime aralığı âyet çapasına ve kelime konumu aralığına çevrilir: `q:2:255:3-7` → `q:2:255` + `[3,8)`. Metin birimlerinde aralık kod noktasıdır. Dönüşümü `toUnitSpan` yapar ([Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md)). Âyet aralığı çapası depolamada âyet başına satıra bölünür; bölmeyi `coveredAyahs` verir, `toUnitSpan` âyet aralığında hata verir (bölüm 11).

## 9. İçerik güncellemesinden sonra yeniden çapalama

Her kullanıcı kaydı (yer imi, vurgu, not) çapayı, oluşturulduğu andaki `content_hash` değerini, kısa bir adres etiketini (`label`, örneğin "Sözler › 10. Söz › 3. Hakikat ¶4") ve bir metin alıntısını (`excerpt`) saklar. Paket silinse bile kayıt bu alanlarla Defterim'de okunur kalır. Kesin aralık taşıyan kayıtlar ayrıca `span_start`, `span_end`, seçilen metni (`quote`) ve iki yandan 32'şer kod noktası bağlamı (`prefix`, `suffix`) saklar. Tablolar [Kullanıcı verisi ve senkron](./04-kullanici-verisi-ve-senkron.md) dosyasındadır.

```mermaid
flowchart TD
  A["Kayıt: çapa, aralık, content_hash, quote, bağlam"] --> B{"Çapa etkin mi?"}
  B -- Hayır --> C["successors ile yeni çapa ve aralık"] --> D
  B -- Evet --> D{"Paketteki content_hash kayıttakine eşit mi?"}
  D -- Evet --> T["Durum: tam"]
  D -- Hayır --> E{"Alıntı yeni metinde tam geçiyor mu?"}
  E -- "Bir kez" --> M["Durum: taşındı"]
  E -- "Birden çok" --> F["Bağlamı en benzer olan; eşitlikte eski ofsete en yakın"] --> M
  E -- Hiç --> G{"Yaklaşık eşleşme ≥ 0,85?"}
  G -- Evet --> M
  G -- Hayır --> H{"Komşu birimlerde, ord ±2, bulundu mu?"}
  H -- Evet --> M
  H -- Hayır --> N["Durum: konumu bulunamadı"]
```

- Benzerlik `1 − düzenleme_uzaklığı / max(uzunluk)` ile kod noktası üzerinde ölçülür. 0,85 başlangıç değeridir; Elmalılı meal düzeltmeleri üzerinde ölçülerek ayarlanır.
- Eski ofset, metin uzunluğu oranıyla ölçeklenerek yakınlık için kullanılır.
- Sonuç yalnız cihazdaki `anchor_resolution` önbelleğine yazılır; senkronlanan kayıt otomatik olarak değişmez. Farklı paket sürümündeki iki cihaz aynı kaydı karşılıklı yeniden yazarsa döngüye girer. Senkronlanan kayıt yalnız kullanıcı eylemiyle güncellenir.
- "Konumu bulunamadı" durumu Defterim'de rozetle gösterilir. Saklanan alıntı okunur kalır. Eylemler: "Yeniden seç" (yeni çapa, aralık ve özet yazılır), "Birime bağla" (aralık kaldırılır, kayıt paragrafın tamamına bağlanır), "Sil".
- Kur'an metni değişmez. Bir Kur'an biriminde özet farkı görülürse bu bir hat hatasıdır ve QA alarmı üretir.

## 10. Sayfa eşlemeleri

Çapa sayfa numarası taşımaz. Mushaf sayfaları ve basılı baskı sayfaları `page_map` tablosuyla çapaya bağlanır ([Editoryal veritabanı](./02-editoryal-veritabani.md)). Okuma konumu çapa olarak tutulur; mod değişince ilgili sayfa `page_map` ile bulunur. Bu yüzden mushaf modu değişince notlar ve vurgular kopmaz (K-07).

| Düzen ya da baskı | Eşleme birimi | Kaynak |
|---|---|---|
| Mod A · Medine 604 sayfa, 15 satır | Satır başına ilk ve son kelime çapası | `medine-604-duzen` (QPC V1 düzeni; satırlar A26'da) |
| Mod C · akan Unicode | Sayfa başına ilk ve son kelime (A ile aynı sayfa sınırları) | Sayfa sınırları Tanzil üst verisinin `pages` grubundan (A11); QPC1 düzeniyle doğrulanır |
| Mod B · Türk hattı | Sayfa başına âyet aralığı ve `ayah_box` koordinatları | Türk hattı sayfa görselleri; kaynak A40'ta araştırmayla bulunur (K-07) |
| Risale baskıları | Sayfa başlangıcı `(çapa, ofset)` | Baskı eşlemesi |
| Elmalılı 1935–39 | Cilt ve sayfa başlangıcı `(çapa, ofset)` | Özgün baskı |

- Medine düzenleri 604 sayfa ve 15 satırdır; listelenen düzenlerin hiçbiri Türk düzeni değildir ([QUL düzenleri](https://qul.tarteel.ai/mushaf_layouts)). Türk "âyet berkenar" düzeninde her sayfa tam bir âyetle başlar ve biter ([Küre Ansiklopedi](https://kureansiklopedi.com/tr/detay/ayet-berkenar-a2f19)). Medine düzeninde bu güvence yazılı değildir; A ve C eşlemesi bu yüzden kelime düzeyindedir. *Çözüldü (2026-11-09):* Tanzil `pages` ve QPC1 düzeninde 604 sayfanın hepsi bir âyetin ilk kelimesiyle başlar ve bir âyetin son kelimesiyle biter; her sayfanın ilk âyeti iki kaynakta aynıdır ([Kaynaklar](../04-icerik/01-kaynaklar.md) §3.1). A11 `page_map` satırlarını (`layout = 'medine-604'`, sayfa başına tek satır, `line` boş) Tanzil `pages` grubundan yazar; QPC1 doğrulayıcıdır. QPC2 düzeni 25 sayfada ayrılır ve `medine-604` değildir.
- Biçim örneği: `medine-604 · sayfa 1 → q:1:1:1 … q:1:7:{son}`.
- Risale'de ders halkalarında farklı baskıların sayfa numaraları kullanılır. Eşleme `page_map(baskı, çapa, sayfa)` biçimindedir (rapor); baskı kaynağı RNK Neşriyat'ın en son güncel baskısıdır (`risale-baski-rnk`; [K-52](../00-ozet/02-karar-defteri.md#k-52--risale-altyapısı-kapsam-metin-baskı-sayfası-ve-onay-yolu) madde 6 ve 7). Bölüm başı satırı bölümün ilk paragraf çapasıyla (`start_offset = 0`) yazılır ve paragraf düzeyinde hizalanan sayfanın gerçek başlangıcı onun yerine geçer; `volume` (`smallint`) `risale-kitaplar.json` `rnk.cilt` değeridir, yani RNK dosyasının kalıcı cilt numarasıdır (kitap kimliği bu tabloyla çözülür; K-52 madde 6). Gerçek veride 26.673 sayfa satırı vardır (91 RNK dosyası; 13 Aralık 2026). 14 ciltlik büyük boy, 7.550 sayfalık takım Yeni Asya Neşriyat'a aittir (ISBN 9755257525, 2017; [kitapyurdu](https://www.kitapyurdu.com/kitap/risalei-nur-kulliyati-buyuk-boy-14-cilt-takim/429602.html)).
- Hatim ilerlemesi çapayla tutulmaz; `(düzen, sayfa)` ile tutulur ([Kullanıcı verisi ve senkron](./04-kullanici-verisi-ve-senkron.md)).

## 11. `packages/anchors` API

```ts
export type Anchor =
  | { t: 'q'; sure: number; ayet: number; ilk?: number; son?: number } // ilk tek başına: kelime
  | { t: 'qa'; sure: number; ilk: number; son: number }                // âyet aralığı
  | { t: 'konu'; slug: string }
  | { t: 'meal'; meal: string; sure: number; ayet: number }
  | { t: 'tf'; eser: string; sure: number; ilk: number; son: number; p: number }
  | { t: 'tfb'; eser: string; bolum: string; p: number }
  | { t: 'rn'; yol: string[]; p: number; s?: number }                    // yol[0] kitaptır
  | { t: 'h'; koleksiyon: string; no: number }
  | { t: 'ht'; ceviri: string; koleksiyon: string; no: number }
  | { t: 'k'; yol: string[]; p: number };
export interface Span { start: number; end: number }   // kod noktası, [start, end)
export interface AnchorRef { anchor: Anchor; span?: Span }

export class AnchorError extends Error { code: 'BICIM' | 'SURE_ARALIGI' | 'AYET_ARALIGI' | 'TERS_ARALIK' | 'KANONIK_DEGIL' | 'UZUNLUK' }
export function parse(s: string): AnchorRef;                 // geçersizde AnchorError
export function tryParse(s: string): AnchorRef | null;
export function format(r: AnchorRef): string;                // parse(format(r)) her zaman r'ye eşit
export function compare(a: AnchorRef, b: AnchorRef): -1 | 0 | 1;
export function contains(dis: AnchorRef, ic: AnchorRef): boolean;
export function toRoute(r: AnchorRef, hedef: 'native' | 'web', sema?: string): string;
export function fromRoute(url: string): AnchorRef | null;
export function unitOf(r: AnchorRef): AnchorRef;             // q:2:255:3-7 → q:2:255; cümle → paragraf; aralığı atar
export function coveredAyahs(r: AnchorRef): Array<{ sure: number; ayet: number }>; // q, qa, tf ve meal; diğerleri boş
export function toUnitSpan(r: AnchorRef): { unit: string; span?: [number, number] }; // xref depolama biçimi; qa ve cümlede hata
export function cpToUtf16(text: string, cp: number): number; // cp ∉ [0, kod noktası sayısı] → hata
export function utf16ToCp(text: string, i: number): number;  // i ∉ [0, UTF-16 uzunluğu] ya da vekil çiftin ortası → hata
export function snapSpan(text: string, s: Span): Span;      // bölüm 8'deki Mn hizalaması; 0 ≤ start ≤ end ≤ uzunluk değilse hata
export interface OffsetMap {                                 // bir metnin ofset dönüşümleri; sonuç ve hatalar tekil işlevlerle aynı
  readonly text: string;
  readonly length: number;                                   // kod noktası sayısı
  cpToUtf16(cp: number): number;
  utf16ToCp(i: number): number;
  slice(start: number, end: number): string;                 // [start, end) kod noktası dilimi
  snapSpan(s: Span): Span;
}
export function createOffsetMap(text: string): OffsetMap;    // metni bir kez okur; çok çağrı için
export const SURAH_TOTAL: number;                            // 114
export const AYAH_TOTAL: number;                             // 6236
export function ayahCount(sure: number): number;             // sure ∉ 1..114 → RangeError
export function ayahIndex(sure: number, ayet: number): number;          // genel âyet sırası, 1..6236
export function ayahAt(index: number): { sure: number; ayet: number };  // ayahIndex'in tersi; aralık dışı → RangeError
```

- **`compare`** belirlenimci bir anahtar sırasıdır (K-35). Önce Kur'an çapaları (`q`, `qa`) gelir, ardından türler `meal < tf < tfb < rn < h < ht < k < konu` sırasıyla.
  - Kur'an çapaları okuma sırasıyla dizilir. Önce sure ve başlangıç âyeti karşılaştırılır. Eşitlikte önce âyetin kendisi gelir. Sonra kelimeler ve kelime aralıkları başlangıç kelimesine göre dizilir; aynı başlangıçta tek kelime önce gelir, kelime aralıkları bitişe göre dizilir. En sonda âyet aralıkları bitişe göre gelir. Örnek: `q:2:255 < q:2:255:2 < q:2:255:2-3 < q:2:255:9 < q:2:255-256 < q:2:255-257 < q:2:256`.
  - Diğer türlerde alanlar kanonik dizgideki soldan sağa sırayla karşılaştırılır. Sayısal alanlar sayı olarak, slug'lar ASCII olarak karşılaştırılır. Yol öğe öğe ASCII olarak karşılaştırılır; biri öbürünün önekiyse kısa olan önce gelir. Olmayan isteğe bağlı alan, olandan önce gelir. Aralık önce başlangıca, sonra bitişe göre karşılaştırılır. Örnek: `rn:…:p4 < rn:…:p4@0-5 < rn:…:p4:s1`; örnekteki gibi cümle numarası aralıktan önce karşılaştırılır.
  - Tefsir, Risale ve kitapta okuma sırası `unit.ord` sütunundan okunur, çünkü bölünme sonrası numaralar sırayı izlemez; `compare` bu sırayı vermez.
- **`contains`**: aynı çapa her zaman kapsar. `q:2:255-257` aralıktaki âyetleri, kelimelerini, kelime aralıklarını ve iç âyet aralıklarını kapsar. `q:2:255` kendi kelimelerini ve kelime aralıklarını kapsar. Bir kelime aralığı içindeki kelimeleri ve kendi alt aralıklarını kapsar (`q:2:255:3-7`, `q:2:255:4-6`'yı kapsar). Aralıksız birim kendi aralıklarını, `[a, b)` aralığı içindeki `[c, d)` aralığını kapsar. Aralıksız paragraf kendi cümle çapalarını yapısal olarak kapsar; aralıklı paragraf (`…:p4@0-50`) cümle çapasını kapsamaz. Cümle çapası yalnız kendini kapsar (K-35). Farklı türler birbirini kapsamaz; meal ve tefsirin âyetle ilişkisi `coveredAyahs` ile sorulur.
- **Birim işlevleri (K-35).** Üç işlev Python ve C#'ta da yazılır (aşağıdaki tablo).
  - `unitOf`: kelime ve kelime aralığı âyete iner (`q:2:255:3-7` → `q:2:255`). `@` aralığı atılır. Cümle paragrafına iner (`…:p4:s2` → `…:p4`). Âyet aralığı, konu ve diğer çapalar aynen kalır.
  - `toUnitSpan`: depolama biçimini verir (`xref`, `xref_idx`; bölüm 8). Kelime ya da kelime aralığı âyet ve kelime konumu aralığı `[ilk, son + 1)` olur: `q:2:255:3-7` → `q:2:255` + `[3, 8)`, `q:2:255:3` → `q:2:255` + `[3, 4)`. `@a-b` taşıyan çapa taban çapa + `[a, b)` olur. Aralıksız birim yalnız `unit` döner. Âyet aralığı ve cümle çapası hata verir: âyet aralığı `coveredAyahs` ile âyetlere bölünür, cümle sınırı ise içerik verisi ister.
  - `coveredAyahs`: `q`, `qa`, `tf` ve `meal` için kapsanan âyetleri verir. `q:2:255:3-7` için 2:255; `q:2:255-257` ve `tf:elmalili:2-255-257:p3` için 2:255, 2:256 ve 2:257. Diğer türlerde boş liste döner.
- **`toRoute`** (K-35): yerel biçim her türde mekaniktir. Ön ek `{sema}://`, ardından çapanın `:` işaretleri `/` olur, aralık `?aralik=` sorgusuna gider. Şema `mutalaa`, `mutalaa-internal` ya da `mutalaa-dev` olur ve derleme türüne göre seçilir ([Mobil mimari](../06-mobil/01-mobil-mimari.md)). Python ve C# da isteğe bağlı şema alır. Derin bağlantı biçimi budur; mobil mimarideki MM-14 için öneri karara bağlandı. **Çözüldü (28 Aralık 2026):** [K-58](../00-ozet/02-karar-defteri.md#k-58--seçim-kelime-kartı-bağlantılar-ve-geri-dönüş-a25) madde 10. Expo Router'da tek bir yakalayıcı rota (`[...capa].tsx`) bütün türleri çözer; A25 Kur'an adreslerini açar, öteki türler hedef ekranının aşamasında eklenir.
- **Web rotası** yalnız aşağıdaki tablodaki biçimler için üretilir: Kur'an âyeti, kelime aralığı ve âyet aralığı; konu; aralıksız meal; aralıksız, âyetli tefsir paragrafı; Risale paragrafı (aralık atılır); aralıksız hadis. Diğer biçimler hata verir (ör. `tfb`, Risale cümlesi, `ht`, `k`, aralıklı meal, tefsir ya da hadis). Web rotaları ÇŞ-7 ile Faz 5'te kesinleşir.
- **`fromRoute`** yalnız üç yerel şemayı (`mutalaa`, `mutalaa-internal`, `mutalaa-dev`) çözer; başka adreste `null` döner (K-35).
- **Ofset işlevleri (K-35).** `snapSpan`, `0 ≤ başlangıç ≤ bitiş ≤ uzunluk` koşulu tutmazsa hata verir. `cpToUtf16`, ofset `[0, kod noktası sayısı]` dışındaysa hata verir. `utf16ToCp`, ofset `[0, UTF-16 uzunluğu]` dışındaysa ya da bir vekil çiftin (surrogate pair) ortasına düşüyorsa hata verir.
- **Âyet sırası** (A24). `ayahIndex` değeri `unit.ayah_first` ve `quran_word.ayah_index` sütunlarının sayısıdır. Âyet sayıları üretilmiş tablodan gelir. `createOffsetMap` ve âyet sırası işlevleri yalnız TypeScript paketindedir.

| Çapa | Yerel | Web (Faz 5'te kesinleşir) |
|---|---|---|
| `q:2:255` | `mutalaa://q/2/255` | `/kuran/2/255` |
| `q:2:255:3-7` | `mutalaa://q/2/255/3-7` | `/kuran/2/255?k=3-7` |
| `q:2:255-257` | `mutalaa://q/2/255-257` | `/kuran/2/255-257` |
| `konu:tevhid` | `mutalaa://konu/tevhid` | `/konu/tevhid` |
| `meal:elmalili:2:255` | `mutalaa://meal/elmalili/2/255` | `/meal/elmalili/2#255` |
| `tf:elmalili:2-255-257:p3` | `mutalaa://tf/elmalili/2-255-257/p3` | `/tefsir/elmalili/2/255#p3` |
| `rn:sozler:soz-10:hakikat-3:p4@120-184` | `mutalaa://rn/sozler/soz-10/hakikat-3/p4?aralik=120-184` | `/risale/sozler/soz-10/hakikat-3#p4` |
| `h:buhari:52` | `mutalaa://h/buhari/52` | `/hadis/buhari/52` |

Web rotaları raporun önerdiği `/kuran/[sure]/[ayet]`, `/meal/[meal]/[sure]`, `/tefsir/elmalili/[sure]/[ayet]` ve `/risale/[kitap]/[bolum]` listesine dayanır ([araştırma raporu](../09-kaynakca.md)).

**Python ve C# karşılıkları.** Aynı davranış üç dilde yazılır ve ortak test vektörleriyle kilitlenir.

| İşlev | TypeScript | Python (`pipeline/src/mutalaa_pipeline/anchor/capa.py`) | C# (`Mutalaa.Domain/Anchors`) |
|---|---|---|---|
| Ayrıştırma | `parse`, `tryParse` | `parse(s)`, `try_parse(s)` | `AnchorRef.Parse(s)`, `TryParse(s, out r)` |
| Biçimleme | `format(r)` | `format(r)`, `str(r)` | `r.ToString()` |
| Sıralama | `compare(a, b)` | `sort_key(r)` | `IComparable<AnchorRef>` |
| Kapsama | `contains(a, b)` | `contains(a, b)` | `a.Contains(b)` |
| Rota | `toRoute`, `fromRoute` | `to_route(r, hedef, sema?)` | `r.ToRoute(hedef, sema?)` |
| Birim | `unitOf(r)` | `unit_of(r)` | `r.UnitOf()` |
| Depolama biçimi | `toUnitSpan(r)` | `to_unit_span(r)` | `r.ToUnitSpan()` |
| Kapsanan âyetler | `coveredAyahs(r)` | `covered_ayahs(r)` | `r.CoveredAyahs()` |

Python'da değişmez `dataclass(frozen=True)`, C#'ta `sealed record` kullanılır. C# tarafı EF Core değer dönüştürücüsüyle `text` sütunlarına eşlenir ([Editoryal veritabanı](./02-editoryal-veritabani.md)).

```text
shared/test-vectors/            input → expected
  anchors/valid.jsonl           çapa dizesi → nesne (ref), kanonik dize (canonical), birim işlevlerinin sonucu
  anchors/invalid.jsonl         dize → hata kodu (öncelik bölüm 2)
  anchors/compare.jsonl         [a, b] → -1, 0 ya da 1
  anchors/contains.jsonl        [dış, iç] → true ya da false
  anchors/route.jsonl           çapa (isteğe bağlı şema) → yerel ve web rota
  offsets/offsets.jsonl         metin → kod noktası ↔ UTF-16, snapSpan
  content-hash/hash.jsonl       metin → content_hash (bölüm 7)
```

Dosyalar JSONL'dir; her satır `id`, `input`, `expected` ve isteğe bağlı `note` alanlarını taşır ([Proje yapısı](../02-mimari/03-proje-yapisi.md) §1.2). Aşağıdaki örnek okunsun diye satırlara bölünmüştür, dosyada tek satırdır.

```json
{ "id": "an-0007",
  "input": "rn:sozler:soz-10:hakikat-3:p4@120-184",
  "expected": { "ref": { "anchor": { "t": "rn", "yol": ["sozler", "soz-10", "hakikat-3"], "p": 4 },
                         "span": { "start": 120, "end": 184 } },
                "canonical": "rn:sozler:soz-10:hakikat-3:p4@120-184" },
  "note": "Risale paragrafı, kod noktası aralığı" }
```

CI üç test koşucusunu aynı dosyalarla çalıştırır. TypeScript vektörleri Hermes üzerinde de koşar ([Test stratejisi](../07-yayin/03-test-stratejisi.md)).

## 12. Sure adları ve insan yazımları

- Sure adlarının ve yazım varyantlarının tek kaynağı editoryal veritabanındaki `surah_alias` tablosudur ([Editoryal veritabanı](./02-editoryal-veritabani.md)). Onaylı satırlar `shared/data/sure-adlari.json` dosyasına (114 kayıt) dışa aktarılır. Varyantlar geniş arama anahtarıyla normalize edilmiş biçimde tutulur ([Arama](./05-arama-fts5.md)).

```json
{ "no": 2, "ad": "Bakara", "ad_ar": "البقرة", "ayet_sayisi": 286,
  "varyantlar": ["bakara", "el bakara", "sure i bakara", "bakara suresi"] }
```

- `alias_key` A05 geniş anahtarıdır: Türkçe yazımlarda `normalize_tr(…, "genis")`. Arapça adlarda bu işlev boş döner (Arapça harfler tanınmaz); Arapça adaylarda `alias_key` A05'in `normalize_ar` işleviyle hesaplanır (114 `ad_ar` benzersiz anahtar verir). Hat boş `alias_key` üretmez, hata verir. Kesme işaretinin geniş anahtardaki davranışı ve etkisi Açık soru (ÇŞ-10).
- Üretilen kopyalar: `packages/anchors/src/generated/sure-adlari.ts`, hattın Python modülü, C# kopyası (`server/Mutalaa.Domain/Anchors/SureAdlari.g.cs`; depodaki `AyetSayilari.g.cs` kalıbı, gömülü kaynak değil) ve `core` paketindeki `sure` tablosu (arama kutusunda "Bakara 255" yazımı için).
- Metin içindeki açık atıflar ("(Bakara Sûresi, 255)", "Âl-i İmrân: 7") için rapor, İncil Pasaj Referans Ayrıştırıcısı'nı örnek alan küçük bir gramer ve bu tabloyu önerir. O ayrıştırıcı adları en uzun eşleşmeden başlayarak arar ve ham metinde yanlış pozitif verebileceğini yazar ([Bible Passage Reference Parser](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser)). Ayrıntı [İktibas tespiti](../05-capraz-referans/02-iktibas-tespiti.md) dosyasında.
- Notlarda bağlantı `[[q:2:255]]` biçimindedir. Not düzenleyicisi "Bakara 255" yazımını kayıtta kanonik çapaya çevirir. Eski plandaki `[[Q 2:255]]` ve `[[R Sözler.13.42]]` biçimleri içe aktarımda bu biçime dönüştürülür (`quran-app-docs/04-okuma/04-reading-symmetry.md`).

## 13. Açık sorular

| No | Konu | Durum |
|---|---|---|
| ÇŞ-1 | QUL ve QUD kelime numaralandırmasının QAC konumuyla farkları (QAC için eşleme tablosu yok: [K-43](../00-ozet/02-karar-defteri.md#k-43--kuran-yapı-verisi-kelime-numarası-işaret-tablosu-ve-aday-satırları) madde 1, [BÇ-32](../10-claude-code/07-belge-celiskileri.md) çözüldü) | Açık soru (A27, SK-5) |
| ÇŞ-3 | ~~Hadis numara sistemi ve alt numaralar (`2564a`); gramere harf soneki eklenmesi.~~ Karar ([K-53](../00-ozet/02-karar-defteri.md#k-53--hadis-hatları-metin-değişmezliği-kalıcı-hadis-kimliği-ve-arapça--türkçe-eşleme) madde 2 ve 5): kimlik baskı numarasından ayrıdır; kesirli kayıt tabanın sonundan yeni numara alır; gramer değişmez | Çözüldü (14 Aralık 2026) |
| ÇŞ-4 | Haşiye ve tefsir sure girişi adlandırması (`hasiye-{n}`, `sure-{n}-giris`) | Öneri |
| ÇŞ-5 | Yeniden çapalama eşiği (0,85) ve cihazda yaklaşık eşleşme algoritmasının kitaplık seçimi | Doğrulanacak |
| ÇŞ-6 | Mod A satır düzeni verisinin kaynağı ve sürümü | Çözüldü (30 Aralık 2026, [K-59](../00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)): `medine-604-duzen`, [`zonetecde/mushaf-layout`](https://github.com/zonetecde/mushaf-layout) commit `421e9eaa991897ecd50d7abb79160651a45976d3` |
| ÇŞ-7 | Web rotaları | Faz 5'te kesinleşir |
| ÇŞ-8 | Konu düğümlerinin slug listesi ve tabloları (v1.x) | Açık soru |
| ÇŞ-9 | Çapa API ayrıntıları (hata önceliği, sıralama, birim ve rota işlevleri, ilk kayıt sırası) | Çözüldü (2026-10-24, [K-35](../00-ozet/02-karar-defteri.md#k-35--çapa-api-ayrıntıları)) |
| ÇŞ-10 | `alias_key` ve kesme işareti: A05 geniş anahtarı kesme işaretini ayırıcı sayar (`A'raf` → `a`, `Ra'd` → `ra`, `Ma'un` → `ma`); gerçek veride sure 7 (A'raf) ve 87 (A'lâ) aynı anahtarı verir. Hat bu yüzden sure 7'de apostrofsuz "Araf" yazımını `diger_ad` adayı olarak ayrı üretir. A18 ayrıştırıcısı bunu dikkate almalı ya da kesme kuralı `/karar` ile ele alınmalı. Arapça `alias_key` tanımı (§12) bu maddeyle birlikte kayıtlıdır. Çözüldü (2026-11-13, [K-51](../00-ozet/02-karar-defteri.md#k-51--bağlantı-katmanı-ofsetli-tabloların-korunması-otomatik-türkçe--kök-onayı-değerlendirme-setleri-ve-yayın-kapısı) madde 4): A05 değişmez; atıf ayrıştırıcısı önce dar anahtarı (kesme işareti korunur) en uzun eşleşmeyle arar, geniş anahtar yalnız tek sureye çıkıyorsa kullanılır; Arapça `alias_key` `normalize_ar` çıktısıdır | Çözüldü ([BÇ-44](../10-claude-code/07-belge-celiskileri.md), 2026-11-13) |

## İlgili dosyalar

- [Karar defteri](../00-ozet/02-karar-defteri.md) · [Sözlük](../00-ozet/03-sozluk.md)
- [Editoryal veritabanı](./02-editoryal-veritabani.md) · [İçerik paketleri](./03-icerik-paketleri.md) · [Kullanıcı verisi ve senkron](./04-kullanici-verisi-ve-senkron.md) · [Arama (FTS5)](./05-arama-fts5.md)
- [Bağlantı modeli](../05-capraz-referans/01-baglanti-modeli.md) · [İktibas tespiti](../05-capraz-referans/02-iktibas-tespiti.md)
- [Kaynaklar](../04-icerik/01-kaynaklar.md) · [İçerik hattı](../04-icerik/02-icerik-hatti.md) · [Risale hazırlığı](../04-icerik/05-risale-hazirligi.md) · [Hadis hazırlığı](../04-icerik/04-hadis-hazirligi.md)
- [Mobil mimari](../06-mobil/01-mobil-mimari.md) · [Okuma deneyimi](../01-urun/02-okuma-deneyimi.md) · [Yayın süreci](../07-yayin/01-yayin-sureci.md)
