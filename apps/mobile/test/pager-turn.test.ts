// The decisions of the pager of the reader (A24.4): which axis a finger takes and where a swipe ends.
import { describe, expect, it } from '@jest/globals';

import {
  AXIS_SLOP,
  axisOf,
  dragOffset,
  FLING_VELOCITY,
  targetIndex,
} from '../src/features/reader/pager/turn';

describe('axisOf', () => {
  it('waits until the finger has gone far enough', () => {
    expect(axisOf(AXIS_SLOP - 1, 0)).toBeNull();
    expect(axisOf(3, -6)).toBeNull();
  });

  it('gives the axis that the finger went further along', () => {
    expect(axisOf(AXIS_SLOP, 0)).toBe('yatay');
    expect(axisOf(-20, 12)).toBe('yatay');
    expect(axisOf(0, -AXIS_SLOP)).toBe('dikey');
    expect(axisOf(12, 20)).toBe('dikey');
  });

  it('gives a diagonal to reading', () => {
    expect(axisOf(9, 9)).toBe('dikey');
    expect(axisOf(-30, -30)).toBe('dikey');
  });

  it('stays under the touch slop of Android, so that the pager decides first', () => {
    expect(AXIS_SLOP).toBeLessThan(8);
  });
});

describe('dragOffset', () => {
  const drag = (start: number, translation: number, from: number) =>
    dragOffset({ start, translation, from, width: 300, count: 604 });

  it('follows the finger, the other way round', () => {
    expect(drag(3000, 100, 10)).toBe(2900);
    expect(drag(3000, -100, 10)).toBe(3100);
  });

  it('goes to the neighbours at most', () => {
    expect(drag(3000, 900, 10)).toBe(2700);
    expect(drag(3000, -900, 10)).toBe(3300);
  });

  it('stays inside the list', () => {
    expect(drag(0, 200, 0)).toBe(0);
    expect(drag(603 * 300, -200, 603)).toBe(603 * 300);
  });
});

describe('targetIndex', () => {
  const swipe = (position: number, velocity: number, from = 10) =>
    targetIndex({ from, position, velocity, count: 604 });
  const fast = FLING_VELOCITY + 1;

  it('needs half a page without a fling', () => {
    expect(swipe(9.6, 0)).toBe(10);
    expect(swipe(9.4, 0)).toBe(9);
    expect(swipe(10.4, FLING_VELOCITY)).toBe(10);
    expect(swipe(10.6, -FLING_VELOCITY)).toBe(11);
  });

  it('turns with a fling, whatever the distance', () => {
    expect(swipe(10, fast)).toBe(9);
    expect(swipe(9.98, fast)).toBe(9);
    expect(swipe(10, -fast)).toBe(11);
    expect(swipe(10.02, -fast)).toBe(11);
  });

  it('comes back when the fling goes against the drag', () => {
    // Dragged towards the next item, then flicked back to the right.
    expect(swipe(10.3, fast)).toBe(10);
    expect(swipe(9.7, -fast)).toBe(10);
  });

  it('moves one item at most, inside the list', () => {
    expect(swipe(9, fast)).toBe(9);
    expect(swipe(11, -fast)).toBe(11);
    expect(swipe(0, fast, 0)).toBe(0);
    expect(swipe(603, -fast, 603)).toBe(603);
  });
});
