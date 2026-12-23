// Tests for the generated manifest validator (A23.4) and for loading manifest-verify.ts in Node, as fetch-core.mjs does.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { generateValidator, OUTPUT } from '../../scripts/gen-manifest-validator.mjs';
import { verifyManifest } from '../../src/packs/manifest-verify.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url));

test('manifest-schema.generated.js is current (pnpm run gen:manifest-validator)', () => {
  assert.equal(readFileSync(OUTPUT, 'utf8'), generateValidator());
});

test('the validator needs no code generation at run time', () => {
  const code = readFileSync(OUTPUT, 'utf8');
  assert.doesNotMatch(code, /new Function|\beval\(/);
  const required = [...code.matchAll(/require\("([^"]+)"\)/g)].map(([, name]) => name);
  assert.deepEqual([...new Set(required)].sort(), [
    'ajv/dist/runtime/equal',
    'ajv/dist/runtime/ucs2length',
  ]);
});

test('Node runs manifest-verify.ts by removing its types', () => {
  const keys = JSON.parse(read('../../src/packs/keys.json')).dev;
  const raw = read('../fixtures/manifest/dev-2026.12.1.json');
  const result = verifyManifest(raw, { flavor: 'dev', keys, accepted: null });
  assert.equal(result.ok, true);
  raw[raw.indexOf('2026.12.1')] = 0x33;
  assert.equal(
    verifyManifest(raw, { flavor: 'dev', keys, accepted: null }).reason,
    'imza_gecersiz',
  );
});
