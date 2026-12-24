// Tests for src/db/user.ts and src/db/write.ts (A23.2; K-56 item 6) on the real SQL of node:sqlite.
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { note, setting, SYNC_STATE_KEYS, syncState } from '@mutalaa/content-schema/user';
import { nodeOfDevice, parseHlc } from '@mutalaa/reader-core';
import { eq } from 'drizzle-orm';
import * as crypto from 'expo-crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { openUserDb, type UserDb } from '../src/db/user';
import { ensureDeviceId, writeUser, type UserWriter } from '../src/db/write';
import { newDocumentRoot, removeDocumentRoots } from './support/expo-file-system';

jest.mock('expo-file-system', () => jest.requireActual('./support/expo-file-system'));
jest.mock('expo-sqlite', () => jest.requireActual('./support/expo-sqlite'));
jest.mock('expo-crypto', () => jest.requireActual('./support/expo-crypto'));

const T = Date.UTC(2026, 11, 24);

let db: UserDb;
let open: UserDb[] = [];

beforeEach(async () => {
  newDocumentRoot();
  db = await openUserDb();
  open.push(db);
});

afterAll(() => {
  for (const each of open) each.$client.closeSync();
  open = [];
  removeDocumentRoots();
});

const state = (key: string) =>
  db.select().from(syncState).where(eq(syncState.key, key)).get()?.value;
const readNote = (id: string) => db.select().from(note).where(eq(note.id, id)).get()!;
const addNote = (body: string, now: number) =>
  writeUser(
    db,
    (w) => w.insert('note', { body }),
    () => now,
  );

describe('openUserDb', () => {
  it('uses WAL, makes the device id once and keeps it', () => {
    const mode = db.$client.prepareSync('PRAGMA journal_mode').executeSync([]).getFirstSync();
    expect(mode).toEqual({ journal_mode: 'wal' });
    const id = state(SYNC_STATE_KEYS.deviceId);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(ensureDeviceId(db)).toBe(id);
  });
});

describe('writeUser', () => {
  it('fills the sync columns of a new row', () => {
    const id = addNote('Deneme notu 1', T);
    const row = readNote(id);
    const deviceId = state(SYNC_STATE_KEYS.deviceId)!;
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(row).toMatchObject({ body: 'Deneme notu 1', baseVersion: 0, deletedAt: null, deviceId });
    expect(row.updatedAt).toBe(T);
    expect(parseHlc(row.hlc)).toEqual({ ms: T, counter: 0, node: nodeOfDevice(deviceId) });
    expect(state(SYNC_STATE_KEYS.hlcLast)).toBe(row.hlc);
  });

  it('takes the random part of the id from getRandomValues', () => {
    const random = jest.spyOn(crypto, 'getRandomValues');
    addNote('Deneme notu 1', T);
    expect(random).toHaveBeenCalledTimes(1);
    random.mockRestore();
    const source = readFileSync(resolve(__dirname, '../src/db/write.ts'), 'utf8');
    expect(source).not.toMatch(/import[^;]*getRandomBytes|getRandomBytes\(/);
  });

  it('keeps base_version when a row of the server is changed or deleted', () => {
    const id = addNote('Deneme notu 1', T);
    db.update(note).set({ baseVersion: 7 }).where(eq(note.id, id)).run();

    const changed = writeUser(
      db,
      (w) => w.update('note', id, { body: 'Deneme notu 2' }),
      () => T + 5,
    );
    expect(changed).toBe(true);
    expect(readNote(id)).toMatchObject({ body: 'Deneme notu 2', baseVersion: 7, updatedAt: T + 5 });

    expect(
      writeUser(
        db,
        (w) => w.remove('note', id),
        () => T + 9,
      ),
    ).toBe(true);
    expect(readNote(id)).toMatchObject({ baseVersion: 7, updatedAt: T + 9, deletedAt: T + 9 });
  });

  it('does not touch a deleted or unknown row', () => {
    const id = addNote('Deneme notu 1', T);
    writeUser(db, (w) => w.remove('note', id));
    expect(writeUser(db, (w) => w.update('note', id, { body: 'Deneme notu 2' }))).toBe(false);
    expect(writeUser(db, (w) => w.remove('note', id))).toBe(false);
    expect(writeUser(db, (w) => w.remove('note', 'yok'))).toBe(false);
    expect(readNote(id).body).toBe('Deneme notu 1');
  });

  it('lets a deleted setting and reading position be added again, but not twice', () => {
    const add = {
      setting: (w: UserWriter) => w.insert('setting', { key: 'deneme.ayar', value: '1' }),
      reading_position: (w: UserWriter) =>
        w.insert('reading_position', {
          context: 'risale:test',
          anchor: 'rn:test:p1',
          view: 'deneme',
        }),
    };
    for (const name of ['setting', 'reading_position'] as const) {
      const first = writeUser(db, add[name]);
      expect(() => writeUser(db, add[name])).toThrow();
      expect(writeUser(db, (w) => w.remove(name, first))).toBe(true);
      expect(writeUser(db, add[name])).not.toBe(first);
    }
  });

  it('never moves updated_at back when the clock of the device does', () => {
    const first = readNote(addNote('Deneme notu 1', T));
    const second = readNote(addNote('Deneme notu 2', T - 86_400_000));
    expect(second.updatedAt).toBe(first.updatedAt);
    expect(second.hlc > first.hlc).toBe(true);
  });

  it('gives every change of one transaction its own clock value', () => {
    const [a, b] = writeUser(
      db,
      (w) => [
        w.insert('note', { body: 'Deneme notu 1' }),
        w.insert('note', { body: 'Deneme notu 2' }),
      ],
      () => T,
    ) as [string, string];
    expect(parseHlc(readNote(a).hlc).counter).toBe(0);
    expect(parseHlc(readNote(b).hlc).counter).toBe(1);
  });

  it('takes back the rows and the clock when a write fails', () => {
    addNote('Deneme notu 1', T);
    const before = state(SYNC_STATE_KEYS.hlcLast);
    expect(() =>
      writeUser(db, (w) => {
        w.insert('note', { body: 'Deneme notu 2' });
        w.insert('setting', { key: 'deneme', value: 'JSON degil' }); // CHECK (json_valid)
      }),
    ).toThrow();
    expect(db.select().from(note).all()).toHaveLength(1);
    expect(db.select().from(setting).all()).toHaveLength(0);
    expect(state(SYNC_STATE_KEYS.hlcLast)).toBe(before);
  });

  it('does not let the writer be used after a task that failed', () => {
    let leaked: UserWriter | undefined;
    expect(() =>
      writeUser(db, (w) => {
        leaked = w;
        throw new Error('Deneme hatasi');
      }),
    ).toThrow('Deneme hatasi');
    expect(() => leaked!.insert('note', { body: 'Deneme notu 1' })).toThrow('eszamanli');
    expect(db.select().from(note).all()).toEqual([]);
  });

  it('refuses an asynchronous task and takes back what it wrote', async () => {
    const clock = state(SYNC_STATE_KEYS.hlcLast);
    let late: Promise<unknown> | undefined;
    const task = (w: UserWriter) =>
      (late = (async () => {
        w.insert('note', { body: 'Deneme notu 1' });
        await Promise.resolve();
        w.insert('note', { body: 'Deneme notu 2' }); // the transaction is over
      })());
    expect(() => writeUser(db, task)).toThrow('eszamanli');
    await expect(late).rejects.toThrow('eszamanli');
    expect(db.select().from(note).all()).toEqual([]);
    expect(state(SYNC_STATE_KEYS.hlcLast)).toBe(clock);
  });
});
