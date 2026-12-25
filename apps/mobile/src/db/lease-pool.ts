import { Mutex } from '@/lib/mutex';
import type { PackRef } from './paths';

interface Entry<T> {
  readonly ref: PackRef;
  readonly handle: T;
  leases: number;
  lastUsed: number;
}

/**
 * Keeps at most `max` packs open. A pack is leased while a task uses it; only a pack without a lease is closed, the
 * least recently used one first. When every open pack is leased, the next task waits for a lease to end.
 *
 * A task must not call `use` of the same pool again: it would wait for its own lease.
 */
export class LeasePool<T> {
  readonly #max: number;
  readonly #open: (ref: PackRef) => Promise<T>;
  readonly #close: (handle: T) => Promise<void>;
  readonly #entries = new Map<string, Entry<T>>();
  readonly #lock = new Mutex();
  #uses = 0;
  #waiting: (() => void)[] = [];

  constructor(options: {
    max: number;
    open: (ref: PackRef) => Promise<T>;
    close: (handle: T) => Promise<void>;
  }) {
    this.#max = options.max;
    this.#open = options.open;
    this.#close = options.close;
  }

  /** Ids of the open packs, least recently used first. */
  get openPacks(): string[] {
    return [...this.#entries.values()]
      .sort((a, b) => a.lastUsed - b.lastUsed)
      .map((entry) => entry.ref.packId);
  }

  async use<R>(refs: readonly PackRef[], task: (handles: T[]) => Promise<R>): Promise<R> {
    if (refs.length > this.#max) {
      throw new Error(`Tek sorguda en cok ${this.#max} paket kullanilir: ${refs.length}.`);
    }
    // Two versions of one pack would wait for each other's lease.
    if (new Set(refs.map((ref) => ref.packId)).size !== refs.length) {
      throw new Error('Bir paket ayni sorguda iki kez istenemez.');
    }
    const held = await this.#lock.run(async () => {
      const leased: Entry<T>[] = [];
      try {
        for (const ref of refs) {
          const entry = await this.#acquire(ref);
          entry.leases += 1;
          leased.push(entry);
        }
        return leased;
      } catch (error) {
        this.#release(leased);
        throw error;
      }
    });
    try {
      return await task(held.map((entry) => entry.handle));
    } finally {
      this.#release(held);
    }
  }

  /** Waits for the leases and closes every pack. */
  closeAll(): Promise<void> {
    return this.#lock.run(async () => {
      for (const entry of [...this.#entries.values()]) await this.#evict(entry);
    });
  }

  async #acquire(ref: PackRef): Promise<Entry<T>> {
    const known = this.#entries.get(ref.packId);
    if (known?.ref.version === ref.version) {
      known.lastUsed = this.#uses += 1;
      return known;
    }
    if (known) await this.#evict(known);
    while (this.#entries.size >= this.#max) {
      const idle = [...this.#entries.values()]
        .filter((entry) => entry.leases === 0)
        .sort((a, b) => a.lastUsed - b.lastUsed)[0];
      if (idle) await this.#evict(idle);
      else await this.#nextRelease();
    }
    const entry = {
      ref,
      handle: await this.#open(ref),
      leases: 0,
      lastUsed: (this.#uses += 1),
    };
    this.#entries.set(ref.packId, entry);
    return entry;
  }

  async #evict(entry: Entry<T>): Promise<void> {
    while (entry.leases > 0) await this.#nextRelease();
    await this.#close(entry.handle);
    this.#entries.delete(entry.ref.packId);
  }

  #nextRelease(): Promise<void> {
    return new Promise((resolve) => this.#waiting.push(resolve));
  }

  #release(entries: readonly Entry<T>[]): void {
    for (const entry of entries) entry.leases -= 1;
    const waiting = this.#waiting;
    this.#waiting = [];
    for (const wake of waiting) wake();
  }
}
