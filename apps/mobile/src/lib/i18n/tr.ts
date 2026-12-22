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
  'ayarlar.gelistirici': 'Geliştirici',
  'gelistirici.moduller': 'Yerel modül denetimi',
  // Library names, shown as they are.
  'gelistirici.modul.reanimated': 'Reanimated',
  'gelistirici.modul.gesture': 'Gesture Handler',
  'gelistirici.modul.nativewind': 'NativeWind',
  'gelistirici.durum.tamam': 'tamam',
  'gelistirici.durum.hata': 'hata',
  'gelistirici.durum.bekliyor': 'bekliyor',
  'gelistirici.bos': 'boş',
  'gelistirici.animasyonOynat': 'Animasyonu oynat',
  'gelistirici.surukle': 'Yana sürükle',
  'gelistirici.hataUret': 'Hata üret',
  'gelistirici.sentryNotu': "Sentry: dev'de kapalı (A32/A33)",
  'gelistirici.yaziTipleri': 'Yazı tipi örnekleri',
  // Synthetic sample sentences for the font check; not content.
  'gelistirici.ornek.uzunParagraf':
    'Deneme paragrafı 1: Bu paragraf yalnız yazı tipi denemesi için yazılmıştır. Pijamalı hasta yağız şoföre çabucak güvendi. İĞDIR, ışık, IŞIK, istanbul, İSTANBUL, âlim, îman, sükût, ÂÎÛ. Satırlar uzadıkça harf aralığı, satır yüksekliği ve sözcük bölünmesi gözle denetlenir. 0123456789.',
  'gelistirici.ornek.kisaSatir': 'Deneme satırı: çğıİöşü ÇĞIİÖŞÜ âîû',
  'gelistirici.ornek.karisikOnce': 'Deneme paragrafı 2: Türkçe metnin içinde Arapça bir parça',
  'gelistirici.ornek.karisikSonra': 've ardından yine Türkçe metin gelir.',
} as const;

export type MessageKey = keyof typeof tr;
