// The passing state of the reader (Mobil mimari 5): in memory only. The position that is kept is in user.db.
import type { ReadingPlace, ReadingView, TextSelection } from '@mutalaa/reader-core';
import { create } from 'zustand';

// Types only: the store is used by parts of the reader that must not load the data layer.
import type { Study } from '@/features/crossref';
import type { MessageKey } from '@/lib/i18n';

import type { MealTab } from '../layout';
import type { Touched } from '../selection/pick';

/** A step of the jump chain: what "Okuduğun yere dön" brings back (K-58 item 8). The chain is in memory only. */
export interface ReturnPoint {
  readonly route: '/oku';
  readonly place: ReadingPlace;
  /** The page or group that was open. */
  readonly page: number;
  readonly selection: TextSelection | null;
  /** The panel that the jump was made from; null when it was not made from one. */
  readonly panel: Study | null;
  /** Why the reader left this place, for the trail: "aynı kök ص ب ر"; null for a link. */
  readonly reason: string | null;
}

/** What the reader is set to once it has come to the target of a link. */
export interface ArrivalState {
  readonly sheet?: ReaderSheet;
  readonly study?: Study;
  readonly selecting?: boolean;
  readonly selection?: TextSelection;
  readonly warning?: MessageKey;
}

/** A place in the text that the reader is asked to go to. */
export interface PlaceJump {
  /**
   * `atlama` makes a step that can be taken back: a link, a row of the panel, a merged meal on another page. `gecis`
   * only moves: a choice of the index (K-58 item 8).
   */
  readonly kind: 'atlama' | 'gecis';
  /** An ayah: `q:2:255`. */
  readonly anchor: string;
  /** The text to show there; left out: the one that a page starts with. */
  readonly view?: ReadingView;
  /** Where in the text of the ayah; left out: its start. */
  readonly ratio?: number;
  /** Code points of that text, which tell apart two ratios; needed with `ratio`. */
  readonly length?: number;
  /** A deep link: without a stored position there is nothing to come back to (K-58 item 10). */
  readonly link?: boolean;
  /** Said by the trail for the place that is left. */
  readonly reason?: string;
  /** The panel that the jump is made from, so that the trail can open it again. */
  readonly panel?: Study;
  readonly after?: ArrivalState;
}

/** Back along the chain: to step `index`, or one step when it is left out. */
export interface BackJump {
  readonly kind: 'geri';
  readonly index?: number;
  /** Opens the panel that the jump was made from. */
  readonly reopen?: boolean;
}

/** What the reader is asked to do with its place; made once it is in front (useJump). */
export type Jump = PlaceJump | BackJump;

/** The sheets of the reader: one at a time (Mobil ekranlar 4). */
export type ReaderSheet = 'ayarlar' | 'menu' | 'kaynak' | 'kelime';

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
  /**
   * The height that the pages have in this window beside the bars alone, in dp. The toolbar of a selection takes a part
   * of it for a while and focus mode adds the tab bar; the rows of Mushaf A keep their height meanwhile.
   */
  areaHeight: number;
  /** Which of "Sayfa | Meal" is shown on a narrow screen. */
  tab: MealTab;
  sheet: ReaderSheet | null;
  /** Asked for and not made yet: the reader makes it once it is in front (useJump). The last one wins. */
  jump: Jump | null;
  /** The jump chain, the start first. While it is not empty the reading position is not saved (K-58 item 7). */
  returnStack: readonly ReturnPoint[];
  /** A short press on a word opens its card (K-58 item 2). */
  openWordCard: (anchor: string) => void;
  /** What the sheet `kelime` shows: the card of a word or the panel of a selection. */
  study: Study | null;
  /** A finger or a fling is moving the reader; the words of a page wait for it to end (useWordNodes). */
  moving: boolean;
  /** The pager slides to the open page by itself; only told while Mushaf A is drawn (draw-queue.ts). */
  sliding: boolean;
  /** How much the open page of Mushaf A is enlarged; the buttons write what they ask for. */
  zoom: number;
  /** Mushaf A is chosen and its font could not be opened: the page is the flowing text. */
  fontFailed: boolean;
  /** "Seç" (K-58 item 2): a press on a word picks an end of the selection; the words are spans at once. */
  selecting: boolean;
  /** "Seç" itself was pressed, so words are picked. An ayah that was selected at once leaves it false. */
  picking: boolean;
  /** The first end, while the second one is waited for. */
  from: Touched | null;
  /** The finished selection; turning the page keeps it. */
  selection: TextSelection | null;
  /** What the toolbar says about the last step, if anything. */
  notice: MessageKey | null;
  /** What a link could not do; said above the text until it is closed. */
  warning: MessageKey | null;
}

export const useReader = create<ReaderState>()(() => ({
  page: null,
  unit: 'sayfa',
  place: null,
  areaWidth: 0,
  areaHeight: 0,
  tab: 'sayfa',
  sheet: null,
  jump: null,
  returnStack: [],
  openWordCard: (anchor) =>
    useReader.setState({
      sheet: 'kelime',
      study: {
        word: anchor,
        stack: [{ kind: 'word', anchor }],
        expanded: false,
        openedAt: performance.now(),
      },
    }),
  study: null,
  moving: false,
  sliding: false,
  zoom: 1,
  fontFailed: false,
  selecting: false,
  picking: false,
  from: null,
  selection: null,
  notice: null,
  warning: null,
}));

/** Outside React, so that a gesture on the UI thread can hand it over as it is. */
export const setMoving = (moving: boolean) => useReader.setState({ moving });
