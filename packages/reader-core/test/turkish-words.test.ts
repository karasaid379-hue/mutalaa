import { createOffsetMap } from '@mutalaa/anchors';
import { describe, expect, it, test } from 'vitest';
import { expandToWords, wordRanges } from '../src/index.js';

/** The words of a text, cut out by their code point ranges. */
function words(text: string): string[] {
  const map = createOffsetMap(text);
  return wordRanges(text).map((word) => map.slice(word.start, word.end));
}

describe('word boundaries', () => {
  it('leaves out spaces and punctuation and keeps Turkish letters', () => {
    expect(words('Deneme İkinci, ışık (üç); "dört" … 5.')).toEqual([
      'Deneme',
      'İkinci',
      'ışık',
      'üç',
      'dört',
      '5',
    ]);
  });

  it('keeps an apostrophe and a hyphen inside a word, not at its edge', () => {
    expect(words("Deneme'nin kâğıt-kalem ’iki’ - üç")).toEqual([
      "Deneme'nin",
      'kâğıt-kalem',
      'iki',
      'üç',
    ]);
  });

  it('keeps every sign that stands for an apostrophe inside its word', () => {
    // U+00B4, U+2018, U+02BC and the grave accent; synthetic words.
    const text = 'Deneme\u00B4nin kel\u2018ime bir\u02BCden iki`ye \u00B4üç\u00B4';
    expect(words(text)).toEqual([
      'Deneme\u00B4nin',
      'kel\u2018ime',
      'bir\u02BCden',
      'iki`ye',
      'üç',
    ]);
  });

  it('keeps a combining mark with its letter', () => {
    const decomposed = 'ka\u0302g\u0306ıt';
    expect(words(`${decomposed} iki`)).toEqual([decomposed, 'iki']);
  });

  it('counts code points, not UTF-16 units', () => {
    // The emoji is one code point and two units.
    expect(wordRanges('\u{1F600} Deneme iki')).toEqual([
      { start: 2, end: 8 },
      { start: 9, end: 12 },
    ]);
  });

  it('has no word in an empty or a punctuation-only text', () => {
    expect(wordRanges('')).toEqual([]);
    expect(wordRanges(' … ')).toEqual([]);
  });
});

describe('widening a range to words', () => {
  const TEXT = 'Deneme iki, üç dört'; // Deneme 0-6, iki 7-10, üç 12-14, dört 15-19

  test.each([
    [2, 3, { start: 0, end: 6 }],
    [0, 6, { start: 0, end: 6 }],
    [5, 8, { start: 0, end: 10 }],
    [9, 13, { start: 7, end: 14 }],
    [8, 8, { start: 7, end: 10 }],
    [0, 19, { start: 0, end: 19 }],
  ])('widens [%i, %i)', (start, end, expected) => {
    expect(expandToWords(TEXT, start, end)).toEqual(expected);
  });

  test.each([
    [6, 7],
    [10, 12],
    [6, 6],
    [19, 19],
  ])('finds no word in [%i, %i)', (start, end) => {
    expect(expandToWords(TEXT, start, end)).toBeNull();
  });

  test.each([
    [-1, 2],
    [3, 2],
    [0, 20],
    [0.5, 2],
  ])('refuses [%d, %d)', (start, end) => {
    expect(() => expandToWords(TEXT, start, end)).toThrow(RangeError);
  });
});
