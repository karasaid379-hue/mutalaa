// What a jump does to the jump chain and to what is open (K-58 items 5, 7, 8 and 9). The rules of the chain are in
// packages/reader-core; the reader screen turns the pages.
import { chainAfterJump, chainAfterMove, chainBack, type ReadingPlace } from '@mutalaa/reader-core';

import type { UserDb } from '@/db/user';

import { useReader, type BackJump, type PlaceJump, type ReaderState } from './hooks/useReader';
import { savePosition } from './reading-position';

/** For places without a `length`: then two ratios are the same only when they are equal. */
const ANY_LENGTH = 1_000_000_000;

/** A jump closes the sheet and ends the selection. */
const CLOSED = {
  sheet: null,
  study: null,
  selecting: false,
  picking: false,
  from: null,
  selection: null,
  notice: null,
  warning: null,
} as const;

/**
 * The state after a jump to `target`. `known`: the place of now is one that can be come back to; it is not for a link
 * that opens an app without a stored position (K-58 item 10).
 */
export function placeArrival(
  jump: PlaceJump,
  target: ReadingPlace,
  known: boolean,
): Partial<ReaderState> {
  const { returnStack, place, page, selection } = useReader.getState();
  const length = jump.length ?? ANY_LENGTH;
  // A move of the index changes the chain only when it goes to the start.
  if (jump.kind === 'gecis') return { returnStack: chainAfterMove(returnStack, target, length) };
  const chain =
    !known || place === null || page === null
      ? returnStack
      : chainAfterJump(
          returnStack,
          {
            route: '/oku' as const,
            place,
            page,
            selection,
            panel: jump.panel ?? null,
            reason: jump.reason ?? null,
          },
          target,
          length,
        );
  return { returnStack: chain, ...CLOSED, ...jump.after };
}

/** Where a step back leads and the state after it; null when the chain has no such step. */
export function backArrival(
  jump: BackJump,
): { target: ReadingPlace; state: Partial<ReaderState> } | null {
  const { entry, chain } = chainBack(useReader.getState().returnStack, jump.index);
  if (entry === null) return null;
  const panel = jump.reopen ? entry.panel : null;
  return {
    target: entry.place,
    // Only the place comes back; a tapped reason also opens its panel again (K-58 item 8).
    state: {
      returnStack: chain,
      ...CLOSED,
      ...(panel === null
        ? {}
        : { sheet: 'kelime' as const, study: { ...panel, openedAt: performance.now() } }),
    },
  };
}

/** Asks the reader to go back along the chain: to step `index`, or one step. */
export function goBack(index?: number, reopen = false): void {
  useReader.setState({ jump: { kind: 'geri', index, reopen } });
}

/**
 * "Burada kal": the place of now is written, and only then the chain ends (K-58 item 8). Nothing waits to be written
 * while there is a chain, so this write cannot be overtaken. False when it could not be written.
 */
export function stayHere(user: UserDb): boolean {
  const { place, page, unit } = useReader.getState();
  if (place === null) return false;
  const saved = savePosition(user, {
    anchor: place.anchor,
    offsetRatio: place.ratio,
    view: place.view,
    page: unit === 'sayfa' ? page : null,
  });
  if (saved) useReader.setState({ returnStack: [] });
  return saved;
}
