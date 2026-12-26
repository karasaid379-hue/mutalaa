// How the paragraphs of a pane are measured (A24.4): the pane gives the functions, what is drawn in it calls them.
// Outside a pane (the vitrin) nothing is measured.
import type { LineBox } from '@mutalaa/reader-core';
import { createContext, useContext } from 'react';

/** Where the paragraphs of a pane are and how their lines break, by the key of their block. */
export interface PageMeasure {
  /** `y` is from the top of the pane, or of the box `parent`. */
  onBox: (key: string, y: number, height: number, parent?: string) => void;
  onLines: (key: string, lines: readonly LineBox[]) => void;
}

export const MeasureContext = createContext<PageMeasure | undefined>(undefined);

export const useMeasure = () => useContext(MeasureContext);
