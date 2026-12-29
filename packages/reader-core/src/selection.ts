// The selection of the reader (K-58 items 1, 3 and 4): one canonical anchor per ayah, in reading order, whole words.
// A word number starts at 1 (K-43); the offsets of a meal are code points.
import {
  ayahAt,
  ayahIndex,
  createOffsetMap,
  format,
  tryParse,
  type AnchorRef,
} from '@mutalaa/anchors';
import type { SegmentedAyah, WordPiece } from './segment.js';
import { wordRanges, type CodePointRange } from './turkish-words.js';

export const MAX_SELECTION_AYAHS = 50;

export type SelectionKind = 'kuran' | 'meal';

export interface TextSelection {
  readonly kind: SelectionKind;
  /** One anchor per ayah, for example `q:2:255:3-7` or `meal:elmalili:2:255@0-12`. */
  readonly segments: readonly string[];
}

export type SelectionResult =
  | { readonly ok: true; readonly selection: TextSelection }
  /** Too long: nothing is cut off, the caller says so. */
  | { readonly ok: false; readonly reason: 'sinir'; readonly ayahs: number };

export interface WordRange {
  readonly first: number;
  readonly last: number;
}

/** One end of a Quran selection. */
export interface WordPoint {
  readonly sure: number;
  readonly ayet: number;
  /** null: the whole ayah (its end sign was touched). */
  readonly word: number | null;
  /** Number of words of the ayah. */
  readonly words: number;
}

/** One end of a meal selection: a word of a paragraph. */
export interface MealPoint {
  /** Id of the translation, as in its anchors. */
  readonly meal: string;
  readonly sure: number;
  readonly ayet: number;
  /** Text of the paragraph. */
  readonly text: string;
  /** Code points of the touched word, [start, end). */
  readonly start: number;
  readonly end: number;
}

/** A segment read back: the words of an ayah, or a range of a paragraph; null means all of it. */
export interface SelectionPart {
  readonly sure: number;
  readonly ayet: number;
  readonly words: WordRange | null;
  readonly span: CodePointRange | null;
}

/** The ayahs from one to the other, or the number of them when they are too many. */
function between(from: number, to: number): number[] | { readonly tooMany: number } {
  const count = to - from + 1;
  if (count > MAX_SELECTION_AYAHS) return { tooMany: count };
  return Array.from({ length: count }, (_, i) => from + i);
}

function ayahWords(sure: number, ayet: number, first: number, last: number, words: number): string {
  if (first <= 1 && last >= words) return format({ anchor: { t: 'q', sure, ayet } });
  const son = last > first ? { son: last } : {};
  return format({ anchor: { t: 'q', sure, ayet, ilk: first, ...son } });
}

/** The selection between two touched words, in either direction. */
export function selectWords(a: WordPoint, b: WordPoint): SelectionResult {
  const ends = [a, b].map((point) => ({
    index: ayahIndex(point.sure, point.ayet),
    first: point.word ?? 1,
    last: point.word ?? point.words,
    words: point.words,
  }));
  ends.sort((x, y) => x.index - y.index || x.first - y.first);
  const [from, to] = ends as [(typeof ends)[0], (typeof ends)[0]];
  const ayahs = between(from.index, to.index);
  if (!Array.isArray(ayahs)) return { ok: false, reason: 'sinir', ayahs: ayahs.tooMany };

  const segments = ayahs.map((index) => {
    const { sure, ayet } = ayahAt(index);
    if (from.index === to.index) {
      return ayahWords(sure, ayet, from.first, Math.max(from.last, to.last), from.words);
    }
    if (index === from.index) return ayahWords(sure, ayet, from.first, from.words, from.words);
    if (index === to.index) return ayahWords(sure, ayet, 1, to.last, to.words);
    return format({ anchor: { t: 'q', sure, ayet } });
  });
  return { ok: true, selection: { kind: 'kuran', segments } };
}

/** The range of a paragraph; a range that holds all its words is the paragraph. */
function mealAnchorOf(
  meal: string,
  sure: number,
  ayet: number,
  text: string,
  start: number,
  end: number,
): string {
  const words = wordRanges(text);
  const from = start <= (words[0]?.start ?? 0) ? 0 : start;
  const length = createOffsetMap(text).length;
  const to = end >= (words.at(-1)?.end ?? length) ? length : end;
  const span = from === 0 && to === length ? undefined : { start: from, end: to };
  return format({ anchor: { t: 'meal', meal, sure, ayet }, ...(span && { span }) });
}

/** The selection between two words of meal paragraphs, in either direction. */
export function selectMeal(a: MealPoint, b: MealPoint): SelectionResult {
  const ends = [a, b].map((point) => ({ ...point, index: ayahIndex(point.sure, point.ayet) }));
  ends.sort((x, y) => x.index - y.index || x.start - y.start);
  const [from, to] = ends as [(typeof ends)[0], (typeof ends)[0]];
  const ayahs = between(from.index, to.index);
  if (!Array.isArray(ayahs)) return { ok: false, reason: 'sinir', ayahs: ayahs.tooMany };

  const segments = ayahs.map((index) => {
    const { sure, ayet } = ayahAt(index);
    const { meal } = from;
    if (from.index === to.index) {
      return mealAnchorOf(meal, sure, ayet, from.text, from.start, Math.max(from.end, to.end));
    }
    if (index === from.index) {
      const length = createOffsetMap(from.text).length;
      return mealAnchorOf(meal, sure, ayet, from.text, from.start, length);
    }
    if (index === to.index) return mealAnchorOf(meal, sure, ayet, to.text, 0, to.end);
    return format({ anchor: { t: 'meal', meal, sure, ayet } });
  });
  return { ok: true, selection: { kind: 'meal', segments } };
}

function partOf({ anchor, span }: AnchorRef): SelectionPart | null {
  if (anchor.t === 'q') {
    const words =
      anchor.ilk === undefined ? null : { first: anchor.ilk, last: anchor.son ?? anchor.ilk };
    return { sure: anchor.sure, ayet: anchor.ayet, words, span: null };
  }
  if (anchor.t === 'meal') {
    return { sure: anchor.sure, ayet: anchor.ayet, words: null, span: span ?? null };
  }
  return null;
}

/** The segments of a selection, read back. */
export function selectionParts(selection: TextSelection): SelectionPart[] {
  return selection.segments.flatMap((segment) => {
    const ref = tryParse(segment);
    const part = ref === null ? null : partOf(ref);
    return part === null ? [] : [part];
  });
}

/**
 * The Arabic text of an ayah of a selection: a slice of unit.text from the first selected word to the last, with the
 * signs between them; up to the last word of the ayah it keeps the signs after it. The unnumbered basmala and the
 * drawn ornament are not part of it.
 */
export function quranText(ayah: SegmentedAyah, words: WordRange | null): string {
  const all = ayah.pieces.filter((piece): piece is WordPiece => piece.kind === 'kelime');
  const first = all[(words?.first ?? 1) - 1];
  if (words !== null && words.last > all.length) throw new RangeError('word out of the ayah');
  const last = words === null || words.last === all.length ? null : all[words.last - 1];
  if (first === undefined || last === undefined) throw new RangeError('word out of the ayah');
  const { offsets } = ayah.canonical;
  return offsets.slice(first.start, last?.end ?? offsets.length);
}
