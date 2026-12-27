import { describe, expect, it, test } from 'vitest';
import {
  AYAH_TOTAL,
  ayahAt,
  ayahCount,
  ayahIndex,
  cpToUtf16,
  createOffsetMap,
  snapSpan,
  utf16ToCp,
} from '../src/index.js';
import { readVectors } from './vectors.js';

const cp = (...points: number[]): string => String.fromCodePoint(...points);

/** Value, or the kind and text of the error: the map and the single functions must agree on both. */
function outcome(run: () => unknown): unknown {
  try {
    return run();
  } catch (error) {
    return `${(error as Error).name}: ${(error as Error).message}`;
  }
}

/** snapSpan as it was before the map: over an array of code points. */
function referenceSnap(text: string, start: number, end: number): unknown {
  const points = Array.from(text);
  if (start < 0 || start > end || end > points.length) return 'RangeError: span out of range';
  const isMark = (i: number): boolean => /^\p{Mn}$/u.test(points[i] ?? '');
  while (start > 0 && isMark(start)) start--;
  while (end < points.length && isMark(end)) end++;
  return { start, end };
}

const texts: Record<string, string> = {
  empty: '',
  plain: 'Deneme metni 1',
  marks: `Deneme b${cp(0x301, 0x323)} c${cp(0x651, 0x64e)} son`,
  'first character is a mark': `${cp(0x301)}ab`,
  astral: `Deneme ${cp(0x1d400)} ${cp(0x1f600, 0x1f600)} son`,
  'astral marks': `a${cp(0x1e8d0, 0x1e8d1)}b${cp(0x10a0d)}`,
  'only astral': cp(0x1d400, 0x1d401),
  'lone surrogates': 'a\uD835 b\uDC00 \uDC00\uD835 c',
  'lone and paired': `\uD835${cp(0x1d400)}\uDC00x`,
};

describe('createOffsetMap agrees with the single functions', () => {
  test.each(Object.entries(texts))('%s', (_name, text) => {
    const map = createOffsetMap(text);
    const points = Array.from(text);
    expect(map.text).toBe(text);
    expect(map.length).toBe(points.length);
    const positions = [-1, -0, 0.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53];
    for (let i = 0; i <= text.length + 1; i++) positions.push(i);
    for (const i of positions) {
      expect(outcome(() => map.cpToUtf16(i))).toStrictEqual(outcome(() => cpToUtf16(text, i)));
      expect(outcome(() => map.utf16ToCp(i))).toStrictEqual(outcome(() => utf16ToCp(text, i)));
    }
    for (let start = -1; start <= points.length + 1; start++) {
      for (let end = -1; end <= points.length + 1; end++) {
        const expected = referenceSnap(text, start, end);
        expect(outcome(() => map.snapSpan({ start, end }))).toStrictEqual(expected);
        expect(outcome(() => snapSpan(text, { start, end }))).toStrictEqual(expected);
        const inside = start >= 0 && start <= end && end <= points.length;
        expect(outcome(() => map.slice(start, end))).toBe(
          inside ? points.slice(start, end).join('') : 'RangeError: span out of range',
        );
      }
    }
  });

  it('rejects the middle of a surrogate pair', () => {
    const map = createOffsetMap(`a${cp(0x1d400)}b`);
    expect(() => map.utf16ToCp(2)).toThrow(new RangeError('i is inside a surrogate pair'));
    expect(map.utf16ToCp(3)).toBe(2);
  });
});

describe('createOffsetMap, offsets/offsets.jsonl', () => {
  const rows = readVectors<
    string,
    {
      codepoints: number;
      cp_to_utf16: Array<[number, number]>;
      snap?: Array<{ in: [number, number]; out: [number, number] }>;
    }
  >('offsets/offsets.jsonl');
  test.each(rows)('$id', ({ input, expected }) => {
    const map = createOffsetMap(input);
    expect(map.length).toBe(expected.codepoints);
    for (const [position, utf16] of expected.cp_to_utf16) {
      expect(map.cpToUtf16(position)).toBe(utf16);
      expect(map.utf16ToCp(utf16)).toBe(position);
    }
    for (const {
      in: [start, end],
      out,
    } of expected.snap ?? []) {
      expect(map.snapSpan({ start, end })).toStrictEqual({ start: out[0], end: out[1] });
    }
  });
});

describe('global ayah order', () => {
  it('is a bijection between 1..6236 and the ayahs', () => {
    expect(AYAH_TOTAL).toBe(6236);
    let index = 0;
    for (let sure = 1; sure <= 114; sure++) {
      for (let ayet = 1; ayet <= ayahCount(sure); ayet++) {
        index++;
        if (ayahIndex(sure, ayet) !== index) expect.fail(`${sure}:${ayet}`);
        const back = ayahAt(index);
        if (back.sure !== sure || back.ayet !== ayet) expect.fail(`index ${index}`);
      }
    }
    expect(index).toBe(AYAH_TOTAL);
  });

  test.each([0, 115, 1.5, Number.NaN])('rejects the surah %s', (sure) => {
    expect(() => ayahCount(sure)).toThrow(RangeError);
    expect(() => ayahIndex(sure, 1)).toThrow(RangeError);
  });

  it('rejects an ayah or an index out of range', () => {
    for (const ayet of [0, 8, 1.5]) expect(() => ayahIndex(1, ayet)).toThrow(RangeError);
    for (const index of [0, 6237, 1.5]) expect(() => ayahAt(index)).toThrow(RangeError);
  });
});
