// The arrangement of the reader for a form and a width (A24.5; Okuma deneyimi 4). Pure.
import { typography } from '@mutalaa/ui-tokens/tokens';

import type { ReadingLayout } from '@/features/settings';

/** One scrolling column of the reader: the mushaf page, the meal of the page, or the ayah by ayah list. */
export type Pane = 'sayfa' | 'meal' | 'ayetler';

/** The tab of "Sayfa | Meal". */
export type MealTab = 'sayfa' | 'meal';

/** From this width the text stands in a centred column, in dp. */
export const COLUMN_FROM = 600;
/** From this width the page and its meal stand side by side. */
export const TWO_PANES_FROM = 900;
/**
 * At the accessibility sizes of the system font two columns become one, and the bars of the reader take a second row
 * so that no word is cut in two.
 */
export const ONE_COLUMN_SCALE = 1.5;

export interface ReaderLayout {
  /** From left to right: the meal stands left of the page, as in an open book. */
  readonly panes: readonly Pane[];
  /** "Sayfa | Meal" is shown. */
  readonly tabs: boolean;
  readonly centered: boolean;
}

export function readerLayout(
  form: ReadingLayout,
  width: number,
  tab: MealTab,
  fontScale: number,
): ReaderLayout {
  const centered = width >= COLUMN_FROM;
  if (form === 'ayet_ayet') return { panes: ['ayetler'], tabs: false, centered };
  if (form === 'mushaf') return { panes: ['sayfa'], tabs: false, centered };
  if (width >= TWO_PANES_FROM && fontScale < ONE_COLUMN_SCALE) {
    return { panes: ['meal', 'sayfa'], tabs: false, centered: true };
  }
  return { panes: [tab], tabs: true, centered };
}

/** Widest line in ems of the text: about 60 to 75 characters of Turkish, and a mushaf page like that of a phone. */
const TURKISH_EMS = 32;
const ARABIC_EMS = 20;

/** Widest column of a pane in dp; the scales are those of the drawn letters, the system font size included. */
export function columnWidth(
  pane: Pane,
  { arabic, turkish }: { readonly arabic: number; readonly turkish: number },
): number {
  const page = Math.round(typography['okuma-ar-kuran'].size * arabic * ARABIC_EMS);
  const meal = Math.round(typography['okuma-tr'].size * turkish * TURKISH_EMS);
  if (pane === 'sayfa') return page;
  if (pane === 'meal') return meal;
  return Math.max(page, meal);
}
