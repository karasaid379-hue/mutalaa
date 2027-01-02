// The sizes of a Mushaf A page on a screen, in dp (K-59 item 7).
//
// Android rounds a font size up to whole pixels (TextAttributeProps of React Native), which would make a row up to two
// percent wider than its column. So every font size here is a whole number of pixels, rounded down.
import { COLUMN_MILLI, SPACE_MILLI, type RowLayout } from './row-layout.js';

/** Room at both sides of the column: letters reach out of their box by up to a quarter of an em. */
export const PAGE_SIDE = 8;
export const PAGE_ROWS = 15;
/**
 * Lowest row in ems of the base font size. From the lowest sign of a row to the highest of the next one it is at most
 * this much in 95 % of the pairs of rows; the font keeps them apart in most of the others.
 */
export const MIN_ROW_EMS = 1.8;
/**
 * Room above the first row and below the last one, in ems of the base font size: in the lowest row the signs reach out
 * by up to 0.192 em above and 0.323 em below (measured over the 604 pages), and the pane would cut them off.
 */
export const PAGE_HEAD_EMS = 0.2;
export const PAGE_FOOT_EMS = 0.33;

export interface PageSize {
  readonly column: number;
  /** Base font size. */
  readonly fontSize: number;
  readonly rowHeight: number;
  /** Room above the first row and below the last one. */
  readonly head: number;
  readonly foot: number;
  /** The whole page: its rows stand in the middle of it, between the room above and the room below. */
  readonly height: number;
  /** Pixels in a dp. */
  readonly density: number;
}

const downToPixel = (dp: number, density: number) => Math.floor(dp * density + 1e-6) / density;
const upToPixel = (dp: number, density: number) => Math.ceil(dp * density - 1e-6) / density;

/** Slightly under the whole pixel, so that rounding up in the arithmetic of the platform gives that pixel. */
const fontPixels = (dp: number, density: number) => downToPixel(dp, density) - 0.01 / density;

/**
 * `width` and `height` are those of the pane that holds the page; `rows` is the number of its lines. A page of fewer than
 * fifteen rows is as high as fifteen, but no higher than its pane unless its own rows need more: on a small screen it
 * is not scrolled past empty rows.
 */
export function pageSize(
  { width, height }: { readonly width: number; readonly height: number },
  density: number,
  rows = PAGE_ROWS,
): PageSize {
  const column = downToPixel(width - 2 * PAGE_SIDE, density);
  const em = (column * 1000) / COLUMN_MILLI;
  const head = upToPixel(em * PAGE_HEAD_EMS, density);
  const foot = upToPixel(em * PAGE_FOOT_EMS, density);
  const row = Math.max((height - head - foot) / PAGE_ROWS, em * MIN_ROW_EMS);
  const rowHeight = downToPixel(row, density);
  const needed = head + rows * rowHeight + foot;
  return {
    column,
    fontSize: fontPixels(em, density),
    rowHeight,
    head,
    foot,
    height: Math.max(needed, Math.min(head + PAGE_ROWS * rowHeight + foot, height)),
    density,
  };
}

export interface DrawnRow {
  readonly fontSize: number;
  /** Fixed space between all items. */
  readonly gap: number;
  /**
   * What shares the rest of the column: the spaces between groups, those between all items (`gap` is then 0), or
   * nothing, and the row stands in the middle.
   */
  readonly spread: 'obek' | 'oge' | 'orta';
}

export function drawnRow(layout: RowLayout, centered: boolean, page: PageSize): DrawnRow {
  const fontSize =
    layout.scale === 1
      ? page.fontSize
      : fontPixels(((page.column * 1000) / COLUMN_MILLI) * layout.scale, page.density);
  // A row whose spaces are narrowed fills its column; the platform shares what the rounding of the widths leaves.
  if (layout.spaceMilli < SPACE_MILLI) return { fontSize, gap: 0, spread: 'oge' };
  const gap = (layout.spaceMilli * fontSize) / 1000;
  return { fontSize, gap, spread: centered ? 'orta' : 'obek' };
}

/**
 * Left edges of the items from the left end of the column, for items of these widths. This is what the row of the app
 * leaves to the platform; the measuring screen compares the two.
 */
export function itemPositions(
  widths: readonly number[],
  groupStarts: readonly boolean[],
  { gap, spread }: DrawnRow,
  column: number,
): number[] {
  const used = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  const rest = column - used;
  const shares = (i: number) =>
    i > 0 && (spread === 'oge' || (spread === 'obek' && groupStarts[i]));
  const count = widths.filter((_, i) => shares(i)).length;
  const share = count === 0 ? 0 : Math.max(0, rest) / count;
  let right = spread === 'orta' ? column - rest / 2 : column;
  return widths.map((width, i) => {
    if (i > 0) right -= gap + (shares(i) ? share : 0);
    right -= width;
    return right;
  });
}
