// Where a page of Mushaf A stands on the screen (A26 "Koordinat ve isabet"). Places of words are measured once, in the
// coordinates of the page that is not enlarged; scrolling, moving and enlarging change only this transform:
//   screen = page * scale + offset
//
// The fingers move and enlarge the page on the UI thread of the app, so these functions are worklets there ('worklet'
// is an instruction for its compiler and does nothing elsewhere). A worklet may only use what stands above it.

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface PageSpace {
  readonly width: number;
  readonly height: number;
}

export interface PageTransform {
  readonly scale: number;
  /** Of the top left corner of the page from that of the pane. */
  readonly x: number;
  readonly y: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
/** One press of "Büyüt" or "Küçült". */
export const ZOOM_STEP = 0.5;

export function toScreen({ x, y }: Point, view: PageTransform): Point {
  'worklet';
  return { x: x * view.scale + view.x, y: y * view.scale + view.y };
}

export function toPage({ x, y }: Point, view: PageTransform): Point {
  'worklet';
  return { x: (x - view.x) / view.scale, y: (y - view.y) / view.scale };
}

function clamp(value: number, low: number, high: number): number {
  'worklet';
  return Math.min(high, Math.max(low, value));
}

/** A page that is smaller than the pane stands in the middle, a larger one leaves no empty border. */
function inPane(offset: number, page: number, pane: number): number {
  'worklet';
  return page <= pane ? (pane - page) / 2 : clamp(offset, pane - page, 0);
}

export function settle(view: PageTransform, page: PageSpace, pane: PageSpace): PageTransform {
  'worklet';
  const scale = clamp(view.scale, MIN_ZOOM, MAX_ZOOM);
  return {
    scale,
    x: inPane(view.x, page.width * scale, pane.width),
    y: inPane(view.y, page.height * scale, pane.height),
  };
}

/** Enlarges to `scale` around a point of the screen: what is under it stays there, unless a border would show. */
export function zoomAt(
  view: PageTransform,
  scale: number,
  focus: Point,
  page: PageSpace,
  pane: PageSpace,
): PageTransform {
  'worklet';
  const next = clamp(scale, MIN_ZOOM, MAX_ZOOM);
  const under = toPage(focus, view);
  return settle(
    { scale: next, x: focus.x - under.x * next, y: focus.y - under.y * next },
    page,
    pane,
  );
}
