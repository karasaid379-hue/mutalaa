// The one way to another place in the reader (A24.6): whoever wants to go there asks in `useReader.jump`, and what the
// reader screen shows takes it once the screen is in front. A screen that covered it, such as the index, is gone by
// then, so the pages are drawn where they can be scrolled.
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useReader, type Jump } from './useReader';

/**
 * `go` makes the jump; null while it cannot be made yet. Give the same function as long as it does the same. With
 * `except`, jumps of that kind stay asked for.
 */
export function useJump(go: ((jump: Jump) => void) | null, except?: Jump['kind']): void {
  const jump = useReader((state) => state.jump);
  useFocusEffect(
    useCallback(() => {
      if (jump === null || go === null || jump.kind === except) return;
      useReader.setState({ jump: null });
      go(jump);
    }, [except, go, jump]),
  );
}
