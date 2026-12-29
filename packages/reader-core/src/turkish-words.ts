// Word boundaries of a running text (a meal): a selection, what is copied and the share link work on whole words
// (K-58). Positions are code points, [start, end).
import { createOffsetMap } from '@mutalaa/anchors';

/** A range of code points, [start, end). */
export interface CodePointRange {
  readonly start: number;
  readonly end: number;
}

// A word is a run of letters, marks and digits. A hyphen keeps two runs together, and so does an apostrophe or any of
// the signs that the translations write in its place: ’ ‘ ʼ ´ `.
const WORD = /[\p{L}\p{M}\p{N}]+(?:['\u2018\u2019\u02BC\u00B4`-][\p{L}\p{M}\p{N}]+)*/gu;

/** Words of `text` in reading order. */
export function wordRanges(text: string): CodePointRange[] {
  const map = createOffsetMap(text);
  return Array.from(text.matchAll(WORD), (match) => ({
    start: map.utf16ToCp(match.index),
    end: map.utf16ToCp(match.index + match[0].length),
  }));
}

/**
 * The range widened to the words it overlaps; an empty range takes the word it stands in. Null when it touches no word.
 * Throws RangeError for a range outside the text.
 */
export function expandToWords(text: string, start: number, end: number): CodePointRange | null {
  const { length } = createOffsetMap(text);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
    throw new RangeError('range must be integers');
  }
  if (start < 0 || start > end || end > length) throw new RangeError('range out of text');

  const hit = wordRanges(text).filter((word) =>
    start === end ? word.start <= start && start < word.end : word.start < end && word.end > start,
  );
  const first = hit[0];
  const last = hit.at(-1);
  return first === undefined || last === undefined ? null : { start: first.start, end: last.end };
}
