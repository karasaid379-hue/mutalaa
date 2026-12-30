// What stands in a row of Mushaf A, in reading order (K-59; A26 "Âyet sonu işareti"). The pipeline has the same rule in
// mutalaa_pipeline/mushaf_a/duzen.py (satir_ogeleri).
import { ayahAt, ayahIndex, format, tryParse } from '@mutalaa/anchors';
import { ayahEnd } from '../page-model.js';
import type { SegmentedAyah } from '../segment.js';
import { drawnWord } from './drawn-word.js';

/** An ayah row of the page layout. */
export interface RowWords {
  /** Anchors of the first and the last word, both in the row. */
  readonly firstWord: string;
  readonly lastWord: string;
  /** Ayah whose end mark stands at the start of this row; null: none. */
  readonly startMark: string | null;
  /** The same of the next ayah row, on whichever page it is. */
  readonly nextStartMark: string | null;
}

/** `anchor` is that of the word, or of the ayah that the mark ends. */
export interface RowItem {
  readonly kind: 'kelime' | 'isaret';
  readonly anchor: string;
}

function wordOf(anchor: string): { index: number; word: number } {
  const ref = tryParse(anchor)?.anchor;
  if (ref?.t !== 'q' || ref.ilk === undefined || ref.son !== undefined) {
    throw new RangeError(`Kelime capasi degil: ${anchor}`);
  }
  return { index: ayahIndex(ref.sure, ref.ayet), word: ref.ilk };
}

/** `wordCount`: words of the ayah at a place of the global order. */
export function rowItems(row: RowWords, wordCount: (ayahIndex: number) => number): RowItem[] {
  const first = wordOf(row.firstWord);
  const last = wordOf(row.lastWord);
  const items: RowItem[] = [];
  if (row.startMark !== null) items.push({ kind: 'isaret', anchor: row.startMark });
  for (let index = first.index; index <= last.index; index++) {
    const { sure, ayet } = ayahAt(index);
    const words = wordCount(index);
    const from = index === first.index ? first.word : 1;
    const to = index === last.index ? last.word : words;
    if (from > to || to > words) throw new RangeError(`Satirin kelimeleri yok: ${row.firstWord}`);
    for (let ilk = from; ilk <= to; ilk++) {
      items.push({ kind: 'kelime', anchor: format({ anchor: { t: 'q', sure, ayet, ilk } }) });
    }
    if (to < words) continue;
    const ayah = format({ anchor: { t: 'q', sure, ayet } });
    if (ayah !== row.nextStartMark) items.push({ kind: 'isaret', anchor: ayah });
  }
  if (items.length === 0) throw new RangeError(`Satir bos: ${row.firstWord}`);
  return items;
}

/** A mark and the word before it are one group; a mark at the start of the row is its own group. */
export function startsGroup(items: readonly RowItem[], index: number): boolean {
  return index === 0 || items[index]?.kind === 'kelime';
}

export interface DrawnWord {
  readonly anchor: string;
  readonly text: string;
}

/** The words of an ayah as Mushaf A draws them, each with the signs that follow it. */
export function drawnWords({ body }: SegmentedAyah): DrawnWord[] {
  const words: DrawnWord[] = [];
  body.forEach((piece, i) => {
    if (piece.kind !== 'kelime') return;
    const next = body[i + 1];
    const signs = next?.kind === 'ara' ? next.text : '';
    // The space before the next word is not a part of this one.
    const slice = piece.text + (i + 2 < body.length ? signs.slice(0, -1) : signs);
    words.push({ anchor: piece.anchor, text: drawnWord(piece.anchor, slice) });
  });
  return words;
}

/** The end mark of an ayah. The font has no no-break space, so the one of `ayahEnd` is left out. */
export function drawnMark(ayet: number): string {
  return ayahEnd(ayet).mark.slice(1);
}
