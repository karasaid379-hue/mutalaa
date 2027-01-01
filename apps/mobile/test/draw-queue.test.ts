// When a page of Mushaf A is drawn (A26.3): never while something moves, one at a time, three at most.
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

import { useReader } from '../src/features/reader/hooks/useReader';
import { createDrawQueue, NEIGHBOUR_AFTER_MS } from '../src/features/reader/mushaf-a/draw-queue';

const PAGES = [3, 4, 5, 6, 7, 8];
let queue: ReturnType<typeof createDrawQueue>;
let stop: () => void;
const drawn = () => PAGES.filter((page) => queue.isDrawn(page));
const rest = () => jest.advanceTimersByTime(NEIGHBOUR_AFTER_MS);

beforeEach(() => {
  jest.useFakeTimers();
  useReader.setState({ page: 5, moving: false, sliding: false });
  queue = createDrawQueue();
  stop = queue.start();
});

afterEach(() => {
  stop();
  jest.useRealTimers();
  useReader.setState(useReader.getInitialState());
});

it('draws the open page at once, then the next and the one before', () => {
  for (const page of [4, 5, 6]) queue.join(page);
  expect(drawn()).toEqual([5]);
  rest();
  expect(drawn()).toEqual([5, 6]);
  rest();
  expect(drawn()).toEqual([4, 5, 6]);
});

it.each(['moving', 'sliding'] as const)('draws nothing while the reader is %s', (what) => {
  useReader.setState({ [what]: true });
  for (const page of [4, 5, 6]) queue.join(page);
  jest.advanceTimersByTime(10_000);
  expect(drawn()).toEqual([]);
  useReader.setState({ [what]: false });
  expect(drawn()).toEqual([5]);
});

it('starts its rest again after each move', () => {
  for (const page of [5, 6]) queue.join(page);
  jest.advanceTimersByTime(NEIGHBOUR_AFTER_MS - 1);
  useReader.setState({ moving: true });
  jest.advanceTimersByTime(5000);
  useReader.setState({ moving: false });
  jest.advanceTimersByTime(NEIGHBOUR_AFTER_MS - 1);
  expect(drawn()).toEqual([5]);
  jest.advanceTimersByTime(1);
  expect(drawn()).toEqual([5, 6]);
});

it('keeps three pages at most over quick turns, and drops the far ones only at rest', () => {
  for (const page of PAGES) queue.join(page);
  rest();
  rest();
  for (const page of [6, 7]) {
    useReader.setState({ sliding: true });
    useReader.setState({ page });
    expect(drawn()).toEqual([4, 5, 6]);
  }
  useReader.setState({ sliding: false });
  expect(drawn()).toEqual([4, 5, 6, 7]);
  rest();
  expect(drawn()).toEqual([6, 7, 8]);
});

it('forgets a page that left, and one that has no text yet waits', () => {
  const leave = queue.join(5);
  expect(drawn()).toEqual([5]);
  leave();
  expect(drawn()).toEqual([]);
  rest();
  expect(drawn()).toEqual([]);
});

it('tells its pages when something is drawn', () => {
  const listener = jest.fn();
  const leave = queue.subscribe(listener);
  queue.join(5);
  expect(listener).toHaveBeenCalledTimes(1);
  leave();
  queue.join(6);
  rest();
  expect(listener).toHaveBeenCalledTimes(1);
});
