// Turkish texts of the developer screen. They are here and not in lib/i18n: a public build replaces this folder
// with empty.ts, so none of them reaches users (test/node/bundle.test.mjs reads two of them from this file).
export const texts = {
  moduller: 'Yerel modül denetimi',
  // Library names, shown as they are.
  modul: {
    reanimated: 'Reanimated',
    gesture: 'Gesture Handler',
    nativewind: 'NativeWind',
  },
  durum: {
    tamam: 'tamam',
    hata: 'hata',
    bekliyor: 'bekliyor',
  },
  bos: 'boş',
  animasyonOynat: 'Animasyonu oynat',
  surukle: 'Yana sürükle',
  hataUret: 'Hata üret',
  sentryNotu: "Sentry: dev'de kapalı (A32/A33)",
  yaziTipleri: 'Yazı tipi örnekleri',
  vitrinAc: 'Tasarım vitrini',
  // Synthetic sample sentences for the font check; not content.
  ornek: {
    uzunParagraf:
      'Deneme paragrafı 1: Bu paragraf yalnız yazı tipi denemesi için yazılmıştır. Pijamalı hasta yağız şoföre çabucak güvendi. İĞDIR, ışık, IŞIK, istanbul, İSTANBUL, âlim, îman, sükût, ÂÎÛ. Satırlar uzadıkça harf aralığı, satır yüksekliği ve sözcük bölünmesi gözle denetlenir. 0123456789.',
    kisaSatir: 'Deneme satırı: çğıİöşü ÇĞIİÖŞÜ âîû',
    karisikOnce: 'Deneme paragrafı 2: Türkçe metnin içinde Arapça bir parça',
    karisikSonra: 've ardından yine Türkçe metin gelir.',
  },
} as const;
