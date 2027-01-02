// Tests for the embedded fonts (A21.4, A21.5, A21.6): files, checksums, notices, PostScript names, the expo-font
// list in app.config.ts and the names in src/lib/fonts.ts. Run with: node --test test/node/fonts.test.mjs
// (also part of `verify`). It reads only files inside apps/mobile; the downloads under data/ are not needed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { runBin } from '../../scripts/lib/spawn-bin.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const fontsDir = resolve(projectDir, 'assets', 'fonts');
const noticesDir = resolve(fontsDir, 'notices');
const loadedDir = resolve(fontsDir, 'loaded');

// Six families, 23 files (A21 "Yazı tipi kaynakları"): the name of a file is the PostScript name of the font.
const FAMILIES = {
  Literata: 6,
  IBMPlexSans: 6,
  AmiriQuran: 1,
  Amiri: 2,
  NotoNaskhArabic: 4,
  ScheherazadeNew: 4,
};
const EXPECTED_FILE_COUNT = Object.values(FAMILIES).reduce((sum, count) => sum + count, 0);

// One notice per family, byte for byte from the same archive or commit as the font files (K-54 item 2).
const EXPECTED_NOTICES = [
  'Amiri-OFL.txt',
  'AmiriQuran-OFL.txt',
  'DigitalKhattOldMadina-LICENSE.txt',
  'IBMPlexSans-license.txt',
  'Literata-OFL.txt',
  'NotoNaskhArabic-OFL.txt',
  'ScheherazadeNew-OFL.txt',
];

// Mushaf A (K-59): not embedded by the expo-font plugin but loaded at run time, so it is in its own folder. Both values
// come from the release fonts-v0.1.0 and from the licence at commit 04d33f79 of oldmadinafont.
const LOADED = {
  'DigitalKhattOldMadina-VF.ttf':
    '3d9e680655a5412816abb4f75fc3df9bd8f42ab69c0af686a3478f2aa526ba37',
};
const OLD_MADINA_NOTICE = '58e6ca87b7fb4cc354370ad91e0e8bc473172f9435bf1b910efe3de21811a5aa';

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** SHA256SUMS in sha256sum format: `<64 hex digits> *<path>` per line. */
function readSums() {
  const sums = new Map();
  const text = readFileSync(resolve(fontsDir, 'SHA256SUMS'), 'utf8');
  assert.ok(!text.includes('\r'), 'SHA256SUMS must use LF line endings');
  for (const line of text.split('\n')) {
    if (line === '') continue;
    const match = /^([0-9a-f]{64}) \*(.+)$/.exec(line);
    assert.ok(match, `malformed SHA256SUMS line: ${line}`);
    assert.ok(!sums.has(match[2]), `duplicate SHA256SUMS entry: ${match[2]}`);
    sums.set(match[2], match[1]);
  }
  return sums;
}

/** PostScript name (name ID 6) of a TrueType file: Windows record first, Macintosh record as the fallback. */
function postScriptName(file) {
  const buf = readFileSync(file);
  const tableCount = buf.readUInt16BE(4);
  let nameTable;
  for (let i = 0; i < tableCount; i++) {
    const entry = 12 + i * 16;
    if (buf.toString('latin1', entry, entry + 4) === 'name') {
      nameTable = { offset: buf.readUInt32BE(entry + 8), length: buf.readUInt32BE(entry + 12) };
    }
  }
  assert.ok(nameTable, `no name table in ${file}`);
  const count = buf.readUInt16BE(nameTable.offset + 2);
  const stringOffset = nameTable.offset + buf.readUInt16BE(nameTable.offset + 4);
  let found;
  for (let i = 0; i < count; i++) {
    const record = nameTable.offset + 6 + i * 12;
    const platformId = buf.readUInt16BE(record);
    const nameId = buf.readUInt16BE(record + 6);
    if (nameId !== 6) continue;
    const length = buf.readUInt16BE(record + 8);
    const start = stringOffset + buf.readUInt16BE(record + 10);
    if (platformId === 3) {
      // UTF-16BE: swap the bytes and decode as UTF-16LE.
      found = Buffer.from(buf.subarray(start, start + length))
        .swap16()
        .toString('utf16le');
      break;
    }
    if (platformId === 1 && found === undefined) {
      found = buf.toString('latin1', start, start + length);
    }
  }
  assert.ok(found, `no PostScript name in ${file}`);
  return found;
}

/** Compiles src/lib/fonts.ts on its own and imports the result; the module has no imports on purpose. */
async function loadFontsModule() {
  const source = readFileSync(resolve(projectDir, 'src', 'lib', 'fonts.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(outputText, 'utf8').toString('base64')}`
  );
}

const ttfFiles = readdirSync(fontsDir).filter((name) => /\.ttf$/i.test(name));

/** The expo-font plugin list as Expo evaluates app.config.ts (the same step that runs before a build). */
async function expoFontList() {
  const { code, stdout } = await runBin('expo', ['config', '--json', '--type', 'public'], {
    flavor: 'dev',
    projectDir,
    baseEnv: { ...process.env, EXPO_NO_DOTENV: '1' },
    spawnOptions: { stdio: 'pipe' },
  });
  assert.equal(code, 0, 'expo config failed');
  const config = JSON.parse(stdout);
  const entry = config.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-font');
  assert.ok(entry, 'app.config.ts has no expo-font plugin');
  return entry[1].fonts;
}

test('assets/fonts holds 23 .ttf files of six families, all with a lower-case .ttf extension', () => {
  assert.equal(ttfFiles.length, EXPECTED_FILE_COUNT);
  // The expo-font plugin skips a .TTF file without a message.
  for (const name of ttfFiles)
    assert.match(name, /\.ttf$/, `extension must be lower-case: ${name}`);
  for (const [family, count] of Object.entries(FAMILIES)) {
    const own = ttfFiles.filter(
      (name) => name === `${family}.ttf` || name.startsWith(`${family}-`),
    );
    assert.equal(own.length, count, `${family} files: ${own.join(', ')}`);
  }
});

test('the SHA-256 value of every .ttf file equals its line in SHA256SUMS, and nothing is missing or extra', () => {
  const sums = readSums();
  for (const name of ttfFiles) {
    assert.ok(sums.has(name), `${name} is not listed in SHA256SUMS`);
    assert.equal(
      sha256(resolve(fontsDir, name)),
      sums.get(name),
      `${name} differs from SHA256SUMS`,
    );
  }
  const listedFonts = [...sums.keys()].filter((name) => !name.includes('/'));
  assert.deepEqual([...listedFonts].sort(), [...ttfFiles].sort());
});

test('every notice is in notices/, listed in SHA256SUMS and unchanged', () => {
  const sums = readSums();
  assert.deepEqual(readdirSync(noticesDir).sort(), [...EXPECTED_NOTICES].sort());
  for (const name of EXPECTED_NOTICES) {
    const file = resolve(noticesDir, name);
    assert.ok(existsSync(file), `missing notice: ${name}`);
    assert.ok(readFileSync(file).length > 0, `empty notice: ${name}`);
    assert.equal(sha256(file), sums.get(`notices/${name}`), `${name} differs from SHA256SUMS`);
  }
});

test('the fonts loaded at run time and the licence of Old Madina are the released files', () => {
  const sums = readSums();
  assert.deepEqual(readdirSync(loadedDir).sort(), Object.keys(LOADED).sort());
  for (const [name, digest] of Object.entries(LOADED)) {
    assert.equal(sha256(resolve(loadedDir, name)), digest, name);
    assert.equal(sums.get(`loaded/${name}`), digest, name);
  }
  // The app takes a copy of another size for a broken one.
  const loader = readFileSync(resolve(fontsDir, '../../src/lib/mushaf-a-font.ts'), 'utf8');
  const bytes = Number(/MUSHAF_A_BYTES = ([0-9_]+);/.exec(loader)[1].replaceAll('_', ''));
  assert.equal(readFileSync(resolve(loadedDir, 'DigitalKhattOldMadina-VF.ttf')).length, bytes);
  const notice = resolve(noticesDir, 'DigitalKhattOldMadina-LICENSE.txt');
  assert.equal(sha256(notice), OLD_MADINA_NOTICE);
  assert.match(readFileSync(notice, 'utf8'), /Copyright © 2023-2026 DigitalKhatt contributors/);
});

test('the name of a file is the PostScript name of the font (name ID 6)', () => {
  for (const name of ttfFiles) {
    assert.equal(postScriptName(resolve(fontsDir, name)), name.replace(/\.ttf$/, ''), name);
  }
});

test('the expo-font list in app.config.ts matches assets/fonts and src/lib/fonts.ts', async () => {
  const listed = await expoFontList();
  assert.equal(listed.length, EXPECTED_FILE_COUNT);
  assert.equal(new Set(listed).size, listed.length, 'duplicate entry in the expo-font list');
  for (const path of listed) {
    assert.match(path, /^\.\/assets\/fonts\/[A-Za-z0-9-]+\.ttf$/, `unexpected font path: ${path}`);
    assert.ok(existsSync(resolve(projectDir, path)), `listed font file does not exist: ${path}`);
  }
  // No file in assets/fonts is left out of the list (it would not be embedded).
  const listedNames = listed.map((path) => path.slice('./assets/fonts/'.length)).sort();
  assert.deepEqual(listedNames, [...ttfFiles].sort());

  const { FONT_NAMES } = await loadFontsModule();
  assert.ok(FONT_NAMES.length > 0);
  for (const name of FONT_NAMES) {
    assert.ok(
      listed.includes(`./assets/fonts/${name}.ttf`),
      `fonts.ts name is not in the expo-font list: ${name}`,
    );
  }
  assert.equal(new Set(FONT_NAMES).size, FONT_NAMES.length);
  assert.equal(FONT_NAMES.length, listed.length, 'every embedded font has a name in fonts.ts');
});
