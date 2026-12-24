// Tests for the user.db schema (A23.2): the sync columns, the constraints and the indexes of Kullanici verisi 2.
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describe, expect, it } from 'vitest';
import { outbox, syncedTables, syncState } from '../src/user/index.js';

const SYNC_COLUMNS = ['id', 'hlc', 'updated_at', 'deleted_at', 'base_version', 'device_id'];

describe('user.db schema', () => {
  it('lists the nine synced tables under their SQL names', () => {
    const names = Object.values(syncedTables).map((table) => getTableConfig(table).name);
    expect(names).toEqual(Object.keys(syncedTables));
    expect([...names].sort()).toEqual([
      'bookmark',
      'collection',
      'hatim',
      'hatim_page',
      'highlight',
      'note',
      'reading_position',
      'setting',
      'vocab',
    ]);
  });

  it.each(Object.entries(syncedTables))('%s carries the six sync columns', (_name, table) => {
    const columns = new Map(getTableConfig(table).columns.map((column) => [column.name, column]));
    for (const name of SYNC_COLUMNS) expect(columns.has(name), name).toBe(true);
    expect(columns.get('id')!.primary).toBe(true);
    expect(columns.get('hlc')!.notNull).toBe(true);
    expect(columns.get('updated_at')!.notNull).toBe(true);
    expect(columns.get('deleted_at')!.notNull).toBe(false);
    expect(columns.get('base_version')!.default).toBe(0);
    expect(columns.get('device_id')!.notNull).toBe(true);
  });

  it('applies every unique index to the rows that are not deleted', () => {
    const unique = Object.values(syncedTables).flatMap((table) => {
      const { columns, indexes, uniqueConstraints } = getTableConfig(table);
      expect(uniqueConstraints).toEqual([]);
      expect(columns.filter((column) => column.isUnique)).toEqual([]);
      return indexes.filter((index) => index.config.unique);
    });
    expect(unique.map((index) => index.config.name).sort()).toEqual([
      'reading_position_device_context',
      'setting_key',
      'vocab_key',
    ]);
    for (const index of unique) expect(index.config.where).toBeDefined();
  });

  it('keeps the local tables free of sync columns', () => {
    for (const table of [outbox, syncState]) {
      const names = getTableConfig(table).columns.map((column) => column.name);
      expect(names).not.toContain('base_version');
      expect(names).not.toContain('device_id');
    }
  });
});
