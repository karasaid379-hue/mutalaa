// Hybrid logical clock (Kullanici verisi ve senkron 3; K-16, K-56 item 6).
//
// Text form: {physical ms: 12}-{counter: 4}-{node: 16}, lower-case hexadecimal, fixed width, so that comparing two
// strings compares the clocks. The functions are pure: the last value lives in sync_state.hlc_last and is read and
// written by the caller in the transaction that writes the row.

export interface Hlc {
  /** Unix time in milliseconds; may run ahead of the wall clock. */
  readonly ms: number;
  readonly counter: number;
  /** First 16 hexadecimal digits of the device id, without hyphens. */
  readonly node: string;
}

const PATTERN = /^([0-9a-f]{12})-([0-9a-f]{4})-([0-9a-f]{16})$/;
const NODE = /^[0-9a-f]{16}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_MS = 0xffff_ffff_ffff;
const MAX_COUNTER = 0xffff;

export class HlcError extends Error {
  override readonly name = 'HlcError';
}

export function parseHlc(text: string): Hlc {
  const match = PATTERN.exec(text);
  if (match === null) throw new HlcError(`HLC bicimi gecersiz: ${JSON.stringify(text)}`);
  const [, ms, counter, node] = match as unknown as [string, string, string, string];
  return { ms: Number.parseInt(ms, 16), counter: Number.parseInt(counter, 16), node };
}

export function formatHlc({ ms, counter, node }: Hlc): string {
  if (!Number.isInteger(ms) || ms < 0 || ms > MAX_MS) {
    throw new HlcError(`HLC fiziksel kismi aralik disinda: ${ms}`);
  }
  if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) {
    throw new HlcError(`HLC sayaci aralik disinda: ${counter}`);
  }
  if (!NODE.test(node)) throw new HlcError(`HLC dugumu gecersiz: ${JSON.stringify(node)}`);
  return `${ms.toString(16).padStart(12, '0')}-${counter.toString(16).padStart(4, '0')}-${node}`;
}

/** Node part of a device id (UUID in canonical lower-case form). */
export function nodeOfDevice(deviceId: string): string {
  if (!UUID.test(deviceId)) throw new HlcError('Cihaz kimligi kucuk harfli bir UUID olmali.');
  return deviceId.replaceAll('-', '').slice(0, 16);
}

/** The logical time moves on when the counter is full. */
function carry(ms: number, counter: number, node: string): string {
  return counter > MAX_COUNTER
    ? formatHlc({ ms: ms + 1, counter: 0, node })
    : formatHlc({ ms, counter, node });
}

/** Clock value of a local change. `last` is the stored value, null when there is none. */
export function tick(last: string | null, now: number, node: string): string {
  if (last === null) return formatHlc({ ms: now, counter: 0, node });
  const { ms, counter } = parseHlc(last);
  return now > ms ? formatHlc({ ms: now, counter: 0, node }) : carry(ms, counter + 1, node);
}

/** Clock value after a remote value was seen; larger than both the stored and the remote one. */
export function recv(last: string | null, remote: string, now: number, node: string): string {
  const theirs = parseHlc(remote);
  const mine = last === null ? { ms: -1, counter: 0 } : parseHlc(last);
  const ms = Math.max(mine.ms, theirs.ms, now);
  if (ms === mine.ms && ms === theirs.ms) {
    return carry(ms, Math.max(mine.counter, theirs.counter) + 1, node);
  }
  if (ms === mine.ms) return carry(ms, mine.counter + 1, node);
  if (ms === theirs.ms) return carry(ms, theirs.counter + 1, node);
  return formatHlc({ ms, counter: 0, node });
}
