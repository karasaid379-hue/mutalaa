// Tests for scripts/fetch-core.mjs and make-fixture-core.mjs (A23.5), against a local HTTP server. After every failure
// the folder holds the old pair byte for byte, or the next run completes the new one.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as realFs from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, beforeEach, test } from 'node:test';
import { fetchCore } from '../../scripts/fetch-core.mjs';
import { coreFlavor } from '../../scripts/lib/core-flavor.cjs';
import { writeFixtureCore } from '../../scripts/make-fixture-core.mjs';
import { signManifest, TEST_KEY, unsignedManifest } from '../support/manifests.ts';
import { tempDir } from './temp-dir.mjs';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** Stands for a database file; fetch-core checks the digest and does not open it. */
const database = (n) => Buffer.from(`Deneme verisi ${n}\n`.repeat(20_000));

/** Path to answer; an answer is a function of the response. */
const routes = new Map();
let requests = [];
let root;
const server = createServer((request, response) => {
  requests.push(request.url);
  const answer = routes.get(request.url);
  if (answer) answer(response);
  else response.writeHead(404).end();
});
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  root = `http://127.0.0.1:${server.address().port}/mutalaa`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

const parent = tempDir('core');
let dir;
beforeEach(() => {
  dir = mkdtempSync(join(parent, 'test-'));
  routes.clear();
  requests = [];
});

const send = (body) => (response) => response.end(body);
const PACK = '/mutalaa/packs/dev/core/x/core.db';

function publish(n, { pack = {}, manifest = {}, bytes = database(n) } = {}) {
  const [row] = unsignedManifest().packs;
  const core = {
    ...row,
    version: `2026.12.${n}`,
    sha256: sha256(bytes),
    size_bytes: bytes.length,
    url: `http://eski-adres.invalid${PACK}`,
    ...pack,
  };
  const body = unsignedManifest({
    generated_at: `2026-12-0${n}T00:00:00Z`,
    packs: [core],
    ...manifest,
  });
  const signed = signManifest(body);
  routes.set('/mutalaa/dev/manifest.json', send(JSON.stringify(signed)));
  routes.set(PACK, send(bytes));
  return signed;
}

const run = (options = {}) =>
  fetchCore({
    flavor: 'dev',
    keys: [TEST_KEY],
    manifestUrl: `${root}/dev/manifest.json`,
    dir,
    idleMs: 2_000,
    ...options,
  });

const state = () =>
  Object.fromEntries(
    readdirSync(dir)
      .sort()
      .map((name) => [name, sha256(readFileSync(join(dir, name)))]),
  );
const infoOnDisk = () => JSON.parse(readFileSync(join(dir, 'core.json'), 'utf8'));
function assertPair(n) {
  assert.deepEqual(readdirSync(dir).sort(), ['core.db', 'core.json']);
  assert.ok(readFileSync(join(dir, 'core.db')).equals(database(n)));
  assert.equal(infoOnDisk().sha256, sha256(database(n)));
  assert.equal(infoOnDisk().version, `2026.12.${n}`);
}

test('writes the pair, in dev from the server that gave the manifest', async () => {
  publish(1);
  const info = await run();
  assertPair(1);
  assert.deepEqual(infoOnDisk(), info);
  assert.deepEqual(Object.keys(info), [
    'version',
    'sha256',
    'size_bytes',
    'manifest_generated_at',
    'manifest_digest',
    'fixture',
  ]);
  assert.equal(info.fixture, false);
  assert.deepEqual(requests, ['/mutalaa/dev/manifest.json', PACK]);
});

test('replaces an older pair, and downloads the same database only once', async () => {
  publish(1);
  await run();
  publish(2);
  await run();
  assertPair(2);

  // A newer manifest with the same core: only core.json changes.
  publish(2, { manifest: { generated_at: '2026-12-05T00:00:00Z' } });
  requests = [];
  await run();
  assertPair(2);
  assert.equal(infoOnDisk().manifest_generated_at, '2026-12-05T00:00:00Z');
  assert.deepEqual(requests, ['/mutalaa/dev/manifest.json']);
});

test('does not measure a manifest against the pair of another build type', async () => {
  // A real pack, so that its build type can be read; its manifest is newer than the one that is published.
  const info = writeFixtureCore(dir);
  const database_ = new DatabaseSync(join(dir, 'core.db'));
  database_.exec("UPDATE pack_meta SET value = 'internal' WHERE key = 'flavor'");
  database_.close();
  const other = {
    ...info,
    sha256: sha256(readFileSync(join(dir, 'core.db'))),
    manifest_generated_at: '2027-01-01T00:00:00Z',
  };
  writeFileSync(join(dir, 'core.json'), JSON.stringify(other));
  assert.equal(coreFlavor(join(dir, 'core.db')), 'internal');

  publish(1);
  routes.delete(PACK);
  const before = state();
  await assert.rejects(run(), /HTTP 404/); // accepted the manifest; the old pair stays until the new one is complete
  assert.deepEqual(state(), before);
  publish(1);
  await run();
  assertPair(1);
});

test('replaces a pair whose core.json misses a field', async () => {
  publish(1);
  const info = await run();
  delete info.manifest_generated_at;
  writeFileSync(join(dir, 'core.json'), JSON.stringify(info));
  await run();
  assertPair(1);
  assert.equal(infoOnDisk().manifest_generated_at, '2026-12-01T00:00:00Z');
});

const FAILURES = {
  'no manifest (404)': [() => routes.delete('/mutalaa/dev/manifest.json'), /HTTP 404/],
  'no pack (404)': [() => routes.delete(PACK), /HTTP 404/],
  'a redirect': [
    () => routes.set(PACK, (response) => response.writeHead(302, { location: '/baska' }).end()),
    /HTTP 302/,
  ],
  'a server that stops answering': [
    () => routes.set(PACK, (response) => response.write(database(2).subarray(0, 1000))),
    /zaman asimi/,
    { idleMs: 200 },
  ],
  'a connection that breaks': [
    () =>
      routes.set(PACK, (response) => {
        response.writeHead(200, { 'content-length': database(2).length });
        response.write(database(2).subarray(0, 1000), () => response.destroy());
      }),
    /indirilemedi/,
  ],
  'a changed manifest': [
    () => {
      const signed = { ...publish(2), release: '2026.12.9' };
      routes.set('/mutalaa/dev/manifest.json', send(JSON.stringify(signed)));
    },
    /imza_gecersiz/,
  ],
  'an unsigned manifest': [
    () => routes.set('/mutalaa/dev/manifest.json', send(JSON.stringify(unsignedManifest()))),
    /imzasiz/,
  ],
  'another build type': [() => publish(2, { manifest: { flavor: 'internal' } }), /flavor internal/],
  'an older manifest': [
    () => publish(2, { manifest: { generated_at: '2026-11-01T00:00:00Z' } }),
    /eski/,
  ],
  'a manifest without core': [() => publish(2, { pack: { pack_id: 'mushaf-b' } }), /core yok/],
  'another digest': [() => publish(2, { pack: { sha256: 'a'.repeat(64) } }), /sha256 tutmadi/],
  'a longer file': [() => publish(2, { pack: { size_bytes: 1000 } }), /beklenenden buyuk/],
  'a shorter file': [() => publish(2, { pack: { size_bytes: 9_999_999 } }), /boyut tutmadi/],
};

for (const [name, [prepare, message, options]] of Object.entries(FAILURES)) {
  test(`keeps the old pair on ${name}`, async () => {
    publish(1);
    await run();
    const before = state();
    publish(2);
    prepare();
    await assert.rejects(run(options), message);
    assert.deepEqual(state(), before);
  });
}

test('leaves nothing behind when the first download fails', async () => {
  publish(1, { pack: { sha256: 'a'.repeat(64) } });
  await assert.rejects(run(), /sha256 tutmadi/);
  assert.deepEqual(readdirSync(dir), []);
});

const failing = (method, matches) => ({
  ...realFs,
  [method]: async (...args) => {
    if (matches(...args)) throw Object.assign(new Error('ENOSPC deneme'), { code: 'ENOSPC' });
    return realFs[method](...args);
  },
});

for (const [name, fs] of Object.entries({
  'the download cannot be written': failing('open', (path) => path.endsWith('core.db.part')),
  'core.json.part cannot be written': failing('writeFile', (path) => path.endsWith('.part')),
  'the database cannot be moved': failing('rename', (from) => from.endsWith('core.db.part')),
})) {
  test(`keeps the old pair when ${name}`, async () => {
    publish(1);
    await run();
    const before = state();
    publish(2);
    await assert.rejects(run({ fs }), /ENOSPC/);
    assert.deepEqual(state(), before);
  });
}

test('goes forward after a stop between core.db and core.json', async () => {
  publish(1);
  await run();
  publish(2);
  const fs = failing('rename', (from) => from.endsWith('core.json.part'));
  await assert.rejects(run({ fs }), /ENOSPC/);
  // The pair does not match now: core.db is new, core.json is old.
  assert.notEqual(infoOnDisk().sha256, state()['core.db']);
  assert.ok(existsSync(join(dir, 'core.json.part')));

  requests = [];
  await run();
  assertPair(2);
  assert.ok(!requests.includes(PACK), 'the database is not downloaded again');
});

test('a pair that matches nothing is deleted, also when the download then fails', async () => {
  writeFileSync(join(dir, 'core.db'), 'bozuk');
  writeFileSync(join(dir, 'core.json'), JSON.stringify({ sha256: 'a'.repeat(64) }));
  writeFileSync(join(dir, 'core.db.part'), 'yarim');
  writeFileSync(join(dir, 'core.json.part'), '{"sha');
  await assert.rejects(run(), /HTTP 404/);
  assert.deepEqual(readdirSync(dir), []);
  publish(1);
  await run();
  assertPair(1);
});

test('outside dev: https only, and the pack below the root of the manifest', async () => {
  const manifestUrl = 'https://ornek.invalid/kok/internal/manifest.json';
  const internal = { flavor: 'internal', manifestUrl };
  await assert.rejects(
    run({ ...internal, manifestUrl: 'http://ornek.invalid/internal/manifest.json' }),
    /https olmali/,
  );
  const answers = (url) => {
    const bytes = database(1);
    const signed = publish(1, { pack: { url }, manifest: { flavor: 'internal' } });
    return async (address) =>
      new Response(address === manifestUrl ? JSON.stringify(signed) : bytes, { status: 200 });
  };
  await assert.rejects(
    run({ ...internal, fetch: answers('https://baska.invalid/kok/packs/core.db') }),
    /kokunun disinda/,
  );
  await assert.rejects(
    run({ ...internal, fetch: answers('https://ornek.invalid/kok/../baska/core.db') }),
    /kokunun disinda/,
  );
  await run({ ...internal, fetch: answers('https://ornek.invalid/kok/packs/core.db') });
  assertPair(1);
});

test('the placeholder core is marked, and the first real manifest replaces it', async () => {
  const info = writeFixtureCore(dir);
  assert.equal(info.fixture, true);
  assert.equal(info.sha256, state()['core.db']);
  publish(1);
  await run();
  assertPair(1);
});
