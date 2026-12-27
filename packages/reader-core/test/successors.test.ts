// The `successors` contract (K-47 item 4) as both readers of it see it: this file and SuccessorVectorTests (C#) run the
// same lines. Where the client is deliberately more lenient than the publish gate (an unknown field is ignored), there is
// no line.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { parseSuccessors, type Successor } from '../src/resolve.js';

interface SuccessorRow {
  id: string;
  input: string;
  expected:
    | { items: { anchor: string; from?: number; to?: number; delta?: number }[] }
    | { error: 'gecersiz' };
}

const root = dirname(createRequire(import.meta.url).resolve('@mutalaa/test-vectors/package.json'));
const rows = readFileSync(join(root, 'successors', 'successors.jsonl'), 'utf8')
  .split('\n')
  .filter((line) => line !== '')
  .map((line) => JSON.parse(line) as SuccessorRow);

const flat = ({ anchor, move }: Successor) => ({ anchor, ...move });

describe('successors/successors.jsonl', () => {
  test.each(rows)('$id', ({ input, expected }) => {
    const list = parseSuccessors(input);
    if ('error' in expected) expect(list).toBeNull();
    else expect(list?.map(flat)).toEqual(expected.items);
  });
});
