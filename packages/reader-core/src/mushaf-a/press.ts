// What the fingers on a page of Mushaf A do (A26 "Dokunma ve jestler"). The platform reports the touches; this machine
// says what follows from them, so that one touch never does two things:
//   short press            the word or the mark
//   moved before 350 ms    the page (turning, scrolling or moving it); no press follows
//   held for 350 ms        a selection starts; lifting ends it and is no press
//   second finger          a selection is dropped, the page is enlarged; no press follows
// The app runs it on its UI thread, where the pager decides too; see page-view.ts about 'worklet'.
import type { Point } from './page-view.js';

export const HOLD_MS = 350;
/** A finger that moved less than this has not moved. */
export const PRESS_SLOP = 8;

export type PressState =
  | { readonly phase: 'bos' }
  | { readonly phase: 'basili'; readonly at: Point }
  | { readonly phase: 'secim' }
  /** The page moves, is enlarged, or the touch was taken away: nothing more until all fingers are up. */
  | { readonly phase: 'birakildi' };

export type PressEvent =
  | { readonly type: 'bas'; readonly at: Point }
  | { readonly type: 'kay'; readonly at: Point }
  /** HOLD_MS have passed since 'bas'. */
  | { readonly type: 'sure' }
  | { readonly type: 'ikinci_parmak' }
  /** The last finger was lifted. */
  | { readonly type: 'kalk' }
  /** The system took the touch. */
  | { readonly type: 'iptal' };

export type PressAction =
  | { readonly type: 'dokun'; readonly at: Point }
  | { readonly type: 'secim_basla'; readonly at: Point }
  | { readonly type: 'secim_genislet'; readonly at: Point }
  | { readonly type: 'secim_bitir' }
  | { readonly type: 'secim_iptal' };

export interface PressStep {
  readonly state: PressState;
  readonly action: PressAction | null;
}

export const NO_PRESS: PressState = { phase: 'bos' };
const LET_GO: PressState = { phase: 'birakildi' };

function step(state: PressState, action: PressAction | null = null): PressStep {
  'worklet';
  return { state, action };
}

export function press(state: PressState, event: PressEvent): PressStep {
  'worklet';
  switch (event.type) {
    case 'bas':
      return state.phase === 'bos' ? step({ phase: 'basili', at: event.at }) : step(state);
    case 'kay':
      if (state.phase === 'secim') return step(state, { type: 'secim_genislet', at: event.at });
      if (state.phase !== 'basili') return step(state);
      return Math.hypot(event.at.x - state.at.x, event.at.y - state.at.y) > PRESS_SLOP
        ? step(LET_GO)
        : step(state);
    case 'sure':
      return state.phase === 'basili'
        ? step({ phase: 'secim' }, { type: 'secim_basla', at: state.at })
        : step(state);
    case 'ikinci_parmak':
      if (state.phase === 'bos') return step(state);
      return step(LET_GO, state.phase === 'secim' ? { type: 'secim_iptal' } : null);
    case 'kalk':
      if (state.phase === 'basili') return step(NO_PRESS, { type: 'dokun', at: state.at });
      return step(NO_PRESS, state.phase === 'secim' ? { type: 'secim_bitir' } : null);
    case 'iptal':
      return step(NO_PRESS, state.phase === 'secim' ? { type: 'secim_iptal' } : null);
  }
}
