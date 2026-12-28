// The word spans of a page are by far the dearest part of drawing it: each word is a piece of text of its own for
// Android (İ-34: more than 100 ms a page on the phone, in the middle of the slide). A page gets them once it has rested
// under the eyes; a neighbour, and a page passed by, is drawn without them. A page that has them keeps them. Until
// then a press on a word is a press on the page (A25: the word card).
import { useEffect, useState } from 'react';

import { useReader } from './useReader';

/** Longer than the slide of a turn, far shorter than the reading of a page. */
export const WORDS_AFTER_MS = 700;

export function useWordNodes(page: number): boolean {
  const open = useReader((state) => state.page === page);
  // The page the reader is made on has them at once: nothing slides then.
  const [words, setWords] = useState(open);
  useEffect(() => {
    if (words || !open) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Counted from the last movement: built under a finger, they would be the very stop they are kept from.
    const count = (moving: boolean) => {
      clearTimeout(timer);
      if (!moving) timer = setTimeout(() => setWords(true), WORDS_AFTER_MS);
    };
    count(useReader.getState().moving);
    const unsubscribe = useReader.subscribe((state, before) => {
      if (state.moving !== before.moving) count(state.moving);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [open, words]);
  return words;
}
