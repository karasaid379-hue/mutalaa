// Pages and items of the pager (K-57 item 5; Mobil mimari 8). The interface is left to right: turning from right to
// left is done by the order of the data, 604 down to 1, without `inverted`.
import { PAGE_COUNT } from '@mutalaa/reader-core';

import type { TurnDirection } from '@/features/settings';

export function pageToIndex(page: number, direction: TurnDirection): number {
  return direction === 'rtl' ? PAGE_COUNT - page : page - 1;
}

export function indexToPage(index: number, direction: TurnDirection): number {
  return direction === 'rtl' ? PAGE_COUNT - index : index + 1;
}

/** The page numbers in the order of the list. */
export function pagesOf(direction: TurnDirection): number[] {
  return Array.from({ length: PAGE_COUNT }, (_, index) => indexToPage(index, direction));
}
