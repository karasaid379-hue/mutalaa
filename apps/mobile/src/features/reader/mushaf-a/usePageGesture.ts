// The fingers on a page of Mushaf A (K-59 item 8; A26 "Dokunma ve jestler"): one gesture for the press, the selection
// that is held, the move and the enlarging, so that one touch never does two of them. It runs on the UI thread, where the
// pager decides too: what this gesture lets go of is the pager's, and what it takes the pager loses. It listens on a
// view that is not transformed.
import {
  HOLD_MS,
  MAX_ZOOM,
  MIN_ZOOM,
  NO_PRESS,
  press,
  settle,
  toPage,
  type PageSpace,
  type PageTransform,
  type Point,
  type PressAction,
  type PressEvent,
  type PressState,
} from '@mutalaa/reader-core';
import { GestureStateManager, usePanGesture, type TouchData } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  useSharedValue,
  withDecay,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { axisOf } from '../pager/turn';

/** A release slower than this leaves the page where it is, in dp per second. */
const FLING_FROM = 50;
/** Fingers that let go this near to the usual size mean the usual size. */
const NEARLY_USUAL = 1.05;

export interface ViewValues {
  readonly scale: SharedValue<number>;
  readonly x: SharedValue<number>;
  readonly y: SharedValue<number>;
}

/** The middle of the fingers, and how far they are from it. */
interface Hand {
  readonly at: Point;
  readonly spread: number;
}

function handOf(touches: readonly TouchData[]): Hand {
  'worklet';
  const count = Math.max(1, touches.length);
  let x = 0;
  let y = 0;
  for (const touch of touches) {
    x += touch.x / count;
    y += touch.y / count;
  }
  let spread = 0;
  for (const touch of touches) spread += Math.hypot(touch.x - x, touch.y - y) / count;
  return { at: { x, y }, spread };
}

export interface PageGestureProps {
  testID: string;
  view: ViewValues;
  /** The page that is not enlarged, with the room below it. */
  page: PageSpace;
  pane: PageSpace;
  /** Told to the pager: it must not turn the page. */
  locked: SharedValue<boolean>;
  reduceMotion: boolean;
  onTouch: () => void;
  /** What a press or a held finger did, at a point of the page, and how much the page is enlarged. */
  onPress: (action: PressAction, scale: number) => void;
  /** Fingers began to move or enlarge the page. */
  onMove: () => void;
  /** The page came to rest after that. */
  onRest: () => void;
}

export function usePageGesture({
  testID,
  view: { scale, x, y },
  page,
  pane,
  locked,
  reduceMotion,
  onTouch,
  onPress,
  onMove,
  onRest,
}: PageGestureProps) {
  const state = useSharedValue<PressState>(NO_PRESS);
  const timer = useSharedValue<ReturnType<typeof setTimeout> | null>(null);
  const hand = useSharedValue<Hand>({ at: { x: 0, y: 0 }, spread: 0 });
  /** The fingers move the page. */
  const moving = useSharedValue(false);
  /** Two fingers were on the page: its rest is no fling. */
  const pinched = useSharedValue(false);
  /** The touch stopped a page that was still moving: it is no press and starts no selection. */
  const caught = useSharedValue(false);
  /** Directions in which the page still moves by itself. */
  const flings = useSharedValue(0);

  const viewNow = (): PageTransform => {
    'worklet';
    return { scale: scale.get(), x: x.get(), y: y.get() };
  };

  const show = (next: PageTransform) => {
    'worklet';
    scale.set(next.scale);
    x.set(next.x);
    y.set(next.y);
  };

  const stopTimer = () => {
    'worklet';
    if (timer.get() !== null) clearTimeout(timer.get());
    timer.set(null);
  };

  const tell = (event: PressEvent) => {
    'worklet';
    const step = press(state.get(), event);
    state.set(step.state);
    const { action } = step;
    if (action === null) return;
    const now = viewNow();
    scheduleOnRN(
      onPress,
      'at' in action ? { ...action, at: toPage(action.at, now) } : action,
      now.scale,
    );
  };

  const take = (touches: readonly TouchData[]) => {
    'worklet';
    hand.set(handOf(touches));
    if (moving.get()) return;
    moving.set(true);
    scheduleOnRN(onMove);
  };

  /** Follows the fingers from their last places, so that a page held at its border comes back at once. */
  const follow = (touches: readonly TouchData[]) => {
    'worklet';
    const was = hand.get();
    const is = handOf(touches);
    const now = viewNow();
    const under = toPage(was.at, now);
    const grown =
      was.spread > 0 && is.spread > 0 ? now.scale * (is.spread / was.spread) : now.scale;
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, grown));
    hand.set(is);
    show(
      settle({ scale: next, x: is.at.x - under.x * next, y: is.at.y - under.y * next }, page, pane),
    );
  };

  const landed = () => {
    'worklet';
    flings.set(flings.get() - 1);
    if (flings.get() === 0) scheduleOnRN(onRest);
  };

  const letGo = (velocity: Point) => {
    'worklet';
    if (!moving.get()) return;
    moving.set(false);
    const now = viewNow();
    if (now.scale < NEARLY_USUAL) show(settle({ ...now, scale: MIN_ZOOM }, page, pane));
    const free = !pinched.get() && !reduceMotion;
    const lowX = pane.width - page.width * scale.get();
    const lowY = pane.height - page.height * scale.get();
    const along = free && lowX < 0 && Math.abs(velocity.x) > FLING_FROM;
    const down = free && lowY < 0 && Math.abs(velocity.y) > FLING_FROM;
    // Counted before they start: the first may end at once.
    flings.set((along ? 1 : 0) + (down ? 1 : 0));
    if (along) x.set(withDecay({ velocity: velocity.x, clamp: [lowX, 0] }, landed));
    if (down) y.set(withDecay({ velocity: velocity.y, clamp: [lowY, 0] }, landed));
    if (!along && !down) scheduleOnRN(onRest);
  };

  return usePanGesture({
    testID,
    manualActivation: true,
    onTouchesDown: (event) => {
      'worklet';
      const [first] = event.allTouches;
      if (first === undefined) return;
      const tag = event.handlerTag;
      stopTimer();
      if (event.numberOfTouches > 1) {
        tell({ type: 'ikinci_parmak' });
        pinched.set(true);
        locked.set(true);
        take(event.allTouches);
        GestureStateManager.activate(tag);
        return;
      }
      scheduleOnRN(onTouch);
      caught.set(flings.get() > 0);
      pinched.set(false);
      cancelAnimation(x);
      cancelAnimation(y);
      // Enlarged, a drag moves the page and never turns it.
      locked.set(scale.get() > MIN_ZOOM);
      hand.set(handOf(event.allTouches));
      if (caught.get()) return;
      tell({ type: 'bas', at: { x: first.x, y: first.y } });
      const held = () => {
        'worklet';
        timer.set(null);
        locked.set(true);
        tell({ type: 'sure' });
        GestureStateManager.activate(tag);
      };
      timer.set(setTimeout(held, HOLD_MS));
    },
    onTouchesMove: (event) => {
      'worklet';
      const [first] = event.allTouches;
      if (first === undefined) return;
      if (moving.get()) {
        follow(event.allTouches);
        return;
      }
      tell({ type: 'kay', at: { x: first.x, y: first.y } });
      const { phase } = state.get();
      // A press that has not moved yet, or a selection.
      if (phase === 'basili' || phase === 'secim') return;
      stopTimer();
      const from = hand.get().at;
      const axis = axisOf(first.x - from.x, first.y - from.y);
      if (axis === null) return;
      const taller = page.height * scale.get() > pane.height + 0.5;
      if (scale.get() > MIN_ZOOM || (axis === 'dikey' && taller)) {
        locked.set(true);
        take(event.allTouches);
        GestureStateManager.activate(event.handlerTag);
      } else {
        GestureStateManager.fail(event.handlerTag);
      }
    },
    onTouchesUp: (event) => {
      'worklet';
      if (event.numberOfTouches > 0) {
        // The lifted finger is still in the list.
        const lifted = event.changedTouches.map((touch) => touch.id);
        hand.set(handOf(event.allTouches.filter((touch) => !lifted.includes(touch.id))));
        return;
      }
      stopTimer();
      tell({ type: 'kalk' });
    },
    onDeactivate: (event) => {
      'worklet';
      letGo({ x: event.velocityX, y: event.velocityY });
    },
    onFinalize: () => {
      'worklet';
      // Also where the pager or the system took the touch.
      stopTimer();
      tell({ type: 'iptal' });
      letGo({ x: 0, y: 0 });
      locked.set(false);
    },
  });
}
