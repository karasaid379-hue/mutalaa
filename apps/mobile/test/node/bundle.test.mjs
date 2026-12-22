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

/** A text of the developer screen, read from its dictionary. */
function devText(key) {
  const source = read('src', 'features', 'dev-tools', 'texts.ts').toString('utf8');
  const value = new RegExp(`\\b${key}: '([^']+)'`).exec(source)?.[1];
  assert.ok(value, `${key} not found in texts.ts`);
  return value;
}

// Hermes keeps ASCII strings as they are in the bytecode and every other string as UTF-16, so a byte search
// finds both when the needle is written the same way. One text of each kind is searched for.
function needles() {
  assert.ok(marker, 'marker not found in marker.ts');
  const ascii = devText('animasyonOynat');
  const turkish = devText('moduller');
  assert.match(ascii, /^[\x20-\x7e]+$/);
  assert.match(turkish, /[^\x20-\x7e]/);
  return [
    ['marker', marker],
    ['component name', 'DevToolsScreen'],
    [ascii, ascii],
    [turkish, Buffer.from(turkish, 'utf16le')],
  ];
}

test('the dev bundle holds the developer tools', () => {
  const bytes = bundle('dev');
  for (const [name, needle] of needles())
    assert.ok(bytes.includes(needle), `missing in dev: ${name}`);
});

test('the public bundle does not hold the developer tools', () => {
  const bytes = bundle('public');
  for (const [name, needle] of needles()) {
    assert.ok(!bytes.includes(needle), `found in public: ${name}`);
  }
  // The search itself works on this bundle: a text of the shared screens is found.
  assert.ok(bytes.includes('ekran-ayarlar'), 'the public bundle does not look like the app bundle');
});
