// The short piece of text of a panel row, around the words that matched (K-58 item 6). The text is the canonical text
// of the unit; it is cut only between words.
import { createOffsetMap } from '@mutalaa/anchors';
import type { CodePointRange } from '../turkish-words.js';

export interface Snippet {
  readonly text: string;
  /** Ranges of `text` to emphasise, code points. */
  readonly marks: readonly CodePointRange[];
  /** Text was left out before or after. */
  readonly before: boolean;
  readonly after: boolean;
}

/** Code points of a row: about two lines on a phone. */
export const SNIPPET_LENGTH = 120;
/** Code points kept before the first mark. */
const LEAD = 40;
/** A word has a letter or a digit; a pause sign that stands alone has neither. */
const WORDLIKE = /[\p{L}\p{N}]/u;

export function snippetOf(
  text: string,
  marks: readonly CodePointRange[] = [],
  length: number = SNIPPET_LENGTH,
): Snippet {
  const map = createOffsetMap(text);
  const isSpace = (at: number): boolean => map.slice(at, at + 1) === ' ';
  const first = marks[0]?.start ?? 0;

  let start = map.length > length ? Math.max(0, first - LEAD) : 0;
  // Forward to the start of a word, never past the first mark.
  while (start > 0 && start < first && !isSpace(start - 1)) start++;
  // A cut piece does not begin with a sign: it belongs to the word before it.
  while (start > 0 && start < first) {
    let next = start;
    while (next < first && !isSpace(next)) next++;
    if (WORDLIKE.test(map.slice(start, next))) break;
    start = Math.min(first, next + 1);
  }
  let end = Math.min(map.length, start + length);
  // Back to the end of a word, never before the end of the first mark.
  const least = Math.max(marks[0]?.end ?? 0, start + 1);
  while (end < map.length && end > least && !isSpace(end)) end--;

  return {
    text: map.slice(start, end),
    marks: marks
      .filter((mark) => mark.end > start && mark.start < end)
      .map((mark) => ({
        start: Math.max(mark.start, start) - start,
        end: Math.min(mark.end, end) - start,
      })),
    before: start > 0,
    after: end < map.length,
  };
}
