// The jump chain: where the reader came from, so that one tap leads back (K-58 items 8 and 9). The chain is in
// memory; chain[0] is the start. Every function returns a new list and leaves the given one as it is.
import type { ReadingPlace } from './lines.js';
import { positionFromRatio } from './position.js';

/** The start and the jumps after it. */
export const MAX_CHAIN = 12;

export interface ChainEntry {
  readonly place: ReadingPlace;
}

/**
 * True when both places show the same character of the same text. `length` is the number of code points of that text,
 * so the answer does not depend on the size of the type. The text itself is not compared.
 */
export function samePlace(a: ReadingPlace, b: ReadingPlace, length: number): boolean {
  return (
    a.anchor === b.anchor &&
    a.view === b.view &&
    positionFromRatio(a.ratio, length) === positionFromRatio(b.ratio, length)
  );
}

/**
 * The chain after a jump from `from` to `to`; `length` belongs to the text of `to`. A jump to the same place changes
 * nothing, a jump to the start closes the chain. When it gets too long, the oldest step after the start is dropped.
 */
export function chainAfterJump<E extends ChainEntry>(
  chain: readonly E[],
  from: E,
  to: ReadingPlace,
  length: number,
): readonly E[] {
  if (samePlace(from.place, to, length)) return chain;
  const start = chain[0];
  if (start !== undefined && samePlace(start.place, to, length)) return [];
  const next = [...chain, from];
  if (next.length > MAX_CHAIN) next.splice(1, 1);
  return next;
}

/** A move that is not a jump (the list of surahs): choosing the start ends the chain, anything else leaves it. */
export function chainAfterMove<E extends ChainEntry>(
  chain: readonly E[],
  to: ReadingPlace,
  length: number,
): readonly E[] {
  const start = chain[0];
  return start !== undefined && samePlace(start.place, to, length) ? [] : chain;
}

export interface ChainStep<E> {
  /** Where to go; null when the chain has no such step. */
  readonly entry: E | null;
  readonly chain: readonly E[];
}

/**
 * Back to the step `index` (the last one for the back key, 0 for the chip and "Okuduğun yere dön"): it and the steps
 * after it leave the chain.
 */
export function chainBack<E extends ChainEntry>(
  chain: readonly E[],
  index: number = chain.length - 1,
): ChainStep<E> {
  const entry = chain[index];
  return entry === undefined ? { entry: null, chain } : { entry, chain: chain.slice(0, index) };
}
