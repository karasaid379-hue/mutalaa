import { ayahAt } from '@mutalaa/anchors';
import { describe, expect, it, test } from 'vitest';
import {
  isPageNumber,
  pageOfAyah,
  pageRange,
  readPageMap,
  type PageMapFault,
  type PageMapRow,
} from '../src/index.js';

const WORDS = 3;

function row(page: number, first: number, last: number): PageMapRow {
  const start = ayahAt(first);
  const end = ayahAt(last);
  return {
    page,
    start_anchor: `q:${start.sure}:${start.ayet}:1`,
    end_anchor: `q:${end.sure}:${end.ayet}:${WORDS}`,
    start_ayah: first,
    end_words: WORDS,
  };
}

/** Synthetic pages: ten ayahs each, the rest on the last one. */
const rows = Array.from({ length: 604 }, (_, i) =>
  row(i + 1, i * 10 + 1, i === 603 ? 6236 : (i + 1) * 10),
);
const changed = (page: number, change: Partial<PageMapRow>) =>
  rows.map((item) => (item.page === page ? { ...item, ...change } : item));

describe('readPageMap', () => {
  it('is ready when every ayah is on one page, whatever the order of the rows', () => {
    // text order: page 10 before page 2
    const shuffled = rows.toSorted((a, b) => (String(a.page) < String(b.page) ? -1 : 1));
    const result = readPageMap(shuffled);
    expect(result).toEqual(readPageMap(rows));
    if (result.state !== 'hazir') return expect.unreachable();
    expect(result.pages).toHaveLength(604);
    for (let index = 1; index <= 6236; index++) {
      const page = pageOfAyah(result.pages, index);
      const range = page === null ? null : pageRange(result.pages, page);
      if (range === null || index < range.first || index > range.last) expect.fail(`${index}`);
    }
    for (const index of [0, 6237, 1.5]) expect(pageOfAyah(result.pages, index)).toBeNull();
    for (const page of [0, 605, 1.5, -1, Number.NaN]) {
      expect(isPageNumber(page)).toBe(false);
      expect(pageRange(result.pages, page)).toBeNull();
    }
    expect(pageRange(result.pages, 604)).toEqual({ page: 604, first: 6031, last: 6236 });
  });

  it('names the missing pages', () => {
    expect(readPageMap(rows.filter(({ page }) => page !== 1 && page !== 300))).toEqual({
      state: 'eksik',
      missing: [1, 300],
    });
    const empty = readPageMap([]);
    expect(empty.state === 'eksik' && empty.missing.length).toBe(604);
  });

  test.each<[string, number, PageMapFault, PageMapRow[]]>([
    ['page 0', 0, 'sayfa_no', [...rows, row(0, 1, 2)]],
    ['page 605', 605, 'sayfa_no', [...rows, row(605, 1, 2)]],
    ['page 1.5', 1.5, 'sayfa_no', [...rows, row(1.5, 1, 2)]],
    ['a page twice', 7, 'yinelenen_sayfa', [...rows, row(7, 61, 70)]],
    ['an invalid anchor', 5, 'capa', changed(5, { start_anchor: 'q:1:999:1' })],
    ['an ayah anchor', 5, 'capa', changed(5, { start_anchor: 'q:2:34' })],
    ['a word range', 5, 'capa', changed(5, { end_anchor: 'q:2:43:1-3' })],
    ['a start word that does not exist', 5, 'capa', changed(5, { start_ayah: null })],
    ['a start word of another ayah', 5, 'capa', changed(5, { start_ayah: 99 })],
    ['an end word that does not exist', 5, 'capa', changed(5, { end_words: null })],
    [
      'a page that starts inside an ayah',
      5,
      'bolunen_ayet',
      changed(5, { start_anchor: 'q:2:34:2' }),
    ],
    ['a page that ends inside an ayah', 5, 'bolunen_ayet', changed(5, { end_words: 4 })],
    ['a reversed page', 5, 'ters_aralik', changed(5, row(5, 50, 41))],
    ['a gap', 5, 'bosluk', changed(5, row(5, 42, 50))],
    ['an overlap', 6, 'ortusme', changed(5, row(5, 41, 51))],
    ['a start after the first ayah', 1, 'bosluk', changed(1, row(1, 2, 10))],
    ['an end before the last ayah', 604, 'bosluk', changed(604, row(604, 6031, 6235))],
  ])('%s', (_name, page, reason, input) => {
    expect(readPageMap(input)).toEqual({ state: 'bozuk', page, reason });
  });

  it('reports a fault before missing pages', () => {
    const input = changed(5, { end_words: null }).filter(({ page }) => page !== 9);
    expect(readPageMap(input)).toMatchObject({ state: 'bozuk', page: 5 });
  });
});
