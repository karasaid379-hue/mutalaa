// Tests for scripts/eas-build-id.mjs with synthetic eas-cli output (A21.7). eas-cli is never started.
// Run with: node --test test/node/eas-build-id.test.mjs (also part of `verify`).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  formatRecord,
  parseBuildStart,
  parseBuildView,
  parseRecord,
} from '../../scripts/eas-build-id.mjs';
import { git } from '../../scripts/lib/repo.mjs';
import { tempDir, writeTree } from './temp-dir.mjs';

const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const script = resolve(projectDir, 'scripts', 'eas-build-id.mjs');
const run = (...args) =>
  spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', shell: false });

const HEAD = 'a'.repeat(40);
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const build = (change = {}) => ({
  id: ID,
  status: 'IN_QUEUE',
  platform: 'ANDROID',
  buildProfile: 'development',
  gitCommitHash: HEAD,
  createdAt: '2026-12-22T10:00:00.000Z',
  ...change,
});
const output = (change) => JSON.stringify([build(change)]);

test('one queued Android development build of HEAD gives its ID, commit and start time', () => {
  for (const status of ['NEW', 'IN_QUEUE', 'IN_PROGRESS']) {
    assert.deepEqual(parseBuildStart(output({ status }), HEAD), {
      id: ID,
      commit: HEAD,
      startedAt: '2026-12-22T10:00:00.000Z',
    });
  }
});

test('no ID when the output is not exactly that build', () => {
  const cases = [
    ['{', /gecerli JSON degil/],
    [`Uyari metni\n${output()}`, /gecerli JSON degil/],
    [JSON.stringify(build()), /dizi degil/],
    ['[]', /0 oge/],
    [JSON.stringify([build(), build()]), /2 oge/],
    [output({ id: '123' }), /UUID/],
    [output({ id: undefined }), /UUID/],
    [output({ platform: 'IOS' }), /platform/],
    [output({ buildProfile: 'production' }), /buildProfile/],
    [output({ status: 'ERRORED' }), /status/],
    [output({ status: 'FINISHED' }), /status/],
    [output({ gitCommitHash: 'b'.repeat(40) }), /gitCommitHash/],
    [output({ gitCommitHash: undefined }), /gitCommitHash/],
  ];
  for (const [text, pattern] of cases) {
    assert.throws(() => parseBuildStart(text, HEAD), pattern, text);
  }
});

test('build:view must show the recorded build', () => {
  const record = parseRecord(formatRecord({ id: ID, commit: HEAD, startedAt: 'x' }));
  const finished = build({
    status: 'FINISHED',
    artifacts: { buildUrl: 'https://example.invalid/a.apk' },
  });
  assert.deepEqual(parseBuildView(JSON.stringify(finished), record), {
    id: ID,
    status: 'FINISHED',
    buildUrl: 'https://example.invalid/a.apk',
    errorMessage: undefined,
  });
  const other = build({ id: '11111111-2222-3333-4444-555555555555' });
  assert.throws(() => parseBuildView(JSON.stringify(other), record), /kayitli derleme degil/);
  assert.throws(() => parseBuildView(output(), record), /tek bir nesne/);
  assert.throws(
    () => parseBuildView(JSON.stringify(build({ status: 'DONE' })), record),
    /Bilinmeyen durum/,
  );
  assert.throws(
    () => parseBuildView(JSON.stringify(build({ gitCommitHash: 'b'.repeat(40) })), record),
    /commit/,
  );
  assert.throws(() => parseRecord('id=123\n'), /bozuk/);
});

test('standalone run: records the build, then follows it by that ID only', () => {
  const dir = tempDir('eas-build');
  const head = git(['rev-parse', 'HEAD']).trim();
  writeTree(dir, {
    // UTF-16LE with BOM: what Windows PowerShell 5.1 writes with `>`.
    'build.json': Buffer.from(`\uFEFF${output({ gitCommitHash: head })}`, 'utf16le'),
    'stale.json': output(),
    'view.json': JSON.stringify(
      build({
        status: 'FINISHED',
        gitCommitHash: head,
        artifacts: { buildUrl: 'https://example.invalid/a.apk' },
      }),
    ),
    'errored.json': JSON.stringify(
      build({ status: 'ERRORED', gitCommitHash: head, error: { message: 'deneme hatasi' } }),
    ),
  });
  const file = (name) => resolve(dir, name);
  const record = ['--record', file('id.txt')];

  const stale = run(file('stale.json'), ...record);
  assert.equal(stale.status, 1);
  assert.equal(stale.stdout, '');
  assert.ok(!existsSync(file('id.txt')), 'a failed check must not record an ID');

  const started = run(file('build.json'), ...record);
  assert.equal(started.status, 0, started.stderr);
  assert.equal(
    readFileSync(file('id.txt'), 'utf8'),
    `id=${ID}\ncommit=${head}\nstarted=2026-12-22T10:00:00.000Z\n`,
  );

  const finished = run('--view', file('view.json'), ...record);
  assert.equal(finished.status, 0, finished.stderr);
  assert.match(finished.stdout, /Durum: FINISHED\nAPK: https:\/\/example\.invalid\/a\.apk/);

  const errored = run('--view', file('errored.json'), ...record);
  assert.equal(errored.status, 1);
  assert.match(errored.stderr, /deneme hatasi/);

  assert.equal(run(file('yok.json'), ...record).status, 2);
  assert.equal(run('--bilinmeyen').status, 2);
});
