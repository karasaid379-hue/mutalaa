// Which axis a finger takes and where a swipe ends (A24.4; the explicit axis lock chosen at İ-33, because the native
// scrollers moved both axes and a fast swipe went past the next page). Pure and worklet safe: the gesture calls these on
// the UI thread.

/** A finger takes an axis once it has gone this far, in dp. Under the touch slop of Android (8 dp), so the pager
 * decides before the scroll view inside a page does. */
export const AXIS_SLOP = 7;
/** A release faster than this turns the page whatever the distance, in dp per second (the fling of ViewPager). */
export const FLING_VELOCITY = 400;

export type Axis = 'yatay' | 'dikey' | null;

/** The axis of a movement of (`dx`, `dy`), or null while it is too short to say. A tie is vertical: reading wins. */
export function axisOf(dx: number, dy: number): Axis {
  'worklet';
  const across = Math.abs(dx);
  const down = Math.abs(dy);
  if (across < AXIS_SLOP && down < AXIS_SLOP) return null;
  return across > down ? 'yatay' : 'dikey';
}

/** The offset of the pager while a finger drags it from item `from`: at most one item to either side. */
export function dragOffset(drag: {
  start: number;
  translation: number;
  from: number;
  width: number;
  count: number;
}): number {
  'worklet';
  const { start, translation, from, width, count } = drag;
  const low = Math.max(0, from - 1) * width;
  const high = Math.min(count - 1, from + 1) * width;
  return Math.min(high, Math.max(low, start - translation));
}

/** The item a swipe ends on. `from` is the item seen when the finger went down, `position` the offset in item widths at
 * the release and `velocity` that of the finger (to the right is positive). One swipe moves one item at most. */
export function targetIndex(swipe: {
  from: number;
  position: number;
  velocity: number;
  count: number;
}): number {
  'worklet';
  const { from, position, velocity, count } = swipe;
  // A finger going right pulls in the item before the one on screen.
  const target =
    velocity > FLING_VELOCITY
      ? Math.ceil(position) - 1
      : velocity < -FLING_VELOCITY
        ? Math.floor(position) + 1
        : Math.round(position);
  const low = Math.max(0, from - 1);
  const high = Math.min(count - 1, from + 1);
  return Math.min(high, Math.max(low, target));
}
