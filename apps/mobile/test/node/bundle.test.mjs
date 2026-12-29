// ME-3 (A21.3, A21.6) and A22.5: the developer tools and the design showcase are in the dev and internal bundles
// and not in the public one. The bundles are the ones `verify` has just exported (dist/dev, dist/internal,
// dist/public); running this file alone needs those exports first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...parts) => readFileSync(resolve(projectDir, ...parts));

/** The marker string of a feature, read from its marker.ts so that the two cannot drift. */
function marker(feature, constant) {
  const source = read('src', 'features', feature, 'marker.ts').toString('utf8');
  const value = new RegExp(`${constant} = '([^']+)'`).exec(source)?.[1];
  assert.ok(value, `${constant} not found in ${feature}/marker.ts`);
  return value;
}

/** The bytes of the bundle that the last export wrote; metadata.json names it, older files may lie next to it. */
function bundle(flavor) {
  const metadata = resolve(projectDir, 'dist', flavor, 'metadata.json');
  assert.ok(existsSync(metadata), `dist/${flavor} is missing: run export:${flavor} or verify`);
  const { fileMetadata } = JSON.parse(readFileSync(metadata, 'utf8'));
  return read('dist', flavor, fileMetadata.android.bundle);
}

/** A text of a feature, read from its dictionary. */
function featureText(feature, key) {
  const source = read('src', 'features', feature, 'texts.ts').toString('utf8');
  const value = new RegExp(`\\b${key}: '([^']+)'`).exec(source)?.[1];
  assert.ok(value, `${key} not found in ${feature}/texts.ts`);
  return value;
}

// Hermes keeps ASCII strings as they are in the bytecode and every other string as UTF-16, so a byte search
// finds both when the needle is written the same way.
function needle(text) {
  return /^[\x20-\x7e]+$/.test(text) ? Buffer.from(text, 'latin1') : Buffer.from(text, 'utf16le');
}

/** What only the two folders hold: markers, component names, texts, and a colour space name of culori. */
function needles() {
  const texts = [
    marker('dev-tools', 'DEV_TOOLS_MARKER'),
    'DevToolsScreen',
    'DataLayerScreen',
    'DrawTestScreen',
    'MealSelectionScreen',
    'LinkTimingScreen',
    featureText('dev-tools', 'matrisAc'),
    featureText('dev-tools', 'mealAc'),
    featureText('dev-tools', 'olcumAc'),
    featureText('dev-tools', 'sinamaCalistir'),
    featureText('dev-tools', 'animasyonOynat'),
    featureText('dev-tools', 'moduller'),
    marker('vitrin', 'SHOWCASE_MARKER'),
    'VitrinScreen',
    featureText('vitrin', 'turkce'),
    featureText('vitrin', 'pencereBaslik'),
    // Only the showcase uses culori in the app.
    'prophoto-rgb',
  ];
  // Both ways of writing a string are searched for.
  assert.ok(texts.some((text) => /[^\x20-\x7e]/.test(text)));
  return texts.map((text) => [text, needle(text)]);
}

for (const flavor of ['dev', 'internal']) {
  test(`the ${flavor} bundle holds the developer tools and the showcase`, () => {
    const bytes = bundle(flavor);
    for (const [name, value] of needles())
      assert.ok(bytes.includes(value), `missing in ${flavor}: ${name}`);
  });
}

test('the public bundle holds neither of them', () => {
  const bytes = bundle('public');
  for (const [name, value] of needles()) {
    assert.ok(!bytes.includes(value), `found in public: ${name}`);
  }
  // The search itself works on this bundle: a text of the shared screens is found.
  assert.ok(bytes.includes('ekran-ayarlar'), 'the public bundle does not look like the app bundle');
});
