// The lines of Mushaf A in `core` (A26.2, A26.3): which core opens Mushaf A, and that every word and mark is drawn once.
import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { ayahAt } from '@mutalaa/anchors';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  checkLineLayout,
  LINE_LAYOUT,
  linesOnPage,
  loadPageLines,
  PAGE_COUNT,
  rowItems,
  type PageLine,
} from '../src/index.js';
import { emptyCore, executorOf, hasRealCore, openRealCore } from './support/db.js';

const shared = JSON.parse(
  readFileSync(new URL('../../../shared/data/mushaf-a-duzen.json', import.meta.url), 'utf8'),
) as Record<string, unknown> & { counts: Record<string, number> };

/** A core whose 604 pages have the right number of lines, all of them besmele lines: only the counts are checked. */
function coreWithLines(): DatabaseSync {
  const db = emptyCore();
  db.prepare(
    `INSERT INTO page_layout VALUES (1, ?, ?, ?, ?, ?, '15.0.0', 'rtl', 'Arab', 'ar', '[]', 'U+0020', ?)`,
  ).run(
    LINE_LAYOUT.layout,
    LINE_LAYOUT.source,
    LINE_LAYOUT.source_commit,
    LINE_LAYOUT.font_sha256,
    LINE_LAYOUT.font_wght,
    LINE_LAYOUT.text_rule,
  );
  const add = db.prepare(
    "INSERT INTO page_line VALUES (?, ?, 'besmele', 2, NULL, NULL, NULL, 1, NULL)",
  );
  for (let page = 1; page <= PAGE_COUNT; page++) {
    for (let line = 1; line <= linesOnPage(page); line++) add.run(page, line);
  }
  return db;
}

describe('checkLineLayout', () => {
  it('knows the layout of shared/data/mushaf-a-duzen.json', () => {
    expect(shared).toMatchObject(LINE_LAYOUT);
    const lines = Array.from({ length: PAGE_COUNT }, (_, i) => linesOnPage(i + 1));
    expect(lines.reduce((sum, count) => sum + count, 0)).toBe(shared.counts.lines);
  });

  it('opens Mushaf A for a complete layout', async () => {
    expect(await checkLineLayout(executorOf(coreWithLines()))).toEqual({ state: 'hazir' });
  });

  it.each([
    ['no table', 'DROP TABLE page_line; DROP TABLE page_layout', { state: 'yok' }],
    ['page_line only', 'DROP TABLE page_layout', 'tek_tablo'],
    ['page_layout only', 'DROP TABLE page_line', 'tek_tablo'],
    ['no layout row', 'DELETE FROM page_layout', 'duzen_satiri'],
    ['another layout', "UPDATE page_layout SET layout = 'baska'", 'duzen_kimligi'],
    [
      'another font',
      "UPDATE page_layout SET font_sha256 = replace(font_sha256, '3d9e', '0000')",
      'duzen_kimligi',
    ],
    ['empty tables', 'DELETE FROM page_line', 'satir_sayisi'],
    ['a missing line', 'DELETE FROM page_line WHERE page = 300 AND line = 7', 'satir_sayisi'],
    ['a missing page', 'DELETE FROM page_line WHERE page = 604', 'satir_sayisi'],
    [
      'the same total with a line on the wrong page',
      'UPDATE page_line SET page = 2, line = 9 WHERE page = 3 AND line = 15',
      'satir_sayisi',
    ],
  ])('keeps it closed: %s', async (_name, change, wanted) => {
    const db = coreWithLines();
    db.exec(change);
    expect(await checkLineLayout(executorOf(db))).toEqual(
      typeof wanted === 'string' ? { state: 'bozuk', reason: wanted } : wanted,
    );
  });

  it('a page that is not there is an error', async () => {
    await expect(loadPageLines(executorOf(coreWithLines()), 605)).rejects.toThrow(RangeError);
  });
});

describe.skipIf(!hasRealCore)('the lines of core.db', () => {
  let db: DatabaseSync;
  let pages: PageLine[][];
  let counts: Map<number, number>;

  beforeAll(async () => {
    db = openRealCore();
    const sql = executorOf(db);
    expect(await checkLineLayout(sql)).toEqual({ state: 'hazir' });
    pages = [];
    for (let page = 1; page <= PAGE_COUNT; page++) pages.push(await loadPageLines(sql, page));
    const rows = db
      .prepare('SELECT ayah_index, COUNT(*) AS n FROM quran_word GROUP BY ayah_index')
      .all() as { ayah_index: number; n: number }[];
    counts = new Map(rows.map((row) => [row.ayah_index, row.n]));
  }, 60_000);
  afterAll(() => db.close());

  it('hold every word once and in order, and every end mark once behind its ayah', () => {
    const drawn = pages.flatMap((lines) =>
      lines.flatMap((line) =>
        line.kind === 'ayet' ? rowItems(line.words, (index) => counts.get(index) ?? 0) : [],
      ),
    );
    const wanted: string[] = [];
    for (let index = 1; index <= 6236; index++) {
      const { sure, ayet } = ayahAt(index);
      for (let word = 1; word <= counts.get(index)!; word++)
        wanted.push(`q:${sure}:${ayet}:${word}`);
      wanted.push(`(q:${sure}:${ayet})`);
    }
    const shown = drawn.map(({ kind, anchor }) => (kind === 'isaret' ? `(${anchor})` : anchor));
    // Compared by hand: a difference would print the whole list.
    expect(shown.findIndex((anchor, i) => anchor !== wanted[i])).toBe(-1);
    expect(shown.length).toBe(wanted.length);
    expect(shown.length).toBe(77_429 + 6_236);
  });

  it('have 566 marks at the start of a line', () => {
    const starts = pages
      .flat()
      .filter((line) => line.kind === 'ayet' && line.words.startMark !== null);
    expect(starts.length).toBe(566);
  });

  it('hold at most four marks in a line, on pages 575 and 585', () => {
    const most = pages.flatMap((lines, index) =>
      lines.flatMap((line) => {
        if (line.kind !== 'ayet') return [];
        const items = rowItems(line.words, (ayah) => counts.get(ayah) ?? 0);
        const marks = items.filter((item) => item.kind === 'isaret').length;
        expect(marks).toBeLessThanOrEqual(4);
        return marks === 4 ? [`${index + 1}/${line.line}`] : [];
      }),
    );
    expect(most).toEqual(['575/10', '585/6', '585/10']);
  });
});
