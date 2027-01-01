// ME-3 (A21.3, A21.6) and A22.5: the developer tools and the design showcase are in the dev and internal bundles
// and not in the public one. The bundles are the ones `verify` has just exported (dist/dev, dist/internal,
// dist/public); running this file alone needs those exports first.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { git, repoRoot } from '../../scripts/lib/repo.mjs';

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

/** SHA-256 of the font of Mushaf A. Every bundle has the font, with its licence (K-59 item 2). */
const MUSHAF_A_FONT = createHash('sha256')
  .update(read('assets', 'fonts', 'loaded', 'DigitalKhattOldMadina-VF.ttf'))
  .digest('hex');

/** The font is an asset of the export, under a name made of its digest. */
function holdsMushafAFont(flavor) {
  const folder = resolve(projectDir, 'dist', flavor, 'assets');
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(resolve(entry.parentPath, entry.name)))
    .some((bytes) => createHash('sha256').update(bytes).digest('hex') === MUSHAF_A_FONT);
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
    'MushafAScreen',
    // A name in mushaf-a-olcum.json: 800 KB of measurements that only the trial screen reads.
    'harfbuzz',
    featureText('dev-tools', 'matrisAc'),
    featureText('dev-tools', 'mealAc'),
    featureText('dev-tools', 'olcumAc'),
    featureText('dev-tools', 'sinamaCalistir'),
    featureText('dev-tools', 'dolasimBaslat'),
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

for (const flavor of ['dev', 'internal', 'public']) {
  test(`the ${flavor} bundle holds the font of Mushaf A and its licence`, () => {
    assert.ok(holdsMushafAFont(flavor), `missing in ${flavor}: the font of Mushaf A`);
    const notice = read('assets', 'fonts', 'notices', 'DigitalKhattOldMadina-LICENSE.txt');
    const [copyright] = notice.toString('utf8').split(/\r?\n/);
    assert.match(copyright, /^Copyright /);
    assert.ok(bundle(flavor).includes(needle(copyright)), `missing in ${flavor}: ${copyright}`);
  });
}

// K-42 item 9, K-59 item 2: what is not in the list has no checked licence, whatever its name is (QPC, Surahs ...).
const KNOWN_FONTS = new Set(
  read('assets', 'fonts', 'SHA256SUMS')
    .toString('utf8')
    .split(/\r?\n/)
    .filter((line) => /\.ttf$/.test(line))
    .map((line) => line.slice(0, 64)),
);
const FONT_STARTS = ['\x00\x01\x00\x00', 'OTTO', 'true', 'ttcf', 'wOFF', 'wOF2'];
const isUnknownFont = (bytes) =>
  FONT_STARTS.includes(bytes.toString('latin1', 0, 4)) &&
  !KNOWN_FONTS.has(createHash('sha256').update(bytes).digest('hex'));

test('a font is known by its digest, also a compressed one', () => {
  assert.equal(KNOWN_FONTS.size, 24);
  assert.ok(!isUnknownFont(read('assets', 'fonts', 'Amiri-Regular.ttf')));
  for (const start of FONT_STARTS)
    assert.ok(isUnknownFont(Buffer.from(`${start} deneme`, 'latin1')));
  assert.ok(!isUnknownFont(Buffer.from('const a = 1;')));
});

test('no bundle and no tracked file is a font that is not in SHA256SUMS', () => {
  const tracked = git(['ls-files', '-z'], { cwd: repoRoot })
    .split('\0')
    .filter((path) => path !== '')
    .map((path) => resolve(repoRoot, path));
  const exported = ['dev', 'internal', 'public'].flatMap((flavor) =>
    readdirSync(resolve(projectDir, 'dist', flavor), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => resolve(entry.parentPath, entry.name)),
  );
  const unknown = [...tracked, ...exported].filter(
    (file) => existsSync(file) && statSync(file).isFile() && isUnknownFont(readFileSync(file)),
  );
  assert.deepEqual(unknown, []);
});

test('the public bundle holds neither the developer tools nor the showcase', () => {
  const bytes = bundle('public');
  for (const [name, value] of needles()) {
    assert.ok(!bytes.includes(value), `found in public: ${name}`);
  }
  // The search itself works on this bundle: a text of the shared screens is found.
  assert.ok(bytes.includes('ekran-ayarlar'), 'the public bundle does not look like the app bundle');
});
