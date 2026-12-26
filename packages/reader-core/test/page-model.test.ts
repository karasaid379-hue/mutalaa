// The blocks of a page, on synthetic words. The 604 real pages are in core.test.ts.
import { describe, expect, it } from 'vitest';
import {
  ayahEnd,
  buildPageBlocks,
  segmentAyah,
  type FlowPart,
  type PageBlock,
  type QuranMarker,
  type SegmentedAyah,
} from '../src/index.js';

const BESMELE = 'Deneme bir iki uc';

/** An ayah of synthetic words, separated by single spaces; `prefix` is the text before the first word. */
function ayah(anchor: string, words: readonly string[], prefix = ''): SegmentedAyah {
  let start = Array.from(prefix).length;
  const rows = words.map((word, i) => {
    const row = {
      anchor: `${anchor}:${i + 1}`,
      word: i + 1,
      char_start: start,
      char_end: start + Array.from(word).length,
      text_uthmani: word,
    };
    start = row.char_end + 1;
    return row;
  });
  return segmentAyah({ anchor, text: prefix + words.join(' ') }, rows);
}

const marker = (kind: QuranMarker['kind'], no: number, anchor: string): QuranMarker => ({
  kind,
  no,
  anchor,
  secde_turu: kind === 'secde' ? 'obligatory' : null,
});

const kinds = (blocks: readonly PageBlock[]) => blocks.map(({ key }) => key);

const parts = (blocks: readonly PageBlock[]): FlowPart[] =>
  blocks.flatMap((block) => (block.kind === 'akis' ? block.parts : []));

describe('ayahEnd', () => {
  it('is a no-break space, U+06DD and Arabic-Indic digits, then a space', () => {
    expect(ayahEnd(1)).toEqual({ mark: '\u00A0\u06DD\u0661', space: ' ' });
    expect(ayahEnd(255).mark).toBe('\u00A0\u06DD\u0662\u0665\u0665');
    expect(ayahEnd(109).mark).toBe('\u00A0\u06DD\u0661\u0660\u0669');
  });

  it.each([0, -1, 1.5, Number.NaN])('rejects %s', (ayet) => {
    expect(() => ayahEnd(ayet)).toThrow(RangeError);
  });
});

describe('buildPageBlocks', () => {
  const page = [
    ayah('q:1:6', ['Deneme', 'alti']),
    ayah('q:1:7', ['Deneme', 'yedi']),
    ayah('q:2:1', ['Deneme'], `${BESMELE} `),
    ayah('q:2:2', ['Deneme', 'iki']),
    ayah('q:2:3', ['Deneme', 'uc']),
    ayah('q:2:4', ['Deneme', 'dort']),
  ];
  const markers = [marker('secde', 1, 'q:2:2'), marker('cuz', 2, 'q:2:4')];

  it('puts the surah head and the besmele first, and splits at a juz and after a prostration', () => {
    const blocks = buildPageBlocks(page, markers);
    expect(kinds(blocks)).toEqual([
      'akis-q:1:6',
      'sure-basi-2',
      'besmele-q:2:1',
      'akis-q:2:1',
      'secde-q:2:2',
      'akis-q:2:3',
      'cuz-2',
      'akis-q:2:4',
    ]);
    expect(blocks[1]).toMatchObject({ kind: 'sure-basi', sure: 2, ayahCount: 286 });
  });

  it('draws the besmele without the space behind it, and keeps the space in the model', () => {
    const block = buildPageBlocks(page, markers).find(({ kind }) => kind === 'besmele');
    expect(block).toMatchObject({
      text: { text: BESMELE, ayah: 'q:2:1', start: 0, end: BESMELE.length, word: null },
      space: { text: ' ', start: BESMELE.length, end: BESMELE.length + 1, word: null },
    });
  });

  it('joins the parts of a paragraph to the texts of its ayahs and their ends', () => {
    const blocks = buildPageBlocks(page, markers);
    const [first] = blocks;
    expect(first?.kind === 'akis' && first.parts.map(({ text }) => text).join('')).toBe(
      `Deneme alti${ayahEnd(6).mark} Deneme yedi${ayahEnd(7).mark} `,
    );
    // Every metin part is its own range of the canonical text.
    const canonical = new Map(page.map((one) => [one.address.anchor, one.canonical]));
    for (const part of parts(blocks)) {
      if (part.kind !== 'metin') continue;
      expect(canonical.get(part.ayah)?.offsets.slice(part.start, part.end)).toBe(part.text);
    }
    expect(
      parts(blocks).flatMap((part) => (part.kind === 'metin' && part.word ? [part.word] : [])),
    ).toContain('q:2:4:2');
  });

  it('marks the end of the prostration ayah only', () => {
    const ends = parts(buildPageBlocks(page, markers)).flatMap((part) =>
      part.kind === 'sus' && part.role === 'ayet-sonu' ? [[part.ayah, part.secde]] : [],
    );
    expect(ends.filter(([, secde]) => secde)).toEqual([['q:2:2', true]]);
    expect(ends).toHaveLength(page.length);
  });

  it('puts the juz before the surah head when both start at one ayah', () => {
    const blocks = buildPageBlocks([ayah('q:1:1', ['Deneme'])], [marker('cuz', 1, 'q:1:1')]);
    expect(kinds(blocks)).toEqual(['cuz-1', 'sure-basi-1', 'akis-q:1:1']);
  });

  it('gives nothing for no ayahs', () => {
    expect(buildPageBlocks([], [])).toEqual([]);
  });
});
