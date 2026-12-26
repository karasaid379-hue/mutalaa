// Focus mode (A24.4; Okuma deneyimi 4): the reader asks for it, its top bar and the tab bar follow. It lives here
// because the tab layout reads it too.
import { create } from 'zustand';

import { useScreenReader } from './screen-reader';

export const useFocusMode = create<{ hidden: boolean }>()(() => ({ hidden: false }));

/** Are the bars hidden. Never while a screen reader runs: it has to find them. */
export function useBarsHidden(): boolean {
  const hidden = useFocusMode((state) => state.hidden);
  const screenReader = useScreenReader();
  return hidden && !screenReader;
}
