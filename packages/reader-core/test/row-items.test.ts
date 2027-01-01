import type { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, test } from 'vitest';
import {
  drawnMark,
  drawnWords,
  loadAyahs,
  quranText,
  rowItems,
  segmentAyah,
  startsGroup,
  type RowWords,
} from '../src/index.js';
import { tryParse } from '@mutalaa/anchors';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { executorOf, hasRealCore, openRealCore } from './support/db.js';

/** Every ayah has three words here. */
const three = () => 3;
const row = (firstWord: string, lastWord: string, marks: Partial<RowWords> = {}): RowWords => ({
  firstWord,
  lastWord,
  startMark: null,
  nextStartMark: null,
  ...marks,
});
const anchors = (value: RowWords, count = three) =>
  rowItems(value, count).map(({ kind, anchor }) => (kind === 'isaret' ? `(${anchor})` : anchor));

describe('rowItems', () => {
  it('puts the mark behind the last word of its ayah', () => {
    expect(anchors(row('q:2:1:2', 'q:2:2:1'))).toEqual([
      'q:2:1:2',
      'q:2:1:3',
      '(q:2:1)',
      'q:2:2:1',
    ]);
    expect(anchors(row('q:2:1:3', 'q:2:1:3'))).toEqual(['q:2:1:3', '(q:2:1)']);
  });
  it('leaves a mark to the next row, which starts with it', () => {
    expect(anchors(row('q:2:1:2', 'q:2:1:3', { nextStartMark: 'q:2:1' }))).toEqual([
      'q:2:1:2',
      'q:2:1:3',
    ]);
    expect(anchors(row('q:2:2:1', 'q:2:2:2', { startMark: 'q:2:1' }))).toEqual([
      '(q:2:1)',
      'q:2:2:1',
      'q:2:2:2',
    ]);
  });
  it('gives no mark to an ayah that goes on, and one to each ayah inside the row', () => {
    expect(anchors(row('q:2:1:1', 'q:2:1:2'))).toEqual(['q:2:1:1', 'q:2:1:2']);
    expect(anchors(row('q:2:1:3', 'q:2:3:1')).filter((name) => name.startsWith('('))).toEqual([
      '(q:2:1)',
      '(q:2:2)',
    ]);
  });
  it('a mark is one group with the word before it, but not at the start of the row', () => {
    const items = rowItems(row('q:2:2:2', 'q:2:3:1', { startMark: 'q:2:1' }), three);
    expect(items.map((_, i) => startsGroup(items, i))).toEqual([true, true, true, false, true]);
  });
  it.each([
    [row('q:2:1', 'q:2:1:3')],
    [row('q:2:1:1-2', 'q:2:1:3')],
    [row('q:2:1:1', 'q:2:1:4')],
    [row('q:2:1:3', 'q:2:1:2')],
    [row('q:2:2:1', 'q:2:1:1')],
  ])('refuses %o', (value) => {
    expect(() => rowItems(value, three)).toThrow(RangeError);
  });
});

test('drawnWords: a sign stays with its word, the space before the next word does not', () => {
  const words = ['\u0628', '\u062A', '\u062B'];
  // The second word has a pause sign behind it, the last one the prostration sign.
  const text = `${words[0]} ${words[1]} \u06DA ${words[2]} \u06E9`;
  const starts = [0, 2, 6];
  const ayah = segmentAyah(
    { anchor: 'q:1:2', text },
    words.map((word, i) => ({
      anchor: `q:1:2:${i + 1}`,
      word: i + 1,
      char_start: starts[i]!,
      char_end: starts[i]! + 1,
      text_uthmani: word,
    })),
  );
  expect(drawnWords(ayah)).toEqual([
    { anchor: 'q:1:2:1', text: '\u0628' },
    { anchor: 'q:1:2:2', text: '\u062A\u06DA' },
    { anchor: 'q:1:2:3', text: '\u062B \u06E9' },
  ]);
});

test('drawnMark: U+06DD and the digits, without a space', () => {
  expect(drawnMark(255)).toBe('\u06DD\u0662\u0665\u0665');
});

// Failures name anchors, never the text.
describe.skipIf(!hasRealCore)('the closed list of K-59 with core.db', () => {
  const root = dirname(
    createRequire(import.meta.url).resolve('@mutalaa/test-vectors/package.json'),
  );
  const listed = new Map(
    readFileSync(join(root, 'mushaf-a', 'cizim.jsonl'), 'utf8')
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => JSON.parse(line) as { input: { capa: string }; expected: string })
      .map(({ input, expected }) => [input.capa, expected]),
  );

  it('is what the drawing changes, and nothing that is copied or read aloud', async () => {
    const db = openRealCore();
    const ayahs = await loadAyahs(executorOf(db), { first: 1, last: 6236 });
    const textOf = new Map(
      (
        db.prepare("SELECT anchor, text FROM unit WHERE kind = 'ayet'").all() as {
          anchor: string;
          text: string;
        }[]
      ).map(({ anchor, text }) => [anchor, text]),
    );
    db.close();
    const changed: string[] = [];
    const leaked: string[] = [];
    for (const ayah of ayahs) {
      const text = textOf.get(ayah.address.anchor)!;
      const words = ayah.pieces.filter((piece) => piece.kind === 'kelime');
      // To the end of the ayah: the signs after the last word belong to it.
      if (!text.endsWith(quranText(ayah, null))) leaked.push(ayah.address.anchor);
      drawnWords(ayah).forEach(({ anchor, text: drawn }, i) => {
        const end = words[i + 1]?.start ?? ayah.canonical.offsets.length;
        const slice = ayah.canonical.offsets.slice(words[i]!.start, end).trimEnd();
        if (drawn === slice.replace(/ (?=[\u06D6-\u06DC])/g, '')) return;
        changed.push(anchor);
        if (drawn !== listed.get(anchor)) leaked.push(anchor);
        const ref = tryParse(anchor)?.anchor;
        const no = ref?.t === 'q' ? ref.ilk! : 0;
        const copied = quranText(ayah, { first: no, last: no });
        if (!slice.startsWith(copied) || !text.includes(copied)) leaked.push(anchor);
      });
    }
    expect(leaked).toEqual([]);
    expect(changed.sort()).toEqual([...listed.keys()].sort());
  }, 60_000);
});

// The rows of the mushaf, as the pipeline wrote them for the measuring screen: [page, line, start mark, first word,
// last word, centered, width, [width of every item]].
type Row = readonly [number, number, string, string, string, number, number, readonly number[]];
const LAYOUT = new URL(
  '../../../apps/mobile/src/features/dev-tools/mushaf-a-olcum.json',
  import.meta.url,
);

describe.skipIf(!hasRealCore || !existsSync(LAYOUT))('the 8,820 ayah rows with core.db', () => {
  let db: DatabaseSync;
  beforeAll(() => {
    db = openRealCore();
  });
  afterAll(() => db.close());

  it('hold every word and every end mark exactly once, as the pipeline counted them', async () => {
    const { satirlar } = JSON.parse(readFileSync(LAYOUT, 'utf8')) as { satirlar: Row[] };
    const ayahs = await loadAyahs(executorOf(db), { first: 1, last: 6236 });
    const drawn = ayahs.map(drawnWords);
    const counts = drawn.map((words) => words.length);

    const words: string[] = [];
    const marks: string[] = [];
    const bad: string[] = [];
    let atStart = 0;
    satirlar.forEach(([page, line, mark, firstWord, lastWord, , , widths], i) => {
      const items = rowItems(
        {
          firstWord,
          lastWord,
          startMark: mark || null,
          nextStartMark: satirlar[i + 1]?.[2] || null,
        },
        (index) => counts[index - 1]!,
      );
      if (items.length !== widths.length) bad.push(`${page}/${line}`);
      if (items[0]!.kind === 'isaret') atStart++;
      for (const item of items) (item.kind === 'kelime' ? words : marks).push(item.anchor);
    });
    expect(satirlar).toHaveLength(8820);
    expect(bad).toEqual([]);
    expect([words.length, marks.length, atStart]).toEqual([77_429, 6236, 566]);
    // In the order of the Quran, so none is missing, twice or in another place.
    const expected = drawn.flat().map(({ anchor }) => anchor);
    expect(words.findIndex((anchor, i) => anchor !== expected[i])).toBe(-1);
    expect(marks.findIndex((anchor, i) => anchor !== ayahs[i]!.address.anchor)).toBe(-1);
  }, 60_000);
});
