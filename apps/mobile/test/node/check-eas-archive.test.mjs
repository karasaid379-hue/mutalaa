// Tests for scripts/check-eas-archive.mjs with synthetic folders (A21.7). eas-cli is never started.
// Run with: node --test test/node/check-eas-archive.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkArchive, forbiddenReason, headEntries } from '../../scripts/check-eas-archive.mjs';
import { tempDir, writeTree } from './temp-dir.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const script = resolve(projectDir, 'scripts', 'check-eas-archive.mjs');
const run = (...args) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', shell: false });

const TREE = ['package.json', 'apps/mobile/app.config.ts', 'apps/mobile/.env.example'];
const tree = (...more) => Object.fromEntries([...TREE, ...more].map((path) => [path, 'x']));

test('forbidden paths are named; ordinary project files are not', () => {
  for (const path of [
    '.env',
    'apps/mobile/.env.local',
    'infra/.env.production',
    '.tmp/a21/x.txt',
    'data/gold/a.json',
    'data/backups/db.dump',
    'data/raw/a.txt',
    'data/staged/a.jsonl',
    'data/gelen/font/a.ttf',
    'data/packs/core.db',
    'pipeline/data/a.json',
    'apps/x/data/gold/a.json',
    'node_modules/a/index.js',
    'apps/mobile/node_modules/a/index.js',
    'pipeline/.venv/pyvenv.cfg',
    '.vscode/settings.json',
    '.claude/settings.local.json',
    'dist/app.apk',
    'app.AAB',
    'a/release.jks',
    'a/debug.keystore',
    'a/cert.p12',
    'apps/mobile/credentials.json',
    'apps/mobile/android/build.gradle',
    'apps/mobile/ios/Podfile',
    'apps/mobile/.tmp/kfgqpc/kfgqpc-hafs.ttf',
    'apps/mobile/assets/fonts/KFGQPC Hafs V30.ttf',
    'apps/editor/public/fonts/UthmanicHafs1 Ver09.woff2',
  ]) {
    assert.notEqual(forbiddenReason(path), null, path);
  }
  for (const path of [
    '.env.example',
    'apps/mobile/.env.example',
    'shared/data/ayet-sayilari.json',
    '.claude/settings.json',
    'apps/mobile/src/lib/env.ts',
    'apps/mobile/assets/fonts/Amiri-Bold.ttf',
    'docs/veri.md',
    'pipeline/sources/kfgqpc-hafs-font.toml',
    'apps/mobile/src/features/dev-tools/kfgqpc-font.ts',
  ]) {
    assert.equal(forbiddenReason(path), null, path);
  }
});

test('an archive equal to the file list is clean; the .git folder of the clone is left out', () => {
  const dir = tempDir('archive');
  writeTree(dir, { ...tree(), '.git/HEAD': 'ref: refs/heads/deneme\n' });
  const result = checkArchive(dir, TREE);
  assert.deepEqual(
    { files: result.files, bytes: result.bytes },
    { files: TREE.length, bytes: TREE.length },
  );
  assert.deepEqual([result.forbidden, result.missing, result.extra], [[], [], []]);
});

test('missing, extra and forbidden files are reported', () => {
  const dir = tempDir('archive');
  writeTree(dir, tree('apps/mobile/.env.local', 'fazla.txt'));
  mkdirSync(resolve(dir, '.tmp'));
  const result = checkArchive(dir, [...TREE, 'eksik.txt']);
  assert.deepEqual(result.missing, ['eksik.txt']);
  assert.deepEqual(result.extra, ['apps/mobile/.env.local', 'fazla.txt']);
  assert.deepEqual(
    result.forbidden.map(({ path }) => path),
    ['.tmp/', 'apps/mobile/.env.local'],
  );
});

test('a KFGQPC font is found under another name too', () => {
  const dir = tempDir('archive');
  const named = 'assets/fonts/Deneme.ttf';
  const other = 'assets/fonts/Baska.ttf';
  writeTree(dir, {
    ...tree(),
    [named]: '\0\x01\0\0 deneme KFGQPC deneme',
    [other]: '\0\x01\0\0 deneme',
  });
  const result = checkArchive(dir, [...TREE, named, other]);
  assert.deepEqual(
    result.forbidden.map(({ path }) => path),
    [named],
  );
});

test('standalone run: 0 for a folder with exactly the HEAD files, 1 for a different folder', () => {
  const same = tempDir('archive-head');
  writeTree(same, Object.fromEntries(headEntries().map(({ path }) => [path, ''])));
  const clean = run(same);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /Arsiv denetimi temiz/);
  assert.match(clean.stdout, /toplam boyut: 0 bayt/);

  const other = tempDir('archive');
  writeTree(other, tree('release.keystore'));
  const dirty = run(other);
  assert.equal(dirty.status, 1);
  assert.match(dirty.stdout, /release\.keystore {2}\[derleme ciktisi/);
  assert.match(dirty.stdout, /HEAD icinde olup arsivde olmayan/);
});

test('--head checks the committed files; a missing folder or a path outside the project is a usage error', () => {
  const head = run('--head');
  assert.equal(head.status, 0, head.stdout + head.stderr);
  assert.match(head.stdout, /toplam boyut: [1-9][0-9]* bayt/);

  assert.equal(run().status, 2);
  assert.equal(run(resolve(projectDir, 'yok-boyle-klasor')).status, 2);
  const outside = run(resolve(projectDir, '..', '..', '..'));
  assert.equal(outside.status, 2);
  assert.match(outside.stderr, /icinde olmali/);
});
