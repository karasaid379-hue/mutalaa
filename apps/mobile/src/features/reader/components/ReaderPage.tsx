// One item of the pager (A24.4): a page with a vertical scroll of its own, as Mod C is taller than the screen as soon
// as the letters are large. It says which place is at its top, shows a stored place and takes the taps of focus mode.
import {
  placeAtTop,
  topOfPlace,
  type LineBox,
  type ParagraphBox,
  type ReadingPlace,
} from '@mutalaa/reader-core';
import { memo, useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  Pressable,
  ScrollView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';

import { useFocusMode } from '@/lib/focus-mode';
import { useScreenReader } from '@/lib/screen-reader';

import { usePageContent } from '../hooks/usePageContent';
import { useReader } from '../hooks/useReader';
import { PageView, type PageMeasure } from './PageView';

/** A drag that has taken the page this far down hides the bars, in dp. */
const HIDE_AFTER = 24;

/** A short page fills the screen too, so that a tap below its text counts. */
const grow: ViewStyle = { flexGrow: 1 };

/** A long press on the page does nothing. */
const ignore = () => {};

/** A tap on the page that is not on a word: the bars go or come back. */
const toggleBars = () => useFocusMode.setState((state) => ({ hidden: !state.hidden }));

const offsetOf = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
  nativeEvent.contentOffset.y;

export interface RestoreTarget {
  readonly page: number;
  readonly place: ReadingPlace;
}

export interface ReaderPageProps {
  page: number;
  width: number;
  /** The way back to the top of each page that is there. */
  topsRef: RefObject<Map<number, () => void>>;
  /** A place to show once; emptied by the page that shows it and by the first drag of a finger. */
  restoreRef: RefObject<RestoreTarget | null>;
  /** The reader moved the page: the place that is now at its top. */
  onPlace: (page: number, place: ReadingPlace) => void;
}

export const ReaderPage = memo(function ReaderPage({
  page,
  width,
  topsRef,
  restoreRef,
  onPlace,
}: ReaderPageProps) {
  const content = usePageContent(page);
  const blocks = content.state === 'hazir' ? content.blocks : undefined;
  const openWordCard = useReader((state) => state.openWordCard);
  const screenReader = useScreenReader();
  // While the bars are hidden a single tap brings them back, also on a word (Okuma deneyimi 4).
  const pressWord = useCallback(
    (anchor: string) => {
      if (useFocusMode.getState().hidden) useFocusMode.setState({ hidden: false });
      else openWordCard(anchor);
    },
    [openWordCard],
  );
  const scroller = useRef<ScrollViewInstance>(null);
  const boxes = useRef(new Map<string, { y: number; height: number }>());
  const lines = useRef(new Map<string, readonly LineBox[]>());
  /** Where the drag of a finger started; null while no finger moves the page. */
  const dragFrom = useRef<number | null>(null);

  useEffect(() => {
    const tops = topsRef.current;
    tops.set(page, () => scroller.current?.scrollTo({ y: 0, animated: false }));
    return () => {
      tops.delete(page);
    };
  }, [page, topsRef]);

  const boxOf = useCallback((key: string): ParagraphBox | undefined => {
    const box = boxes.current.get(key);
    return box && { ...box, lines: lines.current.get(key) };
  }, []);

  const measure = useMemo<PageMeasure>(() => {
    // The boxes and the lines come one by one, in no order: every one of them may be the one that was missing.
    const show = () => {
      const target = restoreRef.current;
      if (target?.page !== page || blocks === undefined) return;
      const y = topOfPlace(blocks, boxOf, target.place);
      if (y === null) return;
      restoreRef.current = null;
      if (y > 0) scroller.current?.scrollTo({ y, animated: false });
    };
    return {
      onBox: (key, y, height) => {
        boxes.current.set(key, { y, height });
        show();
      },
      onLines: (key, drawn) => {
        lines.current.set(key, drawn);
        show();
      },
    };
  }, [blocks, boxOf, page, restoreRef]);

  const report = (y: number) => {
    if (blocks === undefined) return;
    const place = placeAtTop(blocks, boxOf, y);
    if (place !== null) onPlace(page, place);
  };

  return (
    <ScrollView
      ref={scroller}
      testID={`sayfa-kaydirici-${page}`}
      style={{ width }}
      contentContainerStyle={grow}
      scrollEventThrottle={16}
      // The place is read where the page stops, and only for what the reader does: a scroll of the app says nothing
      // about where the reading is.
      onScrollBeginDrag={(event) => {
        dragFrom.current = offsetOf(event);
        restoreRef.current = null;
      }}
      onScroll={(event) => {
        const y = offsetOf(event);
        const from = dragFrom.current;
        if (from !== null && y - from > HIDE_AFTER) useFocusMode.setState({ hidden: true });
        // With a screen reader there is no drag to end.
        if (screenReader) report(y);
      }}
      onScrollEndDrag={(event) => {
        dragFrom.current = null;
        report(offsetOf(event));
      }}
      onMomentumScrollEnd={(event) => report(offsetOf(event))}
    >
      {/* Not an element of its own for a screen reader: it would read the whole page as one. */}
      <Pressable
        accessible={false}
        focusable={false}
        android_disableSound
        style={grow}
        onPress={toggleBars}
        onLongPress={ignore}
      >
        <PageView content={content} measure={measure} onWordPress={pressWord} />
      </Pressable>
    </ScrollView>
  );
});
