// Memory of the app while the 604 pages are toured (A26.1 item 8; Mobil mimari 9). The user runs it with a phone on
// adb, starts the tour on the phone ("Mushaf A sınaması") and stops it with Ctrl+C.
//
//   node apps/mobile/scripts/olcum-bellek.mjs [--flavor dev|internal|public] [--ara 2000] [--adb adb]
//
// It reads TOTAL PSS of `adb shell dumpsys meminfo <package>` every two seconds. The list goes to
// .tmp/a26/bellek-<time>.csv; the mean, the P95 (nearest rank) and the peak are written at the end. The times are UTC,
// as in the report of the screen, so that the end of each tour is found again in the list. The phone also needs time
// to answer: a reading may come later than asked.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { isMain, repoRoot, runCli, UsageError } from './lib/repo.mjs';

/** Package of each build (app.config.ts). */
const PACKAGES = {
  dev: 'app.mutalaa.dev',
  internal: 'app.mutalaa.internal',
  public: 'app.mutalaa',
};
/** Largest values of Mobil mimari 9, in MB. */
const LIMITS = { mean: 200, p95: 250, peak: 300 };

export function parseArgs(args) {
  const options = { flavor: 'dev', ara: 2000, adb: 'adb' };
  for (let index = 0; index < args.length; index += 2) {
    const [name, value] = [args[index], args[index + 1]];
    const key = name.replace(/^--/, '');
    if (!name.startsWith('--') || !Object.hasOwn(options, key) || value === undefined) {
      throw new UsageError(`Bilinmeyen ya da degersiz secenek: ${name}`);
    }
    options[key] = key === 'ara' ? Number(value) : value;
  }
  if (!Object.hasOwn(PACKAGES, options.flavor)) {
    throw new UsageError('--flavor dev, internal ya da public olmali.');
  }
  if (!Number.isInteger(options.ara) || options.ara < 100) {
    throw new UsageError('--ara milisaniye olarak en az 100 olmali.');
  }
  return options;
}

/**
 * TOTAL PSS in kB; null when the output has none (the app does not run). Android 12 and later name it in the summary,
 * older ones only have "TOTAL:" there. RSS, swap and the Java heap are other numbers.
 */
export function totalPss(output) {
  const summary =
    /\bTOTAL PSS:\s+([0-9]+)/.exec(output) ??
    /^\s*TOTAL:\s+([0-9]+)/m.exec(output) ??
    /^\s*TOTAL\s+([0-9]+)/m.exec(output);
  return summary === null ? null : Number(summary[1]);
}

/** Mean, P95 by the nearest rank and peak, in MB; null without a value. */
export function summarize(kilobytes) {
  if (kilobytes.length === 0) return null;
  const sorted = kilobytes.map((value) => value / 1024).sort((a, b) => a - b);
  return {
    count: sorted.length,
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    p95: sorted[Math.ceil(0.95 * sorted.length) - 1],
    peak: sorted.at(-1),
  };
}

export function summaryLines(kilobytes) {
  const result = summarize(kilobytes);
  if (result === null) return ['Hic olcum yok: uygulama acik degildi ya da adb telefonu gormedi.'];
  const line = (name, key) =>
    `${name}: ${result[key].toFixed(1)} MB (sinir ${LIMITS[key]} MB, ${result[key] <= LIMITS[key] ? 'gecti' : 'kaldi'})`;
  return [
    `Olcum sayisi: ${result.count}`,
    line('Ortalama', 'mean'),
    line('P95', 'p95'),
    line('Tepe', 'peak'),
  ];
}

async function main(args) {
  const { flavor, ara, adb } = parseArgs(args);
  const name = PACKAGES[flavor];
  const read = () => {
    const result = spawnSync(adb, ['shell', 'dumpsys', 'meminfo', name], {
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
    });
    if (result.error) throw new Error(`adb baslatilamadi: ${result.error.message}`);
    // Ctrl+C reaches adb as well; the loop then ends by itself.
    return result.status === 0 ? totalPss(result.stdout) : null;
  };

  const folder = resolve(repoRoot, '.tmp', 'a26');
  mkdirSync(folder, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = resolve(folder, `bellek-${stamp}.csv`);
  writeFileSync(file, 'zaman_utc,total_pss_kb\n');
  console.log(`${name} dinleniyor; bitirmek icin Ctrl+C.`);

  const values = [];
  const stopped = new AbortController();
  process.once('SIGINT', () => stopped.abort());
  while (!stopped.signal.aborted) {
    const started = Date.now();
    const value = read();
    if (value !== null) {
      values.push(value);
      appendFileSync(file, `${new Date(started).toISOString()},${value}\n`);
      console.log(`${values.length}: ${(value / 1024).toFixed(1)} MB`);
    } else if (!stopped.signal.aborted) {
      console.log('Olcum yok: uygulama acik mi, telefon bagli mi?');
    }
    const rest = Math.max(0, ara - (Date.now() - started));
    await wait(rest, undefined, { signal: stopped.signal }).catch(() => {});
  }
  for (const text of summaryLines(values)) console.log(text);
  console.log(`Liste: ${relative(repoRoot, file).replaceAll('\\', '/')}`);
}

if (isMain(import.meta.url)) await runCli(main);
