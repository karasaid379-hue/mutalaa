import { describe, expect, it, test } from 'vitest';
import {
  segmentAyah,
  TextIntegrityError,
  type SegmentedAyah,
  type TextFault,
  type WordSlice,
} from '../src/index.js';

const cp = (...points: number[]): string => String.fromCodePoint(...points);
const PAUSE = cp(0x06d6);
const SECDE = cp(0x06e9);

/** Rows of quran_word for `words`, found one after the other in the synthetic text. */
function rowsOf(anchor: string, text: string, words: readonly string[], from = 0): WordSlice[] {
  const points = Array.from(text);
  let position = from;
  return words.map((word, i) => {
    const length = Array.from(word).length;
    while (points.slice(position, position + length).join('') !== word) {
      position++;
      if (position > points.length) throw new Error(`test verisi: ${word}`);
    }
    const start = position;
    position += length;
    return {
      anchor: `${anchor}:${i + 1}`,
      word: i + 1,
      char_start: start,
      char_end: position,
      text_uthmani: word,
    };
  });
}

function expectWhole(ayah: SegmentedAyah, text: string): void {
  expect(ayah.pieces.map((piece) => piece.text).join('')).toBe(text);
  let end = 0;
  for (const piece of ayah.pieces) {
    expect(piece.start).toBe(end);
    expect(piece.end).toBeGreaterThan(piece.start);
    expect(ayah.canonical.offsets.slice(piece.start, piece.end)).toBe(piece.text);
    expect(piece.text).not.toMatch(/^\p{M}/u);
    end = piece.end;
  }
  expect(end).toBe(ayah.canonical.offsets.length);
}

function faultOf(run: () => unknown): TextFault | undefined {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(TextIntegrityError);
    return (error as TextIntegrityError).reason;
  }
  return undefined;
}

describe('segmentAyah', () => {
  it('keeps signs between the words and after the last one', () => {
    const words = ['Deneme', 'metni', 'bir'];
    const text = `Deneme ${PAUSE} metni bir ${SECDE}`;
    const ayah = segmentAyah({ anchor: 'q:3:5', text }, rowsOf('q:3:5', text, words));
    expectWhole(ayah, text);
    expect(ayah.address).toEqual({ anchor: 'q:3:5', sure: 3, ayet: 5, index: 298 });
    expect(ayah.pieces.map((piece) => piece.kind)).toEqual([
      'kelime',
      'ara',
      'kelime',
      'ara',
      'kelime',
      'ara',
    ]);
    expect(ayah.pieces[1]?.text).toBe(` ${PAUSE} `);
    expect(ayah.pieces.at(-1)?.text).toBe(` ${SECDE}`);
    expect(ayah.pieces[2]).toMatchObject({ kind: 'kelime', word: 2, anchor: 'q:3:5:2' });
    expect(ayah.besmele).toBeNull();
    expect(ayah.body).toEqual(ayah.pieces);
  });

  it('handles characters outside the BMP and stacks of marks, and does not normalise', () => {
    const words = [
      `Den${cp(0x1d400)}eme`,
      cp(0x1f600, 0x1f600),
      `e${cp(0x323, 0x301)}s`, // NFC would change this one
      `b${cp(0x651, 0x64e, 0x670)}`,
      cp(0x671) + cp(0x652),
    ];
    const text = words.join(' ');
    expect(text.normalize('NFC')).not.toBe(text);
    const ayah = segmentAyah({ anchor: 'q:3:5', text }, rowsOf('q:3:5', text, words));
    expectWhole(ayah, text);
    expect(ayah.pieces.filter(({ kind }) => kind === 'kelime').map((p) => p.text)).toEqual(words);
    expect(ayah.canonical.offsets.length).toBe(text.length - 3);
  });

  it('accepts a word that has a space in it', () => {
    const text = 'Deneme iki parca son';
    const words = ['Deneme', 'iki parca', 'son'];
    expectWhole(segmentAyah({ anchor: 'q:2:181', text }, rowsOf('q:2:181', text, words)), text);
  });

  it('gives models that cannot be changed', () => {
    const text = 'Deneme metni';
    const ayah = segmentAyah({ anchor: 'q:3:5', text }, rowsOf('q:3:5', text, ['Deneme', 'metni']));
    for (const part of [ayah, ayah.address, ayah.canonical, ayah.pieces, ayah.body]) {
      expect(Object.isFrozen(part)).toBe(true);
    }
  });
});

describe('besmele', () => {
  const words = ['Deneme', 'metni'];

  it('is the part before the first numbered word', () => {
    const text = 'bir iki uc dort Deneme metni';
    const ayah = segmentAyah({ anchor: 'q:2:1', text }, rowsOf('q:2:1', text, words, 16));
    expectWhole(ayah, text);
    expect(ayah.besmele).toEqual({ kind: 'besmele', text: 'bir iki uc dort', start: 0, end: 15 });
    expect(ayah.pieces[1]).toEqual({ kind: 'besmele_ara', text: ' ', start: 15, end: 16 });
    expect(ayah.body[0]).toMatchObject({ kind: 'kelime', word: 1, start: 16 });
    expect(ayah.body.map((piece) => piece.text).join('')).toBe('Deneme metni');
  });

  test.each(['q:1:1', 'q:9:1'])('there is none in %s', (anchor) => {
    const text = 'Deneme metni';
    const ayah = segmentAyah({ anchor, text }, rowsOf(anchor, text, words));
    expectWhole(ayah, text);
    expect(ayah.besmele).toBeNull();
  });

  test.each([
    ['three tokens', 'q:2:1', 'bir iki uc Deneme metni', 'besmele'],
    ['five tokens', 'q:2:1', 'bir iki uc dort bes Deneme metni', 'besmele'],
    ['an empty token', 'q:2:1', 'bir iki  uc Deneme metni', 'besmele'],
    ['two spaces after it', 'q:2:1', 'bir iki uc dort  Deneme metni', 'besmele'],
    ['no space after it', 'q:2:1', 'bir iki uc dortDeneme metni', 'besmele'],
    ['nothing', 'q:2:1', 'Deneme metni', 'besmele'],
    ['a prefix in surah 9', 'q:9:1', 'bir iki uc dort Deneme metni', 'bosluk'],
    ['a prefix in another ayah', 'q:2:2', 'bir iki uc dort Deneme metni', 'bosluk'],
  ] as const)('rejects %s', (_name, anchor, text, reason) => {
    expect(faultOf(() => segmentAyah({ anchor, text }, rowsOf(anchor, text, words)))).toBe(reason);
  });
});

describe('damaged data', () => {
  const text = 'Deneme metni bir';
  const rows = rowsOf('q:3:5', text, ['Deneme', 'metni', 'bir']);
  const withRow = (i: number, change: Partial<WordSlice>) =>
    rows.map((row, j) => (i === j ? { ...row, ...change } : row));

  test.each<[string, TextFault, WordSlice[]]>([
    ['no words', 'kelime_yok', []],
    ['a missing first word', 'kelime_sirasi', rows.slice(1)],
    ['a missing word in the middle', 'kelime_sirasi', rows.filter((_, i) => i !== 1)],
    ['a missing last word', 'bosluk', rows.slice(0, 2)],
    ['swapped words', 'kelime_sirasi', [rows[1], rows[0], rows[2]] as WordSlice[]],
    ['a word of another ayah', 'kelime_sirasi', withRow(1, { anchor: 'q:3:6:2' })],
    ['a slice that is not text_uthmani', 'dilim', withRow(1, { text_uthmani: 'baska' })],
    ['a range past the end', 'aralik', withRow(2, { char_end: 99 })],
    ['a reversed range', 'aralik', withRow(1, { char_end: 5 })],
    ['an overlap', 'aralik', withRow(1, { char_start: 4 })],
    ['a fraction', 'aralik', withRow(1, { char_start: 7.5 })],
    ['a letter between words', 'bosluk', withRow(1, { char_start: 8, text_uthmani: 'etni' })],
  ])('%s', (_name, reason, words) => {
    expect(faultOf(() => segmentAyah({ anchor: 'q:3:5', text }, words))).toBe(reason);
  });

  it('a word that starts with a mark', () => {
    const marked = `Deneme ${cp(0x301)}metni`;
    const words = rowsOf('q:3:5', marked, ['Deneme', `${cp(0x301)}metni`]);
    expect(faultOf(() => segmentAyah({ anchor: 'q:3:5', text: marked }, words))).toBe(
      'isaret_basi',
    );
  });

  it('a word that is empty', () => {
    const words = withRow(2, { char_end: 13, text_uthmani: '' });
    expect(faultOf(() => segmentAyah({ anchor: 'q:3:5', text: 'Deneme metni ' }, words))).toBe(
      'aralik',
    );
  });

  test.each(['q:3:5:1', 'q:3:5-6', 'meal:elmalili:3:5', 'q:3:999', ''])(
    'an anchor that is not an ayah: %s',
    (anchor) => {
      expect(faultOf(() => segmentAyah({ anchor, text }, rows))).toBe('capa');
    },
  );

  it('the message names the ayah, not the text', () => {
    try {
      segmentAyah({ anchor: 'q:3:5', text }, []);
      expect.unreachable();
    } catch (error) {
      expect(String(error)).toBe('TextIntegrityError: Metin butunlugu bozuk: q:3:5 (kelime_yok)');
    }
  });
});
