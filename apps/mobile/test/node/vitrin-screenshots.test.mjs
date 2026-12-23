// Tests for scripts/vitrin-screenshots.mjs with a fake adb (A22.6); adb is never started.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  captureAll,
  endMark,
  hasMark,
  isPictureOf,
  openArgs,
  parseArgs,
  readyMark,
  SIZES,
  swipeArgs,
  THEMES,
  waitForMark,
} from '../../scripts/vitrin-screenshots.mjs';

const ok = (text = '') => ({ code: 0, stdout: Buffer.from(text, 'utf8'), stderr: '' });

/** A clock that moves only when the script waits. */
function clock() {
  let time = 0;
  return { now: () => time, wait: async (ms) => void (time += ms) };
}

/**
 * A device that shows the screen it was last asked to open, after `delay` dumps. Its section is `screens(size)`
 * screens long; the end mark is in the tree on the last one. `stuck`: a swipe does not move it.
 */
function device({
  delay = 0,
  silent = false,
  screens = () => 1,
  stuck = false,
  opening = 'Status: ok',
  brokenDumps = [],
} = {}) {
  const calls = [];
  let shown = { theme: '', size: '', page: 1 };
  let dumps = 0;
  const run = async (args) => {
    calls.push(args.join(' '));
    if (args.includes('wm')) return ok('Physical size: 1080x2400\n');
    if (args.includes('start')) {
      const [, theme, size] = /tema=([a-z]+)&boyut=([a-z0-9]+)/.exec(args.join(' '));
      shown = { theme, size, page: 1 };
      dumps = 0;
      return ok(opening);
    }
    if (args.includes('swipe') && !stuck) shown.page += 1;
    if (args.includes('uiautomator')) dumps += 1;
    if (args.includes('cat')) {
      // A dump that failed with exit code 0: what `cat` finds is not a tree.
      if (brokenDumps.includes(dumps))
        return ok('cat: mutalaa-vitrin.xml: No such file or directory');
      const ready = !silent && dumps > delay ? readyMark(shown.theme, shown.size) : 'baska';
      const end = shown.page >= screens(shown.size) ? endMark(shown.theme, shown.size) : '';
      return ok(`<node content-desc="${ready}" /><node content-desc="${end}" />`);
    }
    if (args.includes('screencap')) return ok(`resim ${shown.theme} ${shown.size} ${shown.page}`);
    return ok();
  };
  return { run, calls };
}

/** Runs the script against the fake device and keeps what it saved. */
async function capture(fake, args = []) {
  const saved = [];
  const names = await captureAll(parseArgs(args), {
    run: fake.run,
    ...clock(),
    save: (name, bytes) => saved.push([name, bytes.toString()]),
  });
  return { names, saved };
}

const swipes = (calls) => calls.filter((call) => call.includes('input swipe'));

test('the options have defaults and are checked', () => {
  assert.deepEqual(parseArgs([]), {
    flavor: 'dev',
    bolum: 'tipografi',
    hedefler: 'kapali',
    timeout: 30000,
    adb: 'adb',
  });
  assert.equal(parseArgs(['--flavor', 'internal', '--timeout', '1000']).timeout, 1000);
  for (const args of [
    ['--flavor', 'public'],
    ['--bolum', 'yok'],
    ['--hedefler', 'evet'],
    ['--timeout', '-1'],
    ['--bilinmeyen', '1'],
    ['--adb'],
  ]) {
    assert.throws(() => parseArgs(args), { name: 'UsageError' }, args.join(' '));
  }
});

test('the showcase is opened with motion off and the address quoted for the device shell', () => {
  const args = openArgs({ flavor: 'dev', bolum: 'renkler' }, 'gece', '200', '7');
  assert.equal(
    args.at(-2),
    "'mutalaa-dev://ayarlar/gelistirici/vitrin?tema=gece&boyut=200&bolum=renkler&hareket=azalt&denetim=gizli&tur=7'",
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

test('the swipe stays inside the screen and takes the size that was set', () => {
  assert.deepEqual(swipeArgs('Physical size: 1080x2400\n').slice(2), [
    'swipe',
    '540',
    '1800',
    '540',
    '720',
    '800',
  ]);
  assert.deepEqual(swipeArgs('Physical size: 1080x2400\nOverride size: 720x1600\n').slice(3, 5), [
    '360',
    '1200',
  ]);
  assert.throws(() => swipeArgs('error: no devices'), /Ekran boyutu okunamadi/);
});

test('nine views are taken, each after its own mark', async () => {
  const fake = device({ delay: 2 });
  const { names, saved } = await capture(fake);
  assert.equal(names.length, THEMES.length * SIZES.length);
  assert.deepEqual(
    saved.map(([name]) => name),
    names,
  );
  assert.ok(names.includes('gece-200.png'));
  assert.deepEqual(saved[0], ['kagit-varsayilan.png', 'resim kagit varsayilan 1']);
  // Three dumps per screen: the mark shows at the third. The section ends on it, so nothing is scrolled.
  assert.equal(fake.calls.filter((call) => call.includes('uiautomator')).length, 27);
  assert.deepEqual(swipes(fake.calls), []);
});

test('a longer section is scrolled to its end mark, one picture per screen', async () => {
  const fake = device({ screens: (size) => (size === '200' ? 3 : 1) });
  const { names, saved } = await capture(fake);
  assert.deepEqual(names.slice(0, 5), [
    'kagit-varsayilan.png',
    'kagit-8.png',
    'kagit-200.png',
    'kagit-200-2.png',
    'kagit-200-3.png',
  ]);
  assert.equal(names.length, 15);
  assert.deepEqual(saved[4], ['kagit-200-3.png', 'resim kagit 200 3']);
  assert.equal(swipes(fake.calls).length, 6);
});

test('every view is opened anew, also when the choices repeat', async () => {
  const fake = device();
  await capture(fake);
  const runs = fake.calls.flatMap((call) => /&tur=([^']+)/.exec(call)?.[1] ?? []);
  assert.equal(new Set(runs).size, 9);
});

test('a dump that gives no tree is read again, without scrolling past the end', async () => {
  // The second dump of each view, the first after the swipe, finds no file.
  const fake = device({ screens: () => 2, brokenDumps: [2] });
  const { names } = await capture(fake);
  assert.equal(names.length, 18);
  assert.equal(swipes(fake.calls).length, 9);
});

test('the frames of the targets can be drawn, under their own names', async () => {
  const fake = device();
  const { names } = await capture(fake, ['--hedefler', 'acik', '--bolum', 'bilesenler']);
  assert.ok(names.includes('bilesenler-hedef-kagit-varsayilan.png'));
  assert.ok(fake.calls.some((call) => call.includes('&hedefler=acik&tur=')));
});

test('old pictures of a view are removed before it is taken again', async () => {
  const order = [];
  await captureAll(parseArgs([]), {
    run: device().run,
    ...clock(),
    save: (name) => order.push(name),
    clear: (base) => order.push(`sil ${base}`),
  });
  assert.deepEqual(order.slice(0, 4), [
    'sil kagit-varsayilan',
    'kagit-varsayilan.png',
    'sil kagit-8',
    'kagit-8.png',
  ]);
  assert.ok(isPictureOf('kagit-8', 'kagit-8.png'));
  assert.ok(isPictureOf('kagit-8', 'kagit-8-12.png'));
  assert.ok(!isPictureOf('kagit-8', 'kagit-80.png'));
  assert.ok(!isPictureOf('kagit-8', 'renkler-kagit-8.png'));
});

test('a screen that does not scroll fails instead of repeating its picture', async () => {
  const fake = device({ screens: () => 2, stuck: true });
  await assert.rejects(capture(fake), /Ekran kaymiyor/);
});

test('a section without an end fails after a fixed number of screens', async () => {
  const fake = device({ screens: () => Infinity });
  await assert.rejects(capture(fake), /40 ekranda/);
  assert.equal(swipes(fake.calls).length, 39);
});

test('an error of am start stops the script although adb ends with 0', async () => {
  const fake = device({ opening: 'Error: Activity not started, unable to resolve Intent' });
  await assert.rejects(capture(fake), /Vitrin acilamadi/);
  assert.ok(!fake.calls.some((call) => call.includes('screencap')));
});

test('another section does not overwrite the nine views', async () => {
  const { names } = await capture(device(), ['--bolum', 'renkler']);
  assert.ok(names.includes('renkler-gece-200.png'));
  assert.ok(!names.includes('gece-200.png'));
});

test('without the mark no picture is taken and the script fails', async () => {
  const fake = device({ silent: true });
  const saved = [];
  await assert.rejects(
    captureAll(parseArgs(['--timeout', '2000']), {
      run: fake.run,
      ...clock(),
      save: (name) => saved.push(name),
    }),
    /vitrin-hazir-kagit-varsayilan/,
  );
  assert.deepEqual(saved, []);
  assert.ok(!fake.calls.some((call) => call.includes('screencap')));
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
