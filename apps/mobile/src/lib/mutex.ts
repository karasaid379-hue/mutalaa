/** Runs tasks one after another, in the order of the calls. A task must not wait for a later task of the same lock. */
export class Mutex {
  #tail: Promise<unknown> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.#tail.then(task);
    // A failed task must not stop the ones behind it.
    this.#tail = result.catch(() => undefined);
    return result;
  }
}
