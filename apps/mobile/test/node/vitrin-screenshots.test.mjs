// Tests for scripts/vitrin-screenshots.mjs with a fake adb (A22.6); adb is never started.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  captureAll,
  hasMark,
  openArgs,
  parseArgs,
  readyMark,
  SIZES,
  THEMES,
  waitForMark,
} from '../../scripts/vitrin-screenshots.mjs';

const ok = (text = '') => ({ code: 0, stdout: Buffer.from(text, 'utf8'), stderr: '' });

/** A clock that moves only when the script waits. */
function clock() {
  let time = 0;
  return { now: () => time, wait: async (ms) => void (time += ms) };
}

/** A device that shows the mark of the screen it was last asked to open, after `delay` dumps. */
function device({ delay = 0, silent = false } = {}) {
  const calls = [];
  let mark = '';
  let dumps = 0;
  const run = async (args) => {
    calls.push(args.join(' '));
    if (args.includes('start')) {
      const [, theme, size] = /tema=([a-z]+)&boyut=([a-z0-9]+)/.exec(args.join(' '));
      mark = readyMark(theme, size);
      dumps = 0;
    }
    if (args.includes('uiautomator')) dumps += 1;
    if (args.includes('cat')) {
      const shown = !silent && dumps > delay ? mark : 'baska';
      return ok(`<node resource-id="" content-desc="${shown}" />`);
    }
    if (args.includes('screencap')) return ok('resim');
    return ok();
  };
  return { run, calls };
}

test('the options have defaults and are checked', () => {
  assert.deepEqual(parseArgs([]), {
    flavor: 'dev',
    bolum: 'tipografi',
    timeout: 30000,
    adb: 'adb',
  });
  assert.equal(parseArgs(['--flavor', 'internal', '--timeout', '1000']).timeout, 1000);
  for (const args of [
    ['--flavor', 'public'],
    ['--bolum', 'yok'],
    ['--timeout', '-1'],
    ['--bilinmeyen', '1'],
    ['--adb'],
  ]) {
    assert.throws(() => parseArgs(args), { name: 'UsageError' }, args.join(' '));
  }
});

test('the showcase is opened with motion off and the address quoted for the device shell', () => {
  const args = openArgs({ flavor: 'dev', bolum: 'renkler' }, 'gece', '200');
  assert.equal(
    args.at(-2),
    "'mutalaa-dev://ayarlar/gelistirici/vitrin?tema=gece&boyut=200&bolum=renkler&hareket=azalt&denetim=gizli'",
  );
  assert.equal(args.at(-1), 'app.mutalaa.dev');
});

test('a mark is found as resource id or as description, not as a part of another', () => {
  const mark = readyMark('kagit', '8');
  assert.ok(hasMark(`<node content-desc="${mark}" />`, mark));
  assert.ok(hasMark(`<node resource-id="app.mutalaa.dev:id/${mark}" />`, mark));
  assert.ok(!hasMark(`<node content-desc="${mark}0" />`, mark));
  assert.ok(!hasMark('<node />', mark));
});

test('nine pictures are taken, each after its own mark', async () => {
  const { run, calls } = device({ delay: 2 });
  const saved = [];
  const names = await captureAll(parseArgs([]), {
    run,
    ...clock(),
    save: (name, bytes) => saved.push([name, bytes.toString()]),
  });
  assert.equal(names.length, THEMES.length * SIZES.length);
  assert.deepEqual(
    saved.map(([name]) => name),
    names,
  );
  assert.ok(saved.every(([, bytes]) => bytes === 'resim'));
  assert.ok(names.includes('gece-200.png'));
  // Three dumps per screen: the mark shows at the third.
  assert.equal(calls.filter((call) => call.includes('uiautomator')).length, 27);
});

test('another section does not overwrite the nine pictures', async () => {
  const { run } = device({ delay: 0 });
  const names = await captureAll(parseArgs(['--bolum', 'renkler']), {
    run,
    ...clock(),
    save: () => {},
  });
  assert.ok(names.includes('renkler-gece-200.png'));
  assert.ok(!names.includes('gece-200.png'));
});

test('without the mark no picture is taken and the script fails', async () => {
  const { run, calls } = device({ silent: true });
  const saved = [];
  await assert.rejects(
    captureAll(parseArgs(['--timeout', '2000']), {
      run,
      ...clock(),
      save: (name) => saved.push(name),
    }),
    /vitrin-hazir-kagit-varsayilan/,
  );
  assert.deepEqual(saved, []);
  assert.ok(!calls.some((call) => call.includes('screencap')));
});

test('a failing dump is retried until the time is over', async () => {
  let dumps = 0;
  const run = async (args) => {
    if (args.includes('uiautomator')) dumps += 1;
    return { code: 1, stdout: Buffer.alloc(0), stderr: 'no' };
  };
  await assert.rejects(waitForMark({ run, ...clock() }, 'isaret', 1000));
  assert.equal(dumps, 3);
});
