import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { drawnWord } from '../src/index.js';

interface Row {
  id: string;
  input: { capa: string; metin: string };
  expected: string;
}

const root = dirname(createRequire(import.meta.url).resolve('@mutalaa/test-vectors/package.json'));
const rows = readFileSync(join(root, 'mushaf-a', 'cizim.jsonl'), 'utf8')
  .split('\n')
  .filter((line) => line !== '')
  .map((line) => JSON.parse(line) as Row);

describe('mushaf-a/cizim.jsonl', () => {
  test('is the closed list of K-59', () => {
    expect(rows).toHaveLength(350);
    expect(new Set(rows.map((row) => row.input.capa)).size).toBe(350);
  });
  test.each(rows)('$input.capa', ({ input, expected }) => {
    expect(drawnWord(input.capa, input.metin)).toBe(expected);
  });
});

describe('drawnWord', () => {
  test('joins a pause sign, keeps the space of the prostration sign', () => {
    expect(drawnWord('q:2:1:1', '\u0628 \u06DA')).toBe('\u0628\u06DA');
    expect(drawnWord('q:2:1:1', '\u0628 \u06E9')).toBe('\u0628 \u06E9');
  });
  test('leaves a tanween without a small meem as it is', () => {
    expect(drawnWord('q:2:1:1', '\u0628\u064B\u0627')).toBe('\u0628\u064B\u0627');
  });
  test('does not draw a listed word whose text has changed', () => {
    expect(() => drawnWord('q:11:41:6', '\u0628')).toThrow(RangeError);
  });
});
