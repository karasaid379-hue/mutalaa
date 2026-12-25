import { describe, expect, it, test } from 'vitest';
import { offsetRatio, positionFromRatio } from '../src/index.js';

describe('reading position', () => {
  it('comes back to the same character in every text of 1 to 1300 characters', () => {
    let checked = 0;
    let missedByFloor = 0;
    for (let n = 1; n <= 1300; n++) {
      for (let k = 0; k < n; k++) {
        const ratio = offsetRatio(k, n);
        if (positionFromRatio(ratio, n) !== k) expect.fail(`${k}/${n}`);
        if (Math.floor(ratio * n) !== k) missedByFloor++;
        checked++;
      }
    }
    expect(checked).toBe(845_650);
    expect(missedByFloor).toBe(31_539); // why the position is rounded, not cut (K-57)
  });

  it('is 0 for an empty text', () => {
    expect(offsetRatio(0, 0)).toBe(0);
    expect(positionFromRatio(0.7, 0)).toBe(0);
  });

  test.each([
    [1, 9],
    [0.99, 9],
    [7, 9],
    [Number.POSITIVE_INFINITY, 9],
    [-1, 0],
    [Number.NaN, 0],
  ])('keeps the stored ratio %s inside the text', (ratio, position) => {
    expect(positionFromRatio(ratio, 10)).toBe(position);
  });

  test.each([
    [10, 10],
    [-1, 10],
    [1.5, 10],
    [0, -1],
    [0, 1.5],
  ])('rejects position %s of %s', (position, length) => {
    expect(() => offsetRatio(position, length)).toThrow(RangeError);
  });
});
