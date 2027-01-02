import { describe, expect, it } from 'vitest';
import { drawnRow, itemPositions, pageSize, rowLayout } from '../src/index.js';

/** What Android makes of a font size (TextAttributeProps): whole pixels, rounded up. */
const androidPixels = (dp: number, density: number) => Math.ceil(Math.fround(dp * density));

describe('pageSize', () => {
  it.each([
    [360, 3, 60],
    [411.43, 2.625, 60],
    [384, 2.8125, 60],
    [320, 2, 35],
  ])('%d dp at density %d: a font size of %d whole pixels', (width, density, pixels) => {
    const page = pageSize({ width, height: 560 }, density);
    expect(androidPixels(page.fontSize, density)).toBe(pixels);
    // The widest line without narrowed spaces is not wider than its column.
    expect((pixels / density) * 17.2).toBeLessThanOrEqual(page.column + 1e-9);
    expect(page.column * density).toBeCloseTo(Math.round(page.column * density), 6);
  });
  it('a row is a fifteenth of the pane, but not lower than its signs need', () => {
    // 4 dp above the rows and 7 below them.
    expect(pageSize({ width: 360, height: 611 }, 1)).toMatchObject({
      head: 4,
      foot: 7,
      rowHeight: 40,
      height: 611,
    });
    // 344 dp of column: 20 dp of font, 36 dp of row.
    expect(pageSize({ width: 360, height: 300 }, 3).rowHeight).toBe(36);
  });
  // 4 dp above, 7 below, rows of 40 dp (36 dp in the short panes).
  it.each([
    ['as high as fifteen rows where they fit the pane', 611, 611],
    ['as high as the pane where only its own eight rows fit it', 400, 400],
    ['as high as its own rows where even they do not fit', 250, 4 + 8 * 36 + 7],
  ])('a page of eight rows is %s', (_, height, expected) => {
    expect(pageSize({ width: 360, height }, 1, 8).height).toBe(expected);
  });
  it.each([
    [320, 340, 2],
    [360, 440, 2],
    [393, 609, 2.75],
    [411.43, 700, 2.625],
  ])(
    '%d x %d dp: the signs of the first and the last row stay in the page',
    (width, height, density) => {
      const page = pageSize({ width, height }, density);
      const em = page.fontSize;
      // The font reaches 1.5 em up and 0.7 em down; the platform puts that in the middle of the row.
      const baseline = (page.rowHeight + (1.5 - 0.7) * em) / 2;
      // Highest and lowest sign of those rows over the 604 pages.
      expect(page.head + baseline).toBeGreaterThanOrEqual(1.493 * em - 1 / density);
      expect(page.foot + page.rowHeight - baseline).toBeGreaterThanOrEqual(
        0.823 * em - 1 / density,
      );
      expect(page.height).toBeCloseTo(page.head + 15 * page.rowHeight + page.foot, 9);
    },
  );
});

describe('drawnRow', () => {
  const page = pageSize({ width: 360, height: 600 }, 3);
  const size = { items: 10, groups: 9 };
  it.each([
    ['a narrow row', 15_000, false, 'obek'],
    ['a centered row', 15_000, true, 'orta'],
    ['a row with narrowed spaces', 17_300, false, 'oge'],
    ['a row with a smaller font', 19_000, false, 'oge'],
  ] as const)('%s', (_, widthMilli, centered, spread) => {
    const layout = rowLayout({ ...size, widthMilli, centered });
    const row = drawnRow(layout, centered, page);
    expect(row.spread).toBe(spread);
    expect(row.fontSize).toBeCloseTo(20 * layout.scale, 0);
    expect(row.fontSize).toBeLessThanOrEqual(20 * layout.scale);
    expect(row.gap).toBeCloseTo(spread === 'oge' ? 0 : 0.2 * row.fontSize, 9);
  });
});

describe('itemPositions', () => {
  const widths = [30, 20, 10];
  it('shares the rest between groups: the row starts and ends at the edges', () => {
    // The third item is the mark of the second.
    const positions = itemPositions(
      widths,
      [true, true, false],
      { fontSize: 20, gap: 4, spread: 'obek' },
      100,
    );
    expect(positions).toEqual([70, 14, 0]);
  });
  it('shares it between all items', () => {
    expect(
      itemPositions(widths, [true, true, false], { fontSize: 20, gap: 0, spread: 'oge' }, 100),
    ).toEqual([70, 30, 0]);
  });
  it('leaves a centered row in the middle', () => {
    expect(
      itemPositions(widths, [true, true, true], { fontSize: 20, gap: 4, spread: 'orta' }, 100),
    ).toEqual([54, 30, 16]);
  });
  it('starts at the right edge when nothing is left', () => {
    expect(
      itemPositions([60, 50], [true, true], { fontSize: 20, gap: 0, spread: 'oge' }, 100),
    ).toEqual([40, -10]);
  });
});
