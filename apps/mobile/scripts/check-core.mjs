// Checks the embedded core after fetch-core.mjs and measures the page query of Mushaf A (A26.2; K-59).
//
//   node scripts/check-core.mjs                       assets/db/core.db against core.json and the expected line layout
//   node scripts/check-core.mjs --before-bytes <n>    also: the core may be at most 1 MB larger than <n>
//
// The expected identity and counts come from shared/data/mushaf-a-duzen.json. The download, the signature and the HTTP
// errors belong to fetch-core.mjs. Exit code: 0 passed, 1 a check failed, 2 usage error.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ASSET_DIR } from './fetch-core.mjs';
import { CheckError, isMain, repoRoot, runCli, UsageError } from './lib/repo.mjs';

const MAX_GROWTH_BYTES = 1024 * 1024;
const MAX_QUERY_P95_MS = 10;
const ROUNDS = 3;

export const readLayout = () =>
  JSON.parse(readFileSync(resolve(repoRoot, 'shared', 'data', 'mushaf-a-duzen.json'), 'utf8'));

/** The value at the nearest rank (K-58 item 12). */
export const percentile = (values, share) =>
  [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * share) - 1)];

/** The page_layout row that the expected layout asks for. */
export const layoutRow = (expected) => ({
  id: 1,
  ...Object.fromEntries(
    Object.entries(expected).filter(([key]) => !['version', 'counts', 'features'].includes(key)),
  ),
  features: JSON.stringify(expected.features),
});

/** Differences between the line tables of the database and the expected layout; an empty list means none. */
export function lineProblems(db, expected) {
  const problems = [];
  const { counts } = expected;
  const same = (what, actual, wanted) => {
    if (actual !== wanted) problems.push(`${what}: ${actual}, beklenen ${wanted}`);
  };
  const count = (sql) => db.prepare(sql).get().n;

  const tables = db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('page_line', 'page_layout')",
    )
    .all();
  if (tables.length !== 2) return [`page_line ve page_layout: ${tables.length} tablo, beklenen 2`];

  const layouts = db.prepare('SELECT * FROM page_layout').all();
  same('page_layout satiri', layouts.length, 1);
  for (const [key, value] of Object.entries(layoutRow(expected))) {
    same(`page_layout.${key}`, layouts[0]?.[key], value);
  }

  const kinds = Object.fromEntries(
    db
      .prepare('SELECT kind, count(*) AS n FROM page_line GROUP BY kind')
      .all()
      .map((r) => [r.kind, r.n]),
  );
  same('ayet satiri', kinds.ayet, counts.ayah_lines);
  same('sure basligi', kinds.sure_adi, counts.surah_headers);
  same('besmele satiri', kinds.besmele, counts.basmala_lines);
  same(
    'satir basi isareti',
    count('SELECT count(start_mark_ayah) AS n FROM page_line'),
    counts.marks_at_line_start,
  );
  same('kelime', count('SELECT count(*) AS n FROM quran_word'), counts.words);

  const pages = new Map(
    db
      .prepare(
        'SELECT page, count(*) AS n, min(line) AS first, max(line) AS last FROM page_line GROUP BY page',
      )
      .all()
      .map((row) => [row.page, row]),
  );
  same('sayfa', pages.size, counts.pages);
  for (let page = 1; page <= counts.pages; page++) {
    const lines = counts.short_pages.includes(page)
      ? counts.lines_per_short_page
      : counts.lines_per_page;
    const row = pages.get(page);
    // Unique line numbers (the key) from 1 to n over n rows leave no gap.
    if (row?.n !== lines || row.first !== 1 || row.last !== lines) {
      problems.push(`sayfa ${page}: ${row?.n ?? 0} satir, beklenen ${lines}`);
    }
  }
  return problems;
}

/** Reads every page the way the reader does, `ROUNDS` times, and returns the milliseconds of each read. */
export function measurePages(db, pageCount) {
  const lines = db.prepare('SELECT * FROM page_line WHERE page = ? ORDER BY line');
  const range = db.prepare(`
    SELECT min(w.ayah_index) AS first, max(w.ayah_index) AS last
    FROM page_line l JOIN quran_word w ON w.anchor IN (l.first_word, l.last_word) WHERE l.page = ?`);
  const words = db.prepare(`
    SELECT anchor, ayah_index, word, char_start, char_end FROM quran_word
    WHERE ayah_index BETWEEN ? AND ? ORDER BY ayah_index, word`);
  const texts = db.prepare(`
    SELECT anchor, text FROM unit WHERE kind = 'ayet' AND ayah_first BETWEEN ? AND ? ORDER BY ayah_first`);
  const times = [];
  for (let round = 0; round < ROUNDS; round++) {
    for (let page = 1; page <= pageCount; page++) {
      const start = performance.now();
      const rows = lines.all(page);
      const { first, last } = range.get(page);
      const found = [words.all(first, last), texts.all(first, last)];
      times.push(performance.now() - start);
      if (rows.length === 0 || found.some((list) => list.length === 0)) {
        throw new CheckError(`sayfa ${page}: sorgu bos dondu`);
      }
    }
  }
  return times;
}

function parseArgs(args) {
  if (args.length === 0) return undefined;
  if (args.length === 2 && args[0] === '--before-bytes' && /^[1-9][0-9]*$/.test(args[1]))
    return Number(args[1]);
  throw new UsageError('Kullanim: check-core.mjs [--before-bytes <bayt>]');
}

function main(args) {
  const before = parseArgs(args);
  const info = JSON.parse(readFileSync(join(ASSET_DIR, 'core.json'), 'utf8'));
  const path = join(ASSET_DIR, 'core.db');
  const bytes = readFileSync(path);
  if (bytes.length !== info.size_bytes)
    throw new CheckError(`boyut ${bytes.length}, core.json ${info.size_bytes}`);
  if (createHash('sha256').update(bytes).digest('hex') !== info.sha256)
    throw new CheckError('sha256 tutmadi.');
  console.log(`core ${info.version}: ${info.size_bytes} bayt, sha256 ${info.sha256}`);

  const expected = readLayout();
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const problems = lineProblems(db, expected);
    if (problems.length > 0)
      throw new CheckError(`satir duzeni:\n  ${problems.slice(0, 20).join('\n  ')}`);
    console.log(`satir duzeni tam: ${expected.counts.lines} satir, ${expected.counts.pages} sayfa`);

    const times = measurePages(db, expected.counts.pages);
    const p95 = percentile(times, 0.95);
    const mean = times.reduce((sum, time) => sum + time, 0) / times.length;
    console.log(
      `sayfa sorgusu: ortalama ${mean.toFixed(2)} ms, P95 ${p95.toFixed(2)} ms (${times.length} okuma)`,
    );
    if (p95 > MAX_QUERY_P95_MS)
      throw new CheckError(`sayfa sorgusu P95 siniri ${MAX_QUERY_P95_MS} ms`);
  } finally {
    db.close();
  }

  if (before !== undefined) {
    const growth = info.size_bytes - before;
    console.log(`buyume: ${growth} bayt`);
    if (growth > MAX_GROWTH_BYTES) throw new CheckError(`buyume siniri ${MAX_GROWTH_BYTES} bayt`);
  }
}

if (isMain(import.meta.url)) await runCli(main);
