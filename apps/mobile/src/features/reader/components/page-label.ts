// Names of surahs and of pages (A24.3). The names come from table `sure` of `core`; while it is empty a surah is called
// by its number. No name is written in the app.
import { tryParse } from '@mutalaa/anchors';
import type { AyahAddress, MealResult, SurahInfo } from '@mutalaa/reader-core';

import { t } from '@/lib/i18n';

export type Surahs = ReadonlyMap<number, SurahInfo>;

type Place = Pick<AyahAddress, 'sure' | 'ayet'>;

/** The name alone, for a range of ayahs or the top bar: the name of the pack or "2. sûre". */
export function surahShort(sure: number, surahs: Surahs): string {
  return surahs.get(sure)?.name || t('okuyucu.sureSayisal', { no: sure });
}

/** The name for the head of a surah: "… Sûresi" or "2. sûre". */
export function surahTitle(sure: number, surahs: Surahs): string {
  const name = surahs.get(sure)?.name;
  return name ? t('okuyucu.sureAdi', { ad: name }) : t('okuyucu.sureSayisal', { no: sure });
}

/** The first and the last ayah of a range, with the names of their surahs. */
export function rangeName(first: Place, last: Place, surahs: Surahs): string {
  const ad = surahShort(first.sure, surahs);
  if (first.sure !== last.sure) {
    return t('okuyucu.sureAraligi', {
      ilkAd: ad,
      ilk: first.ayet,
      sonAd: surahShort(last.sure, surahs),
      son: last.ayet,
    });
  }
  return first.ayet === last.ayet
    ? t('okuyucu.tekAyet', { ad, ayet: first.ayet })
    : t('okuyucu.ayetAraligi', { ad, ilk: first.ayet, son: last.ayet });
}

/**
 * What is said about a page when the pager comes to rest on it (Tasarım sistemi 6, PageView): the page and its first
 * and last ayah.
 */
export function pageAnnouncement(page: number, first: Place, last: Place, surahs: Surahs): string {
  return t('okuyucu.sayfaDuyurusu', { sayfa: page, aralik: rangeName(first, last, surahs) });
}

/** "2:255", the short form of an ayah. */
export const ayahRef = ({ sure, ayet }: Place): string => `${sure}:${ayet}`;

/** The label of a meal paragraph: its ayah, or "20:87–88" when ayahs share it. */
export function mealRef(ayah: Place, result: MealResult): string {
  if (result.state === 'birlesik') {
    const range = tryParse(result.range)?.anchor;
    if (range?.t === 'qa') return `${ayahRef(ayah)}–${range.son}`;
  }
  return ayahRef(ayah);
}
