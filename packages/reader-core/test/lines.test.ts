// Drawn lines and canonical characters, on synthetic words and made-up line breaks. The 604 real pages are in
// core.test.ts.
import { describe, expect, it } from 'vitest';
import {
  ayahByIndex,
  buildPageBlocks,
  juzOf,
  lineOf,
  lineStart,
  mapLines,
  placeAtTop,
  segmentAyah,
  topOfPlace,
  type BoxOf,
  type FlowPart,
  type PageBlock,
  type ParagraphBox,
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

// A page of two paragraphs and a besmele. U+10E60 is outside the BMP: two UTF-16 units, one code point.
const PAGE = buildPageBlocks(
  [
    ayah('q:1:6', ['Deneme', 'alti']),
    ayah('q:1:7', ['Deneme', 'yedi']),
    ayah('q:2:1', ['Den\u{10e60}eme', 'bir'], `${BESMELE} `),
    ayah('q:2:2', ['Deneme', 'iki']),
  ],
  [],
);

function partsOf(key: string, blocks: readonly PageBlock[] = PAGE): readonly FlowPart[] {
  const block = blocks.find((each) => each.key === key);
  if (block?.kind === 'akis') return block.parts;
  if (block?.kind === 'besmele') return [block.text];
  throw new Error(`no paragraph ${key}`);
}

const textOf = (parts: readonly FlowPart[]) => parts.map((part) => part.text).join('');

/** Lines of `words` words each; a space stays at the end of its line, as the platforms report it. */
function breakInto(text: string, words: number): string[] {
  const tokens = text.match(/[^ ]* |[^ ]+$/g) ?? [];
  const lines: string[] = [];
  for (let i = 0; i < tokens.length; i += words) lines.push(tokens.slice(i, i + words).join(''));
  return lines;
}

const linesOf = (key: string, words: number) => breakInto(textOf(partsOf(key)), words);

const FIRST = 'akis-q:1:6';
const BESMELE_KEY = 'besmele-q:2:1';
const SECOND = 'akis-q:2:1';

describe('mapLines', () => {
  it('gives the canonical ranges of each line and leaves out the parts of the app', () => {
    const map = mapLines(partsOf(FIRST), linesOf(FIRST, 2))!;
    expect(map).toHaveLength(2);
    // "Deneme alti" + end of the ayah: the sign and its number are no canonical characters.
    expect(map[0]!.map(({ ayah, start, end }) => [ayah, start, end])).toEqual([
      ['q:1:6', 0, 6],
      ['q:1:6', 6, 7],
      ['q:1:6', 7, 11],
    ]);
    expect(lineStart(map, 1)).toEqual({ ayah: 'q:1:7', offset: 0 });
  });

  it('cuts a word at the end of a line', () => {
    const text = textOf(partsOf(FIRST));
    const map = mapLines(partsOf(FIRST), [text.slice(0, 3), text.slice(3)])!;
    expect(map[0]).toEqual([{ ayah: 'q:1:6', start: 0, end: 3 }]);
    expect(lineStart(map, 1)).toEqual({ ayah: 'q:1:6', offset: 3 });
  });

  it('knows no canonical character on a line of signs', () => {
    const text = textOf(partsOf(FIRST));
    const mark = text.indexOf('\u00A0');
    const map = mapLines(partsOf(FIRST), [
      text.slice(0, mark),
      text.slice(mark, mark + 4),
      text.slice(mark + 4),
    ])!;
    expect(map[1]).toEqual([]);
    expect(lineStart(map, 1)).toBeNull();
    expect(lineStart(map, 2)).toEqual({ ayah: 'q:1:7', offset: 0 });
    expect(lineStart(map, 3)).toBeNull();
  });

  it('counts code points, and nothing is known when a line cuts one in two', () => {
    const parts = partsOf(SECOND);
    const text = textOf(parts);
    const pair = text.indexOf('\u{10e60}');
    const start = Array.from(`${BESMELE} `).length;
    const map = mapLines(parts, [text.slice(0, pair + 2), text.slice(pair + 2)])!;
    expect(lineStart(map, 1)).toEqual({ ayah: 'q:2:1', offset: start + 4 });
    expect(mapLines(parts, [text.slice(0, pair + 1), text.slice(pair + 1)])).toBeNull();
  });

  it.each([
    ['a character is missing', (text: string) => [text.slice(0, -1)]],
    ['a character is added', (text: string) => [text, 'x']],
    ['a line break was made up', (text: string) => [text.slice(0, 6), '\n', text.slice(6)]],
    ['there are no lines', () => []],
  ])('is null when %s', (_name, lines) => {
    expect(mapLines(partsOf(FIRST), lines(textOf(partsOf(FIRST))))).toBeNull();
  });

  it('finds the line of a character, or the next one for a character that is not drawn', () => {
    const map = mapLines(partsOf(FIRST), linesOf(FIRST, 1))!;
    expect(lineOf(map, 'q:1:6', 0)).toBe(0);
    expect(lineOf(map, 'q:1:6', 6)).toBe(0);
    expect(lineOf(map, 'q:1:6', 7)).toBe(1);
    expect(lineOf(map, 'q:1:7', 0)).toBe(2);
    expect(lineOf(map, 'q:1:7', 11)).toBeNull();
    expect(lineOf(map, 'q:2:1', 0)).toBeNull();
    // The space behind the besmele is drawn by no paragraph: the first line of the flow that follows it.
    const second = mapLines(partsOf(SECOND), linesOf(SECOND, 1))!;
    expect(lineOf(second, 'q:2:1', BESMELE.length)).toBe(0);
  });
});

/** The boxes of the page: paragraphs 300 apart, lines 100 high. */
function boxes(words: number, change: Partial<Record<string, ParagraphBox | null>> = {}): BoxOf {
  let y = 50;
  const all = new Map<string, ParagraphBox>();
  for (const key of [FIRST, BESMELE_KEY, SECOND]) {
    const lines = linesOf(key, words).map((text, i) => ({ text, y: i * 100, height: 100 }));
    const height = lines.length * 100 + 4;
    all.set(key, { y, height, lines });
    y += height + 30;
  }
  for (const [key, box] of Object.entries(change)) {
    if (box === null) all.delete(key);
    else if (box !== undefined) all.set(key, box);
  }
  return (key) => all.get(key);
}

describe('placeAtTop', () => {
  // One word to a line: the first paragraph has its lines at 50, 150, 250 and 350.
  const at = (top: number, boxOf = boxes(1)) => placeAtTop(PAGE, boxOf, top);

  it('is the start of the page at its top, measured or not', () => {
    expect(at(0)).toEqual({ anchor: 'q:1:6', ratio: 0 });
    expect(at(-12, () => undefined)).toEqual({ anchor: 'q:1:6', ratio: 0 });
  });

  it('is the first line with more than its half below the top', () => {
    expect(at(99)).toEqual({ anchor: 'q:1:6', ratio: 0 });
    expect(at(101)).toEqual({ anchor: 'q:1:6', ratio: 7 / 11 });
    expect(at(150)).toEqual({ anchor: 'q:1:6', ratio: 7 / 11 });
    expect(at(201)).toEqual({ anchor: 'q:1:7', ratio: 0 });
  });

  it('goes on to the besmele and to the next paragraph', () => {
    const second = boxes(1)(SECOND)!;
    // The besmele is the start of ayah 1 of the surah.
    expect(at(boxes(1)(BESMELE_KEY)!.y)).toEqual({ anchor: 'q:2:1', ratio: 0 });
    const length = Array.from(`${BESMELE} Den\u{10e60}eme bir`).length;
    expect(at(second.y)).toEqual({ anchor: 'q:2:1', ratio: (BESMELE.length + 1) / length });
    expect(at(second.y + 100)).toEqual({ anchor: 'q:2:1', ratio: (length - 3) / length });
  });

  it('is the first ayah of the paragraph when its lines are unknown or do not join', () => {
    const { y, height } = boxes(1)(SECOND)!;
    const unknown = { y, height };
    expect(at(y + 150, boxes(1, { [SECOND]: unknown }))).toEqual({ anchor: 'q:2:1', ratio: 0 });
    const other = { ...unknown, lines: [{ text: 'Deneme', y: 0, height: 100 }] };
    expect(at(y + 150, boxes(1, { [SECOND]: other }))).toEqual({ anchor: 'q:2:1', ratio: 0 });
  });

  it('is null below every measured paragraph and on a page without text', () => {
    expect(at(10_000)).toBeNull();
    expect(at(100, () => undefined)).toBeNull();
    expect(placeAtTop([], () => undefined, 0)).toBeNull();
  });
});

describe('topOfPlace', () => {
  const top = (anchor: string, ratio: number, boxOf = boxes(1)) =>
    topOfPlace(PAGE, boxOf, { anchor, ratio });

  it('is the line of the character, and 0 for the first line of the page', () => {
    expect(top('q:1:6', 0)).toBe(0);
    expect(top('q:1:6', 7 / 11)).toBe(150);
    expect(top('q:1:7', 0)).toBe(250);
    expect(top('q:2:1', 0)).toBe(boxes(1)(BESMELE_KEY)!.y);
    expect(top('q:2:2', 0)).toBe(boxes(1)(SECOND)!.y + 200);
  });

  it('is the paragraph that the ayah starts in when its lines do not join', () => {
    const { y, height } = boxes(1)(SECOND)!;
    const other = { y, height, lines: [{ text: 'Deneme', y: 0, height: 100 }] };
    expect(top('q:2:2', 0, boxes(1, { [SECOND]: other }))).toBe(y);
    // Ayah 1 of the surah starts in the besmele.
    const besmele = boxes(1)(BESMELE_KEY)!.y;
    expect(top('q:2:1', 0.9, boxes(1, { [SECOND]: other }))).toBe(besmele);
  });

  it('is null while the paragraph is not measured, and for an ayah of another page', () => {
    expect(top('q:1:7', 0, boxes(1, { [FIRST]: null }))).toBeNull();
    expect(top('q:1:7', 0, boxes(1, { [FIRST]: { y: 50, height: 400 } }))).toBeNull();
    expect(top('q:3:1', 0)).toBeNull();
  });

  it('comes back to the same character with other line breaks', () => {
    const narrow = boxes(1);
    const wide = boxes(3);
    // The second word of q:1:6, both words of q:1:7: the first paragraph has four lines of one word.
    const words = [
      ['q:1:6', 7],
      ['q:1:7', 0],
      ['q:1:7', 7],
    ] as const;
    for (const [i, [anchor, offset]] of words.entries()) {
      const saved = placeAtTop(PAGE, narrow, 50 + (i + 1) * 100)!;
      expect(saved).toEqual({ anchor, ratio: offset / 11 });
      const y = topOfPlace(PAGE, wide, saved)!;
      // The line at `y` of the wider layout holds the character that was saved.
      const box = wide(FIRST)!;
      const index = y === 0 ? 0 : box.lines!.findIndex((line) => box.y + line.y === y);
      const drawn = mapLines(
        partsOf(FIRST),
        box.lines!.map((line) => line.text),
      )![index]!;
      expect(drawn.some((r) => r.ayah === anchor && r.start <= offset && offset < r.end)).toBe(
        true,
      );
      // The saved place leads back to its own line of the narrow layout.
      expect(topOfPlace(PAGE, narrow, saved)).toBe(50 + (i + 1) * 100);
    }
  });
});

describe('juzOf', () => {
  const start = (no: number, anchor: string) =>
    ({ kind: 'cuz', no, anchor, secde_turu: null }) as const;
  const starts = [start(2, 'q:2:142'), start(1, 'q:1:1'), start(3, 'q:2:253')];

  it('is the last juz that has started', () => {
    expect(juzOf(starts, ayahByIndex(1).index)).toBe(1);
    expect(juzOf(starts, 148)).toBe(1);
    expect(juzOf(starts, 149)).toBe(2);
    expect(juzOf(starts, 6236)).toBe(3);
  });

  it('is null without a start before the ayah', () => {
    expect(juzOf([], 1)).toBeNull();
    expect(juzOf([start(2, 'q:2:142')], 1)).toBeNull();
  });

  it('takes the ayah of a place of the global order', () => {
    expect(ayahByIndex(8)).toEqual({ anchor: 'q:2:1', sure: 2, ayet: 1, index: 8 });
  });
});
