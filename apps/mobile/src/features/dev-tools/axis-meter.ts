// How far each axis of the nested scrollers has moved since the last touch (A24.0; the motion table of A24.4). A
// movement has to belong to one axis: a page that turns while its content scrolls is what the trial looks for.
export type Axis = 'yatay' | 'dikey';

export interface AxisReading {
  /** Distance in dp and number of scroll events. */
  yatay: { distance: number; events: number };
  dikey: { distance: number; events: number };
  page: number;
  turns: number;
}

/** Less than this is rounding, not a movement. */
const MOVED = 1;

export class AxisMeter {
  readonly #offsets = new Map<string, number>();
  #reading: AxisReading;

  constructor(page: number) {
    this.#reading = AxisMeter.#start(page, 0);
  }

  static #start(page: number, turns: number): AxisReading {
    const still = { distance: 0, events: 0 };
    return { yatay: still, dikey: still, page, turns };
  }

  get reading(): AxisReading {
    return this.#reading;
  }

  /** A finger went down: the movement that is measured starts here. Page and number of turns stay. */
  touch(): void {
    this.#reading = AxisMeter.#start(this.#reading.page, this.#reading.turns);
  }

  /** A scroller was mounted at `offset`; it may have had another one before. */
  place(source: string, offset: number): void {
    this.#offsets.set(source, offset);
  }

  scroll(axis: Axis, source: string, offset: number): void {
    const last = this.#offsets.get(source) ?? offset;
    this.#offsets.set(source, offset);
    const { distance, events } = this.#reading[axis];
    this.#reading = {
      ...this.#reading,
      [axis]: { distance: distance + Math.abs(offset - last), events: events + 1 },
    };
  }

  /** The pager came to rest on `page`. */
  settle(page: number): void {
    if (page === this.#reading.page) return;
    this.#reading = { ...this.#reading, page, turns: this.#reading.turns + 1 };
  }
}

export function verdict({ yatay, dikey }: AxisReading): Axis | 'ikisi' | 'yok' {
  const [across, down] = [yatay.distance > MOVED, dikey.distance > MOVED];
  if (across && down) return 'ikisi';
  return across ? 'yatay' : down ? 'dikey' : 'yok';
}
