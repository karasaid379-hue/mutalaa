// The 604 pages in the pager (A24.4; K-57 items 5 and 6). A page that is left goes back to its top once it is out of
// sight, so every page opens at its top; only a stored place is shown again.
import { useMemo, useRef, useState, type Ref, type RefObject } from 'react';

import type { TurnDirection } from '@/features/settings';
import { useReduceMotion } from '@/lib/motion';

import { ReaderPage, type ReaderPageProps, type RestoreTarget } from '../components/ReaderPage';
import { useReader } from '../hooks/useReader';
import { indexToPage, pagesOf, pageToIndex } from './mapping';
import { Pager, type PagerHandle } from './Pager';

export interface ReaderPagerProps {
  ref: Ref<PagerHandle>;
  width: number;
  direction: TurnDirection;
  /** The pager came to rest on another page. */
  onTurn: (page: number) => void;
  onPlace: ReaderPageProps['onPlace'];
}

interface DirectedPagerProps extends ReaderPagerProps {
  restoreRef: RefObject<RestoreTarget | null>;
  topsRef: RefObject<Map<number, () => void>>;
}

function DirectedPager({
  ref,
  width,
  direction,
  onTurn,
  onPlace,
  restoreRef,
  topsRef,
}: DirectedPagerProps) {
  const reduceMotion = useReduceMotion();
  const pages = useMemo(() => pagesOf(direction), [direction]);
  const [initialIndex] = useState(() => pageToIndex(useReader.getState().page ?? 1, direction));
  const offset = useRef(initialIndex * width);

  // When the list rests on the open page, the others are out of sight.
  const clearAway = () => {
    const open = useReader.getState().page;
    if (open === null || Math.abs(offset.current - pageToIndex(open, direction) * width) >= 1)
      return;
    for (const [page, toTop] of topsRef.current) if (page !== open) toTop();
  };

  return (
    <Pager
      ref={ref}
      testID="sayfalar"
      data={pages}
      width={width}
      initialIndex={initialIndex}
      reduceMotion={reduceMotion}
      keyExtractor={String}
      onScroll={({ nativeEvent }) => {
        offset.current = nativeEvent.contentOffset.x;
        clearAway();
      }}
      onSettle={(index) => {
        const page = indexToPage(index, direction);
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
          width={width}
          topsRef={topsRef}
          restoreRef={restoreRef}
          onPlace={onPlace}
        />
      )}
    />
  );
}

/**
 * The pager of one layout. Give it the width and the size of the letters as `key`: it takes the place of the reader
 * once, when it is made (opening the app, turning the screen, another size of letters). Another direction makes only
 * the list again, with the open page at its top.
 */
export function ReaderPager(props: ReaderPagerProps) {
  const [opened] = useState((): RestoreTarget | null => {
    const { page, place } = useReader.getState();
    return page !== null && place !== null ? { page, place } : null;
  });
  const restoreRef = useRef(opened);
  const topsRef = useRef(new Map<number, () => void>());
  return (
    <DirectedPager key={props.direction} {...props} restoreRef={restoreRef} topsRef={topsRef} />
  );
}
