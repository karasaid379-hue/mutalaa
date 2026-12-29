// Performance of the first rows of the panel (K-58 item 12). Synthetic data with a root as frequent as the most
// frequent one of the Quran: 2,851 words in 1,879 ayahs. Run alone: `pnpm --filter @mutalaa/reader-core run
// test:basarim`.
import { ayahAt, format } from '@mutalaa/anchors';
import { expect, it } from 'vitest';
import { FIRST_ROWS, linkSections, loadLinks, loadRowTexts } from '../../src/index.js';
import { addAyah, attachPack, emptyCore, executorOf } from '../support/db.js';

const OCCURRENCES = 2_851;
const AYAHS = 1_879;
const RUNS = 100;
const LIMIT_MS = 100;

it(`gives the first rows of the most frequent root within ${LIMIT_MS} ms (P95 of ${RUNS})`, async () => {
  const db = emptyCore();
  attachPack(db, 'kelime-kok', 'kk');
  db.exec('BEGIN');
  db.prepare("INSERT INTO kk.root VALUES (1, 'ا ب ت', ?, ?, NULL, NULL)").run(OCCURRENCES, AYAHS);
  db.prepare("INSERT INTO kk.lemma VALUES (10, 'ar', 'ابت', 'ابت', 1, ?, NULL, 0, 'qac')").run(
    OCCURRENCES,
  );
  const morph = db.prepare('INSERT INTO kk.word_morph VALUES (?, 1, 10, NULL, NULL)');
  let words = 0;
  for (let index = 1; index <= AYAHS; index++) {
    const { sure, ayet } = ayahAt(index);
    const anchor = format({ anchor: { t: 'q', sure, ayet } });
    // The first ayahs carry the root twice, so that the words add up.
    const count = index <= OCCURRENCES - AYAHS ? 2 : 1;
    addAyah(db, anchor, index, ['ابت', 'ابت', 'ثجح', 'خدذ', 'رزس']);
    for (let word = 1; word <= count; word++) morph.run(`${anchor}:${word}`);
    words += count;
  }
  db.exec('COMMIT');
  expect(words).toBe(OCCURRENCES);

  const sources = { sql: executorOf(db), xref: ['main', 'kk'], words: 'kk', meal: 'elmalili' };
  const times: number[] = [];
  for (let run = 0; run < RUNS; run++) {
    const start = performance.now();
    const data = await loadLinks(sources, { kind: 'kok', rootId: 1, from: [] });
    const rows = linkSections(data.results).flatMap((section) => section.open.slice(0, FIRST_ROWS));
    await loadRowTexts(sources.sql, rows);
    times.push(performance.now() - start);
    expect(data.results.length).toBe(AYAHS);
  }
  // Nearest rank: the 95th of 100 sorted times.
  const p95 = times.sort((a, b) => a - b)[Math.ceil(RUNS * 0.95) - 1]!;
  console.log(
    `links, most frequent root: P95 ${p95.toFixed(1)} ms, median ${times[49]!.toFixed(1)} ms`,
  );
  expect(p95).toBeLessThanOrEqual(LIMIT_MS);
});
