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
} as const;

export type MessageKey = keyof typeof tr;
