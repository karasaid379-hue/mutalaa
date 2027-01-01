// The pane of a page of Mushaf A (K-59; A26.3), in the place of PaneScroller and PageView. The rows stand still; one
// transform scrolls, moves and enlarges them, and the finger is turned back into a point of the page (page-view.ts).
//
// Where the words are is asked when a finger needs it, for its row only, from the layout that is on the screen. An
// `onLayout` for each word would send some 130 events for every page, and could still be on its way after a new size.
import { tryParse } from '@mutalaa/anchors';
import {
  ayahOfItem,
  hitTest,
  MIN_ZOOM,
  pageSize,
  placeOfRow,
  rowOfOffset,
  rowOfPlace,
  settle,
  zoomAt,
  type DrawnLine,
  type PageSize,
  type PageSpace,
  type PageTransform,
  type Point,
  type PressAction,
  type ReadingPlace,
  type RowItem,
  type WordPoint,
} from '@mutalaa/reader-core';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import {
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { useFocusMode } from '@/lib/focus-mode';
import { useReduceMotion } from '@/lib/motion';
import { useScreenReader } from '@/lib/screen-reader';

import { HIDE_AFTER, toggleBars } from '../bars';
import {
  CARD,
  PLACED,
  SEEN,
  type PaneHandle,
  type RestoreTarget,
} from '../components/PaneScroller';
import { Ready } from '../components/Ready';
import type { AyahContent } from '../hooks/useAyahs';
import { setMoving, useReader } from '../hooks/useReader';
import type { Pane } from '../layout';
import { startHold, type Hold } from '../selection/pick';
import type { DrawQueue } from './draw-queue';
import { lineTop, PageDrawing, type DrawingHandle } from './PageDrawing';
import { PageLayer } from './PageLayer';
import { trace } from './trace';
import { usePageGesture } from './usePageGesture';
import { usePageLines, type LinedPage } from './usePageLines';

/** What the pages of one pager share. */
export interface MushafALook {
  /** null while the font is loading: no page is drawn with another one. */
  readonly fontFamily: string | null;
  readonly queue: DrawQueue;
  /** The page keeps the finger; the pager must not turn. */
  readonly locked: SharedValue<boolean>;
}

const WAITING = { state: 'yukleniyor' } as const;
/** This pane in the names that the two panes of a page share. */
const PANE: Pane = 'sayfa';

export interface MushafAPaneProps {
  ref: Ref<PaneHandle>;
  page: number;
  width: number;
  content: AyahContent;
  medine: MushafALook;
  activeAyah: string | undefined;
  /** Emptied by the first move of a finger. */
  restoreRef: RefObject<RestoreTarget | null>;
  onWordPress: (word: string) => void;
  onEndPress: (ayah: string) => void;
  /** An end of a selection: a word of an ayah of this page, or its end sign (`word` null). */
  pointOf: (ayah: string, word: number | null) => WordPoint | null;
  onTouch: (pane: Pane) => void;
  onPlace: (pane: Pane, place: ReadingPlace) => void;
}

export function MushafAPane({ content, medine, ...props }: MushafAPaneProps) {
  const { page, width } = props;
  const { fontFamily, queue, locked } = medine;
  const lines = usePageLines(page, content);
  const complete = lines.state === 'hazir' && fontFamily !== null;
  useEffect(() => (complete ? queue.join(page) : undefined), [complete, page, queue]);
  const allowed = useSyncExternalStore(queue.subscribe, () => queue.isDrawn(page));
  if (lines.state !== 'hazir' || fontFamily === null || !allowed) {
    return (
      <ScrollView
        testID={`sayfa-kaydirici-${page}`}
        style={{ width }}
        contentContainerStyle={styles.grow}
      >
        {/* As in PaneScroller: a tap brings the bars back, and a screen reader does not find the box. */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          focusable={false}
          android_disableSound
          style={styles.grow}
          onPress={toggleBars}
        >
          <Ready content={lines.state === 'hata' ? lines : WAITING}>{() => null}</Ready>
        </Pressable>
      </ScrollView>
    );
  }
  return (
    <DrawnPane
      {...props}
      drawn={lines.drawn}
      fontFamily={fontFamily}
      locked={locked}
      onShown={queue.shown}
    />
  );
}

interface DrawnPaneProps extends Omit<MushafAPaneProps, 'content' | 'medine'> {
  drawn: LinedPage;
  fontFamily: string;
  locked: SharedValue<boolean>;
  onShown: (page: number) => void;
}

/** What the two ways to move a page have in common: fingers, or the scrolling of a screen reader. */
interface MoverProps {
  page: number;
  width: number;
  /** The page with the room below it, not enlarged. */
  space: PageSpace;
  /** Where the page is when the mover is made. */
  first: PageTransform;
  /** Where the page came to rest last, or was put. */
  viewRef: RefObject<PageTransform>;
  /** Where the page is now, also while it moves; the mover fills it in. */
  nowRef: RefObject<() => PageTransform>;
  /** Puts the page somewhere; the mover fills it in. */
  goRef: RefObject<(view: PageTransform) => void>;
  onLayout: (event: LayoutChangeEvent) => void;
  onTouch: () => void;
  onMove: () => void;
  onRest: (from: PageTransform) => void;
  children: ReactNode;
}

function FingerPane({
  page,
  width,
  space,
  pane,
  first,
  viewRef,
  nowRef,
  goRef,
  locked,
  onLayout,
  onTouch,
  onPress,
  onMove,
  onRest,
  children,
}: MoverProps & {
  pane: PageSpace;
  locked: SharedValue<boolean>;
  onPress: (action: PressAction, scale: number) => void;
}) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(first.scale);
  const x = useSharedValue(first.x);
  const y = useSharedValue(first.y);
  /** Between onMove and onRest the values belong to the fingers or to a fling. */
  const moves = useRef(false);
  // Reanimated keeps the view of an animated style as it was when the style was bound, with all that was under it, and
  // long after it is gone: over the pages of the mushaf that is hundreds of megabytes (İ-38). So the view is bound
  // empty and the page is put into it right after.
  const [filled, setFilled] = useState(false);
  // Two commits are the point. A child is mounted before the effect of its parent, so the view is bound first.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useLayoutEffect(() => setFilled(true), []);
  useLayoutEffect(() => {
    nowRef.current = () =>
      moves.current ? { scale: scale.get(), x: x.get(), y: y.get() } : viewRef.current;
    goRef.current = (next) => {
      viewRef.current = next;
      scale.set(next.scale);
      x.set(next.x);
      y.set(next.y);
    };
  }, [goRef, nowRef, scale, viewRef, x, y]);
  // A fling that ends because its page is gone tells nothing: another page may stand here already.
  useEffect(
    () => () => {
      if (moves.current) setMoving(false);
      moves.current = false;
    },
    [],
  );

  const gesture = usePageGesture({
    testID: `sayfa-jest-${page}`,
    view: { scale, x, y },
    page: space,
    pane,
    locked,
    reduceMotion,
    onTouch,
    onPress,
    onMove: () => {
      moves.current = true;
      onMove();
    },
    onRest: () => {
      if (!moves.current) return;
      moves.current = false;
      const from = viewRef.current;
      // Read here and not sent along: the app may have moved the page since.
      viewRef.current = { scale: scale.get(), x: x.get(), y: y.get() };
      onRest(from);
    },
  });
  const placed = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        testID={`sayfa-kaydirici-${page}`}
        collapsable={false}
        style={[styles.pane, { width }]}
        onLayout={onLayout}
      >
        <Animated.View
          testID={`sayfa-icerik-${page}`}
          pointerEvents="none"
          style={[styles.page, { width }, placed]}
        >
          {filled ? children : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/** With a screen reader there are no gestures (K-59 item 9): the page scrolls, and its elements are pressed. */
function SpokenPane({
  page,
  width,
  space,
  first,
  viewRef,
  nowRef,
  goRef,
  onLayout,
  onTouch,
  onMove,
  onRest,
  children,
}: MoverProps) {
  const scroller = useRef<ScrollViewInstance>(null);
  const sent = useRef<number | null>(null);
  useLayoutEffect(() => {
    nowRef.current = () => viewRef.current;
    goRef.current = (next) => {
      // The fingers may have left it enlarged.
      viewRef.current = { scale: MIN_ZOOM, x: 0, y: Math.min(0, next.y / next.scale) };
      sent.current = -viewRef.current.y;
      scroller.current?.scrollTo({ y: sent.current, animated: false });
    };
  }, [goRef, nowRef, viewRef]);
  const [start] = useState({ x: 0, y: Math.max(0, -first.y) });
  return (
    <ScrollView
      ref={scroller}
      testID={`sayfa-kaydirici-${page}`}
      style={{ width }}
      contentOffset={start}
      contentContainerStyle={{ minHeight: space.height }}
      scrollEventThrottle={16}
      onLayout={onLayout}
      onTouchStart={onTouch}
      onScroll={({ nativeEvent }) => {
        const top = nativeEvent.contentOffset.y;
        const echo = sent.current !== null && Math.abs(top - sent.current) < 1;
        sent.current = null;
        if (echo) return;
        const from = viewRef.current;
        viewRef.current = { scale: MIN_ZOOM, x: 0, y: -top };
        onMove();
        onRest(from);
      }}
    >
      <View testID={`sayfa-icerik-${page}`}>{children}</View>
    </ScrollView>
  );
}

function DrawnPane({
  ref,
  page,
  width,
  drawn,
  fontFamily,
  locked,
  onShown,
  activeAyah,
  restoreRef,
  onWordPress,
  onEndPress,
  pointOf,
  onTouch,
  onPlace,
}: DrawnPaneProps) {
  const screenReader = useScreenReader();
  const window = useWindowDimensions();
  const areaHeight = useReader((state) => state.areaHeight);
  const [paneHeight, setPaneHeight] = useState(areaHeight);
  // The word card covers the lower part of the page: room below lets every row come out from behind it.
  const covered = useReader((state) => state.sheet === 'kelime' && state.study?.word != null);
  const { lines, ayahs } = drawn;

  const size = useMemo(
    () => pageSize({ width, height: areaHeight }, PixelRatio.get(), lines.length),
    [areaHeight, lines.length, width],
  );
  const room = covered ? window.height * CARD : 0;
  const space = useMemo(() => ({ width, height: size.height + room }), [room, size, width]);
  // The room that focus mode adds stays empty below the page, so that the text does not jump under the eyes.
  const height = Math.min(paneHeight, areaHeight);
  const pane = useMemo(() => ({ width, height }), [height, width]);

  // The place to restore is taken once, when the page is made.
  // eslint-disable-next-line react-hooks/refs
  const [first] = useState((): PageTransform => {
    const state = useReader.getState();
    const scale = screenReader ? MIN_ZOOM : state.zoom;
    const target = restoreRef.current;
    const wanted = target?.page === page && !target.done.has(PANE) ? target.place : null;
    const row = wanted === null ? null : rowOfPlace(lines, ayahs, wanted);
    return settle(
      {
        scale,
        x: atRight(width, scale),
        y: row === null ? 0 : -startOf(row, lines, size) * scale,
      },
      space,
      pane,
    );
  });
  const viewRef = useRef(first);
  const nowRef = useRef(() => first);
  const goRef = useRef<(view: PageTransform) => void>(() => {});
  const drawing = useRef<DrawingHandle>(null);

  // The first frame draws the page; the second begins when that is done.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => onShown(page));
    });
    return () => cancelAnimationFrame(frame);
  }, [onShown, page]);

  // A screen reader scrolls the page in its usual size; the buttons go on from there when it is off again.
  useEffect(() => {
    if (screenReader && useReader.getState().page === page) useReader.setState({ zoom: MIN_ZOOM });
  }, [page, screenReader]);

  // A place is shown once.
  useEffect(() => {
    if (restoreRef.current?.page === page) restoreRef.current.done.add(PANE);
  }, [page, restoreRef]);

  // Another size of the page or of the pane, or another mover: no border may show.
  useLayoutEffect(() => {
    goRef.current(settle(nowRef.current(), space, pane));
  }, [pane, screenReader, space]);

  // "Büyüt" and "Küçült" write what they ask for; the middle of the pane stays where it is. The pages beside the open
  // one take the same size, and show where their first line begins.
  useEffect(
    () =>
      useReader.subscribe((state) => {
        // Not the scale under two fingers: they have not written theirs yet.
        if (state.zoom === viewRef.current.scale || screenReader) return;
        if (state.page !== page) {
          const { zoom: scale } = state;
          goRef.current(settle({ scale, x: atRight(width, scale), y: 0 }, space, pane));
          return;
        }
        const middle = { x: pane.width / 2, y: pane.height / 2 };
        goRef.current(zoomAt(nowRef.current(), state.zoom, middle, space, pane));
      }),
    [page, pane, screenReader, space, width],
  );

  /** The first row of which more than half is seen. */
  const placeNow = useCallback((): ReadingPlace | null => {
    const { scale, y } = nowRef.current();
    const top = -y / scale;
    const row = lines.findIndex((_, i) => lineTop(lines, size, i + 0.5) > top);
    return row < 0 ? null : placeOfRow(lines, ayahs, row);
  }, [ayahs, lines, size]);

  useImperativeHandle(
    ref,
    () => ({
      toTop: () => {
        // The pager calls this for the pages that are left and for the one that comes in: the size stays.
        const { zoom: scale } = useReader.getState();
        goRef.current(settle({ scale, x: atRight(width, scale), y: 0 }, space, pane));
      },
      alignTo: (anchor, view) => {
        const row = rowOfPlace(lines, ayahs, { anchor, ratio: 0, view });
        if (row === null) return;
        const now = nowRef.current();
        goRef.current(settle({ ...now, y: -startOf(row, lines, size) * now.scale }, space, pane));
      },
      place: placeNow,
      reveal: (anchor, offset) => {
        const ayah = ayahs.find(({ address }) => address.anchor === anchor);
        // Not from 0: that is the heading above the first word.
        const row = ayah === undefined ? null : rowOfOffset(lines, ayah, Math.max(1, offset));
        if (row === null) return;
        const now = nowRef.current();
        const top = now.y + lineTop(lines, size, row) * now.scale;
        if (top >= 0 && top + size.rowHeight * now.scale <= pane.height * SEEN) return;
        goRef.current(settle({ ...now, y: now.y - top + pane.height * PLACED }, space, pane));
      },
    }),
    [ayahs, lines, pane, placeNow, size, space, width],
  );

  const hold = useRef<{ selection: Hold; item: string } | null>(null);
  const letGo = useCallback((how: 'end' | 'cancel') => {
    if (hold.current === null) return;
    hold.current.selection[how]();
    hold.current = null;
    setMoving(false);
  }, []);
  useEffect(() => () => letGo('cancel'), [letGo]);

  const onPress = useCallback(
    (action: PressAction, scale: number) => {
      if (action.type === 'secim_bitir') return letGo('end');
      if (action.type === 'secim_iptal') return letGo('cancel');
      const found = itemAt(action.at, scale, drawn, size, width, drawing.current);
      // Not laid out in its new size yet: the finger means nothing.
      if (found === undefined) return;
      if (action.type === 'dokun') {
        const { x, y } = action.at;
        trace(
          `dokunma sayfa ${page} x ${x.toFixed(1)} y ${y.toFixed(1)} kat ${scale.toFixed(2)} ${found === null ? 'bos' : `${found.kind} ${found.anchor}`}`,
        );
        if (found === null) toggleBars();
        else if (found.kind === 'kelime') onWordPress(found.anchor);
        else onEndPress(ayahOfItem(found));
        return;
      }
      if (found === null) return;
      const item = `${found.kind}-${found.anchor}`;
      if (hold.current?.item === item) return;
      const point = pointOf(ayahOfItem(found), wordNo(found));
      if (point === null) return;
      if (action.type === 'secim_basla') {
        // No page is drawn under a finger that selects.
        setMoving(true);
        hold.current = { selection: startHold(point), item };
      } else if (hold.current !== null) {
        hold.current.item = item;
        hold.current.selection.to(point);
      }
    },
    [drawn, letGo, onEndPress, onWordPress, page, pointOf, size, width],
  );

  const mover = {
    page,
    width,
    space,
    first,
    viewRef,
    nowRef,
    goRef,
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => setPaneHeight(nativeEvent.layout.height),
    onTouch: () => onTouch(PANE),
    onMove: () => {
      restoreRef.current = null;
      setMoving(true);
    },
    onRest: (from: PageTransform) => {
      const { scale, y } = viewRef.current;
      // Before `moving` ends: the queue then draws with what is known.
      if (useReader.getState().page === page) useReader.setState({ zoom: scale });
      setMoving(false);
      if (from.scale === scale && from.y - y > HIDE_AFTER) useFocusMode.setState({ hidden: true });
      const place = placeNow();
      if (place !== null) onPlace(PANE, place);
    },
  };
  const rows = (
    <>
      <PageDrawing
        ref={drawing}
        lines={lines}
        size={size}
        fontFamily={fontFamily}
        activeAyah={activeAyah}
      />
      <PageLayer
        page={page}
        drawn={drawn}
        size={size}
        onWordPress={screenReader ? onWordPress : undefined}
        onEndPress={screenReader ? onEndPress : undefined}
      />
    </>
  );
  return screenReader ? (
    <SpokenPane {...mover}>{rows}</SpokenPane>
  ) : (
    <FingerPane {...mover} pane={pane} locked={locked} onPress={onPress}>
      {rows}
    </FingerPane>
  );
}

/** Where an enlarged page stands when its right edge is seen: the side where a line begins. */
const atRight = (width: number, scale: number): number => width - width * scale;

/**
 * What to put at the top for a row: the page itself for its first one, with the empty part above eight rows. The others
 * get the room of the first one above them, for their highest signs.
 */
const startOf = (row: number, lines: readonly DrawnLine[], size: PageSize): number =>
  row === 0 ? 0 : lineTop(lines, size, row) - size.head;

/** The word or the mark at a point of the page; null: none. undefined: the row is not laid out. */
function itemAt(
  at: Point,
  scale: number,
  { lines }: LinedPage,
  size: PageSize,
  width: number,
  drawing: DrawingHandle | null,
): RowItem | null | undefined {
  const row = Math.floor((at.y - lineTop(lines, size, 0)) / size.rowHeight);
  if (lines[row]?.kind !== 'ayet') return null;
  const items = drawing?.boxes(row);
  if (!items) return undefined;
  const { rowHeight: height, column } = size;
  // The column stands in the middle of the page.
  const x = at.x - (width - column) / 2;
  return hitTest([{ y: lineTop(lines, size, row), height, items }], { x, y: at.y }, scale);
}

/** Number of the word in its ayah; null for an end mark, which stands for the ayah. */
function wordNo({ kind, anchor }: RowItem): number | null {
  const ref = kind === 'kelime' ? tryParse(anchor)?.anchor : undefined;
  return ref?.t === 'q' ? (ref.ilk ?? null) : null;
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  pane: { overflow: 'hidden' },
  page: { transformOrigin: 'top left' },
});
