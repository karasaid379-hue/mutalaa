// Reading position (K-57 item 6): the place inside a text is a ratio of code points, so it survives a change of the
// font size, the width or the direction of the screen.

/** Ratio of the character at `position` in a text of `length` code points; 0 for an empty text. */
export function offsetRatio(position: number, length: number): number {
  if (length === 0) return 0;
  if (!Number.isSafeInteger(length) || length < 0) throw new RangeError('length out of range');
  if (!Number.isSafeInteger(position) || position < 0 || position >= length) {
    throw new RangeError('position out of range');
  }
  return position / length;
}

/**
 * Character that a stored ratio points to: min(n - 1, round(ratio * n)). Rounding down would miss some positions by one:
 * (15 / 22) * 22 is 14.999999999999998. A stored value outside 0..1 leads to the nearer end.
 */
export function positionFromRatio(ratio: number, length: number): number {
  if (length <= 0 || !(ratio > 0)) return 0;
  return Math.min(length - 1, Math.round(ratio * length));
}
