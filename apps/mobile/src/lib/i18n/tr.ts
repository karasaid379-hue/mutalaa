// Turkish interface texts (A21.6; Mobil mimari 14). Screens hold no Turkish string of their own: they call t().
// The reader is addressed as "sen". The texts of the developer screen are not here: they stay in its own folder,
// so that they do not reach a public build (features/dev-tools/texts.ts).
export const tr = {
  'genel.hazirlaniyor': 'Hazırlanıyor',
  'genel.okumayaDon': 'Okumaya dön',
  'tab.oku': 'Oku',
  'tab.kutuphane': 'Kütüphane',
  'tab.ara': 'Ara',
  'tab.defterim': 'Defterim',
  'tab.ayarlar': 'Ayarlar',
  'hata.baslik': 'Bir sorun oluştu',
  'hata.yenidenDene': 'Yeniden dene',
  'hata.yenidenYukle': 'Uygulamayı yeniden yükle',
  'hata.kutuphaneyeGit': "Kütüphane'ye git",
  'bulunamadi.aciklama': 'Aradığın sayfa bulunamadı.',
  'bulunamadi.aradaDene': "Ara'da dene",
  'ayarlar.gelistirici': 'Geliştirici',
  'genel.kapat': 'Kapat',
  'genel.geriAl': 'Geri al',
  'genel.acik': 'açık',
  'genel.kapali': 'kapalı',
  'genel.yuzde': '%{deger}',
  'rozet.dogrulanmamis': 'doğrulanmamış',
  // No slash: "1/5" can be read as a fraction or a date.
  'tab.konum': '{ad}, sekme {sira}, toplam {toplam}',
  // The reader. A surah without a name in the pack is called by its number.
  'okuyucu.sureAdi': '{ad} Sûresi',
  'okuyucu.sureSayisal': '{no}. sûre',
  'okuyucu.ayetSayisi': '{sayi} âyet',
  'okuyucu.cuz': 'Cüz {no}',
  'okuyucu.secdeAyeti': 'Secde âyeti',
  'okuyucu.ayetSonu': '{no}. âyet sonu',
  'okuyucu.sayfaDuyurusu': 'Sayfa {sayfa}, {aralik}',
  'okuyucu.tekAyet': '{ad} {ayet}',
  'okuyucu.ayetAraligi': '{ad} {ilk}–{son}',
  'okuyucu.sureAraligi': '{ilkAd} {ilk} – {sonAd} {son}',
  'okuyucu.sayfaGosterilemedi': 'Bu sayfa gösterilemedi.',
  // The top bar of the reader; without the juz while it is not known.
  'okuyucu.ustBaslik': '{sure} · Cüz {cuz} · s. {sayfa}',
  'okuyucu.ustBaslikCuzsuz': '{sure} · s. {sayfa}',
  'okuyucu.fihrist': 'Fihrist',
  'okuyucu.sonrakiSayfa': 'Sonraki sayfa',
  'okuyucu.oncekiSayfa': 'Önceki sayfa',
  'okuyucu.sayfaNo': 'Sayfa {no}',
} as const;

export type MessageKey = keyof typeof tr;
