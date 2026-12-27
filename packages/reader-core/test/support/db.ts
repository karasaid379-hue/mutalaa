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
