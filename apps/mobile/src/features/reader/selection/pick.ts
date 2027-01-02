// The steps of "Seç" (K-58 item 2): the first press picks the start, the second the end, the next one a new start. The
// end sign of an ayah selects the ayah. The selection itself is made by packages/reader-core.
import {
  selectionParts,
  selectMeal,
  selectWords,
  type MealPoint,
  type SelectionKind,
  type SelectionPart,
  type SelectionResult,
  type TextSelection,
  type WordPoint,
} from '@mutalaa/reader-core';
import { format, tryParse } from '@mutalaa/anchors';
import { useMemo } from 'react';

import { useFocusMode } from '@/lib/focus-mode';

import { useReader } from '../hooks/useReader';

/** A pressed word, or the end sign of an ayah. */
export type Touched =
  | { readonly kind: 'kuran'; readonly point: WordPoint }
  | { readonly kind: 'meal'; readonly point: MealPoint };

const CLEARED = { from: null, selection: null, notice: null } as const;

export function startSelecting(): void {
  // The toolbar belongs to the bars: focus mode ends.
  useFocusMode.setState({ hidden: false });
  useReader.setState({ ...CLEARED, selecting: true, picking: true, sheet: null });
}

export function stopSelecting(): void {
  useReader.setState({ ...CLEARED, selecting: false, picking: false });
}

/** null for ends of two different texts: the Quran and a translation, or two translations. */
function between(a: Touched, b: Touched): SelectionResult | null {
  if (a.kind === 'kuran' && b.kind === 'kuran') return selectWords(a.point, b.point);
  if (a.kind === 'meal' && b.kind === 'meal' && a.point.meal === b.point.meal) {
    return selectMeal(a.point, b.point);
  }
  return null;
}

/** A first end or a selection in a translation other than the shown one is dropped (K-58 item 1). */
export function dropOtherMeal(shown: string | null): void {
  const { from, selection } = useReader.getState();
  const picked =
    from?.kind === 'meal' ? from.point.meal : selection?.kind === 'meal' ? mealOf(selection) : null;
  if (picked !== null && picked !== shown) useReader.setState(CLEARED);
}

function mealOf({ segments }: TextSelection): string | null {
  const ref = tryParse(segments[0] ?? '')?.anchor;
  return ref?.t === 'meal' ? ref.meal : null;
}

export function touch(next: Touched): void {
  const { from } = useReader.getState();
  const result = from === null ? null : between(from, next);
  if (result === null) {
    useReader.setState({ from: next, selection: null, notice: null });
  } else if (!result.ok) {
    // Nothing is cut off: the start stays, and a nearer end can be picked.
    useReader.setState({ notice: 'secim.sinir' });
  } else {
    useReader.setState({ from: null, selection: result.selection, notice: null });
  }
}

/** The end sign of an ayah: without a start it selects the ayah and opens the toolbar. */
export function touchEnd(point: WordPoint): void {
  if (useReader.getState().from !== null) {
    touch({ kind: 'kuran', point });
    return;
  }
  const result = selectWords(point, point);
  if (!result.ok) return;
  useFocusMode.setState({ hidden: false });
  // The word card would cover the toolbar.
  useReader.setState({
    ...CLEARED,
    selecting: true,
    selection: result.selection,
    sheet: null,
  });
}

/** A selection that a finger draws after it was held down (A26 "Dokunma ve jestler"). */
export interface Hold {
  /** The finger came to this word, or to the end sign of an ayah. */
  to: (point: WordPoint) => void;
  /** Lifted: the selection stays, with its toolbar. */
  end: () => void;
  /** A second finger or the system took the touch: all is as it was before. */
  cancel: () => void;
}

/** Until the end the toolbar stays away: it would push the page from under the finger. */
export function startHold(start: WordPoint): Hold {
  const { selecting, from, selection, notice } = useReader.getState();
  const to = (point: WordPoint) => {
    const result = selectWords(start, point);
    useReader.setState(
      result.ok
        ? { from: null, selection: result.selection, notice: null }
        : { notice: 'secim.sinir' },
    );
  };
  to(start);
  return {
    to,
    end: () => {
      useFocusMode.setState({ hidden: false });
      // The word card would cover the toolbar.
      useReader.setState({ selecting: true, sheet: null });
    },
    cancel: () => useReader.setState({ selecting, from, selection, notice }),
  };
}

/** Whether the selected part of an ayah holds a word of it. */
export function isSelected(part: SelectionPart | undefined, word: string): boolean {
  if (part === undefined) return false;
  if (part.words === null) return true;
  const ref = tryParse(word)?.anchor;
  const no = ref?.t === 'q' ? ref.ilk : undefined;
  return no !== undefined && no >= part.words.first && no <= part.words.last;
}

/** What is drawn as selected: the selection, or the word that was picked first. */
export function shownSelection(
  selection: TextSelection | null,
  from: Touched | null,
): TextSelection | null {
  if (selection !== null || from === null) return selection;
  const one = between(from, from);
  return one?.ok ? one.selection : null;
}

/** The selected part of each ayah of one text, by the anchor of the ayah; null without any. */
export function useSelectedParts(kind: SelectionKind): ReadonlyMap<string, SelectionPart> | null {
  const selection = useReader((state) => state.selection);
  const from = useReader((state) => state.from);
  return useMemo(() => {
    const shown = shownSelection(selection, from);
    if (shown?.kind !== kind) return null;
    return new Map(
      selectionParts(shown).map((part) => [
        format({ anchor: { t: 'q', sure: part.sure, ayet: part.ayet } }),
        part,
      ]),
    );
  }, [from, kind, selection]);
}
