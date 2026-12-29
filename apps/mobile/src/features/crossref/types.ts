// What the sheet of a word or a selection shows (K-58 items 5 and 6; Bağlantı modeli 11). Plain values: the jump chain
// of the reader keeps them to open the panel again.
import type { TextSelection } from '@mutalaa/reader-core';

/** One step of the panel: what its rows are asked for. `anchor` is the word that a root or a lemma came from. */
export type PanelQuery =
  | { readonly kind: 'word'; readonly anchor: string }
  | { readonly kind: 'selection'; readonly selection: TextSelection }
  | {
      readonly kind: 'root';
      readonly anchor: string;
      readonly rootId: number;
      readonly letters: string;
    }
  | {
      readonly kind: 'lemma';
      readonly anchor: string;
      readonly lemmaId: number;
      readonly text: string;
    };

export interface Study {
  /** The word of the card, `q:S:A:i`; null for a panel opened from a selection. */
  readonly word: string | null;
  /** The queries of the panel; the first is the one it was opened with, the last is shown. */
  readonly stack: readonly PanelQuery[];
  /** The sheet is at its large height: the panel is shown instead of the card. */
  readonly expanded: boolean;
  /** When it was asked for (performance.now), for the developer log. */
  readonly openedAt: number;
}

export const wordStudy = (anchor: string, openedAt: number): Study => ({
  word: anchor,
  stack: [{ kind: 'word', anchor }],
  expanded: false,
  openedAt,
});

export const selectionStudy = (selection: TextSelection, openedAt: number): Study => ({
  word: null,
  stack: [{ kind: 'selection', selection }],
  expanded: true,
  openedAt,
});

/** The panel is shown at the large height, and always without a card to go back to. */
export const showsPanel = (study: Study): boolean => study.expanded || study.word === null;

/** A step of the panel: the sheet grows, and "Geri" leads to the step before it. */
export const withStep = (study: Study, query: PanelQuery): Study => ({
  ...study,
  stack: [...study.stack, query],
  expanded: true,
});

export const withoutStep = (study: Study): Study =>
  study.stack.length > 1 ? { ...study, stack: study.stack.slice(0, -1) } : study;

/** A target of a row that the reader is asked to open, with the reason that the breadcrumb says. */
export interface JumpTarget {
  readonly anchor: string;
  readonly reason: string;
}
