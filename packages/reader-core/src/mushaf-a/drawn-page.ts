// The lines of a page of Mushaf A with the text that is drawn, and where a reading place is among them (K-59; K-57 item
// 6). Every row has the same height, so a place needs no measuring: it is the number of a row.
import { ayahIndex, format, tryParse } from '@mutalaa/anchors';
import type { ReadingPlace } from '../lines.js';
import { offsetRatio, positionFromRatio } from '../position.js';
import type { SegmentedAyah, WordPiece } from '../segment.js';
import type { AyahLine, HeadLine } from './line-layout.js';
import { drawnMark, drawnWords, rowItems, type RowItem } from './row-items.js';

/** An item with the text that is drawn, which is not always the canonical one. */
export interface DrawnItem extends RowItem {
  readonly text: string;
}

export type DrawnAyahLine<Line extends AyahLine = AyahLine> = Line & {
  readonly items: readonly DrawnItem[];
};
/** `text` null: the pack has no name for the surah. */
export type DrawnHeadLine = HeadLine & { readonly text: string | null };
export type DrawnLine<Line extends AyahLine = AyahLine> = DrawnAyahLine<Line> | DrawnHeadLine;

const ayahAnchor = (sure: number, ayet: number) => format({ anchor: { t: 'q', sure, ayet } });

/** `q:2:255` of the item; that of a mark is the ayah that it ends. */
export function ayahOfItem({ anchor }: RowItem): string {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q') throw new RangeError(`Kur'an capasi degil: ${anchor}`);
  return ayahAnchor(ref.sure, ref.ayet);
}

/**
 * `ayahs`: all ayahs of the lines, in order without a gap. `nameOf`: the Arabic name of a surah. Throws RangeError when
 * an ayah is missing, so that no line is drawn with a hole.
 */
export function drawLines<Line extends AyahLine>(
  lines: readonly (Line | HeadLine)[],
  ayahs: readonly SegmentedAyah[],
  nameOf: (sure: number) => string | null | undefined,
): DrawnLine<Line>[] {
  const first = ayahs[0]?.address.index ?? 0;
  const words = ayahs.map(drawnWords);
  const texts = new Map(words.flat().map(({ anchor, text }) => [anchor, text]));
  const textOf = (item: RowItem): string => {
    if (item.kind === 'isaret') {
      return drawnMark(Number(item.anchor.slice(item.anchor.lastIndexOf(':') + 1)));
    }
    const text = texts.get(item.anchor);
    if (text === undefined) throw new RangeError(`Satirin kelimesi yok: ${item.anchor}`);
    return text;
  };
  return lines.map((line): DrawnLine<Line> => {
    if (line.kind === 'ayet') {
      const items = rowItems(line.words, (index) => words[index - first]?.length ?? 0);
      return { ...line, items: items.map((item) => ({ ...item, text: textOf(item) })) };
    }
    if (line.kind === 'besmele') {
      const besmele = ayahs[ayahIndex(line.sure, 1) - first]?.besmele;
      if (!besmele) throw new RangeError(`Besmele yok: ${line.sure}`);
      return { ...line, text: besmele.text };
    }
    return { ...line, text: nameOf(line.sure) || null };
  });
}

/** What an ayah, a heading or a besmele takes of the page, in rows from the first one. */
export interface PageBand {
  readonly kind: 'ayet' | HeadLine['kind'];
  /** The ayah; that of a heading or a besmele is the first one of its surah. */
  readonly anchor: string;
  readonly from: number;
  readonly to: number;
}

/**
 * The page cut into bands from top to bottom, one for each ayah and each heading, that do not overlap. Ayahs that share
 * a row share its height, so the order from the top is the reading order for a screen reader too, which would else take
 * two boxes beside each other from left to right.
 */
export function pageBands(lines: readonly DrawnLine[]): PageBand[] {
  const bands: { kind: PageBand['kind']; anchor: string; from: number; to: number }[] = [];
  lines.forEach((line, row) => {
    if (line.kind !== 'ayet') {
      const anchor = ayahAnchor(line.sure, 1);
      bands.push({ kind: line.kind, anchor, from: row, to: row + 1 });
      return;
    }
    line.items.forEach((item, i) => {
      const anchor = ayahOfItem(item);
      const to = row + (i + 1) / line.items.length;
      const last = bands.at(-1);
      if (last?.kind === 'ayet' && last.anchor === anchor) last.to = to;
      else bands.push({ kind: 'ayet', anchor, from: row + i / line.items.length, to });
    });
  });
  return bands;
}

const wordsOf = (ayah: SegmentedAyah) =>
  ayah.pieces.filter((piece): piece is WordPiece => piece.kind === 'kelime');

/** The place at the top when `row` is the first row that is seen. */
export function placeOfRow(
  lines: readonly DrawnLine[],
  ayahs: readonly SegmentedAyah[],
  row: number,
): ReadingPlace | null {
  const start = (anchor: string): ReadingPlace => ({ anchor, ratio: 0, view: 'mushaf-c' });
  if (row <= 0) return ayahs[0] === undefined ? null : start(ayahs[0].address.anchor);
  const line = lines[row];
  if (line === undefined) return null;
  if (line.kind !== 'ayet') {
    const anchor = ayahAnchor(line.sure, 1);
    // A heading at the foot of the page: its surah begins on the next one.
    return ayahs.some(({ address }) => address.anchor === anchor)
      ? start(anchor)
      : placeOfRow(lines, ayahs, row - 1);
  }
  const anchor = line.words.firstWord;
  const ayah = ayahs.find(
    ({ address }) => address.anchor === ayahOfItem({ kind: 'kelime', anchor }),
  );
  const word = ayah && wordsOf(ayah).find((piece) => piece.anchor === anchor);
  if (ayah === undefined || word === undefined) return null;
  return {
    ...start(ayah.address.anchor),
    ratio: offsetRatio(word.start, ayah.canonical.offsets.length),
  };
}

/**
 * The row of a place: that of its character, and of the heading above it at the start of a surah. A ratio in another
 * text stands for the start of the ayah. null: the ayah is not on the page.
 */
export function rowOfPlace(
  lines: readonly DrawnLine[],
  ayahs: readonly SegmentedAyah[],
  { anchor, ratio, view }: ReadingPlace,
): number | null {
  const ayah = ayahs.find(({ address }) => address.anchor === anchor);
  if (ayah === undefined) return null;
  const offset = view === 'mushaf-c' ? positionFromRatio(ratio, ayah.canonical.offsets.length) : 0;
  return rowOfOffset(lines, ayah, offset);
}

/** The row of a code point of an ayah; null when the ayah is not in the lines. */
export function rowOfOffset(
  lines: readonly DrawnLine[],
  ayah: SegmentedAyah,
  offset: number,
): number | null {
  const words = wordsOf(ayah);
  const word = words.findLast((piece) => piece.start <= offset) ?? words[0];
  let row = lines.findIndex(
    (line) => line.kind === 'ayet' && line.items.some((item) => item.anchor === word?.anchor),
  );
  if (row < 0) return null;
  // Before the first word there is the besmele, and above it the name of the surah.
  if (offset === 0 && ayah.address.ayet === 1) {
    while (row > 0 && lines[row - 1]!.kind !== 'ayet') row--;
  }
  return row;
}
