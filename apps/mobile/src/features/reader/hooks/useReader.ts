// The passing state of the reader (Mobil mimari 5): in memory only. The position that is kept is in user.db.
import type { ReadingPlace } from '@mutalaa/reader-core';
import { create } from 'zustand';

/** A place to come back to after a jump; A25 adds the route, the selection and the reason (Mobil ekranlar 8). */
export type ReturnPoint = ReadingPlace;

export interface ReaderState {
  /** The open page; null until the stored position has been read. */
  page: number | null;
  /** The top of the open page (K-57 item 6). */
  place: ReadingPlace | null;
  /** Filled by the jumps of A25. While it is not empty the reading position is not saved. */
  returnStack: readonly ReturnPoint[];
  /** A short press on a word; the word card comes with A25. */
  openWordCard: (anchor: string) => void;
}

export const useReader = create<ReaderState>()(() => ({
  page: null,
  place: null,
  returnStack: [],
  openWordCard: () => {},
}));
