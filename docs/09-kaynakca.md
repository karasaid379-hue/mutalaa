# Kaynakça

> **Sürüm:** 1.5 · **Tarih:** 30 Aralık 2026 · **Durum:** Taslak
> **Bağlı kararlar:** [K-59](00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26) · [K-57](00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) · [K-42](00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) · [K-23](00-ozet/02-karar-defteri.md#k-23--doküman-yeri)

Bu liste Ekim 2026 araştırma raporundaki bağlantılardan seçildi. İki Expo belge sayfası (FileSystem ve Font) raporda yok; mobil dosyalarında kullanıldıkları için eklendi. Notlar kaynakların araştırma tarihindeki hâlini özetler; bir olgu kullanılmadan önce kaynak yeniden açılır. Eski plan dosyaları `quran-app-docs/` altında arşivdedir ve burada listelenmez.

## 1. Veri kaynakları

### Kur'an metni, fontlar, düzenler

- [Tanzil indirme sayfası](https://tanzil.net/download/). Uthmani ve Simple Clean metin dosyalarının indirme seçenekleri ve bildirim bloğu (okuma 28 Ekim 2026).
- [KFGQPC Uthmanic Hafs v0.09 font dosyası](https://raw.githubusercontent.com/mustafa0x/qpc-fonts/f93bf5f3/various-woff2/UthmanicHafs1%20Ver09.woff2). Hafs Kur'an yazı tipi dosyası; Mushaf C için incelenen aday. Dağıtım izni belirsiz olduğu için kullanılmaz ([K-57](00-ozet/02-karar-defteri.md#k-57--okuyucu-a24) madde 10).
- [QCF_P001 sayfa fontu](https://raw.githubusercontent.com/mustafa0x/qpc-fonts/f93bf5f3/mushaf-woff2/QCF_P001.woff2). QPC sayfa yazı tipi örneği (1. sayfa). Dağıtım izni belirsiz olduğu için kullanılmaz ([K-59](00-ozet/02-karar-defteri.md#k-59--mushaf-a-a26)).
- [DigitalKhatt Old Madina](https://github.com/DigitalKhatt/oldmadinafont). Mushaf A'nın yazı tipi; SIL OFL 1.1 (okuma 30 Aralık 2026).
- [QF sayfa düzeni](https://api-docs.quran.foundation/docs/tutorials/fonts/page-layout/). Dokuz mushaf düzeni; Türk düzeni yok.
- [QF ses](https://api-docs.quran.foundation/docs/sdk/audio/). Âyet zaman damgaları ve kelime segmentleri.
- [QUL mushaf düzenleri](https://qul.tarteel.ai/mushaf_layouts). 31 düzen; Türk düzeni yok.
- [Âyet berkenar (Küre Ansiklopedi)](https://kureansiklopedi.com/tr/detay/ayet-berkenar-a2f19). Türk sayfa düzeninin ilkesi.

### Morfoloji, kelime ve konu verisi

- [QAC SSS](https://corpus.quran.com/faq.jsp). Doğruluk tahmini ve kelime sayısı.
- [QAC indirme](https://corpus.quran.com/download/). Morfoloji dosyalarının indirme sayfası.
- [QUL lemma verisi](https://qul.tarteel.ai/resources/morphology/75). `lemmas` ve `word_lemmas` tabloları.
- [QUL kaynakları](https://qul.tarteel.ai/resources). Benzer âyet ve müteşâbih kayıtları.
- [QUL konu dizini](https://qul.tarteel.ai/resources/ayah-topics/45). 2.512 başlıklı hiyerarşik dizin.
- [QuranWBW](https://legacy.quranwbw.com/2). Kelime kelime anlam gösterimi örneği.
- [hablullah/data-quran](https://github.com/hablullah/data-quran). Kelime çevirileri veri seti.
- [kaikki (Wiktionary dökümü)](https://kaikki.org/dictionary/Turkish/meaning/e/eh/ehlî.html). Türkçe kelimeden Arapça köke etimoloji örneği.
- [ZemberekDotNet](https://github.com/JnRMnT/ZemberekDotNet). .NET içinde Türkçe lemmatizasyon.

### Meal, tefsir ve kitaplar

- [Hak Dini Kur'an Dili (Küre)](https://kureansiklopedi.com/tr/detay/hak-dini-kuran-dili-2). Yazım sözleşmesi ve 1935–39 baskısı.
- [Hasan Basri Çantay (Küre)](https://kureansiklopedi.com/tr/detay/cantay-hasan-basri). Hayatı ve meali.
- [Ömer Nasuhi Bilmen (Küre)](https://kureansiklopedi.com/tr/detay/bilmen-omer-nasuhi). Hayatı ve eserleri.
- [Kâmil Miras (Küre)](https://kureansiklopedi.com/tr/detay/miras-kamil). Tecrîd-i Sarîh tercümesi ve ciltleri.
- [et-Tecrîdü's-sarîh (Küre)](https://kureansiklopedi.com/tr/detay/et-tecridus-sarih). Naim'in ciltleri, III. cildin yayımı ve Miras'ın payı (Hansu, 20.11.2024).
- [Babanzâde Ahmed Naim (TDV İA)](https://islamansiklopedisi.org.tr/babanzade-ahmed-naim). Tecrîd çevirisinde "ilk üç cilt".
- [Hak Dini Kur'an Dili (TDV İA)](https://islamansiklopedisi.org.tr/hak-dini-kuran-dili). 1935–1939 baskısı; 1960 ve 1971 ofset baskıları.
- [Johanna Pink, GloQur](https://gloqur.de/?p=2195). Elmalılı metninin aktarımı ve adıyla satılan meal.
- [Zebîdî (TDV İA)](https://islamansiklopedisi.org.tr/zebidi-ahmed-b-ahmed). Tecrîd-i Sarîh'in Arapça yazarı; vefatı 893/1488.
- [Ahmed Cevdet Paşa (Kültür ve Turizm Bakanlığı)](https://www.ktb.gov.tr/EN-118064/ahmed-cevdet-pasa.html). Kısas-ı Enbiyâ ve 1973 sadeleştirmesi.
- [Mevlid (TDV İA)](https://islamansiklopedisi.org.tr/mevlid--suleyman-celebi). Tenkitli neşirler; Latin harfli baskıların güvenilirliği.
- [QuranEnc Türkçe çeviri](https://quran.islamcontent.com/en/turkish_shaban/112). Türkçe çeviri örneği.
- [Quranpedia](https://quranpedia.net/). Klasik Arapça tefsir dökümleri.
- [OpenITI (Zenodo)](https://zenodo.org/records/3082463). Arapça klasik metin külliyatı.
- [Tibyân ve Mevâkib baskıları (SDÜ kaydı)](https://opact.sdu.edu.tr/vufind/Record/7755/Description). 1899–1906 Osmanlıca baskılar.

### Risale-i Nur

- [Risale-i Nur Külliyatı (TDV İA)](https://islamansiklopedisi.org.tr/risale-i-nur-kulliyati). Külliyatın yapısı ve müellif bilgisi.
- [alitekdemir/Risale-i-Nur-Diyanet](https://github.com/alitekdemir/Risale-i-Nur-Diyanet). Asıl nüsha metninin kopyası; 15 kitap klasörü.
- [Aynı deponun README dosyası](https://raw.githubusercontent.com/alitekdemir/Risale-i-Nur-Diyanet/master/README.md). Kaynak açıklaması.
- [Risale-i Nur Kelime-Frekans](https://github.com/alitekdemir/Risale-i-Nur-Kelime-Frekans). Kelime sıklık verisi.
- [Redhouse 1890 sözlüğü (HathiTrust)](https://catalog.hathitrust.org/Record/001771732). Lügat kaynağı.
- [Risale maddesi (TDV İA, PDF)](https://cdn2.islamansiklopedisi.org.tr/dosya/35/C35011446.pdf). Dört ana mecmuanın 130 parçası.
- [14 ciltlik büyük boy baskı (kitapyurdu)](https://www.kitapyurdu.com/kitap/risalei-nur-kulliyati-buyuk-boy-14-cilt-takim/429602.html). 7.550 sayfalık ölçek.

### Lügat ve tarama kaynakları

- [Redhouse (TDV İA)](https://islamansiklopedisi.org.tr/redhouse-sir-james-william). Redhouse ve sözlüğü.
- [Lugat-ı Nâcî (TDV İA)](https://islamansiklopedisi.org.tr/lugat-i-naci). Yayın tarihleri ve 1322 baskısı.
- [Müstecâbîzâde İsmet Bey (TDV İA)](https://islamansiklopedisi.org.tr/mustecabizade-ismet-bey). Lugat-ı Nâcî'nin müellifi.
- [Tâhirülmevlevî (TDV İA)](https://islamansiklopedisi.org.tr/tahirulmevlevi). Lugat-ı Nâci'nin 1322 baskısındaki düzenleme.

### Ses ve hadis

- [Quranic Universal Audio (QUD) v4.0.0](https://github.com/QUD-Technologies/quranic-universal-audio/releases/tag/v4.0.0) ve [NOTICE](https://raw.githubusercontent.com/QUD-Technologies/quranic-universal-audio/main/NOTICE.md). 102 kayıt için âyet ve kelime zamanlaması; NOTICE kaynağın kendi bildirimidir (okuma 30 Ekim 2026).
- [MP3Quran API](https://www.mp3quran.net/eng/api). Sure başına MP3, `ayat_timing` âyet zamanlaması (okuma 30 Ekim 2026).
- [Tarteel QUL kayıt belgesi](https://qul.tarteel.ai/resources/recitation/118/docs). Tarteel kayıtları ve `audio-cdn.tarteel.ai` adresindeki sure dosyaları.
- [Quran Foundation quickstart](https://api-docs.quran.foundation/docs/quickstart/), [Content OpenAPI v4](https://api-docs.quran.foundation/openAPI/content/v4.json) ve [Content Sync](https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/). Prelive yalnız Fâtiha ve Bakara; ses uçları ve 7 günlük eşitleme. Anahtar isteyen içerik kaynağı seçilmediği için v1 kataloğu QF'ye bağlı değildir ([K-42](00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 2; [Ses kaynağı araştırması](06-mobil/04-ses-kaynak-arastirmasi.md) §3.5).
- [Maqra](https://github.com/Abdalla-Eldoumani/maqra) ve [EveryAyah](https://everyayah.com/). EveryAyah'ın bayt bayt kopyası ve âyet başına dosya düzeni; kullanılmıyor (K-41).
- [quran_android](https://github.com/quran/quran_android), [quran-ios](https://github.com/quran/quran-ios) ve [quran.com ön yüzü](https://github.com/quran/quran.com-frontend-next). Gapless ses, zamanlama veritabanı ve dosya × kare deseni.
- [Assabile en iyi sesler](https://www.assabile.com/quran/best-voices), [tvQuran](https://www.tvquran.com/) ve [Way2Quran](https://way2quran.com/reciters). Okuyucu popülerliği; ölçüm türleri birbirinden farklıdır ([Ses kaynağı araştırması](06-mobil/04-ses-kaynak-arastirmasi.md) §4.2).
- [fawazahmed0 hadith-api editions.json](https://raw.githubusercontent.com/fawazahmed0/hadith-api/1/editions.json). Kaynağı belgelenmemiş Türkçe koleksiyonlar.
- [AhmedBaset/hadith-json README](https://raw.githubusercontent.com/AhmedBaset/hadith-json/main/README.md). Sunnah.com'dan kazınmış 50.884 hadis.
- [Sunnah.com geliştirici sayfası](https://sunnah.com/developers). Anahtarlı ve kısmi API; anahtar isteyen içerik kaynağı seçilmez ([K-42](00-ozet/02-karar-defteri.md#k-42--kaynak-ilkesi-ve-kalite-temelli-görünürlük) madde 2).

### İncil yazılımlarının veri setleri

- [STEPBible-Data](https://github.com/STEPBible/STEPBible-Data). Sözlüksel anahtarlar ve tipli varlıklar.
- [OpenBible bağlantıları (Hugging Face)](https://huggingface.co/datasets/NuBerea/openbible). Oylarla puanlanmış bağlantı seti.

## 2. Teknoloji sürümleri

### Sürümler ve yaşam döngüsü

- [.NET destek politikası](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core). .NET 10 LTS 14 Kasım 2028'e kadar; .NET 8 ve 9 10 Kasım 2026'da biter.
- [Azure AD B2C SSS (Microsoft Learn)](https://learn.microsoft.com/en-my/azUre/active-directory-b2c/faq). 1 Mayıs 2025'ten beri yeni müşteriye satılmıyor.
- [Expo SDK 56](https://expo.dev/changelog/sdk-56). Asgari iOS 16.4.
- [Expo SDK 57](https://expo.dev/changelog/sdk-57). React Native 0.86, React 19.2.
- [Expo SDK 58 beta](https://expo.dev/changelog/sdk-58-beta). React Native 0.88 RC; expo-sqlite'tan libSQL'in kaldırılması.
- [Expo değişiklik günlüğü](https://expo.dev/changelog). SDK durumu ve araçlar.
- [React Native 0.82](https://reactnative.dev/blog/2025/10/08/react-native-0.82). Yalnız Yeni Mimari.
- [Next.js 16.4](https://nextjs.org/blog/next-16-4). React 19.3, `ensureStatic`.
- [PostgreSQL 19 sürüm notları](https://www.postgresql.org/docs/19/release-19.html). 19'un ilk sürüm adayı.
- [NativeWind v5 kurulumu](https://www.nativewind.dev/v5/getting-started/installation). v5'in üretim için hazır olmaması.

### Kitaplıklar, veri ve arama

- [expo-audio](https://docs.expo.dev/versions/latest/sdk/audio/). Arka plan, kilit ekranı, oynatma listesi; aralık döngüsü yok.
- [expo-audio v58](https://docs.expo.dev/versions/v58.0.0/sdk/audio/), [expo-audio CHANGELOG](https://github.com/expo/expo/blob/sdk-58/packages/expo-audio/CHANGELOG.md) ve [expo-file-system v58](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/). `AudioPlaylist` kilit ekranı, `createDownloadTask`, `file.digest` (okuma 30 Ekim 2026).
- [Expo SQLite (SDK 58 belgesi)](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite.md). Web derlemesinde FTS yok.
- [Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/). Belge ve önbellek klasörleri, indirme görevleri, dosya özeti (mobil dosyalarından).
- [expo-font](https://docs.expo.dev/versions/latest/sdk/font/). Fontların derleme anında gömülmesi ve çalışma anında yüklenmesi (mobil dosyalarından).
- [SQLite FTS5](https://sqlite.org/fts5.html). Tokenizer, önek indeksi, bm25.
- [expo-sqlite ve Drizzle (React Native Relay)](https://reactnativerelay.com/article/building-offline-first-react-native-apps-2026-expo-sqlite-drizzle-orm-sync-strategies). Canlı sorgular ve göçler.
- [react-native-track-player](https://github.com/doublesymmetry/react-native-track-player). v5 ticari kullanımda ücretli, v4 donduruldu.
- [React Native Reusables](https://github.com/founded-labs/react-native-reusables). Bileşen kitaplığı.
- [PostgreSQL metin arama yapılandırmaları](https://docs.w3cub.com/postgresql~18/textsearch-psql). `turkish` ve `arabic`.
- [Orama dil desteği](https://docs.orama.com/open-source/supported-languages). Türkçe ve Arapça gövdeleyiciler.
- [Quran.com GitHub](https://github.com/quran). Web ve mobil kod tabanları.

### Maliyet ve barındırma

- [Cloudflare R2 fiyatlandırma](https://developers.cloudflare.com/r2/pricing). Depolama 0,015 $/GB-ay, veri çıkışı ücretsiz.
- [Hetzner Haziran 2026 zammı (PrivateDevOps)](https://privatedevops.com/news/hetzner-june-2026-cloud-price-increase-what-to-do). CX23 aylık fiyatı.
- [Supabase fiyatları (Toolradar)](https://toolradar.com/blog/supabase-pricing-2026). Rapordaki maliyet tablosunun girdisi.

### Yapay zekâ ve gömme modelleri

- [Claude fiyatlandırma](https://platform.claude.com/docs/en/about-claude/pricing). Haiku 5.5 token fiyatları.
- [Gömme modeli karşılaştırması (wz-it)](https://wz-it.com/en/blog/best-embedding-models-german/). Qwen3-Embedding ve BGE-M3 puanları.
- [EmbeddingGemma (Google)](https://developers.googleblog.com/introducing-embeddinggemma/). Cihazda çalışabilen gömme modeli.

## 3. Tasarım ve erişilebilirlik

- [Apple HIG: Erişilebilirlik](https://developer.apple.com/design/human-interface-guidelines/accessibility). Dokunma hedefi, kontrast, %200 büyütme, Hareketi Azalt.
- [Apple HIG: Sağdan sola](https://developer.apple.com/design/human-interface-guidelines/right-to-left). Gezinme denetimlerinin çevrilmesi; Arapça boyut dengesi.
- [NN/g: Alt sayfalar](https://www.nngroup.com/articles/bottom-sheet/). Modal olmayan alt sayfa kuralları.
- [NN/g: Yaşlı kullanıcılar](https://www.nngroup.com/articles/usability-for-senior-citizens/). Büyük yazı, kullanıcı denetiminde boyut, yüksek kontrast.
- [W3C: Satır içi çift yönlü işaretleme](https://www.w3.org/International/articles/inline-bidi-markup/). Türkçe içinde Arapça dizilerin işaretlenmesi.
- [Literata](https://github.com/googlefonts/literata). Gövde fontu.
- [google/fonts: Literata](https://github.com/google/fonts/tree/main/ofl/literata). Türkçe harf kapsamı.
- [google/fonts: Amiri Quran](https://github.com/google/fonts/tree/main/ofl/amiriquran). Kur'an fontu; Türkçe Latin harfi yok.
- [google/fonts: Noto Naskh Arabic](https://github.com/google/fonts/tree/main/ofl/notonaskharabic). Metin içi Arapça.
- [google/fonts: Scheherazade New](https://github.com/google/fonts/tree/main/ofl/scheherazadenew). Türkçe harfleri eksik; Türkçe metinde kullanılmaz.
- [İznik çinisi (Wikipedia)](https://en.wikipedia.org/wiki/Iznik_pottery). Paletin tarihsel sırası.
- [Quran.com açık tema](https://github.com/quran/quran.com-frontend-next/blob/production/src/styles/themes/_light.scss). Turkuaz vurgunun düşük kontrastı.
- [Quran.com okuyucu tipleri](https://github.com/quran/quran.com-frontend-next/blob/production/types/QuranReader.ts). Okuma modları.
- [Quran.com font klasörü](https://github.com/quran/quran.com-frontend-next/tree/production/public/fonts/quran/hafs). V1, V2, V4 set boyutları.
- [Quran.com örnek âyet verisi](https://github.com/quran/quran.com-frontend-next/blob/production/src/utils/sample-verse.json). Glif kod noktalarının gerçek metin olmaması.
- [Quran.com tekrar makinesi](https://github.com/quran/quran.com-frontend-next/blob/production/src/xstate/actors/repeatMachine/repeatMachine.ts). XState ile tekrar ve bekleme çarpanı.
- [Quran for Android QuranInfo.kt](https://github.com/quran/quran_android/blob/main/common/data/src/main/java/com/quran/data/core/QuranInfo.kt). Sağdan sola sayfalama.
- [Kindle Word Wise (Amazon)](https://press.aboutamazon.com/2014/11/new-features-for-kindle-e-readers-now-available). Lügat yoğunluğu ayarına örnek.

## 4. Rakip ve örnek ürünler

### Türkiye

- [vavtv Kur'an-ı Kerim](https://www.vavtv.com.tr/kurani-kerim). Dinleme odaklı okuyucu; Türk hafızlar.
- [vavtv ana sayfa](https://www.vavtv.com.tr/). "Kaynaklarda Ara" kutusu.
- [Diyanet Kur'an portalı](https://kuran.diyanet.gov.tr/mushaf). İkili bölme düzenleri; Kur'an + meal dönüşümü.
- [Diyanet derin bağlantı örneği](https://kuran.diyanet.gov.tr/mushaf/kuran-meal-1/fatiha-suresi-1/ayet-1/kuran-yolu-meali-5). URL'de düzen, sure, âyet ve meal.
- [e-Diyanet (Google Play)](https://play.google.com/store/apps/details?id=tr.gov.diyanet.mobileapp.dib&hl=tr). Okuma hedefi talebi.
- [Açık Kuran (Google Play)](https://play.google.com/store/apps/details?id=com.acikkuranrn). Kök ve kelime çalışması; çevrimdışı şikâyetleri.
- [Hayrat Kuran (App Store)](https://apps.apple.com/mx/app/kuran/id359590159). Faksimile mushaf; secde işaretleri.
- [Risale Online](https://risale.online/oku/kuran/fatiha?page=0). Sayfaya hizalı meal.
- [Feyzü'l-Furkân (App Store)](https://apps.apple.com/app/id378448713). Kendi fontu; okurken yer kaybı şikâyeti.
- [Kuran ve Meali](https://www.kuranvemeali.com/). Âyet başına URL ve meal kataloğu.
- [Organik trafik tahmini (Ahrefs)](https://ahrefstop.com/websites/kuranvemeali.com/competitors). Web rekabetinin ölçeği.
- [Hayrat Risale-i Nur](https://uygulama.risale.dev/). Lügat, vurgu, yapay zekâ özeti.
- [Sirâcünnûr](https://siracnur.com/). Toleranslı arama; 117 kitap.
- [Risale-i Nur Library (mwm.ai)](https://mwm.ai/apps/risalenl/6762213188). Risale-Arapça sözlük.
- [eRisale](https://www.erisale.com/). Mobilde kapatılmış yakınlaştırma.
- [Risale uygulaması yorum raporu (Kimola)](https://kimola.com/reports/unlock-insights-risale-i-nur-reading-program-feedback-report-google-play-tr-154638). Tasarım ve sayfa geçişi talepleri.

### Küresel

- [Quran.com ürün güncellemeleri](https://quran.com/tr/product-updates). Çalışma Modu ve 2026 özellikleri.
- [Quran.com Çalışma Modu](https://ssr.quran.com/explore/new-study-mode-on-quran-com). Sekmeli çalışma görünümü.
- [İslami uygulama karşılaştırması (Islamtics)](https://islamtics.com/?p=21176). Quran.com finansmanı; Muslim Pro fiyatı.
- [Tarteel (AppsHunter)](https://appshunter.io/ios/app/1391009396). Premium fiyatı.
- [Tanzil gezgini](https://tanzil.net:443/docs/quran_navigator). Üç meal gösterimi; çalma kapsamı.

### İncil yazılımları

- [Blue Letter Bible yardım](https://www.blueletterbible.org/help/using_blb.cfm). Âyet başına araç düğmesi.
- [BLB güncellenmiş TSK](https://blogs.blueletterbible.org/blb/2024/11/19/updated-tsk/). Bağlantılarda tam ifade eşleşmesi.
- [STEP](https://stepweb.atlassian.net/wiki/display/SUG/Quick+overview). Orijinal dildeki kelimenin geçtiği yerler.
- [Logos bağlantı setleri](https://support.logos.com/hc/en-us/articles/360036146912). Ortak kilometre taşıyla birlikte kaydırma.
- [Logos Exegetical Guide](https://support.logos.com/hc/en-us/articles/360016462852-Study-a-Passage-with-the-Exegetical-Guide?ssi=0). Bağlantı türleri.
- [Accordance Amplify](https://accordancefiles1.com/helpfiles/OSX13/content/topics/05_dd/amplify_resources_in_acc.htm). Seçili kelimeyi başka kaynakta arama.
- [YouVersion (BibleInYear)](https://bibleinyear.com/blog/youversion-bible-app). Okuma planları; bağışla finansman.

## 5. Yöntem ve akademik

- [Arapça normalizasyon (IAJIT 2022)](https://www.ccis2k.org/iajit/images/Year2022/No.4/20568.pdf). Hareke ve harf birleştirme reçetesi.
- [KITAB passim](https://kitab-project.org/methods/text-reuse). Metin yeniden kullanımı; Smith-Waterman hizalaması.
- [Kur'an referanslarının bağlamsal çıkarımı (NeurIPS 2025)](https://neurips.cc/virtual/2025/133031). Dil modeli ve kural karması.
- [Bible Passage Reference Parser](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser). Açık referans grameri örneği.
- [ijaza (PyPI)](https://pypi.org/project/ijaza/). Kademeli Kur'an alıntısı eşleştirme.
- [QUL tekrarlanan ifadeler](https://qul.tarteel.ai/morphology_phrases?page=61). Kalıp ifadelerin yanlış pozitif riski.
- [Risale-i Nur'un tefsirdeki yeri (RİNAP)](https://rinap.uskudar.edu.tr/uploads/site/6/content/files/risale-i-nurun-tefsirdeki-yeri-compressed.pdf). Âyet kullanım biçimleri; fihrist uyarısı.
- [Dil modeli destekli uzman etiketlemesi (protocols.io)](https://www.protocols.io/view/llm-assisted-expert-annotation-for-systematic-lite-4r3l2dw5jg1y/v1.pdf). İnsan ve model uyumu (κ).
- [QurSim (ACL Anthology)](https://aclanthology.org/L12-1051/). Âlim kaynaklı ilişkili âyet çiftleri.
- [Kur'an soru-cevapta kodlayıcılar (arXiv 2508.06971)](https://arxiv.org/html/2508.06971v2). BM25 ile karşılaştırma.
- [Reciprocal Rank Fusion (MS Learn)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking). Sonuç listelerini birleştirme.

## İlgili dosyalar

- [README](README.md) · [Karar defteri](00-ozet/02-karar-defteri.md) · [Sözlük](00-ozet/03-sozluk.md)
- [Kaynaklar](04-icerik/01-kaynaklar.md)
- [Yayın süreci](07-yayin/01-yayin-sureci.md) · [Gizlilik](07-yayin/02-gizlilik.md)
- [Fazlar](08-yol-haritasi/01-fazlar.md) · [Riskler](08-yol-haritasi/03-riskler.md)
