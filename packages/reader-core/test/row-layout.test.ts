import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { COLUMN_MILLI, rowLayout } from '../src/index.js';

interface Row {
  id: string;
  input: { genislik: number; oge: number; obek: number; ortali: boolean };
  expected: { olcek_milyonda: number; ara_binde: number; ek_binde: number };
}

const root = dirname(createRequire(import.meta.url).resolve('@mutalaa/test-vectors/package.json'));
const rows = readFileSync(join(root, 'mushaf-a', 'yerlesim.jsonl'), 'utf8')
  .split('\n')
  .filter((line) => line !== '')
  .map((line) => JSON.parse(line) as Row);

describe('mushaf-a/yerlesim.jsonl', () => {
  test.each(rows)('$id', ({ input, expected }) => {
    const size = { widthMilli: input.genislik, items: input.oge, groups: input.obek };
    const layout = rowLayout({ ...size, centered: input.ortali });
    expect(Math.round(layout.scale * 1e6)).toBe(expected.olcek_milyonda);
    expect(Math.round(layout.spaceMilli * 1000)).toBe(expected.ara_binde);
    expect(Math.round(layout.extraMilli * 1000)).toBe(expected.ek_binde);
  });
  test('a row never leaves the column, and a filled row ends at its edge', () => {
    for (const { input } of rows) {
      const size = { widthMilli: input.genislik, items: input.oge, groups: input.obek };
      const { scale, spaceMilli, extraMilli } = rowLayout({ ...size, centered: input.ortali });
      const gaps = input.oge - 1;
      const drawn =
        scale *
        (input.genislik + gaps * (spaceMilli - 200) + Math.max(0, input.obek - 1) * extraMilli);
      expect(drawn).toBeLessThanOrEqual(COLUMN_MILLI + 0.001);
      if (!input.ortali && input.obek > 1) expect(drawn).toBeCloseTo(COLUMN_MILLI, 3);
    }
  });
});
