import type { Span } from './types.js';

// Offsets (Capa semasi 8): code point positions, [start, end). Conversion to UTF-16 happens
// only here. Invalid positions throw RangeError (K-35 item 8).

const NONSPACING_MARK = /^\p{Mn}$/u;
const SURROGATE_PAIR = /[\uD800-\uDBFF][\uDC00-\uDFFF]/;

function checkInt(value: number, name: string): void {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${name} must be an integer`);
}

/** UTF-16 index of code point position `cp`; cp in [0, number of code points]. */
export function cpToUtf16(text: string, cp: number): number {
  checkInt(cp, 'cp');
  if (cp < 0) throw new RangeError('cp out of range');
  let index = 0;
  let count = 0;
  for (const ch of text) {
    if (count === cp) return index;
    index += ch.length;
    count++;
  }
  if (count === cp) return index;
  throw new RangeError('cp out of range');
}

/** Code point position of UTF-16 index `i`; throws inside a surrogate pair. */
export function utf16ToCp(text: string, i: number): number {
  checkInt(i, 'i');
  if (i < 0 || i > text.length) throw new RangeError('i out of range');
  let index = 0;
  let count = 0;
  for (const ch of text) {
    if (index === i) return count;
    if (index > i) break; // i fell between the two units of a pair
    index += ch.length;
    count++;
  }
  if (index === i) return count;
  throw new RangeError('i is inside a surrogate pair');
}

/**
 * Snap a span to cluster boundaries: a start on a nonspacing mark (Mn) moves back, an end
 * before an Mn moves forward. Only Mn counts. Requires 0 <= start <= end <= length.
 */
export function snapSpan(text: string, s: Span): Span {
  return createOffsetMap(text).snapSpan(s);
}

/** Offset conversions of one text, for many calls. Same results and same errors as the single functions. */
export interface OffsetMap {
  readonly text: string;
  /** Number of code points. */
  readonly length: number;
  cpToUtf16(cp: number): number;
  utf16ToCp(i: number): number;
  /** Text of the code point range [start, end); throws RangeError unless 0 <= start <= end <= length. */
  slice(start: number, end: number): string;
  snapSpan(s: Span): Span;
}

/** Position tables of a text that has surrogate pairs. */
function buildTables(text: string): { toUtf16: Uint32Array; toCp: Int32Array; length: number } {
  const toUtf16 = new Uint32Array(text.length + 1);
  const toCp = new Int32Array(text.length + 1).fill(-1); // -1: inside a surrogate pair
  let index = 0;
  let count = 0;
  for (const ch of text) {
    toUtf16[count] = index;
    toCp[index] = count;
    index += ch.length;
    count++;
  }
  toUtf16[count] = index;
  toCp[index] = count;
  return { toUtf16, toCp, length: count };
}

/** Reads the text once. A text without surrogate pairs needs no table: both positions are equal. */
export function createOffsetMap(text: string): OffsetMap {
  const tables = SURROGATE_PAIR.test(text) ? buildTables(text) : null;
  const length = tables?.length ?? text.length;

  const toUtf16 = (cp: number): number => {
    checkInt(cp, 'cp');
    if (cp < 0 || cp > length) throw new RangeError('cp out of range');
    return tables?.toUtf16[cp] ?? cp + 0; // + 0: never -0
  };
  const toCp = (i: number): number => {
    checkInt(i, 'i');
    if (i < 0 || i > text.length) throw new RangeError('i out of range');
    const cp = tables?.toCp[i] ?? i + 0;
    if (cp < 0) throw new RangeError('i is inside a surrogate pair');
    return cp;
  };
  const checkSpan = (start: number, end: number): void => {
    checkInt(start, 'start');
    checkInt(end, 'end');
    if (start < 0 || start > end || end > length) throw new RangeError('span out of range');
  };
  const slice = (start: number, end: number): string => {
    checkSpan(start, end);
    return text.slice(toUtf16(start), toUtf16(end));
  };
  const isMark = (cp: number): boolean => NONSPACING_MARK.test(slice(cp, cp + 1));

  return Object.freeze({
    text,
    length,
    cpToUtf16: toUtf16,
    utf16ToCp: toCp,
    slice,
    snapSpan: (s: Span): Span => {
      checkSpan(s.start, s.end);
      let { start, end } = s;
      while (start > 0 && start < length && isMark(start)) start--;
      while (end < length && isMark(end)) end++;
      return { start, end };
    },
  });
}
