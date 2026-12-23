// Screenshots of the design showcase for the visual acceptance (A22.6, İ-31). The user runs it: an emulator or a
// phone is connected and the dev build is open and connected to Metro.
//
//   node scripts/vitrin-screenshots.mjs [--flavor dev|internal] [--bolum tipografi] [--hedefler acik]
//     [--timeout 30000] [--adb adb]
//
// Nine views (three themes × three sizes) go to .tmp/vitrin/<tema>-<boyut>.png, without the controls; a section
// longer than the screen is scrolled to its end and the further screens are <tema>-<boyut>-2.png, -3.png, …
// With another --bolum than tipografi the name starts with the section; --hedefler acik draws the frames of the
// 48 dp targets and adds "hedef-". Pictures an earlier run left under the same name are removed. Dialogs, lists and
// popovers are not opened: they are looked at by hand. A view is taken only after the ready mark
// of the showcase is in the accessibility tree, and is complete only when its end mark is; otherwise the script
// stops with exit code 1.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { isMain, repoRoot, runCli, UsageError } from './lib/repo.mjs';

export const THEMES = ['kagit', 'ahar', 'gece'];
export const SIZES = ['varsayilan', '8', '200'];
const SECTIONS = ['renkler', 'tipografi', 'okuyucu', 'bilesenler', 'motifler'];
/** Package and scheme of the two builds that hold the showcase (app.config.ts). */
const BUILDS = {
  dev: { id: 'app.mutalaa.dev', scheme: 'mutalaa-dev' },
  internal: { id: 'app.mutalaa.internal', scheme: 'mutalaa-internal' },
};
const DUMP = '/sdcard/mutalaa-vitrin.xml';
const POLL_MS = 500;
/** Time for a scrolled screen to come to rest. */
const SETTLE_MS = 1000;
/** A section is not expected to be longer than this many screens. */
const MAX_PAGES = 40;

export const readyMark = (theme, size) => `vitrin-hazir-${theme}-${size}`;
/** At the end of the scrolled content, so it is in the tree only once it has been scrolled to. */
export const endMark = (theme, size) => `vitrin-son-${theme}-${size}`;

export function parseArgs(args) {
  const options = {
    flavor: 'dev',
    bolum: 'tipografi',
    hedefler: 'kapali',
    timeout: 30_000,
    adb: 'adb',
  };
  for (let index = 0; index < args.length; index += 2) {
    const [name, value] = [args[index], args[index + 1]];
    const key = name.replace(/^--/, '');
    if (!name.startsWith('--') || !(key in options) || value === undefined) {
      throw new UsageError(`Bilinmeyen ya da degersiz secenek: ${name}`);
    }
    options[key] = key === 'timeout' ? Number(value) : value;
  }
  if (!(options.flavor in BUILDS)) throw new UsageError('--flavor dev ya da internal olmali.');
  if (!['acik', 'kapali'].includes(options.hedefler)) {
    throw new UsageError('--hedefler acik ya da kapali olmali.');
  }
  if (!SECTIONS.includes(options.bolum)) {
    throw new UsageError(`--bolum sunlardan biri olmali: ${SECTIONS.join(', ')}`);
  }
  if (!Number.isInteger(options.timeout) || options.timeout <= 0) {
    throw new UsageError('--timeout milisaniye olarak pozitif bir sayi olmali.');
  }
  return options;
}

/**
 * The arguments of `adb shell` that open the showcase. The device shell reads them, so the address is quoted.
 * `run` differs between two calls, so that the screen starts again (at its top) even with the same choices.
 */
export function openArgs({ flavor, bolum, hedefler }, theme, size, run) {
  const { id, scheme } = BUILDS[flavor];
  // Motion off: a running animation can keep uiautomator waiting for the screen to settle.
  const address = `${scheme}://ayarlar/gelistirici/vitrin?tema=${theme}&boyut=${size}&bolum=${bolum}&hareket=azalt&denetim=gizli${hedefler === 'acik' ? '&hedefler=acik' : ''}&tur=${run}`;
  return [
    'shell',
    'am',
    'start',
    '-W',
    '-a',
    'android.intent.action.VIEW',
    '-d',
    `'${address}'`,
    id,
  ];
}

/** True when a node of the dumped tree carries the mark (as resource id or description). */
export function hasMark(xml, mark) {
  return xml.includes(`"${mark}"`) || xml.includes(`:id/${mark}"`);
}

/** The swipe that scrolls down by less than a screen, from the output of `wm size`. */
export function swipeArgs(wmSize) {
  // A size set by hand is what is on the screen; it is listed after the physical one.
  const [, width, height] = [...wmSize.matchAll(/size: ([0-9]+)x([0-9]+)/g)].at(-1) ?? [];
  if (!width) throw new Error(`Ekran boyutu okunamadi: ${wmSize.trim()}`);
  const [x, from, to] = [width / 2, height * 0.75, height * 0.3].map(Math.round);
  // Slow, so that the screen does not fling past a part of the section.
  return ['shell', 'input', 'swipe', `${x}`, `${from}`, `${x}`, `${to}`, '800'];
}

/** Runs adb without a shell; the output stays binary. */
function adbRunner(adb) {
  return (args) =>
    new Promise((resolvePromise, reject) => {
      const child = spawn(adb, args, { shell: false, windowsHide: true });
      const chunks = [];
      let stderr = '';
      child.stdout.on('data', (chunk) => chunks.push(chunk));
      child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
      child.once('error', (error) => reject(new Error(`adb baslatilamadi: ${error.message}`)));
      child.once('close', (code) => {
        resolvePromise({ code: code ?? 1, stdout: Buffer.concat(chunks), stderr });
      });
    });
}

async function must(run, args) {
  const result = await run(args);
  if (result.code !== 0) {
    throw new Error(`adb ${args.join(' ')} basarisiz (${result.code}): ${result.stderr.trim()}`);
  }
  return result.stdout;
}

/** Polls the accessibility tree until `wanted` accepts it; returns it, or null after `timeout` milliseconds. */
async function pollTree({ run, wait, now }, wanted, timeout) {
  const end = now() + timeout;
  for (;;) {
    // An old dump must not answer for this screen.
    await run(['shell', 'rm', '-f', DUMP]);
    // A dump fails while the screen is changing; that is another reason to try again.
    const dumped = await run(['shell', 'uiautomator', 'dump', DUMP]);
    if (dumped.code === 0) {
      const tree = await run(['exec-out', 'cat', DUMP]);
      const xml = tree.stdout.toString('utf8');
      if (tree.code === 0 && wanted(xml)) return xml;
    }
    if (now() >= end) return null;
    await wait(POLL_MS);
  }
}

/** Waits until the mark is in the accessibility tree; throws after `timeout` milliseconds. */
export async function waitForMark(device, mark, timeout) {
  const tree = await pollTree(device, (xml) => hasMark(xml, mark), timeout);
  if (tree === null) throw new Error(`Hazir isareti ${timeout} ms icinde gorunmedi: ${mark}`);
  return tree;
}

/** `am start` reports most failures in its output and still ends with 0. */
async function open(run, args) {
  const result = await run(args);
  const output = `${result.stdout.toString('utf8')}\n${result.stderr}`;
  if (result.code !== 0 || /^Error/m.test(output)) {
    throw new Error(`Vitrin acilamadi (${result.code}): ${output.trim()}`);
  }
}

const capture = (run) => must(run, ['exec-out', 'screencap', '-p']);

/** True for the pictures of one view: `<base>.png` and `<base>-<page>.png`. */
export const isPictureOf = (base, name) => new RegExp(`^${base}(-[0-9]+)?[.]png$`).test(name);

/** Saves the screen shown and every further one down to the end mark; returns the file names. */
async function captureView(device, { base, tree, ready, end, swipe, timeout, save }) {
  const { run, wait } = device;
  let picture = await capture(run);
  save(`${base}.png`, picture);
  const saved = [`${base}.png`];
  for (let page = 2; !hasMark(tree, end); page += 1) {
    if (page > MAX_PAGES)
      throw new Error(`Bolumun sonuna ${MAX_PAGES} ekranda ulasilamadi: ${end}`);
    await must(run, swipe);
    await wait(SETTLE_MS);
    // The ready mark is outside the scrolled content: a tree without it is not this screen (or not a tree).
    tree = await waitForMark(device, ready, timeout);
    const next = await capture(run);
    if (next.equals(picture)) throw new Error(`Ekran kaymiyor, bolum sonu gorunmedi: ${end}`);
    picture = next;
    save(`${base}-${page}.png`, picture);
    saved.push(`${base}-${page}.png`);
  }
  return saved;
}

/** Takes the nine views and returns the names of their pictures. */
export async function captureAll(options, { run, wait, now, save, clear = () => {} }) {
  const device = { run, wait, now };
  const swipe = swipeArgs((await must(run, ['shell', 'wm', 'size'])).toString('utf8'));
  const stamp = now();
  const saved = [];
  for (const theme of THEMES) {
    for (const size of SIZES) {
      await open(run, openArgs(options, theme, size, `${stamp}-${theme}-${size}`));
      const ready = readyMark(theme, size);
      const tree = await waitForMark(device, ready, options.timeout);
      // The nine views of the type section keep the short name (A22.6).
      const section = options.bolum === 'tipografi' ? '' : `${options.bolum}-`;
      const targets = options.hedefler === 'acik' ? 'hedef-' : '';
      const base = `${section}${targets}${theme}-${size}`;
      // A shorter section than last time must not leave its old further screens behind.
      clear(base);
      saved.push(
        ...(await captureView(device, {
          base,
          tree,
          ready,
          end: endMark(theme, size),
          swipe,
          timeout: options.timeout,
          save,
        })),
      );
    }
  }
  await run(['shell', 'rm', '-f', DUMP]);
  return saved;
}

async function main(args) {
  const options = parseArgs(args);
  const directory = resolve(repoRoot, '.tmp', 'vitrin');
  mkdirSync(directory, { recursive: true });
  const saved = await captureAll(options, {
    run: adbRunner(options.adb),
    wait: (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms)),
    now: () => Date.now(),
    save: (name, bytes) => {
      writeFileSync(resolve(directory, name), bytes);
      console.log(`kaydedildi: .tmp/vitrin/${name}`);
    },
    clear: (base) => {
      for (const name of readdirSync(directory).filter((file) => isPictureOf(base, file))) {
        rmSync(resolve(directory, name));
      }
    },
  });
  console.log(`${saved.length} goruntu alindi.`);
}

if (isMain(import.meta.url)) await runCli(main);
