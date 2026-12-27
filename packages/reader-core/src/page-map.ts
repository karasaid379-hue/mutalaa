// Pages of the Madani mushaf (K-57 items 3-4; Capa semasi 10). The page number is derived from page_map; it is never
// part of an anchor. A page is a range of whole ayahs, so the ayah index is enough to find it.
import { AYAH_TOTAL, ayahIndex, tryParse } from '@mutalaa/anchors';

export const MUSHAF_LAYOUT = 'medine-604';
export const PAGE_COUNT = 604;

/** Row of `page_map`, joined with `quran_word`: what the anchors point to. */
export interface PageMapRow {
  readonly page: number;
  readonly start_anchor: string;
  readonly end_anchor: string;
  /** quran_word.ayah_index of the start word; null when there is no such word. */
  readonly start_ayah: number | null;
  /** Number of the last word in the ayah of the end word; null when there is no such word. */
  readonly end_words: number | null;
}

/** Ayahs of a page: global order, both ends included. */
export interface PageRange {
  readonly page: number;
  readonly first: number;
  readonly last: number;
}

export type PageMapFault =
  /** The page number is not in 1..604. */
  | 'sayfa_no'
  | 'yinelenen_sayfa'
  /** Not a word anchor, or a word that does not exist. */
  | 'capa'
  | 'bolunen_ayet'
  | 'ters_aralik'
  /** Ayahs between two pages, or outside the first and the last page, are on no page. */
  | 'bosluk'
  | 'ortusme';

export type PageMapResult =
  | { readonly state: 'hazir'; readonly pages: readonly PageRange[] }
  | { readonly state: 'eksik'; readonly missing: readonly number[] }
  | { readonly state: 'bozuk'; readonly page: number; readonly reason: PageMapFault };

export function isPageNumber(page: number): boolean {
  return Number.isInteger(page) && page >= 1 && page <= PAGE_COUNT;
}

function wordOf(anchor: string): { index: number; word: number } | null {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q' || ref.ilk === undefined || ref.son !== undefined) return null;
  return { index: ayahIndex(ref.sure, ref.ayet), word: ref.ilk };
}

function rangeOf(row: PageMapRow): PageRange | PageMapFault {
  const start = wordOf(row.start_anchor);
  const end = wordOf(row.end_anchor);
  if (start === null || end === null || row.start_ayah !== start.index || row.end_words === null) {
    return 'capa';
  }
  if (start.word !== 1 || end.word !== row.end_words) return 'bolunen_ayet';
  if (start.index > end.index) return 'ters_aralik';
  return { page: row.page, first: start.index, last: end.index };
}

/**
 * Checks the rows of one layout; their order does not matter. `hazir` means that every word of the Quran is on exactly
 * one page. A fault in the rows that are there is reported before missing pages.
 */
export function readPageMap(rows: readonly PageMapRow[]): PageMapResult {
  const byPage = new Map<number, PageRange>();
  for (const row of rows) {
    const fault = (reason: PageMapFault) => ({ state: 'bozuk', page: row.page, reason }) as const;
    if (!isPageNumber(row.page)) return fault('sayfa_no');
    if (byPage.has(row.page)) return fault('yinelenen_sayfa');
    const range = rangeOf(row);
    if (typeof range === 'string') return fault(range);
    byPage.set(row.page, range);
  }

  const pages: PageRange[] = [];
  const missing: number[] = [];
  for (let page = 1; page <= PAGE_COUNT; page++) {
    const range = byPage.get(page);
    if (range === undefined) {
      missing.push(page);
      continue;
    }
    pages.push(range);
    // The first ayah that this page must start with; unknown after a missing page.
    const expected = page === 1 ? 1 : (byPage.get(page - 1)?.last ?? Number.NaN) + 1;
    if (range.first > expected) return { state: 'bozuk', page, reason: 'bosluk' };
    if (range.first < expected) return { state: 'bozuk', page, reason: 'ortusme' };
  }
  const last = byPage.get(PAGE_COUNT);
  if (last !== undefined && last.last !== AYAH_TOTAL) {
    return { state: 'bozuk', page: PAGE_COUNT, reason: 'bosluk' };
  }
  return missing.length > 0 ? { state: 'eksik', missing } : { state: 'hazir', pages };
}

/** Ayahs of a page; null for a number outside 1..604. */
export function pageRange(pages: readonly PageRange[], page: number): PageRange | null {
  return isPageNumber(page) ? (pages[page - 1] ?? null) : null;
}

/** Page of an ayah by its global order; null outside 1..6236. */
export function pageOfAyah(pages: readonly PageRange[], index: number): number | null {
  if (!Number.isInteger(index) || index < 1 || index > AYAH_TOTAL) return null;
  let low = 0;
  let high = pages.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (index <= (pages[middle]?.last ?? 0)) high = middle;
    else low = middle + 1;
  }
  return pages[low]?.page ?? null;
}
