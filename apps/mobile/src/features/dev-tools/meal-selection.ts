// What a selection event of the meal trial means (A25.1). The ends a TextInput reports are UTF-16 indexes; the app
// works in code points. No position a TextInput may report makes this throw.
import { cpToUtf16, utf16ToCp } from '@mutalaa/anchors';
import { expandToWords, type CodePointRange } from '@mutalaa/reader-core';

/** The ends of a selection as the event gives them. */
export interface Selection {
  readonly start: number;
  readonly end: number;
}

/** A code point position, or why a UTF-16 index has none: inside a surrogate pair, or outside the text. */
export type Position = number | 'vekil' | 'disari';

export interface SelectionReading {
  readonly from: Position;
  readonly to: Position;
  /** The range widened to whole words, with its text; 'yok': no word there; 'hesaplanamadi': an end has no position. */
  readonly words: (CodePointRange & { readonly text: string }) | 'yok' | 'hesaplanamadi';
}

function position(text: string, index: number): Position {
  if (index < 0 || index > text.length) return 'disari';
  try {
    return utf16ToCp(text, index);
  } catch (error) {
    if (error instanceof RangeError) return 'vekil';
    throw error;
  }
}

export function readSelection(text: string, { start, end }: Selection): SelectionReading {
  const from = position(text, start);
  const to = position(text, end);
  if (typeof from !== 'number' || typeof to !== 'number') {
    return { from, to, words: 'hesaplanamadi' };
  }
  // The handles may be dragged past each other.
  const range = expandToWords(text, Math.min(from, to), Math.max(from, to));
  if (range === null) return { from, to, words: 'yok' };
  const cut = text.slice(cpToUtf16(text, range.start), cpToUtf16(text, range.end));
  return { from, to, words: { ...range, text: cut } };
}
