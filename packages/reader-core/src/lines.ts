// Which characters of the canonical text stand on which drawn line, and where a reading place is in a pane (K-57 item
// 6; Mobil mimari 5). Pure: the platform gives the texts of its lines and their positions as plain numbers. A place is
// an ayah, a view and the ratio of a code point in the text of that view, so it survives another font size or width.
import { createOffsetMap } from '@mutalaa/anchors';
import { drawnText, type FlowPart, type TextPart } from './page-model.js';
import type { Paragraph, ReadingView } from './paragraphs.js';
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
  if (lines.join('') !== parts.map(drawnText).join('')) return null;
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

/** A place in the text of the reader: an ayah and the ratio of a code point in its text of a view (K-57 item 6). */
export interface ReadingPlace {
  readonly anchor: string;
  readonly ratio: number;
  /** The text that the ratio belongs to. */
  readonly view: ReadingView;
}

/** A drawn line; `y` is from the top of its paragraph. */
export interface LineBox {
  readonly text: string;
  readonly y: number;
  readonly height: number;
}

/** What the platform has measured of a paragraph or a box; `y` is from the top of the pane. */
export interface ParagraphBox {
  readonly y: number;
  readonly height: number;
  /** Left out until the text has been laid out. */
  readonly lines?: readonly LineBox[];
}

/** The measure of a paragraph or of the box that opens it (`lead`), by its key. */
export type BoxOf = (key: string) => ParagraphBox | undefined;

/**
 * Told the key of a paragraph whose drawn lines do not join to its text, where the place then falls back to the
 * paragraph. The key only: no text leaves this module by it.
 */
export type OnLineMismatch = (key: string) => void;

/** Code points of an ayah in the given paragraphs; 0 when they do not hold its text. */
function lengthOf(paragraphs: readonly Paragraph[], ayah: string): number {
  let length = 0;
  for (const { parts, hidden = [] } of paragraphs) {
    for (const part of [...parts, ...hidden]) {
      if (part.kind === 'metin' && part.ayah === ayah) length = Math.max(length, part.end);
    }
  }
  return length;
}

const textsOf = (lines: readonly LineBox[]) => lines.map((line) => line.text);

/**
 * The place of the topmost line that is seen when a pane is scrolled to `top`: the first line with more than its half
 * below `top`. When the lines of the paragraph are not known, or do not join to its text, it is the start of the ayah
 * of that paragraph. null when no measured paragraph reaches below `top`.
 */
export function placeAtTop(
  paragraphs: readonly Paragraph[],
  boxOf: BoxOf,
  top: number,
  onMismatch?: OnLineMismatch,
): ReadingPlace | null {
  const head = paragraphs[0];
  if (head === undefined) return null;
  if (!(top > 0)) return { anchor: head.ayah, ratio: 0, view: head.view };
  for (const { key, view, ayah, parts } of paragraphs) {
    const box = boxOf(key);
    if (box === undefined || box.y + box.height <= top) continue;
    const map = box.lines === undefined ? null : mapLines(parts, textsOf(box.lines));
    if (map === null) {
      if (box.lines !== undefined) onMismatch?.(key);
      return { anchor: ayah, ratio: 0, view };
    }
    for (const [index, line] of box.lines!.entries()) {
      if (box.y + line.y + line.height / 2 <= top) continue;
      const start = lineStart(map, index);
      if (start !== null) {
        const length = lengthOf(
          paragraphs.filter((paragraph) => paragraph.view === view),
          start.ayah,
        );
        return { anchor: start.ayah, ratio: offsetRatio(start.offset, length), view };
      }
    }
  }
  return null;
}

/**
 * How far a pane has to be scrolled to show a place at its top: the line of its character, 0 for the first line of the
 * pane, the label of a paragraph for its first line. The ratio belongs to the text of the view of the place; where
 * that text is not drawn, the ayah is shown from its start. When the lines do not join to the text, the paragraph that
 * the ayah starts in. null while that paragraph has not been measured, and for an ayah that is not in the pane.
 */
export function topOfPlace(
  paragraphs: readonly Paragraph[],
  boxOf: BoxOf,
  place: ReadingPlace,
  onMismatch?: OnLineMismatch,
): number | null {
  let own = paragraphs.filter((paragraph) => paragraph.view === place.view);
  let length = lengthOf(own, place.anchor);
  let ratio = place.ratio;
  if (length === 0) {
    own = [...paragraphs];
    length = lengthOf(own, place.anchor);
    ratio = 0;
  }
  /** The top of a paragraph, from its label when it has one. */
  const startOf = (index: number): number | null => {
    if (index === 0) return 0;
    const paragraph = paragraphs[index];
    return paragraph === undefined ? null : (boxOf(paragraph.lead ?? paragraph.key)?.y ?? null);
  };
  // A row that draws no canonical text (a link, a missing meal) stands for its ayah.
  if (length === 0) {
    const row = paragraphs.findIndex((paragraph) => paragraph.ayah === place.anchor);
    return row < 0 ? null : startOf(row);
  }

  const offset = positionFromRatio(ratio, length);
  const found = own.find(({ parts }) =>
    parts.some((part) => part.kind === 'metin' && part.ayah === place.anchor && part.end > offset),
  );
  if (found === undefined) return null;
  const box = boxOf(found.key);
  if (box?.lines === undefined) return null;

  const map = mapLines(found.parts, textsOf(box.lines));
  if (map === null) {
    onMismatch?.(found.key);
    return startOf(
      paragraphs.findIndex(({ parts }) => parts.some((part) => part.ayah === place.anchor)),
    );
  }
  const line = lineOf(map, place.anchor, offset);
  if (line === null) return null;
  // With the first line of the pane, or of a paragraph with a label, what stands above it is seen too.
  const index = paragraphs.indexOf(found);
  if (line === 0 && (index === 0 || found.lead !== undefined)) return startOf(index);
  return box.y + box.lines[line]!.y;
}
