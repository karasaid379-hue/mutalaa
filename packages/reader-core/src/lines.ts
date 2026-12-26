// Which characters of the canonical text stand on which drawn line, and where a reading place is on a page (K-57 item
// 6; Mobil mimari 5). Pure: the platform gives the texts of its lines and their positions as plain numbers. A place is
// an ayah and the ratio of a code point in its text, so it survives another font size or width.
import { createOffsetMap } from '@mutalaa/anchors';
import type { FlowPart, PageBlock, TextPart } from './page-model.js';
import { offsetRatio, positionFromRatio } from './position.js';

/** A range of unit.text of one ayah, in code points, [start, end). */
export interface LineRange {
  readonly ayah: string;
  readonly start: number;
  readonly end: number;
}

/** The canonical ranges of each line of a paragraph, in order; a line of signs of the app only has none. */
export type LineMap = readonly (readonly LineRange[])[];

/** The range of `[from, to)` of the string of a part; null when it cuts a character in two. */
function rangeOf(part: TextPart, from: number, to: number): LineRange | null {
  const { ayah, start, end } = part;
  if (from === 0 && to === part.text.length) return { ayah, start, end };
  try {
    const offsets = createOffsetMap(part.text);
    return { ayah, start: start + offsets.utf16ToCp(from), end: start + offsets.utf16ToCp(to) };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/**
 * Traces the lines of a drawn paragraph back to the canonical text. `parts` are what the paragraph draws and `lines`
 * the texts of its lines as onTextLayout gives them. The parts that the app makes (`sus`) are left out. null when the
 * lines do not join to the text of the parts, or when one cuts a character: then nothing is known about the lines.
 */
export function mapLines(parts: readonly FlowPart[], lines: readonly string[]): LineMap | null {
  if (lines.join('') !== parts.map((part) => part.text).join('')) return null;
  const map: LineRange[][] = [];
  let index = 0;
  /** UTF-16 units of the paragraph: where the part at `index` starts, and how far the lines have come. */
  let partStart = 0;
  let position = 0;
  for (const line of lines) {
    const end = position + line.length;
    const ranges: LineRange[] = [];
    while (position < end) {
      const part = parts[index]!;
      const partEnd = partStart + part.text.length;
      const stop = Math.min(end, partEnd);
      if (part.kind === 'metin') {
        const range = rangeOf(part, position - partStart, stop - partStart);
        if (range === null) return null;
        ranges.push(range);
      }
      position = stop;
      if (stop === partEnd) {
        index++;
        partStart = partEnd;
      }
    }
    map.push(ranges);
  }
  return map;
}

/** The first canonical character of a line; null when the line holds none. */
export function lineStart(map: LineMap, line: number): { ayah: string; offset: number } | null {
  const first = map[line]?.[0];
  return first === undefined ? null : { ayah: first.ayah, offset: first.start };
}

/**
 * The line of code point `offset` of an ayah, or the next line that draws the ayah when the character itself is not
 * drawn; null when the paragraph draws nothing of the ayah from there on.
 */
export function lineOf(map: LineMap, ayah: string, offset: number): number | null {
  const line = map.findIndex((ranges) =>
    ranges.some((range) => range.ayah === ayah && range.end > offset),
  );
  return line < 0 ? null : line;
}

/** A place in the text of a page: an ayah and the ratio of a code point in it (K-57 item 6). */
export interface ReadingPlace {
  readonly anchor: string;
  readonly ratio: number;
}

/** A drawn line; `y` is from the top of its paragraph. */
export interface LineBox {
  readonly text: string;
  readonly y: number;
  readonly height: number;
}

/** What the platform has measured of a paragraph; `y` is from the top of the page. */
export interface ParagraphBox {
  readonly y: number;
  readonly height: number;
  /** Left out until the text has been laid out. */
  readonly lines?: readonly LineBox[];
}

/** The measure of the paragraph of a block, by the key of the block. */
export type BoxOf = (key: string) => ParagraphBox | undefined;

interface Paragraph {
  readonly key: string;
  readonly parts: readonly FlowPart[];
}

/** The paragraphs of a page that draw canonical text, in reading order. */
function paragraphsOf(blocks: readonly PageBlock[]): Paragraph[] {
  return blocks.flatMap((block): Paragraph[] => {
    if (block.kind === 'besmele') return [{ key: block.key, parts: [block.text] }];
    if (block.kind === 'akis') return [{ key: block.key, parts: block.parts }];
    return [];
  });
}

/** Code points of an ayah of the page; 0 when the page does not hold it. */
function lengthOf(blocks: readonly PageBlock[], ayah: string): number {
  let length = 0;
  for (const block of blocks) {
    const parts =
      block.kind === 'akis'
        ? block.parts
        : block.kind === 'besmele'
          ? [block.text, block.space]
          : [];
    for (const part of parts) {
      if (part.kind === 'metin' && part.ayah === ayah) length = Math.max(length, part.end);
    }
  }
  return length;
}

const textsOf = (lines: readonly LineBox[]) => lines.map((line) => line.text);

/**
 * The place of the topmost line that is seen when the page is scrolled to `top`: the first line with more than its half
 * below `top`. When the lines of the paragraph are not known, or do not join to its text, it is the start of the first
 * ayah of that paragraph. null when no measured paragraph reaches below `top`.
 */
export function placeAtTop(
  blocks: readonly PageBlock[],
  boxOf: BoxOf,
  top: number,
): ReadingPlace | null {
  const paragraphs = paragraphsOf(blocks);
  const first = paragraphs[0]?.parts[0]?.ayah;
  if (first === undefined) return null;
  if (!(top > 0)) return { anchor: first, ratio: 0 };
  for (const { key, parts } of paragraphs) {
    const box = boxOf(key);
    if (box === undefined || box.y + box.height <= top) continue;
    const map = box.lines === undefined ? null : mapLines(parts, textsOf(box.lines));
    if (map === null) return { anchor: parts[0]!.ayah, ratio: 0 };
    for (const [index, line] of box.lines!.entries()) {
      if (box.y + line.y + line.height / 2 <= top) continue;
      const start = lineStart(map, index);
      if (start !== null) {
        const ratio = offsetRatio(start.offset, lengthOf(blocks, start.ayah));
        return { anchor: start.ayah, ratio };
      }
    }
  }
  return null;
}

/**
 * How far the page has to be scrolled to show a place at its top: the line of its character, 0 for the first line of
 * the page. When the lines do not join to the text, the paragraph that the ayah starts in. null while that paragraph
 * has not been measured, and for an ayah that is not on the page.
 */
export function topOfPlace(
  blocks: readonly PageBlock[],
  boxOf: BoxOf,
  place: ReadingPlace,
): number | null {
  const paragraphs = paragraphsOf(blocks);
  const length = lengthOf(blocks, place.anchor);
  if (length === 0) return null;
  const offset = positionFromRatio(place.ratio, length);
  const index = paragraphs.findIndex(({ parts }) =>
    parts.some((part) => part.kind === 'metin' && part.ayah === place.anchor && part.end > offset),
  );
  const found = paragraphs[index];
  if (found === undefined) return null;
  const box = boxOf(found.key);
  if (box?.lines === undefined) return null;

  const map = mapLines(found.parts, textsOf(box.lines));
  if (map === null) {
    const start = paragraphs.findIndex(({ parts }) =>
      parts.some((part) => part.ayah === place.anchor),
    );
    return start === 0 ? 0 : (boxOf(paragraphs[start]!.key)?.y ?? null);
  }
  const line = lineOf(map, place.anchor, offset);
  if (line === null) return null;
  // With the first line of the page, what stands above it is seen too.
  return index === 0 && line === 0 ? 0 : box.y + box.lines[line]!.y;
}
