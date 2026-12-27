// The passing state of the reader (Mobil mimari 5): in memory only. The position that is kept is in user.db.
import type { ReadingPlace, ReadingView } from '@mutalaa/reader-core';
import { create } from 'zustand';

import type { MealTab } from '../layout';

/** A place to come back to after a jump; A25 adds the route, the selection and the reason (Mobil ekranlar 8). */
export type ReturnPoint = ReadingPlace;

/** A place that the reader is asked to go to: by the index, and by a link to a merged meal on another page. */
export interface Jump {
  /** An ayah: `q:2:255`. */
  readonly anchor: string;
  /** The text to show there; left out: the one that a page starts with. */
  readonly view?: ReadingView;
}

/** The sheets of the reader: one at a time (Mobil ekranlar 4). */
export type ReaderSheet = 'ayarlar' | 'menu' | 'kaynak';

/** What `page` counts: mushaf pages, or groups of ayahs while there is no page map. */
export type PageUnit = 'sayfa' | 'bolum';

export interface ReaderState {
  /** The open page; null until the stored position has been read. */
  page: number | null;
  unit: PageUnit;
  /** The top of the open page (K-57 item 6). */
  place: ReadingPlace | null;
  /** Width of the room the pages are drawn in, in dp; 0 until it has been measured. */
  areaWidth: number;
  /** Which of "Sayfa | Meal" is shown on a narrow screen. */
  tab: MealTab;
  sheet: ReaderSheet | null;
  /** Asked for and not made yet: the reader makes it once it is in front (useJump). */
  jump: Jump | null;
  /** Filled by the jumps of A25. While it is not empty the reading position is not saved. */
  returnStack: readonly ReturnPoint[];
  /** A short press on a word; the word card comes with A25. */
  openWordCard: (anchor: string) => void;
  /** A finger or a fling is moving the reader; the words of a page wait for it to end (useWordNodes). */
  moving: boolean;
}

export const useReader = create<ReaderState>()(() => ({
  page: null,
  unit: 'sayfa',
  place: null,
  areaWidth: 0,
  tab: 'sayfa',
  sheet: null,
  jump: null,
  returnStack: [],
  openWordCard: () => {},
  moving: false,
}));

/** Outside React, so that a gesture on the UI thread can hand it over as it is. */
export const setMoving = (moving: boolean) => useReader.setState({ moving });
