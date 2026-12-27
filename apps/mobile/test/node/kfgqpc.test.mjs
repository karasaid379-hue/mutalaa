// Tests for the guard of the KFGQPC font (A24.0; K-57 item 10). No test holds the font: the files are synthetic.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { test } from 'node:test';
import { kfgqpcFontsBelow, trackedKfgqpcFonts } from '../../scripts/lib/find-kfgqpc.mjs';
import kfgqpc from '../../scripts/lib/kfgqpc.cjs';
import { git, mobileDir, repoRoot } from '../../scripts/lib/repo.mjs';
import { tempDir, writeTree } from './temp-dir.mjs';

const { KFGQPC_FLAG, KFGQPC_FONT, KFGQPC_MODULE, isKfgqpcFont, kfgqpcEnabled } = kfgqpc;

/** 'hata', 'yer tutucu' or 'yazi tipi'. */
function outcome(env) {
  try {
    return kfgqpcEnabled(env) ? 'yazi tipi' : 'yer tutucu';
  } catch {
    return 'hata';
  }
}

test('every combination of the variables: the font only for 1 + dev + development outside CI', () => {
  const values = {
    [KFGQPC_FLAG]: [undefined, '', '0', '1', 'true'],
    APP_FLAVOR: [undefined, 'dev', 'internal', 'public', 'Dev'],
    NODE_ENV: [undefined, 'development', 'production', 'test'],
    CI: [undefined, '', '0', 'false', '1', 'true'],
    EAS_BUILD: [undefined, 'false', 'true'],
  };
  const combinations = Object.entries(values).reduce(
    (all, [name, options]) =>
      all.flatMap((env) =>
        options.map((value) => (value === undefined ? env : { ...env, [name]: value })),
      ),
    [{}],
  );
  assert.equal(combinations.length, 5 * 5 * 4 * 6 * 3);
  const counts = { hata: 0, 'yer tutucu': 0, 'yazi tipi': 0 };
  for (const env of combinations) {
    const { [KFGQPC_FLAG]: flag, APP_FLAVOR: flavor, NODE_ENV: mode, CI, EAS_BUILD } = env;
    const machine = ['1', 'true'].includes(CI) || EAS_BUILD === 'true';
    const elsewhere = flavor !== undefined && flavor !== 'dev';
    let expected = 'yer tutucu';
    if (flag !== undefined && (machine || elsewhere)) expected = 'hata';
    else if (flag === '1' && flavor === 'dev' && mode === 'development') expected = 'yazi tipi';
    assert.equal(outcome(env), expected, JSON.stringify(env));
    counts[expected] += 1;
  }
  // CI: four values that are off; EAS_BUILD: two.
  assert.equal(counts['yazi tipi'], 4 * 2);
});

test('an absent APP_FLAVOR is not taken for dev, and the warning says what is missing', () => {
  const said = [];
  const env = { [KFGQPC_FLAG]: '1', NODE_ENV: 'development' };
  assert.equal(
    kfgqpcEnabled(env, (text) => said.push(text)),
    false,
  );
  assert.deepEqual(said, ['KFGQPC satirlari kapali; eksik: APP_FLAVOR=dev.']);
  assert.equal(
    kfgqpcEnabled({ NODE_ENV: 'development' }, (text) => said.push(text)),
    false,
  );
  assert.equal(said.length, 1);
});

/**
 * Loads the real metro.config.js and resolves the module with it. `font` says whether the font is in place; the disk
 * is not touched.
 */
function resolveWithMetro(env, font = true, args = []) {
  const code = `
    const fs = require('node:fs');
    const { existsSync } = fs;
    const { KFGQPC_FONT, KFGQPC_MODULE } = require('./scripts/lib/kfgqpc.cjs');
    fs.existsSync = (path) => (path === KFGQPC_FONT ? ${font} : existsSync(path));
    const { resolver } = require('./metro.config.js');
    const context = { resolveRequest: (_, name) => ({ type: 'sourceFile', filePath: name }) };
    const ask = (name) =>
      resolver.resolveRequest ? resolver.resolveRequest(context, name, 'android') : context.resolveRequest(null, name);
    console.log('SONUC' + JSON.stringify([ask(KFGQPC_MODULE), ask('./baska')]));
  `;
  const own = [KFGQPC_FLAG, 'APP_FLAVOR', 'NODE_ENV', 'CI', 'EAS_BUILD'];
  const rest = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !own.includes(name)),
  );
  const result = spawnSync(process.execPath, ['-e', code, ...args], {
    cwd: mobileDir,
    encoding: 'utf8',
    env: { ...rest, MUTALAA_FIXTURE_CORE: '1', ...env },
  });
  const line = result.stdout.split('\n').find((text) => text.startsWith('SONUC'));
  return { ...result, resolved: line ? JSON.parse(line.slice(5)) : null };
}

const OPEN = { [KFGQPC_FLAG]: '1', APP_FLAVOR: 'dev', NODE_ENV: 'development' };

test('metro.config.js puts the font in the place of the one module, and only of that', () => {
  const { resolved, stderr } = resolveWithMetro(OPEN);
  assert.ok(resolved, stderr);
  assert.deepEqual(resolved, [
    { type: 'assetFiles', filePaths: [KFGQPC_FONT] },
    { type: 'sourceFile', filePath: './baska' },
  ]);
});

test('metro.config.js keeps the placeholder when a variable is missing', () => {
  for (const env of [{}, { ...OPEN, APP_FLAVOR: undefined }, { ...OPEN, NODE_ENV: 'production' }]) {
    const { resolved, stderr } = resolveWithMetro(env);
    assert.ok(resolved, stderr);
    assert.deepEqual(resolved[0], { type: 'sourceFile', filePath: KFGQPC_MODULE });
  }
});

test('metro.config.js stops in CI, in internal, in public and without the file', () => {
  for (const [env, font, message] of [
    [{ ...OPEN, CI: '1' }, true, /CI ve EAS/],
    [{ ...OPEN, EAS_BUILD: 'true' }, true, /CI ve EAS/],
    [{ ...OPEN, APP_FLAVOR: 'internal' }, true, /yalniz dev/],
    [{ ...OPEN, APP_FLAVOR: 'public' }, true, /yalniz dev/],
    [{ [KFGQPC_FLAG]: '0', APP_FLAVOR: 'public' }, true, /yalniz dev/],
    [OPEN, false, /KFGQPC yazi tipi yok/],
  ]) {
    const { status, stderr } = resolveWithMetro(env, font);
    assert.notEqual(status, 0, JSON.stringify(env));
    assert.match(stderr, message);
  }
});

// `expo export --dev` sets NODE_ENV=development, so the variables alone would let the font into the output.
test('expo export with the flag set is an error, whatever its value', () => {
  for (const command of ['export', 'export:embed']) {
    for (const value of ['1', '0']) {
      assert.throws(
        () => kfgqpcEnabled({ ...OPEN, [KFGQPC_FLAG]: value }, () => {}, ['node', 'expo', command]),
        /expo export/,
        `${command} ${value}`,
      );
    }
  }
  assert.equal(
    kfgqpcEnabled(OPEN, () => {}, ['node', 'expo', 'start']),
    true,
  );
  const { status, stderr } = resolveWithMetro(OPEN, true, ['export']);
  assert.notEqual(status, 0);
  assert.match(stderr, /expo export/);
});

test('the expected place of the font is ignored by git', () => {
  const path = relative(repoRoot, KFGQPC_FONT).replaceAll('\\', '/');
  assert.equal(git(['check-ignore', path]).trim(), path);
});

test('a font is known by the publisher in its name table, in both encodings', () => {
  const font = (text, encoding) => {
    const name = Buffer.from(text, encoding === 'latin1' ? 'latin1' : 'utf16le');
    return Buffer.concat([Buffer.from([0, 1, 0, 0]), encoding === 'latin1' ? name : name.swap16()]);
  };
  assert.ok(isKfgqpcFont(font('KFGQPC Deneme', 'latin1')));
  assert.ok(isKfgqpcFont(font('King Fahd Deneme', 'utf16be')));
  assert.ok(!isKfgqpcFont(font('Deneme', 'utf16be')));
  // The JavaScript bundle names the font too; only a font file counts.
  assert.ok(!isKfgqpcFont(Buffer.from('const a = "KFGQPC"')));
  assert.ok(!isKfgqpcFont(readFileSync(resolve(mobileDir, 'assets/fonts/AmiriQuran-Regular.ttf'))));
});

test('the search finds a font without an extension and one under another name in git', () => {
  const dir = tempDir('kfgqpc');
  writeTree(dir, {
    'assets/0a1b2c': '\0\x01\0\0 KFGQPC deneme',
    'assets/3d4e5f': '\0\x01\0\0 deneme',
    'a.js': 'KFGQPC',
  });
  assert.deepEqual(
    kfgqpcFontsBelow(dir).map((file) => relative(dir, file).replaceAll('\\', '/')),
    ['assets/0a1b2c'],
  );
  const repo = tempDir('kfgqpc-git');
  writeTree(repo, {
    'a/Deneme.ttf': '\0\x01\0\0 KFGQPC',
    'b/Baska.ttf': '\0\x01\0\0',
    'c.md': 'x',
  });
  git(['init', '-q'], { cwd: repo });
  git(['add', '.'], { cwd: repo });
  assert.deepEqual(trackedKfgqpcFonts(repo), ['a/Deneme.ttf']);
});

test('no bundle and no tracked file holds the font', () => {
  for (const flavor of ['dev', 'internal', 'public']) {
    const folder = resolve(mobileDir, 'dist', flavor);
    assert.ok(existsSync(folder), `dist/${flavor} is missing: run verify`);
    assert.deepEqual(kfgqpcFontsBelow(folder), [], flavor);
  }
  assert.deepEqual(trackedKfgqpcFonts(), []);
});

test('no build sets the flag', () => {
  const files = ['eas.json', 'package.json', 'app.config.ts', 'scripts/with-flavor.mjs'];
  for (const file of files) {
    assert.ok(!readFileSync(resolve(mobileDir, file), 'utf8').includes(KFGQPC_FLAG), file);
  }
});
