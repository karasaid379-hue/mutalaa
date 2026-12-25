import { AYET_SAYILARI } from './generated/ayet-sayilari.js';

// Global ayah order (1..6236), the value of unit.ayah_first and quran_word.ayah_index.

/** BEFORE[sure - 1] is the number of ayahs before the surah; the last item is the total. */
const BEFORE: readonly number[] = AYET_SAYILARI.reduce<number[]>(
  (sums, count) => [...sums, (sums.at(-1) ?? 0) + count],
  [0],
);

export const SURAH_TOTAL = AYET_SAYILARI.length;
export const AYAH_TOTAL = BEFORE.at(-1) ?? 0;

/** Number of ayahs of a surah; RangeError outside 1..114. */
export function ayahCount(sure: number): number {
  const count = AYET_SAYILARI[sure - 1];
  if (count === undefined) throw new RangeError('sure out of range');
  return count;
}

/** Global index of an ayah, 1..6236. */
export function ayahIndex(sure: number, ayet: number): number {
  if (!Number.isInteger(ayet) || ayet < 1 || ayet > ayahCount(sure)) {
    throw new RangeError('ayet out of range');
  }
  return (BEFORE[sure - 1] ?? 0) + ayet;
}

/** The ayah at a global index. */
export function ayahAt(index: number): { sure: number; ayet: number } {
  if (!Number.isInteger(index) || index < 1 || index > AYAH_TOTAL) {
    throw new RangeError('index out of range');
  }
  let low = 1;
  let high = SURAH_TOTAL;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (index <= (BEFORE[middle] ?? 0)) high = middle;
    else low = middle + 1;
  }
  return { sure: low, ayet: index - (BEFORE[low - 1] ?? 0) };
}
