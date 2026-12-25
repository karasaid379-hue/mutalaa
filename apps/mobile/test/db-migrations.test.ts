// Migration tests (A23.6; Test stratejisi 6): every older schema version, with rows, is opened by the app of today.
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { openDeviceDb } from '../src/db/device';
import { applyMigrations } from '../src/db/migrate';
import deviceMigrations from '../src/db/migrations/device/migrations';
import userMigrations from '../src/db/migrations/user/migrations';
import { dbDir, nativePath } from '../src/db/paths';
import { openUserDb } from '../src/db/user';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));

const FIXTURES = join(__dirname, 'fixtures', 'db');
const MIGRATIONS = 'SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at';

const databases = {
  user: { migrations: userMigrations, open: openUserDb },
  device: { migrations: deviceMigrations, open: openDeviceDb },
} as const;
type Name = keyof typeof databases;
const NAMES = Object.keys(databases) as Name[];

type Row = Record<string, unknown>;
const all = (db: SQLiteDatabase, sql: string) =>
  (db as unknown as { prepareSync(sql: string): { executeSync(): { getAllSync(): Row[] } } })
    .prepareSync(sql)
    .executeSync()
    .getAllSync()
    .map((row) => ({ ...row }));

const rawOpen = (name: Name) => openDatabaseSync(`${name}.db`, {}, nativePath(dbDir()));

/** Leaves the database file of a fixture where the app looks for it. */
function restore(name: Name, tag: string): void {
  const db = rawOpen(name);
  db.execSync(readFileSync(join(FIXTURES, `${name}-${tag}.sql`), 'utf8'));
  db.closeSync();
}

/** The whole content: schema, rows of every table, migration table. */
function snapshot(db: SQLiteDatabase) {
  const schema = all(db, 'SELECT type, name, sql FROM sqlite_master ORDER BY type, name');
  const tables = schema.filter(({ type }) => type === 'table').map(({ name }) => String(name));
  return {
    schema,
    rows: Object.fromEntries(
      tables.map((table) => [table, all(db, `SELECT * FROM "${table}" ORDER BY rowid`)]),
    ),
  };
}

/** The indexes as SQLite wrote them down, with their conditions. */
const indexesOf = (db: SQLiteDatabase) =>
  all(
    db,
    "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name",
  );

const columnsOf = (db: SQLiteDatabase) =>
  Object.fromEntries(
    all(
      db,
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_\\_%' ESCAPE '\\'",
    ).map(({ name }) => [name, all(db, `PRAGMA table_info("${String(name)}")`)]),
  );

beforeEach(() => {
  newDocumentRoot();
});
afterAll(removeDocumentRoots);

describe.each(NAMES)('%s.db', (name) => {
  const { migrations, open } = databases[name];
  const tags = migrations.journal.entries.map((entry: { tag: string }) => entry.tag);

  it('has a fixture for every schema version', () => {
    const files = readdirSync(FIXTURES).filter((file) => file.startsWith(`${name}-`));
    expect(files.sort()).toEqual(tags.map((tag: string) => `${name}-${tag}.sql`).sort());
  });

  it.each(tags)('keeps the rows of %s and reaches the schema of a new install', async (tag) => {
    restore(name, tag);
    const old = rawOpen(name);
    const before = snapshot(old).rows;
    old.closeSync();
    expect(Object.values(before).flat().length).toBeGreaterThan(3);

    const upgraded = (await open()).$client;
    const after = snapshot(upgraded).rows;
    for (const [table, rows] of Object.entries(before)) {
      if (table === '__drizzle_migrations') continue;
      // A migration may add columns; the old values stay.
      expect(after[table]).toHaveLength(rows.length);
      rows.forEach((row, index) => expect(after[table]?.[index]).toMatchObject(row));
    }
    expect(after.__drizzle_migrations).toHaveLength(tags.length);
    const columns = columnsOf(upgraded);
    const indexes = indexesOf(upgraded);
    upgraded.closeSync();

    newDocumentRoot();
    const fresh = (await open()).$client;
    expect(columns).toEqual(columnsOf(fresh));
    expect(indexes).toEqual(indexesOf(fresh));
    fresh.closeSync();
  });

  const next = (sql: string) => {
    const last = migrations.journal.entries.at(-1)!;
    const idx = last.idx + 1;
    return {
      journal: {
        ...migrations.journal,
        entries: [
          ...migrations.journal.entries,
          { ...last, idx, when: last.when + 1, tag: 'sonraki' },
        ],
      },
      migrations: { ...migrations.migrations, [`m${String(idx).padStart(4, '0')}`]: sql },
    };
  };
  const table = name === 'user' ? 'note' : 'installed_pack';
  const lastTag = tags.at(-1)!;

  it('applies the next migration to the rows that are there', async () => {
    restore(name, lastTag);
    const db = rawOpen(name);
    const before = snapshot(db).rows[table]!;
    await applyMigrations(
      drizzle(db),
      next(
        `ALTER TABLE ${table} ADD COLUMN deneme text;\n--> statement-breakpoint\nUPDATE ${table} SET deneme = 'yeni';`,
      ),
      name,
    );
    expect(all(db, `SELECT * FROM ${table} ORDER BY rowid`)).toEqual(
      before.map((row) => ({ ...row, deneme: 'yeni' })),
    );
    expect(all(db, MIGRATIONS)).toHaveLength(tags.length + 1);
    db.closeSync();
  });

  it('leaves the schema, the rows and the migration table alone when a migration fails', async () => {
    restore(name, lastTag);
    const db = rawOpen(name);
    const before = snapshot(db);
    const broken = next(
      [
        'CREATE TABLE deneme (id text);',
        `ALTER TABLE ${table} ADD COLUMN deneme text;`,
        `DELETE FROM ${table};`,
        'INSERT INTO olmayan_tablo VALUES (1);',
      ].join('\n--> statement-breakpoint\n'),
    );
    await expect(applyMigrations(drizzle(db), broken, name)).rejects.toMatchObject({
      code: 'migration_failed',
      detail: { database: name },
    });
    expect(snapshot(db)).toEqual(before);
    // The connection is usable again: no transaction is left open.
    await applyMigrations(drizzle(db), migrations, name);
    expect(snapshot(db)).toEqual(before);
    db.closeSync();
  });
});
