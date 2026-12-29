import { describe, expect, it } from 'vitest';
import {
  chainAfterJump,
  chainAfterMove,
  chainBack,
  MAX_CHAIN,
  samePlace,
  type ReadingPlace,
} from '../src/index.js';

const place = (ayet: number, ratio = 0, view: ReadingPlace['view'] = 'mushaf-c'): ReadingPlace => ({
  anchor: `q:2:${ayet}`,
  ratio,
  view,
});
const entry = (ayet: number, ratio = 0) => ({ place: place(ayet, ratio), name: `${ayet}` });
const names = (chain: readonly { name: string }[]) => chain.map((step) => step.name);
const LENGTH = 10;

describe('the same place', () => {
  it('is the same character of the same text of the same view', () => {
    expect(samePlace(place(1, 0.5), place(1, 0.52), LENGTH)).toBe(true); // both the 6th of 10
    expect(samePlace(place(1, 0.5), place(1, 0.6), LENGTH)).toBe(false);
    expect(samePlace(place(1), place(2), LENGTH)).toBe(false);
    expect(samePlace(place(1), place(1, 0, 'meal'), LENGTH)).toBe(false);
  });

  it('is judged on the number of characters, not on the screen', () => {
    // The ratio of a word is the ratio of its first code point, at every size of the type.
    expect(samePlace(place(1, 3 / 22), place(1, 0.14), 22)).toBe(true);
  });
});

describe('the chain', () => {
  it('keeps the place that was left, and the first one is the start', () => {
    let chain = chainAfterJump([], entry(1), place(2), LENGTH);
    chain = chainAfterJump(chain, entry(2), place(3), LENGTH);
    expect(names(chain)).toEqual(['1', '2']);
  });

  it('is not changed by a jump to the same place', () => {
    const chain = chainAfterJump([], entry(1), place(1, 0.02), LENGTH);
    expect(chain).toEqual([]);
  });

  it('is closed by a jump to the start', () => {
    const chain = chainAfterJump([entry(1)], entry(2), place(1), LENGTH);
    expect(chain).toEqual([]);
  });

  it(`holds ${MAX_CHAIN} steps and drops the oldest after the start`, () => {
    let chain = [] as readonly ReturnType<typeof entry>[];
    for (let ayet = 1; ayet <= MAX_CHAIN + 2; ayet++) {
      chain = chainAfterJump(chain, entry(ayet), place(ayet + 1), LENGTH);
    }
    expect(chain).toHaveLength(MAX_CHAIN);
    expect(names(chain).slice(0, 3)).toEqual(['1', '4', '5']);
    expect(names(chain).at(-1)).toBe('14');
  });

  it('is left as it is by a move elsewhere and closed by choosing the start', () => {
    const chain = [entry(1, 0.5), entry(2)];
    expect(chainAfterMove(chain, place(9), LENGTH)).toBe(chain);
    expect(chainAfterMove(chain, place(1, 0.5), LENGTH)).toEqual([]);
    expect(chainAfterMove([], place(9), LENGTH)).toEqual([]);
  });

  it('goes back one step, or to a step, and keeps the given list', () => {
    const chain = [entry(1), entry(2), entry(3)];
    expect(chainBack(chain)).toEqual({ entry: chain[2], chain: [chain[0], chain[1]] });
    expect(chainBack(chain, 0)).toEqual({ entry: chain[0], chain: [] });
    expect(chainBack([])).toEqual({ entry: null, chain: [] });
    expect(chain).toHaveLength(3);
  });
});
