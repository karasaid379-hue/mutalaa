// Names of surahs and of pages (A24.3). The names come from table `sure` of `core`; while it is empty a surah is called
// by its number. No name is written in the app.
import type { AyahAddress, SurahInfo } from '@mutalaa/reader-core';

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

/**
 * What is said about a page when the pager comes to rest on it (Tasarım sistemi 6, PageView): the page and its first
 * and last ayah.
 */
export function pageAnnouncement(page: number, first: Place, last: Place, surahs: Surahs): string {
  const ad = surahShort(first.sure, surahs);
  let aralik: string;
  if (first.sure !== last.sure) {
    aralik = t('okuyucu.sureAraligi', {
      ilkAd: ad,
      ilk: first.ayet,
      sonAd: surahShort(last.sure, surahs),
      son: last.ayet,
    });
  } else if (first.ayet === last.ayet) {
    aralik = t('okuyucu.tekAyet', { ad, ayet: first.ayet });
  } else {
    aralik = t('okuyucu.ayetAraligi', { ad, ilk: first.ayet, son: last.ayet });
  }
  return t('okuyucu.sayfaDuyurusu', { sayfa: page, aralik });
}
