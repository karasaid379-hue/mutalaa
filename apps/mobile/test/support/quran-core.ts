// A synthetic `core` with all 6,236 ayahs on 604 pages, made with the real pack DDL, so that a page of the reader can
// be drawn. Every word is made up ("Deneme ..."); no Quran text. Page 1 holds q:1:1-7 and q:2:1-3.
import { ayahIndex } from '@mutalaa/anchors';
import { LINE_LAYOUT, linesOnPage, type SqlExecutor } from '@mutalaa/reader-core';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { sayilar } from '../../../../shared/data/ayet-sayilari.json';
import type { Databases } from '../../src/db/open';

const DDL_DIR = dirname(require.resolve('@mutalaa/content-schema/sql/paketler.json'));

const WORDS = ['Deneme', 'kelime'] as const;
/** Four tokens in front of the first word, as the besmele stands there (K-57 item 2). */
export const BESMELE = 'Deneme bir iki uc';

/** Name of surah 1; surah 2 has none, so that both forms are seen. */
export const SURAH_NAME = 'Deneme A';
export const SURAH_NAME_AR = '\u0628\u062a\u062b';

function create(): DatabaseSync {
  const { turler } = JSON.parse(readFileSync(join(DDL_DIR, 'paketler.json'), 'utf8')) as {
    turler: { core: { ddl: string[] } };
  };
  const db = new DatabaseSync(':memory:');
  for (const file of turler.core.ddl) db.exec(readFileSync(join(DDL_DIR, file), 'utf8'));
  return db;
}

function fill(db: DatabaseSync): void {
  const unit = db.prepare(
    `INSERT INTO unit (anchor, kind, ord, ayah_first, ayah_last, label, text, content_hash)
     VALUES (?, 'ayet', ?, ?, ?, 'Deneme', ?, '')`,
  );
  const word = db.prepare('INSERT INTO quran_word VALUES (?, ?, ?, ?, ?, ?, ?)');
  const anchors: string[] = [];
  db.exec('BEGIN');
  sayilar.forEach((count, s) => {
    const sure = s + 1;
    for (let ayet = 1; ayet <= count; ayet++) {
      const anchor = `q:${sure}:${ayet}`;
      const index = anchors.push(anchor);
      const prefix = ayet === 1 && sure !== 1 && sure !== 9 ? `${BESMELE} ` : '';
      unit.run(anchor, index, index, index, prefix + WORDS.join(' '));
      let start = prefix.length;
      WORDS.forEach((text, i) => {
        word.run(`${anchor}:${i + 1}`, index, i + 1, text, text, start, start + text.length);
        start += text.length + 1;
      });
    }
  });
  const page = db.prepare(
    `INSERT INTO page_map VALUES ('medine-604', NULL, ?, NULL, ?, NULL, ?, NULL)`,
  );
  const lastOf = (no: number) => Math.floor((no * anchors.length) / 604);
  for (let no = 1; no <= 604; no++) {
    page.run(no, `${anchors[lastOf(no - 1)]}:1`, `${anchors[lastOf(no) - 1]}:${WORDS.length}`);
  }
  db.exec(`
    INSERT INTO quran_marker VALUES ('cuz', 1, 'q:1:1', NULL), ('secde', 1, 'q:2:2', 'obligatory'),
      ('cuz', 2, 'q:2:3', NULL);
    INSERT INTO sure VALUES (1, '${SURAH_NAME}', '${SURAH_NAME_AR}', 7, '[]');
  `);
  db.exec('COMMIT');
}

export interface SyntheticCore {
  readonly db: DatabaseSync;
  readonly sql: SqlExecutor;
}

export function syntheticCore(): SyntheticCore {
  const db = create();
  fill(db);
  const values = (params: readonly unknown[] = []) => params as SQLInputValue[];
  return {
    db,
    sql: {
      all: async <Row extends object>(sql: string, params?: readonly unknown[]) =>
        db.prepare(sql).all(...values(params)) as Row[],
      get: async <Row extends object>(sql: string, params?: readonly unknown[]) =>
        (db.prepare(sql).get(...values(params)) as Row | undefined) ?? null,
    },
  };
}

/** A made-up unit of a translation. `attrs` as in the packs: `kapsam` or `birlesik_ile`. */
export interface SyntheticMeal {
  readonly meal: string;
  readonly sure: number;
  readonly ayet: number;
  readonly text: string;
  readonly attrs?: string;
  readonly approved?: boolean;
  /** Last ayah of the unit, for a merged paragraph. */
  readonly last?: number;
}

export function addMeal(core: SyntheticCore, unit: SyntheticMeal): void {
  const { meal, sure, ayet, text, attrs = null, approved = false, last = ayet } = unit;
  const first = ayahIndex(sure, ayet);
  core.db
    .prepare(
      `INSERT INTO unit (anchor, kind, ord, ayah_first, ayah_last, label, text, attrs, content_hash, approved)
       VALUES (?, 'meal', ?, ?, ?, 'Deneme', ?, ?, '', ?)`,
    )
    .run(
      `meal:${meal}:${sure}:${ayet}`,
      first,
      first,
      ayahIndex(sure, last),
      text,
      attrs,
      approved ? 1 : 0,
    );
}

/** A made-up credit of the Quran text. */
export function addCredit(core: SyntheticCore, url: string, credit: string, notice: string): void {
  core.db
    .prepare(`INSERT INTO attribution VALUES ('tanzil-uthmani', 'Deneme kaynak', '1', ?, ?, ?)`)
    .run(url, credit, notice);
}

/** A `core` without a Quran, like the synthetic placeholder of CI. */
export const noQuran: SqlExecutor = { all: async () => [], get: async () => null };

/** What `useDatabases` gives to a screen that reads content only. */
export function databasesOf(sql: SqlExecutor, coreVersion = '2000.1.1'): Databases {
  return { content: { sql, coreVersion } } as unknown as Databases;
}

/** The schema under which the app attaches the word pack (schemaOf). */
export const WORD_SCHEMA = 'p_kelime_kok';

/** Attaches an empty `kelime-kok` pack to the database of a synthetic core, with the DDL of the Publisher. */
export function attachWords(core: SyntheticCore): void {
  const { turler } = JSON.parse(readFileSync(join(DDL_DIR, 'paketler.json'), 'utf8')) as {
    turler: Record<string, { ddl: string[] }>;
  };
  core.db.exec(`ATTACH DATABASE ':memory:' AS ${WORD_SCHEMA}`);
  for (const file of turler['kelime-kok']!.ddl) {
    const ddl = readFileSync(join(DDL_DIR, file), 'utf8');
    core.db.exec(ddl.replace(/^CREATE (TABLE|INDEX) /gm, `CREATE $1 ${WORD_SCHEMA}.`));
  }
}

const AYAH = (line: number, first: string, last: string, mark: string | null = null) =>
  ({ line, kind: 'ayet', sure: null, first, last, mark }) as const;
const HEAD = (line: number, kind: 'sure_adi' | 'besmele', sure: number) =>
  ({ line, kind, sure, first: null, last: null, mark: null }) as const;
const ayahLines = (from: number, ayahs: readonly number[]) =>
  ayahs.map((ayet, i) => AYAH(from + i, `q:2:${ayet}:1`, `q:2:${ayet}:2`));

/**
 * Lines of Mushaf A for the first three pages, over the page map above: 8, 8 and 15 lines. The mark of q:1:2 stands at
 * the start of the line after its ayah.
 */
export const LINES = [
  [
    HEAD(1, 'sure_adi', 1),
    AYAH(2, 'q:1:1:1', 'q:1:2:2'),
    AYAH(3, 'q:1:3:1', 'q:1:4:2', 'q:1:2'),
    AYAH(4, 'q:1:5:1', 'q:1:7:1'),
    AYAH(5, 'q:1:7:2', 'q:1:7:2'),
    HEAD(6, 'sure_adi', 2),
    HEAD(7, 'besmele', 2),
    AYAH(8, 'q:2:1:1', 'q:2:3:2'),
  ],
  [
    ...ayahLines(1, [4, 5, 6, 7, 8, 9]),
    AYAH(7, 'q:2:10:1', 'q:2:11:2'),
    AYAH(8, 'q:2:12:1', 'q:2:13:2'),
  ],
  [
    ...[14, 15, 16, 17, 18].flatMap((ayet, i) =>
      [1, 2].map((no) => AYAH(2 * i + no, `q:2:${ayet}:${no}`, `q:2:${ayet}:${no}`)),
    ),
    ...ayahLines(11, [19, 20, 21, 22, 23]),
  ],
] as const;

/**
 * Lines for all 604 pages and the identity of the layout, so that Mushaf A is offered. A page without LINES has headings
 * only.
 */
export function completeLines(core: SyntheticCore): void {
  addPageLines(core);
  const heading = core.db.prepare(
    "INSERT INTO page_line VALUES (?, ?, 'sure_adi', 114, NULL, NULL, NULL, 0, NULL)",
  );
  core.db.exec('BEGIN');
  for (let page = LINES.length + 1; page <= 604; page++) {
    for (let line = 1; line <= linesOnPage(page); line++) heading.run(page, line);
  }
  core.db.exec('COMMIT');
  const { layout, source, source_commit, font_sha256, font_wght, text_rule } = LINE_LAYOUT;
  core.db
    .prepare(
      "INSERT INTO page_layout VALUES (1, ?, ?, ?, ?, ?, '15.0.0', 'rtl', 'Arab', 'ar', '[]', ' ', ?)",
    )
    .run(layout, source, source_commit, font_sha256, font_wght, text_rule);
}

/** Writes LINES to the `page_line` table of a synthetic core. */
export function addPageLines(core: SyntheticCore): void {
  const insert = core.db.prepare('INSERT INTO page_line VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)');
  LINES.forEach((lines, i) =>
    lines.forEach(({ line, kind, sure, first, last, mark }) =>
      insert.run(i + 1, line, kind, sure, first, last, mark, kind === 'ayet' ? 12_000 : null),
    ),
  );
}
