// Tests for the embedded core in the bundles (A23.5; K-56 item 7). They read the bundles that `verify` has exported.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { mobileDir } from '../../scripts/lib/repo.mjs';
import { FIXTURE_DIR } from '../../scripts/make-fixture-core.mjs';

const FLAG = 'MUTALAA_FIXTURE_CORE';
const read = (...parts) => readFileSync(resolve(mobileDir, ...parts));

test('every bundle of verify holds the synthetic core and no other database', () => {
  const placeholder = readFileSync(resolve(FIXTURE_DIR, 'core.db'));
  for (const flavor of ['dev', 'internal', 'public']) {
    const metadata = resolve(mobileDir, 'dist', flavor, 'metadata.json');
    assert.ok(existsSync(metadata), `dist/${flavor} is missing: run verify`);
    const { assets } = JSON.parse(readFileSync(metadata, 'utf8')).fileMetadata.android;
    const databases = assets.filter(({ ext }) => ext === 'db');
    assert.equal(databases.length, 1, flavor);
    assert.ok(read('dist', flavor, databases[0].path).equals(placeholder), flavor);
  }
});

test('the flag is set by verify only', () => {
  assert.ok(read('scripts/verify.mjs').includes(FLAG));
  for (const file of ['eas.json', 'package.json', 'app.config.ts', 'scripts/with-flavor.mjs']) {
    assert.ok(!read(file).includes(FLAG), file);
  }
});

test('app.config.ts does not read the core', () => {
  assert.doesNotMatch(read('app.config.ts').toString('utf8'), /core\.(json|db)|assets\/db/);
});

test('metro.config.js stops an internal or public bundle that would hold the placeholder', () => {
  // The check reads assets/db, which must not be touched here: fs is replaced in the child process.
  const code = `
    const fs = require('node:fs');
    const { existsSync, readFileSync } = fs;
    const isInfo = (path) => /assets.db.core\\.json$/.test(String(path));
    fs.existsSync = (path) => isInfo(path) || existsSync(path);
    fs.readFileSync = (path, ...rest) =>
      isInfo(path) ? JSON.stringify({ fixture: true }) : readFileSync(path, ...rest);
    require('./metro.config.js');
  `;
  const load = (flavor, flag) =>
    spawnSync(process.execPath, ['-e', code], {
      cwd: mobileDir,
      encoding: 'utf8',
      env: { ...process.env, APP_FLAVOR: flavor, [FLAG]: flag },
    });
  for (const flavor of ['internal', 'public']) {
    const refused = load(flavor, '');
    assert.notEqual(refused.status, 0, flavor);
    assert.match(refused.stderr, /yalniz dev derlemesinde/);
    assert.equal(load(flavor, '1').status, 0, `${flavor} with the flag`);
  }
  const dev = load('dev', '');
  assert.equal(dev.status, 0, dev.stderr);
});

test('the EAS hook runs fetch-core.mjs', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts['eas-build-post-install'], 'node scripts/fetch-core.mjs --eas');
});
