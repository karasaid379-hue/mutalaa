// Fingers on a page of Mushaf A (A26.3): the transform of the page, the target of a point and the steps of a touch.
import { describe, expect, it } from 'vitest';
import {
  hitTest,
  MAX_ZOOM,
  NO_PRESS,
  press,
  PRESS_SLOP,
  settle,
  toPage,
  toScreen,
  zoomAt,
  type PageTransform,
  type PressAction,
  type PressEvent,
  type RowBox,
  type RowItem,
} from '../src/index.js';

const word = (n: number): RowItem => ({ kind: 'kelime', anchor: `q:2:1:${n}` });
const mark = (ayet: number): RowItem => ({ kind: 'isaret', anchor: `q:2:${ayet}` });
const HEIGHT = 36;

// Reading order runs to the left. Row 1: words of 80, 20 and 20 dp and a mark of 24 dp, 4 dp apart. Row 2 is a head.
// Row 3: a mark at the start, a word, and a word at the left end.
const ROWS: RowBox[] = [
  {
    y: 0,
    height: HEIGHT,
    items: [
      { item: word(1), x: 260, width: 80 },
      { item: word(2), x: 236, width: 20 },
      { item: word(3), x: 212, width: 20 },
      { item: mark(1), x: 184, width: 24 },
    ],
  },
  { y: HEIGHT, height: HEIGHT, items: [] },
  {
    y: 2 * HEIGHT,
    height: HEIGHT,
    items: [
      { item: mark(2), x: 316, width: 24 },
      { item: word(4), x: 200, width: 100 },
      { item: word(5), x: 0, width: 60 },
    ],
  },
];
const at = (x: number, y: number, scale?: number) => hitTest(ROWS, { x, y }, scale)?.anchor ?? null;

describe('hitTest', () => {
  it('finds each item in its middle and at the top and the bottom of its row', () => {
    for (const row of ROWS) {
      for (const { item, x, width } of row.items) {
        for (const y of [row.y, row.y + 1, row.y + HEIGHT / 2, row.y + HEIGHT - 0.01]) {
          expect(hitTest(ROWS, { x: x + width / 2, y })).toBe(item);
        }
      }
    }
  });

  it('gives the shared border to the lower row', () => {
    expect(at(270, HEIGHT - 0.01)).toBe('q:2:1:1');
    expect(at(270, HEIGHT)).toBeNull();
    expect(at(250, 2 * HEIGHT)).toBe('q:2:1:4');
  });

  it('selects nothing above, below and in a head', () => {
    for (const y of [-1, 1.5 * HEIGHT, 3 * HEIGHT, 500]) expect(at(270, y)).toBeNull();
  });

  it('widens narrow items to 48 dp and leaves the rest of the row free', () => {
    // The mark at 184..208 reaches 172..220, the word at 0..60 ends at 60.
    expect(at(172, 5)).toBe('q:2:1');
    expect(at(171.9, 5)).toBeNull();
    expect(at(60, 2 * HEIGHT)).toBe('q:2:1:5');
    expect(at(61, 2 * HEIGHT)).toBeNull();
    // Out of the column, but within the area of the mark at its right end.
    expect(at(345, 2 * HEIGHT)).toBe('q:2:2');
  });

  it('splits two narrow neighbours in the middle; the earlier one wins there', () => {
    expect(at(234.1, 5)).toBe('q:2:1:2');
    expect(at(234, 5)).toBe('q:2:1:2');
    expect(at(233.9, 5)).toBe('q:2:1:3');
  });

  it('tells a word from its mark', () => {
    expect(at(222, 5)).toBe('q:2:1:3');
    expect(at(196, 5)).toBe('q:2:1');
  });

  it('needs less room on an enlarged page', () => {
    // 48 dp on the screen are 16 on the page: narrower than every item, so only the drawn text answers.
    expect(at(172, 5, 3)).toBeNull();
    expect(at(184, 5, 3)).toBe('q:2:1');
  });
});

const PAGE = { width: 360, height: 540 };
const PANE = { width: 360, height: 640 };
const VIEWS: [string, PageTransform][] = [
  ['as it opens', settle({ scale: 1, x: 0, y: 0 }, PAGE, PANE)],
  ['scrolled', { scale: 1, x: 0, y: -120 }],
  ['enlarged', zoomAt({ scale: 1, x: 0, y: 50 }, 2, { x: 100, y: 200 }, PAGE, PANE)],
  ['enlarged and moved', settle({ scale: 3, x: -500, y: -700 }, PAGE, PANE)],
  ['a wide pane', settle({ scale: 1, x: 0, y: 0 }, PAGE, { width: 800, height: 360 })],
];

describe.each(VIEWS)('the transform of a page: %s', (_name, view) => {
  it('goes there and back', () => {
    for (const point of [
      { x: 0, y: 0 },
      { x: 123.4, y: 517.8 },
      { x: 360, y: 540 },
    ]) {
      const back = toPage(toScreen(point, view), view);
      expect(back.x).toBeCloseTo(point.x, 9);
      expect(back.y).toBeCloseTo(point.y, 9);
    }
  });

  it('finds the same item under the same letters', () => {
    for (const row of ROWS) {
      for (const { item, x, width } of row.items) {
        const finger = toScreen({ x: x + width / 2, y: row.y + 3 }, view);
        expect(hitTest(ROWS, toPage(finger, view), view.scale)).toBe(item);
      }
    }
  });
});

describe('settle and zoomAt', () => {
  it('centers a page that is smaller than the pane', () => {
    expect(settle({ scale: 1, x: 40, y: -300 }, PAGE, PANE)).toEqual({ scale: 1, x: 0, y: 50 });
  });

  it('shows no border beside a page that is larger', () => {
    expect(settle({ scale: 2, x: 90, y: 90 }, PAGE, PANE)).toEqual({ scale: 2, x: 0, y: 0 });
    expect(settle({ scale: 2, x: -9999, y: -9999 }, PAGE, PANE)).toEqual({
      scale: 2,
      x: -360,
      y: -440,
    });
  });

  it('keeps the point under the fingers', () => {
    const start = { scale: 2, x: -180, y: -220 };
    const focus = { x: 150, y: 300 };
    const next = zoomAt(start, 2.5, focus, PAGE, PANE);
    const before = toPage(focus, start);
    const after = toPage(focus, next);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it('stays between 1 and 3 times', () => {
    const view = { scale: 1, x: 0, y: 50 };
    expect(zoomAt(view, 0.2, { x: 0, y: 0 }, PAGE, PANE)).toEqual(view);
    expect(zoomAt(view, 9, { x: 0, y: 0 }, PAGE, PANE).scale).toBe(MAX_ZOOM);
  });
});

/** The actions of a series of events, from no touch. */
function run(...events: PressEvent[]): PressAction[] {
  let state = NO_PRESS;
  return events.flatMap((event) => {
    const next = press(state, event);
    state = next.state;
    return next.action === null ? [] : [next.action];
  });
}
const P = { x: 100, y: 100 };
const NEAR = { x: 100 + PRESS_SLOP, y: 100 };
const FAR = { x: 100, y: 120 };
const down = { type: 'bas', at: P } as const;
const held = { type: 'sure' } as const;
const up = { type: 'kalk' } as const;
const second = { type: 'ikinci_parmak' } as const;
const move = (to: typeof P) => ({ type: 'kay', at: to }) as const;

describe('press', () => {
  it('a short press is one press, also of a finger that trembles', () => {
    expect(run(down, up)).toEqual([{ type: 'dokun', at: P }]);
    expect(run(down, move(NEAR), up)).toEqual([{ type: 'dokun', at: P }]);
  });

  it('a finger that moves before 350 ms belongs to the page', () => {
    expect(run(down, move(FAR), held, move(P), up)).toEqual([]);
  });

  it('a held finger selects, and lifting it is no press', () => {
    expect(run(down, held, up)).toEqual([{ type: 'secim_basla', at: P }, { type: 'secim_bitir' }]);
    expect(run(down, held, move(FAR), up)).toEqual([
      { type: 'secim_basla', at: P },
      { type: 'secim_genislet', at: FAR },
      { type: 'secim_bitir' },
    ]);
  });

  it('a second finger drops the selection, and nothing follows', () => {
    expect(run(down, held, second, move(FAR), up)).toEqual([
      { type: 'secim_basla', at: P },
      { type: 'secim_iptal' },
    ]);
    expect(run(down, second, held, up)).toEqual([]);
  });

  it('a touch that the system takes ends without a press', () => {
    expect(run(down, { type: 'iptal' })).toEqual([]);
    expect(run(down, held, { type: 'iptal' })).toEqual([
      { type: 'secim_basla', at: P },
      { type: 'secim_iptal' },
    ]);
  });

  it('is ready for the next touch after every end', () => {
    const press1 = { type: 'dokun', at: P };
    for (const before of [
      [down, up],
      [down, move(FAR), up],
      [down, held, up],
      [down, second, up],
      [down, { type: 'iptal' } as const],
    ]) {
      expect(run(...before, down, up).at(-1)).toEqual(press1);
    }
  });
});
