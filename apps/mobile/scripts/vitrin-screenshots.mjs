// Screenshots of the design showcase for the visual acceptance (A22.6, İ-31). The user runs it: an emulator or a
// phone is connected and the dev build is open and connected to Metro.
//
//   node scripts/vitrin-screenshots.mjs [--flavor dev|internal] [--bolum tipografi] [--timeout 30000] [--adb adb]
//
// Nine pictures (three themes × three sizes) go to .tmp/vitrin/<tema>-<boyut>.png; with another --bolum than
// tipografi the name starts with the section. A picture shows the top of the section, without the controls. It is
// taken only after the ready mark of the showcase is in the accessibility tree; without it the script stops with exit code 1.
import { mkdirSync, writeFileSync } from 'node:fs';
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

export const readyMark = (theme, size) => `vitrin-hazir-${theme}-${size}`;

export function parseArgs(args) {
  const options = { flavor: 'dev', bolum: 'tipografi', timeout: 30_000, adb: 'adb' };
  for (let index = 0; index < args.length; index += 2) {
    const [name, value] = [args[index], args[index + 1]];
    const key = name.replace(/^--/, '');
    if (!name.startsWith('--') || !(key in options) || value === undefined) {
      throw new UsageError(`Bilinmeyen ya da degersiz secenek: ${name}`);
    }
    options[key] = key === 'timeout' ? Number(value) : value;
  }
  if (!(options.flavor in BUILDS)) throw new UsageError('--flavor dev ya da internal olmali.');
  if (!SECTIONS.includes(options.bolum)) {
    throw new UsageError(`--bolum sunlardan biri olmali: ${SECTIONS.join(', ')}`);
  }
  if (!Number.isInteger(options.timeout) || options.timeout <= 0) {
    throw new UsageError('--timeout milisaniye olarak pozitif bir sayi olmali.');
  }
  return options;
}

/** The arguments of `adb shell` that open the showcase. The device shell reads them, so the address is quoted. */
export function openArgs({ flavor, bolum }, theme, size) {
  const { id, scheme } = BUILDS[flavor];
  // Motion off: a running animation can keep uiautomator waiting for the screen to settle.
  const address = `${scheme}://ayarlar/gelistirici/vitrin?tema=${theme}&boyut=${size}&bolum=${bolum}&hareket=azalt&denetim=gizli`;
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

/** Polls the accessibility tree until the mark is there; throws after `timeout` milliseconds. */
export async function waitForMark({ run, wait, now }, mark, timeout) {
  const end = now() + timeout;
  for (;;) {
    // A dump fails while the screen is changing; that is another reason to try again.
    const dumped = await run(['shell', 'uiautomator', 'dump', DUMP]);
    if (dumped.code === 0) {
      const tree = await run(['exec-out', 'cat', DUMP]);
      if (tree.code === 0 && hasMark(tree.stdout.toString('utf8'), mark)) return;
    }
    if (now() >= end) throw new Error(`Hazir isareti ${timeout} ms icinde gorunmedi: ${mark}`);
    await wait(POLL_MS);
  }
}

/** Takes the nine pictures and returns their names. */
export async function captureAll(options, { run, wait, now, save }) {
  const saved = [];
  for (const theme of THEMES) {
    for (const size of SIZES) {
      const mark = readyMark(theme, size);
      // An old dump must not answer for this screen.
      await run(['shell', 'rm', '-f', DUMP]);
      await must(run, openArgs(options, theme, size));
      await waitForMark({ run, wait, now }, mark, options.timeout);
      const picture = await must(run, ['exec-out', 'screencap', '-p']);
      // The nine pictures of the type section keep the short name (A22.6).
      const section = options.bolum === 'tipografi' ? '' : `${options.bolum}-`;
      const name = `${section}${theme}-${size}.png`;
      save(name, picture);
      saved.push(name);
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
  });
  console.log(`${saved.length} goruntu alindi.`);
}

if (isMain(import.meta.url)) await runCli(main);
