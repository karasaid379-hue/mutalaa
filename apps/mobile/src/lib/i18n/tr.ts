// Turkish interface texts (A21.6; Mobil mimari 14). Screens hold no Turkish string of their own: they call t().
export const tr = {
  'genel.hazirlaniyor': 'Hazırlanıyor',
  'genel.okumayaDon': 'Okumaya dön',
  'tab.oku': 'Oku',
  'tab.kutuphane': 'Kütüphane',
  'tab.ara': 'Ara',
  'tab.defterim': 'Defterim',
  'tab.ayarlar': 'Ayarlar',
  'hata.baslik': 'Bir hata oluştu',
  'hata.yenidenDene': 'Yeniden dene',
  'hata.yenidenYukle': 'Uygulamayı yeniden yükle',
  'hata.kutuphaneyeGit': "Kütüphane'ye git",
  'bulunamadi.aciklama': 'Aradığınız sayfa bulunamadı.',
  'bulunamadi.aradaDene': "Ara'da dene",
} as const;

export type MessageKey = keyof typeof tr;
