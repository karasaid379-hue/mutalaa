// Which word or mark a finger means (A26 "Koordinat ve isabet"). Points and boxes are in the coordinates of the page
// that is not enlarged.
import type { Point } from './page-view.js';
import type { RowItem } from './row-items.js';

/** Least width of a target on the screen, in dp. */
export const TARGET_WIDTH = 48;

export interface ItemBox {
  readonly item: RowItem;
  /** Left edge, and width of the drawn text. */
  readonly x: number;
  readonly width: number;
}

export interface RowBox {
  readonly y: number;
  readonly height: number;
  /** In reading order; empty for the name of a surah and a besmele. */
  readonly items: readonly ItemBox[];
}

/**
 * The row is the band that holds `y`. In it every item has an area of at least 48 dp on the screen, around its middle.
 * Where areas overlap, the item wins whose middle is nearest in relation to its own half width; the earlier one of two
 * equals. null: no area holds the point.
 */
export function hitTest(rows: readonly RowBox[], { x, y }: Point, scale = 1): RowItem | null {
  const row = rows.find((each) => y >= each.y && y < each.y + each.height);
  let best: RowItem | null = null;
  let least = Infinity;
  for (const { item, x: left, width } of row?.items ?? []) {
    const half = Math.max(width, TARGET_WIDTH / scale) / 2;
    const distance = Math.abs(x - (left + width / 2)) / half;
    if (distance <= 1 && distance < least) {
      best = item;
      least = distance;
    }
  }
  return best;
}
