// Tests for scripts/olcum-bellek.mjs (A26.1): what it reads out of dumpsys and how it sums up; adb is never started.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs, summarize, summaryLines, totalPss } from '../../scripts/olcum-bellek.mjs';

const HEAD = `Applications Memory Usage (in Kilobytes):
Uptime: 1000 Realtime: 1000

** MEMINFO in pid 1234 [app.mutalaa.dev] **
                   Pss  Private  Private  SwapPss      Rss     Heap     Heap     Heap
                 Total    Dirty    Clean    Dirty    Total     Size    Alloc     Free
  Native Heap    90001    90000        1       22    91000   120000   100000    20000
        TOTAL   250001   200000    30000       44   350000   160000   130000    30000

 App Summary
                       Pss(KB)                        Rss(KB)
           Java Heap:    21000                          30000
`;

test('takes TOTAL PSS of the summary, not the RSS and not the heap', () => {
  const now = `${HEAD}
           TOTAL PSS:   250002            TOTAL RSS:   350000       TOTAL SWAP PSS:       44
`;
  assert.equal(totalPss(now), 250002);
  assert.equal(totalPss(now.replaceAll('\n', '\r\n')), 250002);
});

test('reads the summary of an older Android, and the table when there is no summary', () => {
  assert.equal(
    totalPss(`${HEAD}\n               TOTAL:   250003       TOTAL SWAP PSS:       44\n`),
    250003,
  );
  assert.equal(totalPss(HEAD), 250001);
});

test('an app that does not run has no value', () => {
  assert.equal(totalPss('No process found for: app.mutalaa.dev\n'), null);
  assert.equal(totalPss(''), null);
});

test('mean, P95 by the nearest rank and peak, in MB', () => {
  const values = Array.from({ length: 20 }, (_, i) => (20 - i) * 1024);
  assert.deepEqual(summarize(values), { count: 20, mean: 10.5, p95: 19, peak: 20 });
  assert.deepEqual(summarize([2048]), { count: 1, mean: 2, p95: 2, peak: 2 });
  assert.equal(summarize([]), null);
});

test('the summary compares with the limits', () => {
  const lines = summaryLines([190 * 1024, 301 * 1024]);
  assert.match(lines[1], /^Ortalama: 245\.5 MB .*kaldi/);
  assert.match(lines[3], /^Tepe: 301\.0 MB \(sinir 300 MB, kaldi\)$/);
  assert.match(summaryLines([1024])[3], /gecti/);
  assert.match(summaryLines([])[0], /^Hic olcum yok/);
});

test('arguments', () => {
  assert.deepEqual(parseArgs([]), { flavor: 'dev', ara: 2000, adb: 'adb' });
  assert.deepEqual(parseArgs(['--flavor', 'internal', '--ara', '500']), {
    flavor: 'internal',
    ara: 500,
    adb: 'adb',
  });
  for (const args of [
    ['--flavor', 'yok'],
    ['--ara', '1'],
    ['--ara', 'x'],
    ['--yok', '1'],
    ['--adb'],
  ]) {
    assert.throws(() => parseArgs(args), { name: 'UsageError' });
  }
});
