// How a row of Mushaf A fills its column (K-59). Lengths are thousandths of an em at the base font size, so the result
// is the same on every screen. The pipeline has the same rule in mutalaa_pipeline/mushaf_a/olcu.py; both run
// shared/test-vectors/mushaf-a/yerlesim.jsonl.

/** Width of the column at the base font size; the base font size is column width / (COLUMN_MILLI / 1000). */
export const COLUMN_MILLI = 17_200;
/** Advance of the space glyph. */
export const SPACE_MILLI = 200;
/** Neighbouring words touch at 100. */
export const MIN_SPACE_MILLI = 150;

export interface RowSize {
  /** Natural width: words, ayah end marks and one normal space between the items. */
  widthMilli: number;
  /** Words and ayah end marks. */
  items: number;
  /** A mark and the word before it are one group; a mark at the start of the row is its own group. */
  groups: number;
  centered: boolean;
}

export interface RowLayout {
  /** Font size of the row relative to the base font size. */
  scale: number;
  /** Space between all items, in thousandths of the row's em. */
  spaceMilli: number;
  /** Extra space, added only between groups. */
  extraMilli: number;
}

/**
 * A wide row first narrows its spaces to MIN_SPACE_MILLI, then its font size gets smaller. A narrow row shares the rest
 * of the column between its groups; a centered row keeps its natural width.
 */
export function rowLayout({ widthMilli, items, groups, centered }: RowSize): RowLayout {
  const rest = COLUMN_MILLI - widthMilli;
  if (rest >= 0) {
    const extraMilli = centered || groups < 2 ? 0 : rest / (groups - 1);
    return { scale: 1, spaceMilli: SPACE_MILLI, extraMilli };
  }
  const gaps = items - 1;
  const narrowest = widthMilli - gaps * (SPACE_MILLI - MIN_SPACE_MILLI);
  if (narrowest <= COLUMN_MILLI) {
    return { scale: 1, spaceMilli: SPACE_MILLI + rest / gaps, extraMilli: 0 };
  }
  return { scale: COLUMN_MILLI / narrowest, spaceMilli: MIN_SPACE_MILLI, extraMilli: 0 };
}
