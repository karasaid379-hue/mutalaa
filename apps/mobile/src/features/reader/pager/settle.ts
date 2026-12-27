// When the reading position is written (K-57 item 6; Mobil mimari 5): a second after the page or its content came to
// rest, and at once when the app goes to the background. There are two states, at rest and waiting; one value waits at
// most, and a new one takes its place. The write is synchronous, so an older value can never land on a newer one.

/** How long a page has to rest before its place is written. */
export const SETTLE_MS = 1000;

export interface Settle<T> {
  /** The place moved: the value that waits is dropped and the wait starts again. */
  move(value: T): void;
  /** Writes the waiting value now, if there is one. */
  flush(): void;
}

export function createSettle<T>(write: (value: T) => void, delay: number = SETTLE_MS): Settle<T> {
  let waiting: { readonly value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    clearTimeout(timer);
    const next = waiting;
    waiting = null;
    if (next !== null) write(next.value);
  };
  return {
    move(value) {
      waiting = { value };
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
  };
}
