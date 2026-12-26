import type { SettingsData } from './schema';

export const DEFAULT_SETTINGS: Readonly<SettingsData> = {
  theme: 'sistem',
  mushafRender: 'C', // needs no download (Mobil mimari 7.4)
  readingLayout: 'mushaf_meal',
  turnDirection: 'rtl',
  mealId: 'elmalili',
  panelsLinked: true,
  arabicScale: 1,
  turkishScale: 1,
  reciterId: null,
  hataRaporlari: true,
};
