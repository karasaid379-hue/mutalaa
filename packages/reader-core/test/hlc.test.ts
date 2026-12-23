import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { formatHlc, HlcError, nodeOfDevice, parseHlc, recv, tick } from '../src/index.js';

interface HlcRow {
  id: string;
  input: { op: 'tick' | 'recv'; last: string | null; now: number; node: string; remote?: string };
  expected: { value: string } | { error: 'gecersiz' };
}

const root = dirname(createRequire(import.meta.url).resolve('@mutalaa/test-vectors/package.json'));
const rows = readFileSync(join(root, 'hlc', 'hlc.jsonl'), 'utf8')
  .split('\n')
  .filter((line) => line !== '')
  .map((line) => JSON.parse(line) as HlcRow);

const NODE = '8f14e45fceea167a';
const NOW = 0x01a14f8cf400;

describe('hlc/hlc.jsonl', () => {
  test.each(rows)('$id', ({ input, expected }) => {
    const run = () =>
      input.op === 'tick'
        ? tick(input.last, input.now, input.node)
        : recv(input.last, input.remote ?? '', input.now, input.node);
    if ('error' in expected) expect(run).toThrow(HlcError);
    else expect(run()).toBe(expected.value);
  });
});

describe('hlc rules', () => {
  test('values grow, and text order is clock order, while the wall clock jumps', () => {
    const jumps = [0, 0, 5, -60_000, 3, -1, 70_000, 0];
    let now = NOW;
    let last: string | null = null;
    for (let i = 0; i < 2_000; i += 1) {
      now += jumps[i % jumps.length] ?? 0;
      const next: string = tick(last, now, NODE);
      if (last !== null) expect(next > last).toBe(true);
      last = next;
    }
  });

  test('a received value is larger than both sides', () => {
    const last = formatHlc({ ms: NOW, counter: 9, node: NODE });
    const remote = formatHlc({ ms: NOW, counter: 0xffff, node: 'ffffffffffffffff' });
    const next = recv(last, remote, NOW - 1, NODE);
    expect(next > last && next > remote).toBe(true);
  });

  test('parse and format round trip', () => {
    const text = '01a14f8cf400-00ff-8f14e45fceea167a';
    expect(parseHlc(text)).toEqual({ ms: NOW, counter: 255, node: NODE });
    expect(formatHlc(parseHlc(text))).toBe(text);
  });

  test('the node is the first 16 digits of the device id', () => {
    expect(nodeOfDevice('8f14e45f-ceea-467a-9c3d-000000000001')).toBe('8f14e45fceea467a');
    expect(() => nodeOfDevice('8F14E45F-CEEA-467A-9C3D-000000000001')).toThrow(HlcError);
    expect(() => nodeOfDevice('')).toThrow(HlcError);
  });

  test.each([Number.NaN, -1, 1.5, 2 ** 48])('rejects the time %s', (ms) => {
    expect(() => tick(null, ms, NODE)).toThrow(HlcError);
  });
});
