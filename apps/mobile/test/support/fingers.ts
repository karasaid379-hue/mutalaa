// Fingers on a page of Mushaf A, for both gestures that see them: that of the page and that of the pager. What the
// platform does is made up after react-native-gesture-handler 3 on Android: a touch goes to the inner gesture first and
// to the callbacks before the state; a gesture that takes the touch cancels the other one.
import { act } from 'expo-router/testing-library';
import { State } from 'react-native-gesture-handler';
import { getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

const DOWN = 1;
const MOVE = 2;
const UP = 3;
const CANCEL = 4;

interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

type SetState = (tag: number, state: number) => void;
const platform = globalThis as { _setGestureStateSync?: SetState };

interface Handler {
  readonly testID: string;
  state: number;
}

const over = (state: number) =>
  state === State.FAILED || state === State.CANCELLED || state === State.END;

export class Fingers {
  /** Handlers that took the touch, in order. */
  readonly taken: string[] = [];
  private readonly handlers: Handler[];
  private fingers: Finger[] = [];
  private start: Finger | null = null;
  private velocity = { x: 0, y: 0 };
  /** From the first place of the first finger; what it was last when the finger is lifted. */
  private moved = { x: 0, y: 0 };

  constructor(page: number) {
    this.handlers = [`sayfa-jest-${page}`, 'sayfalar-surukleme'].map((testID) => ({
      testID,
      state: State.UNDETERMINED,
    }));
  }

  down(id: number, x: number, y: number) {
    return this.run(() => {
      const finger = { id, x, y };
      this.fingers.push(finger);
      if (this.start === null) {
        this.start = finger;
        this.moved = { x: 0, y: 0 };
        this.velocity = { x: 0, y: 0 };
      }
      this.touch(DOWN, [finger]);
      for (const handler of this.handlers) {
        if (handler.state === State.UNDETERMINED) this.to(handler, State.BEGAN);
      }
    });
  }

  /** Every finger that moved, at once. */
  move(...moved: readonly (readonly [id: number, x: number, y: number])[]) {
    return this.run(() => {
      const changed = moved.map(([id, x, y]) => ({ id, x, y }));
      this.fingers = this.fingers.map(
        (finger) => changed.find(({ id }) => id === finger.id) ?? finger,
      );
      const [first] = this.fingers;
      if (first && this.start) {
        this.moved = { x: first.x - this.start.x, y: first.y - this.start.y };
      }
      this.touch(MOVE, changed);
      for (const handler of this.handlers) {
        if (handler.state !== State.ACTIVE) continue;
        this.send(handler, { state: handler.state, handlerData: this.data() });
      }
    });
  }

  up(id: number, velocity = { x: 0, y: 0 }) {
    return this.run(() => {
      this.velocity = velocity;
      const lifted = this.fingers.filter((finger) => finger.id === id);
      // The event still lists the finger that was lifted.
      this.touch(UP, lifted, this.fingers.length - 1);
      this.fingers = this.fingers.filter((finger) => finger.id !== id);
      if (this.fingers.length > 0) return;
      for (const handler of this.handlers) {
        if (!over(handler.state)) {
          this.to(handler, handler.state === State.ACTIVE ? State.END : State.FAILED);
        }
        handler.state = State.UNDETERMINED;
      }
      this.start = null;
    });
  }

  /** The system takes the touch, as for a call. */
  takeAway() {
    return this.run(() => {
      for (const handler of this.handlers) {
        if (!over(handler.state)) this.cancel(handler);
        handler.state = State.UNDETERMINED;
      }
      this.fingers = [];
      this.start = null;
    });
  }

  /** The state that a gesture asks for, also from its timer. */
  private readonly set: SetState = (tag, state) => {
    const asking = this.handlers.find((handler) => this.gesture(handler).handlerTag === tag);
    if (asking === undefined || over(asking.state) || asking.state === state) return;
    if (state === State.ACTIVE) {
      this.taken.push(asking.testID);
      for (const other of this.handlers) {
        if (other !== asking && !over(other.state)) this.cancel(other);
      }
    }
    this.to(asking, state);
  };

  private async run(what: () => void) {
    await act(() => {
      platform._setGestureStateSync = this.set;
      what();
    });
  }

  private gesture({ testID }: Handler) {
    return getByGestureTestId(testID) as unknown as {
      readonly handlerTag: number;
      readonly detectorCallbacks: { readonly jsEventHandler: (event: object) => void };
    };
  }

  private send(handler: Handler, event: object) {
    const { handlerTag, detectorCallbacks } = this.gesture(handler);
    detectorCallbacks.jsEventHandler({ handlerTag, ...event });
  }

  private to(handler: Handler, state: number) {
    const oldState = handler.state;
    handler.state = state;
    this.send(handler, { oldState, state, handlerData: this.data() });
  }

  private cancel(handler: Handler) {
    this.touchOf(handler, CANCEL, this.fingers, this.fingers.length);
    this.to(handler, State.CANCELLED);
  }

  private touch(eventType: number, changed: readonly Finger[], count = this.fingers.length) {
    for (const handler of this.handlers) {
      if (!over(handler.state)) this.touchOf(handler, eventType, changed, count);
    }
  }

  private touchOf(
    handler: Handler,
    eventType: number,
    changed: readonly Finger[],
    numberOfTouches: number,
  ) {
    const all = ({ id, x, y }: Finger) => ({ id, x, y, absoluteX: x, absoluteY: y });
    this.send(handler, {
      state: handler.state,
      eventType,
      numberOfTouches,
      allTouches: this.fingers.map(all),
      changedTouches: changed.map(all),
    });
  }

  private data() {
    return {
      numberOfPointers: this.fingers.length,
      translationX: this.moved.x,
      translationY: this.moved.y,
      velocityX: this.velocity.x,
      velocityY: this.velocity.y,
    };
  }
}
