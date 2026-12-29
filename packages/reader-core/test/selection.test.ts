import { ayahIndex, createOffsetMap } from '@mutalaa/anchors';
import { describe, expect, it, test } from 'vitest';
import {
  MAX_SELECTION_AYAHS,
  quranText,
  segmentAyah,
  selectionParts,
  selectMeal,
  selectWords,
  type MealPoint,
  type SelectionResult,
  type WordPoint,
} from '../src/index.js';

const point = (sure: number, ayet: number, word: number | null, words = 10): WordPoint => ({
  sure,
  ayet,
  word,
  words,
});
const segments = (result: SelectionResult) => (result.ok ? result.selection.segments : result);

describe('a selection of Quran words', () => {
  it('is one word when the same word is touched twice', () => {
    expect(segments(selectWords(point(2, 255, 3), point(2, 255, 3)))).toEqual(['q:2:255:3']);
  });

  it('is sorted when it is made backwards', () => {
    expect(segments(selectWords(point(2, 255, 7), point(2, 255, 3)))).toEqual(['q:2:255:3-7']);
  });

  it('is the ayah when it holds every word, or when the end sign is touched', () => {
    expect(segments(selectWords(point(2, 255, 1), point(2, 255, 10)))).toEqual(['q:2:255']);
    expect(segments(selectWords(point(2, 255, null), point(2, 255, null)))).toEqual(['q:2:255']);
    expect(segments(selectWords(point(2, 255, 4), point(2, 255, null)))).toEqual(['q:2:255']);
  });

  it('has one anchor per ayah and goes across a surah boundary', () => {
    expect(segments(selectWords(point(3, 2, 2), point(2, 286, 3, 5)))).toEqual([
      'q:2:286:3-5',
      'q:3:1',
      'q:3:2:1-2',
    ]);
  });

  it(`holds at most ${MAX_SELECTION_AYAHS} ayahs and cuts nothing off`, () => {
    const most = selectWords(point(1, 1, null), point(2, 43, null));
    expect(ayahIndex(2, 43)).toBe(50);
    expect(most.ok && most.selection.segments).toHaveLength(50);
    expect(selectWords(point(1, 1, null), point(2, 44, null))).toEqual({
      ok: false,
      reason: 'sinir',
      ayahs: 51,
    });
  });
});

describe('a selection in a translation', () => {
  const TEXT = '\u{1F600} Deneme iki, üç.'; // Deneme 2-8, iki 9-12, üç 14-16; 17 code points
  const at = (ayet: number, start: number, end: number, text = TEXT): MealPoint => ({
    meal: 'elmalili',
    sure: 2,
    ayet,
    text,
    start,
    end,
  });

  it('counts code points', () => {
    expect(createOffsetMap(TEXT).length).toBe(17);
    expect(segments(selectMeal(at(255, 9, 12), at(255, 9, 12)))).toEqual([
      'meal:elmalili:2:255@9-12',
    ]);
  });

  it('is the paragraph when it holds every word, with the signs around them', () => {
    expect(segments(selectMeal(at(255, 14, 16), at(255, 2, 8)))).toEqual(['meal:elmalili:2:255']);
  });

  it('takes the end of the first paragraph, the middle ones whole and the start of the last', () => {
    expect(segments(selectMeal(at(257, 2, 8), at(255, 9, 12)))).toEqual([
      'meal:elmalili:2:255@9-17',
      'meal:elmalili:2:256',
      'meal:elmalili:2:257@0-8',
    ]);
  });

  it('has the same limit', () => {
    expect(selectMeal(at(1, 2, 8), at(60, 2, 8))).toMatchObject({ ok: false, ayahs: 60 });
  });
});

describe('reading the segments back', () => {
  it('gives the ayah, the words or the range', () => {
    expect(
      selectionParts({ kind: 'kuran', segments: ['q:2:255:3', 'q:2:256:1-4', 'q:2:257'] }),
    ).toEqual([
      { sure: 2, ayet: 255, words: { first: 3, last: 3 }, span: null },
      { sure: 2, ayet: 256, words: { first: 1, last: 4 }, span: null },
      { sure: 2, ayet: 257, words: null, span: null },
    ]);
    expect(selectionParts({ kind: 'meal', segments: ['meal:elmalili:2:255@9-12'] })).toEqual([
      { sure: 2, ayet: 255, words: null, span: { start: 9, end: 12 } },
    ]);
  });
});

describe('the Arabic text of a selection', () => {
  // Synthetic letters: a basmala of four tokens, a pause sign between words and one after the last.
  const PREFIX = 'ااا ببب تتت ثثث ';
  const WORDS = ['ابت', 'ثجح', 'خدذ'];
  const text = `${PREFIX}ابت ثجح \u06D6 خدذ \u06D9`;
  const offsets = createOffsetMap(text);
  const starts = [PREFIX.length, PREFIX.length + 4, PREFIX.length + 10];
  const ayah = segmentAyah(
    { anchor: 'q:2:1', text },
    WORDS.map((word, i) => ({
      anchor: `q:2:1:${i + 1}`,
      word: i + 1,
      char_start: starts[i]!,
      char_end: starts[i]! + 3,
      text_uthmani: offsets.slice(starts[i]!, starts[i]! + 3),
    })),
  );

  it('leaves the basmala out and keeps the signs, byte for byte', () => {
    expect(quranText(ayah, null)).toBe(text.slice(PREFIX.length));
    expect(quranText(ayah, { first: 2, last: 3 })).toBe('ثجح \u06D6 خدذ \u06D9');
  });

  test.each([
    [{ first: 1, last: 2 }, 'ابت ثجح'],
    [{ first: 2, last: 2 }, 'ثجح'],
  ])('takes the words %j without the signs after them', (words, expected) => {
    expect(quranText(ayah, words)).toBe(expected);
  });

  it('refuses a word that the ayah does not have', () => {
    expect(() => quranText(ayah, { first: 4, last: 4 })).toThrow(RangeError);
    expect(() => quranText(ayah, { first: 1, last: 4 })).toThrow(RangeError);
  });
});
