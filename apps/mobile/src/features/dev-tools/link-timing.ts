// The numbers of the link timing screen (A25.4; K-58 item 12).
import { ayahByIndex } from '@mutalaa/reader-core';

export const SAMPLES = 100;
const AYAHS = 6236;

/** Ayahs spread over the whole Quran, so that no page of the database serves all of them. */
export const sampleAnchors = (count: number = SAMPLES): string[] =>
  Array.from({ length: count }, (_, i) => ayahByIndex(Math.floor((i * AYAHS) / count) + 1).anchor);

/** Nearest rank: the value at position ceil(p * n) of the sorted list; 0 for an empty one. */
export function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? 0;
}

export interface Times {
  /** Until the rows of the query are there. */
  readonly query: number[];
  /** Until the first rows are drawn. */
  readonly view: number[];
}

export const newTimes = (): Times => ({ query: [], view: [] });
