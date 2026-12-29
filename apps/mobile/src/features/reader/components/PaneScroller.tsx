// One column of the reader with a scroll of its own (A24.4, A24.5): it measures what is drawn in it, says which place
// is at its top, shows a stored place and takes the taps of focus mode.
import {
  lineOf,
  mapLines,
  placeAtTop,
  topOfPlace,
  type LineBox,
  type Paragraph,
  type ParagraphBox,
  type ReadingPlace,
  type ReadingView,
} from '@mutalaa/reader-core';
import {
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import {
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';

import { useFocusMode } from '@/lib/focus-mode';
import { useScreenReader } from '@/lib/screen-reader';

import { setMoving, useReader } from '../hooks/useReader';
import type { Pane } from '../layout';
import { MeasureContext, type PageMeasure } from './measure';

/** A drag that has taken a pane this far down hides the bars, in dp. */
const HIDE_AFTER = 24;

/** A short content fills the screen too, so that a tap below its text counts. */
const grow: ViewStyle = { flexGrow: 1 };

/** How much of a pane the card leaves free, and where the line of its word is put (K-58 item 5). */
const SEEN = 0.45;
const PLACED = 0.15;
/** The height of the card as a part of the window: the room that is added below the text. */
const CARD = 0.4;

/** A long press on the page does nothing. */
const ignore = () => {};

/** A tap on a pane that is not on a word: the bars go or come back. */
const toggleBars = () => useFocusMode.setState((state) => ({ hidden: !state.hidden }));

const offsetOf = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
  nativeEvent.contentOffset.y;

/** A place to show once in each pane of a page. */
export interface RestoreTarget {
  readonly page: number;
  readonly place: ReadingPlace;
  readonly done: Set<Pane>;
}

export interface PaneHandle {
  toTop: () => void;
  /** Scrolls to the start of an ayah in the text of `view`; nothing while it is not measured or not here. */
  alignTo: (anchor: string, view: ReadingView) => void;
  /** The place at the top now; null while nothing is measured. */
  place: () => ReadingPlace | null;
  /** Scrolls so that code point `offset` of an ayah stays above the card; nothing while it is not measured. */
  reveal: (ayah: string, offset: number) => void;
}

export interface PaneScrollerProps {
  ref: Ref<PaneHandle>;
  pane: Pane;
  page: number;
  width: number;
  /** Widest line of the content; it then stands in the middle. */
  column: number | undefined;
  testID: string;
  /** undefined while the content is not drawn. */
  paragraphs: readonly Paragraph[] | undefined;
  /** Emptied by the first drag of a finger. */
  restoreRef: RefObject<RestoreTarget | null>;
  /** A finger came down on this pane. */
  onTouch: (pane: Pane) => void;
  /** The reader moved the pane: the place that is now at its top. */
  onPlace: (pane: Pane, place: ReadingPlace) => void;
  children: ReactNode;
}

interface Box {
  readonly y: number;
  readonly height: number;
  readonly parent: string | undefined;
}

export function PaneScroller({
  ref,
  pane,
  page,
  width,
  column,
  testID,
  paragraphs,
  restoreRef,
  onTouch,
  onPlace,
  children,
}: PaneScrollerProps) {
  const screenReader = useScreenReader();
  const window = useWindowDimensions();
  const covered = useReader((state) => state.sheet === 'kelime' && state.study?.word != null);
  const height = useRef(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const boxes = useRef(new Map<string, Box>());
  const lines = useRef(new Map<string, readonly LineBox[]>());
  /** Where the drag of a finger started; null while no finger moves the pane. */
  const dragFrom = useRef<number | null>(null);
  const top = useRef(0);
  /** Where the app itself sent the pane, so that its echo is not taken for a move of the reader. */
  const sent = useRef<number | null>(null);
  /** The ayah the app last scrolled to, while the reader has not moved since. */
  const aligned = useRef<string | null>(null);
  /** Paragraphs whose lines were already said not to join, so that a pane says it once. */
  const mismatched = useRef(new Set<string>());

  // The place then falls back to the paragraph (K-57 item 6); a developer build says where, never the text.
  const mismatch = useCallback((key: string) => {
    if (!__DEV__ || mismatched.current.has(key)) return;
    mismatched.current.add(key);
    console.warn(`Satirlar metinle eslesmedi: ${key}`);
  }, []);

  const scrollTo = useCallback((y: number) => {
    sent.current = y;
    top.current = y;
    scroller.current?.scrollTo({ y, animated: false });
  }, []);

  /** A box from the top of the pane; undefined while it or a box around it is not measured. */
  const boxOf = useCallback((key: string): ParagraphBox | undefined => {
    let box = boxes.current.get(key);
    if (box === undefined) return undefined;
    const { height } = box;
    let y = box.y;
    while (box.parent !== undefined) {
      box = boxes.current.get(box.parent);
      if (box === undefined) return undefined;
      y += box.y;
    }
    return { y, height, lines: lines.current.get(key) };
  }, []);

  const measure = useMemo<PageMeasure>(() => {
    // The boxes and the lines come one by one, in no order: every one of them may be the one that was missing.
    const show = () => {
      const target = restoreRef.current;
      if (target?.page !== page || target.done.has(pane) || paragraphs === undefined) return;
      const y = topOfPlace(paragraphs, boxOf, target.place, mismatch);
      if (y === null) return;
      target.done.add(pane);
      if (y > 0) scrollTo(y);
    };
    return {
      onBox: (key, y, height, parent) => {
        boxes.current.set(key, { y, height, parent });
        show();
      },
      onLines: (key, drawn) => {
        lines.current.set(key, drawn);
        show();
      },
    };
  }, [boxOf, mismatch, page, pane, paragraphs, restoreRef, scrollTo]);

  useImperativeHandle(
    ref,
    () => ({
      toTop: () => {
        aligned.current = null;
        scrollTo(0);
      },
      alignTo: (anchor, view) => {
        if (paragraphs === undefined || aligned.current === anchor) return;
        const y = topOfPlace(paragraphs, boxOf, { anchor, ratio: 0, view }, mismatch);
        if (y === null) return;
        aligned.current = anchor;
        scrollTo(y);
      },
      place: () =>
        paragraphs === undefined ? null : placeAtTop(paragraphs, boxOf, top.current, mismatch),
      reveal: (ayah, offset) => {
        for (const { key, view, parts } of paragraphs ?? []) {
          const box = view === 'mushaf-c' ? boxOf(key) : undefined;
          if (box?.lines === undefined) continue;
          const map = mapLines(
            parts,
            box.lines.map((line) => line.text),
          );
          const found = map === null ? null : lineOf(map, ayah, offset);
          if (found === null) continue;
          const line = box.lines[found]!;
          const y = box.y + line.y;
          const seen = height.current * SEEN;
          if (y < top.current || y + line.height > top.current + seen) {
            scrollTo(Math.max(0, y - height.current * PLACED));
          }
          return;
        }
      },
    }),
    [boxOf, mismatch, paragraphs, scrollTo],
  );

  const report = (y: number) => {
    top.current = y;
    aligned.current = null;
    if (paragraphs === undefined) return;
    const place = placeAtTop(paragraphs, boxOf, y, mismatch);
    if (place !== null) onPlace(pane, place);
  };

  return (
    <ScrollView
      ref={scroller}
      testID={testID}
      style={{ width }}
      contentContainerStyle={covered ? [grow, { paddingBottom: window.height * CARD }] : grow}
      onLayout={({ nativeEvent }) => {
        height.current = nativeEvent.layout.height;
      }}
      scrollEventThrottle={16}
      onTouchStart={() => onTouch(pane)}
      // The place is read where the pane stops, and only for what the reader does: a scroll of the app says nothing
      // about where the reading is.
      onScrollBeginDrag={(event) => {
        dragFrom.current = offsetOf(event);
        sent.current = null;
        restoreRef.current = null;
        onTouch(pane);
        setMoving(true);
      }}
      onScroll={(event) => {
        const y = offsetOf(event);
        top.current = y;
        const from = dragFrom.current;
        if (from !== null && y - from > HIDE_AFTER) useFocusMode.setState({ hidden: true });
        // With a screen reader there is no drag to end.
        if (!screenReader) return;
        const echo = sent.current !== null && Math.abs(y - sent.current) < 1;
        sent.current = null;
        if (!echo) report(y);
      }}
      onScrollEndDrag={(event) => {
        dragFrom.current = null;
        setMoving(false);
        report(offsetOf(event));
      }}
      onMomentumScrollBegin={() => setMoving(true)}
      onMomentumScrollEnd={(event) => {
        setMoving(false);
        report(offsetOf(event));
      }}
    >
      {/* Out of the tree of a screen reader. React Native gives every Pressable an accessibility state, and Android
          then makes a description for the box out of all the text inside; TalkBack stops at the box and reads none of
          the paragraphs. */}
      <Pressable
        accessible={false}
        importantForAccessibility="no"
        focusable={false}
        android_disableSound
        style={grow}
        onPress={toggleBars}
        onLongPress={ignore}
      >
        <View style={column === undefined ? undefined : centred(column)}>
          <MeasureContext.Provider value={measure}>{children}</MeasureContext.Provider>
        </View>
      </Pressable>
    </ScrollView>
  );
}

const centred = (maxWidth: number): ViewStyle => ({
  width: '100%',
  maxWidth,
  alignSelf: 'center',
  overflow: 'visible',
});
