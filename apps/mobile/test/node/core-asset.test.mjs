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

/** Loads metro.config.js as if assets/db held a core with this core.json and build type; the folder is not touched. */
function loadMetro({ flavor, flag = '', fixture, found }) {
  const code = `
    const fs = require('node:fs');
    const { existsSync, readFileSync } = fs;
    const isInfo = (path) => /assets.db.core\\.json$/.test(String(path));
    fs.existsSync = (path) => isInfo(path) || existsSync(path);
    fs.readFileSync = (path, ...rest) =>
      isInfo(path) ? JSON.stringify({ fixture: ${fixture} }) : readFileSync(path, ...rest);
    require('./scripts/lib/core-flavor.cjs').coreFlavor = () => ${JSON.stringify(found)};
    require('./metro.config.js');
  `;
  return spawnSync(process.execPath, ['-e', code], {
    cwd: mobileDir,
    encoding: 'utf8',
    env: { ...process.env, APP_FLAVOR: flavor, [FLAG]: flag },
  });
}

test('metro.config.js stops an internal or public bundle that would hold the placeholder', () => {
  const placeholder = { fixture: true, found: 'dev' };
  for (const flavor of ['internal', 'public']) {
    const refused = loadMetro({ flavor, ...placeholder });
    assert.notEqual(refused.status, 0, flavor);
    assert.match(refused.stderr, /yalniz dev derlemesinde/);
    assert.equal(loadMetro({ flavor, flag: '1', ...placeholder }).status, 0, `${flavor}, flag`);
  }
  const dev = loadMetro({ flavor: 'dev', ...placeholder });
  assert.equal(dev.status, 0, dev.stderr);
});

test('metro.config.js stops a bundle with the core of another build type', () => {
  for (const [flavor, found] of [
    ['public', 'dev'],
    ['internal', 'public'],
    ['dev', 'public'],
  ]) {
    const refused = loadMetro({ flavor, fixture: false, found });
    assert.notEqual(refused.status, 0, `${flavor} with ${found}`);
    assert.match(refused.stderr, new RegExp(`${found} derlemesinin paketi`));
  }
  const own = loadMetro({ flavor: 'public', fixture: false, found: 'public' });
  assert.equal(own.status, 0, own.stderr);
});

test('the EAS hook runs fetch-core.mjs', () => {
  const { scripts } = JSON.parse(read('package.json'));
  assert.equal(scripts['eas-build-post-install'], 'node scripts/fetch-core.mjs --eas');
});
