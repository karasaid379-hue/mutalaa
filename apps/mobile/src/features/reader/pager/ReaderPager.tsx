// The pages in the pager (A24.4; K-57 items 5 and 6). A page that is left goes back to its top once it is out of
// sight, so every page opens at its top; only a stored place is shown again.
import { pageRange, type PageRange } from '@mutalaa/reader-core';
import { useEffect, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import { useSharedValue } from 'react-native-reanimated';

import type { TurnDirection } from '@/features/settings';
import { useReduceMotion } from '@/lib/motion';

import { ReaderPage, type ReaderPageProps, type RestoreTarget } from '../components/ReaderPage';
import { setMoving, useReader } from '../hooks/useReader';
import { createDrawQueue } from '../mushaf-a/draw-queue';
import { indexToPage, pagesOf, pageToIndex } from './mapping';
import { Pager, type PagerHandle } from './Pager';

/** A turn that has not said its end after this long is over, longer than any slide. */
const SLIDE_ENDS_MS = 700;

/** What every page is drawn with. */
export type PageLook = Pick<
  ReaderPageProps,
  'panes' | 'columns' | 'meal' | 'mealFailed' | 'onRetryMeal' | 'linked' | 'onPlace'
>;

export interface ReaderPagerProps extends PageLook {
  ref: Ref<PagerHandle>;
  /** The mushaf pages, or the groups of ayahs that stand for them. */
  pages: readonly PageRange[];
  width: number;
  direction: TurnDirection;
  /** The family of the font of Mushaf A, null while it is loading; undefined: the page is the flowing text. */
  mushafAFont?: string | null;
  /** The pager came to rest on another page. */
  onTurn: (page: number) => void;
}

interface DirectedPagerProps extends ReaderPagerProps {
  restoreRef: RefObject<RestoreTarget | null>;
  topsRef: RefObject<Map<number, () => void>>;
}

function DirectedPager({
  ref,
  pages,
  width,
  direction,
  mushafAFont,
  onTurn,
  restoreRef,
  topsRef,
  ...look
}: DirectedPagerProps) {
  const reduceMotion = useReduceMotion();
  const count = pages.length;
  const data = useMemo(() => pagesOf(direction, count), [count, direction]);
  const [initialIndex] = useState(() =>
    pageToIndex(useReader.getState().page ?? 1, direction, count),
  );
  const offset = useRef(initialIndex * width);

  // Mushaf A: its pages are drawn while the reader rests, so the slide of a turn is told to the queue.
  const lined = mushafAFont !== undefined;
  const [queue] = useState(createDrawQueue);
  const locked = useSharedValue(false);
  const medine = useMemo(
    () => (mushafAFont === undefined ? undefined : { fontFamily: mushafAFont, queue, locked }),
    [locked, mushafAFont, queue],
  );
  const slide = useRef<ReturnType<typeof setTimeout>>(undefined);
  const slides = (sliding: boolean) => {
    if (!lined) return;
    clearTimeout(slide.current);
    if (sliding) slide.current = setTimeout(() => slides(false), SLIDE_ENDS_MS);
    if (useReader.getState().sliding !== sliding) useReader.setState({ sliding });
  };
  useEffect(() => {
    if (!lined) return;
    const stop = queue.start();
    return () => {
      stop();
      clearTimeout(slide.current);
      // A finger or a fling may have moved a page of this pager, and nothing would tell its end any more.
      useReader.setState({ sliding: false, moving: false });
    };
  }, [lined, queue]);

  const restsOn = (index: number) => Math.abs(offset.current - index * width) < 1;

  // When the list rests on the open page, the others are out of sight.
  const clearAway = () => {
    const open = useReader.getState().page;
    if (open === null || !restsOn(pageToIndex(open, direction, count))) return;
    slides(false);
    for (const [page, toTop] of topsRef.current) if (page !== open) toTop();
  };

  return (
    <Pager
      ref={ref}
      testID="sayfalar"
      data={data}
      width={width}
      initialIndex={initialIndex}
      reduceMotion={reduceMotion}
      keyExtractor={String}
      onDrag={setMoving}
      locked={lined ? locked : undefined}
      onScroll={({ nativeEvent }) => {
        offset.current = nativeEvent.contentOffset.x;
        clearAway();
      }}
      onSettle={(index) => {
        const page = indexToPage(index, direction, count);
        if (!restsOn(index)) slides(true);
        if (page !== useReader.getState().page) {
          restoreRef.current = null;
          // It is at its top already, unless it was left a moment ago.
          topsRef.current.get(page)?.();
          onTurn(page);
        }
        clearAway();
      }}
      renderItem={(page) => (
        <ReaderPage
          page={page}
          range={pageRange(pages, page)!}
          width={width}
          topsRef={topsRef}
          restoreRef={restoreRef}
          medine={medine}
          {...look}
        />
      )}
    />
  );
}

/**
 * The pager of one layout. Give it everything that changes where the lines break as `key` (the width, the panes, the
 * size of the letters): it takes the place of the reader once, when it is made (opening the app, turning the screen,
 * another form or size of letters). Another direction makes only the list again, with the open page at its top.
 */
export function ReaderPager(props: ReaderPagerProps) {
  const [opened] = useState((): RestoreTarget | null => {
    const { page, place } = useReader.getState();
    return page !== null && place !== null ? { page, place, done: new Set() } : null;
  });
  const restoreRef = useRef(opened);
  const topsRef = useRef(new Map<number, () => void>());
  return (
    <DirectedPager key={props.direction} {...props} restoreRef={restoreRef} topsRef={topsRef} />
  );
}
