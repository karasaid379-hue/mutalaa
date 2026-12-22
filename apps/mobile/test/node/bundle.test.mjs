// ME-3 (A21.3, A21.6): the developer tools are in the dev bundle and not in the public one. The bundles are the
// ones `verify` has just exported (dist/dev, dist/public); running this file alone needs `export:dev` and
// `export:public` first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...parts) => readFileSync(resolve(projectDir, ...parts));

/** The marker string of src/features/dev-tools/marker.ts, read from the source so that the two cannot drift. */
const marker = /DEV_TOOLS_MARKER = '([^']+)'/.exec(
  read('src', 'features', 'dev-tools', 'marker.ts').toString('utf8'),
)?.[1];

/** The bytes of the bundle that the last export wrote; metadata.json names it, older files may lie next to it. */
function bundle(flavor) {
  const metadata = resolve(projectDir, 'dist', flavor, 'metadata.json');
  assert.ok(existsSync(metadata), `dist/${flavor} is missing: run export:${flavor} or verify`);
  const { fileMetadata } = JSON.parse(readFileSync(metadata, 'utf8'));
  return read('dist', flavor, fileMetadata.android.bundle);
}

// Hermes keeps ASCII strings as they are in the bytecode, so a byte search finds them.
const needles = () => [marker, 'DevToolsScreen'];

test('the dev bundle holds the developer tools', () => {
  assert.ok(marker, 'marker not found in marker.ts');
  const bytes = bundle('dev');
  for (const needle of needles()) assert.ok(bytes.includes(needle), `missing in dev: ${needle}`);
});

test('the public bundle does not hold the developer tools', () => {
  assert.ok(marker, 'marker not found in marker.ts');
  const bytes = bundle('public');
  for (const needle of needles()) assert.ok(!bytes.includes(needle), `found in public: ${needle}`);
  // The search itself works on this bundle: a text of the shared screens is found.
  assert.ok(bytes.includes('ekran-ayarlar'), 'the public bundle does not look like the app bundle');
});
