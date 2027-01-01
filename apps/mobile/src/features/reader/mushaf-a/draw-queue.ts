// When the pages of Mushaf A are drawn (A26.1 item 8). Drawing one takes up to 164 ms on a middle class phone, more than
// a turn of the page may wait. So the open page and the ones beside it are drawn while the reader rests, one after the
// other, before they are turned to; nothing is drawn while a finger, a fling or a turn moves the reader. Three drawn
// pages are kept at most: each of them holds a text for every word.
import { useReader } from '../hooks/useReader';
import { trace } from './trace';

/** Rest before a page beside the open one is drawn, and between two of them. */
export const NEIGHBOUR_AFTER_MS = 300;

export interface DrawQueue {
  /** Follows the reader; gives back the end of it. */
  start: () => () => void;
  /** A page that has its text and its font waits here until it may be drawn; gives back the way out. */
  join: (page: number) => () => void;
  isDrawn: (page: number) => boolean;
  /** The page is on the screen. */
  shown: (page: number) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createDrawQueue(): DrawQueue {
  const joined = new Set<number>();
  const drawn = new Set<number>();
  const listeners = new Set<() => void>();
  const seen = new Set<number>();
  /** The page that the reader came to rest on, and when; its wait has been told once `waits` is false. */
  let rest = { page: 0, at: 0, waits: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tell = () => listeners.forEach((listener) => listener());

  const plan = () => {
    clearTimeout(timer);
    const { page: open, moving, sliding } = useReader.getState();
    if (open === null || moving || sliding) return;
    if (rest.page !== open) {
      rest = { page: open, at: performance.now(), waits: !seen.has(open) };
      if (!rest.waits) trace(`sayfa ${open} hazirdi`);
    }
    if (joined.has(open) && !drawn.has(open)) {
      drawn.add(open);
      tell();
    }
    const far = [...drawn].filter((page) => Math.abs(page - open) > 1);
    const near = [open + 1, open - 1].find((page) => joined.has(page) && !drawn.has(page));
    if (far.length === 0 && near === undefined) return;
    timer = setTimeout(() => {
      far.forEach((page) => {
        drawn.delete(page);
        seen.delete(page);
      });
      if (near !== undefined) drawn.add(near);
      tell();
      plan();
    }, NEIGHBOUR_AFTER_MS);
  };

  return {
    start: () => {
      const unsubscribe = useReader.subscribe((state, before) => {
        if (
          state.page !== before.page ||
          state.moving !== before.moving ||
          state.sliding !== before.sliding
        ) {
          plan();
        }
      });
      plan();
      return () => {
        unsubscribe();
        clearTimeout(timer);
      };
    },
    join: (page) => {
      joined.add(page);
      plan();
      return () => {
        joined.delete(page);
        drawn.delete(page);
        seen.delete(page);
      };
    },
    shown: (page) => {
      seen.add(page);
      if (!rest.waits || rest.page !== page) return;
      rest.waits = false;
      trace(`sayfa ${page} ${Math.round(performance.now() - rest.at)} ms`);
    },
    isDrawn: (page) => drawn.has(page),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
