import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { SqlExecutor, SqlValue } from '../../src/index.js';

/** The SqlExecutor of node:sqlite. Every statement is added to `log`. */
export function executorOf(db: DatabaseSync, log: string[] = []): SqlExecutor {
  const values = (params: readonly SqlValue[] = []) => params as readonly SQLInputValue[];
  return {
    all: async <Row extends object>(sql: string, params?: readonly SqlValue[]) => {
      log.push(sql);
      return db.prepare(sql).all(...values(params)) as Row[];
    },
    get: async <Row extends object>(sql: string, params?: readonly SqlValue[]) => {
      log.push(sql);
      return (db.prepare(sql).get(...values(params)) as Row | undefined) ?? null;
    },
  };
}

const SQL_DIR = dirname(
  createRequire(import.meta.url).resolve('@mutalaa/content-schema/sql/paketler.json'),
);

/** An empty `core` pack in memory, made with the DDL that the Publisher uses. */
export function emptyCore(): DatabaseSync {
  const { turler } = JSON.parse(readFileSync(join(SQL_DIR, 'paketler.json'), 'utf8')) as {
    turler: { core: { ddl: string[] } };
  };
  const db = new DatabaseSync(':memory:');
  for (const file of turler.core.ddl) db.exec(readFileSync(join(SQL_DIR, file), 'utf8'));
  return db;
}

export interface UnitInput {
  anchor: string;
  kind: string;
  text: string;
  ayah?: [number, number];
  attrs?: object;
  approved?: boolean;
  successors?: unknown;
  sentences?: Array<[number, number]>;
}

export function addUnit(db: DatabaseSync, unit: UnitInput): void {
  const json = (value: unknown) => (value === undefined ? null : JSON.stringify(value));
  db.prepare(
    `INSERT INTO unit (anchor, kind, ord, ayah_first, ayah_last, label, text, attrs, sentences,
                       content_hash, approved, successors)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
  ).run(
    unit.anchor,
    unit.kind,
    unit.ayah?.[0] ?? 0,
    unit.ayah?.[0] ?? null,
    unit.ayah?.[1] ?? null,
    unit.anchor,
    unit.text,
    json(unit.attrs ?? {}),
    json(unit.sentences),
    unit.approved === false ? 0 : 1,
    typeof unit.successors === 'string' ? unit.successors : json(unit.successors),
  );
}

/** Adds an ayah of plain words, separated by single spaces; `prefix` is the text before the first word. */
export function addAyah(
  db: DatabaseSync,
  anchor: string,
  index: number,
  words: readonly string[],
  prefix = '',
): void {
  addUnit(db, {
    anchor,
    kind: 'ayet',
    text: prefix + words.join(' '),
    ayah: [index, index],
  });
  let start = Array.from(prefix).length;
  words.forEach((word, i) => {
    const end = start + Array.from(word).length;
    db.prepare('INSERT INTO quran_word VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      `${anchor}:${i + 1}`,
      index,
      i + 1,
      word,
      word,
      start,
      end,
    );
    start = end + 1;
  });
}

/** Attaches an empty pack of one kind, made with the DDL of the Publisher, under `schema`. */
export function attachPack(db: DatabaseSync, kind: 'kelime-kok', schema: string): void {
  const { turler } = JSON.parse(readFileSync(join(SQL_DIR, 'paketler.json'), 'utf8')) as {
    turler: Record<string, { ddl: string[] }>;
  };
  db.exec(`ATTACH DATABASE ':memory:' AS ${schema}`);
  for (const file of turler[kind]!.ddl) {
    const ddl = readFileSync(join(SQL_DIR, file), 'utf8');
    db.exec(ddl.replace(/^CREATE (TABLE|INDEX) /gm, `CREATE $1 ${schema}.`));
  }
}

/** The search row of a unit, as the Publisher writes it. */
export function indexUnit(
  db: DatabaseSync,
  anchor: string,
  columns: { tr_wide?: string; tr_stem?: string; ar_norm?: string },
): void {
  const { rowid } = db.prepare('SELECT rowid FROM unit WHERE anchor = ?').get(anchor) as {
    rowid: number;
  };
  const values = [rowid, columns.tr_wide ?? '', columns.tr_stem ?? '', columns.ar_norm ?? ''];
  for (const table of ['unit_search', 'unit_fts']) {
    db.prepare(`INSERT INTO ${table} (rowid, tr_wide, tr_stem, ar_norm) VALUES (?, ?, ?, ?)`).run(
      ...values,
    );
  }
}

export interface XrefInput {
  src: string;
  dst: string;
  srcSpan?: [number, number];
  dstSpan?: [number, number];
  type: string;
  score?: number;
  confidence?: number;
  approved?: boolean;
  folded?: boolean;
  evidence?: object;
}

let xrefs = 0;

export function addXref(db: DatabaseSync, schema: string, row: XrefInput): void {
  xrefs += 1;
  db.prepare(
    `INSERT INTO ${schema}.xref_idx VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1')`,
  ).run(
    `x${String(xrefs).padStart(6, '0')}`,
    row.src,
    row.srcSpan?.[0] ?? null,
    row.srcSpan?.[1] ?? null,
    row.dst,
    row.dstSpan?.[0] ?? null,
    row.dstSpan?.[1] ?? null,
    row.type,
    row.score ?? 0.6,
    row.confidence ?? row.score ?? 0.6,
    row.approved === true ? 1 : 0,
    row.folded === true ? 1 : 0,
    JSON.stringify(row.evidence ?? {}),
  );
}

const CORE = new URL('../../../../apps/mobile/assets/db/', import.meta.url);

/** True when the real core pack is on this machine: it is not in git, and CI puts a synthetic one there. */
export const hasRealCore = (() => {
  const info = new URL('core.json', CORE);
  if (!existsSync(info) || !existsSync(new URL('core.db', CORE))) return false;
  return (JSON.parse(readFileSync(info, 'utf8')) as { fixture?: boolean }).fixture === false;
})();

export function openRealCore(): DatabaseSync {
  return new DatabaseSync(fileURLToPath(new URL('core.db', CORE)), { readOnly: true });
}
