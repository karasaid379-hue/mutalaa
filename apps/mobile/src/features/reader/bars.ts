// While the bars are hidden a single tap brings them back, also on what has an action of its own (Okuma deneyimi 4).
import { useFocusMode } from '@/lib/focus-mode';

/** True when the press did nothing but bring the bars back. A screen reader always has them (useBarsHidden). */
export function broughtBarsBack(screenReader: boolean): boolean {
  if (screenReader || !useFocusMode.getState().hidden) return false;
  useFocusMode.setState({ hidden: false });
  return true;
}

/** A drag that has taken a pane this far down hides the bars, in dp. */
export const HIDE_AFTER = 24;

/** A tap on a pane that is not on a word: the bars go or come back. */
export const toggleBars = () => useFocusMode.setState((state) => ({ hidden: !state.hidden }));
