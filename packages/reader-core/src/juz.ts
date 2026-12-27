// The juz of an ayah, from the starts of the juz in `quran_marker`.
import type { QuranMarker } from './queries.js';
import { ayahAddress } from './segment.js';

/**
 * The juz that an ayah is in; `index` is its global order and `starts` are the markers of kind 'cuz'
 * (`loadMarkersOfKind`), in any order. null before the first start.
 */
export function juzOf(starts: readonly QuranMarker[], index: number): number | null {
  let juz: number | null = null;
  let nearest = 0;
  for (const { no, anchor } of starts) {
    const start = ayahAddress(anchor).index;
    if (start > index || start < nearest) continue;
    juz = no;
    nearest = start;
  }
  return juz;
}
