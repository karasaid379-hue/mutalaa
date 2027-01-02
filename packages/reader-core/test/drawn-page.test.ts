// The lines of a page with their text, the bands for a screen reader and the reading place among the rows (A26.3). The
// words are made up.
import { describe, expect, it } from 'vitest';
import {
  drawLines,
  pageBands,
  placeOfRow,
  rowItems,
  rowOfOffset,
  rowOfPlace,
  segmentAyah,
  type AyahLine,
  type HeadLine,
} from '../src/index.js';

const PREFIX = 'Deneme bir iki uc ';
/** Three words: "Deneme kelime son"; the first ayah of a surah has four tokens in front. */
function ayah(sure: number, ayet: number) {
  const anchor = `q:${sure}:${ayet}`;
  const prefix = ayet === 1 ? PREFIX : '';
  let start = prefix.length;
  const words = ['Deneme', 'kelime', 'son'].map((text, i) => {
    const row = {
      anchor: `${anchor}:${i + 1}`,
      word: i + 1,
      char_start: start,
      char_end: start + text.length,
      text_uthmani: text,
    };
    start += text.length + 1;
    return row;
  });
  return segmentAyah({ anchor, text: `${prefix}Deneme kelime son` }, words);
}

const AYAHS = [ayah(2, 285), ayah(2, 286), ayah(3, 1), ayah(3, 2)];
const line = (
  no: number,
  firstWord: string,
  lastWord: string,
  startMark: string | null = null,
  nextStartMark: string | null = null,
): AyahLine => ({
  kind: 'ayet',
  line: no,
  words: { firstWord, lastWord, startMark, nextStartMark },
  centered: false,
  widthMilli: 1000,
});
const head = (kind: HeadLine['kind'], no: number): HeadLine => ({ kind, line: no, sure: 3 });
const LINES = [
  line(1, 'q:2:285:1', 'q:2:286:1'),
  line(2, 'q:2:286:2', 'q:2:286:3'),
  head('sure_adi', 3),
  head('besmele', 4),
  line(5, 'q:3:1:1', 'q:3:1:3', null, 'q:3:1'),
  line(6, 'q:3:2:1', 'q:3:2:3', 'q:3:1'),
];
const DRAWN = drawLines(LINES, AYAHS, () => 'Deneme ad');

describe('drawLines', () => {
  it('gives every item its text, and a heading its own', () => {
    expect(DRAWN.map((each) => (each.kind === 'ayet' ? each.items.length : each.text))).toEqual([
      5,
      3,
      'Deneme ad',
      'Deneme bir iki uc',
      3,
      5,
    ]);
    const [first] = DRAWN;
    expect(first?.kind === 'ayet' && first.items.map(({ text }) => text)).toEqual([
      'Deneme',
      'kelime',
      'son',
      '\u06DD\u0662\u0668\u0665',
      'Deneme',
    ]);
    // The items are those of the layout: nothing is left out or put in.
    const drawn =
      first?.kind === 'ayet' ? first.items.map(({ kind, anchor }) => ({ kind, anchor })) : [];
    expect(drawn).toEqual(
      rowItems(LINES[0]!.kind === 'ayet' ? LINES[0]!.words : (null as never), () => 3),
    );
  });

  it('keeps what else a line carries', () => {
    const [wide] = drawLines(
      [{ ...line(1, 'q:3:2:1', 'q:3:2:1'), widths: [1] }],
      AYAHS,
      () => null,
    );
    expect(wide).toMatchObject({ widths: [1] });
  });

  it('names no surah without a name in the pack', () => {
    const [name] = drawLines([head('sure_adi', 1)], AYAHS, () => '');
    expect(name).toMatchObject({ text: null });
  });

  it('refuses a page with an ayah missing', () => {
    expect(() => drawLines(LINES, AYAHS.slice(0, 2), () => null)).toThrow(RangeError);
    expect(() => drawLines([head('besmele', 1)], AYAHS.slice(0, 2), () => null)).toThrow(
      RangeError,
    );
  });
});

describe('pageBands', () => {
  it('cuts the page from top to bottom without a gap, in reading order', () => {
    const bands = pageBands(DRAWN);
    expect(bands.map(({ kind, anchor }) => `${kind} ${anchor}`)).toEqual([
      'ayet q:2:285',
      'ayet q:2:286',
      'sure_adi q:3:1',
      'besmele q:3:1',
      'ayet q:3:1',
      'ayet q:3:2',
    ]);
    expect(bands[0]!.from).toBe(0);
    expect(bands.at(-1)!.to).toBe(LINES.length);
    bands.slice(1).forEach((band, i) => expect(band.from).toBeCloseTo(bands[i]!.to));
    // Four of the five items of the first row are those of the first ayah.
    expect(bands[0]!.to).toBeCloseTo(0.8);
    // Its mark stands at the start of the next row.
    expect(bands[4]!.to).toBeCloseTo(5.2);
  });
});

describe('the reading place', () => {
  it('is the start of the page at the first row', () => {
    expect(placeOfRow(DRAWN, AYAHS, 0)).toEqual({ anchor: 'q:2:285', ratio: 0, view: 'mushaf-c' });
  });

  it.each([1, 2, 4, 5])('comes back to row %i', (row) => {
    const place = placeOfRow(DRAWN, AYAHS, row)!;
    expect(rowOfPlace(DRAWN, AYAHS, place)).toBe(row);
  });

  it('is the first word of the row, by its place in the canonical text', () => {
    expect(placeOfRow(DRAWN, AYAHS, 1)).toEqual({
      anchor: 'q:2:286',
      ratio: 7 / 17,
      view: 'mushaf-c',
    });
  });

  it('shows the heading of a surah with its first ayah', () => {
    expect(placeOfRow(DRAWN, AYAHS, 3)).toEqual({ anchor: 'q:3:1', ratio: 0, view: 'mushaf-c' });
    expect(rowOfPlace(DRAWN, AYAHS, { anchor: 'q:3:1', ratio: 0, view: 'mushaf-c' })).toBe(2);
    // A word of it does not need the heading.
    expect(rowOfOffset(DRAWN, AYAHS[2]!, PREFIX.length)).toBe(4);
  });

  it('stays on the page for a heading at its foot, whose surah begins on the next one', () => {
    const ayahs = AYAHS.slice(0, 2);
    const drawn = drawLines(LINES.slice(0, 3), ayahs, () => 'Deneme ad');
    const last = placeOfRow(drawn, ayahs, 1);
    expect(last?.anchor).toBe('q:2:286');
    expect(placeOfRow(drawn, ayahs, 2)).toEqual(last);
  });

  it('takes the start of the ayah for a ratio in a translation', () => {
    expect(rowOfPlace(DRAWN, AYAHS, { anchor: 'q:2:286', ratio: 0.9, view: 'meal' })).toBe(0);
    expect(rowOfPlace(DRAWN, AYAHS, { anchor: 'q:2:286', ratio: 0.9, view: 'mushaf-c' })).toBe(1);
  });

  it('knows nothing about an ayah that is not here, or a row that is not', () => {
    expect(rowOfPlace(DRAWN, AYAHS, { anchor: 'q:4:1', ratio: 0, view: 'mushaf-c' })).toBeNull();
    expect(placeOfRow(DRAWN, AYAHS, 15)).toBeNull();
    expect(placeOfRow([], [], 0)).toBeNull();
  });
});
