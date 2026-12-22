// Tests for the logic of the developer screen's module checks (A21.3), with fake modules.
import { describe, expect, it } from '@jest/globals';

import {
  checkKv,
  checkModule,
  checkSqlite,
  checkStyledSize,
  checkUpdates,
  type CheckedDatabase,
  type CheckedStore,
} from '../src/features/dev-tools/native-checks';

function store(overrides: Partial<CheckedStore> = {}): CheckedStore & { size: () => number } {
  const values = new Map<string, string>();
  return {
    getString: (key) => values.get(key),
    set: (key, value) => {
      values.set(key, value);
    },
    remove: (key) => values.delete(key),
    size: () => values.size,
    ...overrides,
  };
}

describe('checkKv', () => {
  it('writes, reads and removes', () => {
    const fake = store();
    expect(checkKv(fake, 'tamam', 'deneme')).toEqual({ status: 'tamam' });
    expect(fake.size()).toBe(0);
  });

  it('fails on the memory fallback', () => {
    expect(checkKv(store(), 'hata', 'deneme').status).toBe('hata');
  });

  it.each([
    ['read', { getString: () => undefined }],
    ['remove', { remove: () => false }],
  ])('fails when %s does not work', (detail, broken) => {
    expect(checkKv(store(broken), 'tamam', 'deneme')).toEqual({ status: 'hata', detail });
  });

  it('turns a throw into a failed row', () => {
    const broken = store({
      set: () => {
        throw new Error('disk dolu');
      },
    });
    expect(checkKv(broken, 'tamam', 'deneme')).toEqual({ status: 'hata', detail: 'disk dolu' });
  });
});

function database(count: number) {
  const calls: string[] = [];
  const fake: CheckedDatabase = {
    execAsync: async (source) => {
      calls.push(source);
    },
    getFirstAsync: async <T>(source: string) =>
      (source.includes('sqlite_version') ? { surum: '3.0.0' } : { adet: count }) as T,
    closeAsync: async () => {
      calls.push('close');
    },
  };
  return { fake, calls };
}

describe('checkSqlite', () => {
  it('reports the version after an FTS5 query and closes the database', async () => {
    const { fake, calls } = database(1);
    await expect(checkSqlite(async () => fake)).resolves.toEqual({
      status: 'tamam',
      detail: 'SQLite 3.0.0, FTS5',
    });
    expect(calls[0]).toContain('USING fts5');
    expect(calls.at(-1)).toBe('close');
  });

  it('fails when the FTS5 query finds nothing', async () => {
    await expect(checkSqlite(async () => database(0).fake)).resolves.toMatchObject({
      status: 'hata',
    });
  });

  it('fails, and still closes, when FTS5 is missing', async () => {
    const { fake, calls } = database(1);
    const broken = {
      ...fake,
      execAsync: async () => {
        throw new Error('no such module: fts5');
      },
    };
    await expect(checkSqlite(async () => broken)).resolves.toEqual({
      status: 'hata',
      detail: 'no such module: fts5',
    });
    expect(calls).toEqual(['close']);
  });

  it('fails when the database cannot be opened', async () => {
    await expect(
      checkSqlite(async () => {
        throw new Error('yok');
      }),
    ).resolves.toEqual({ status: 'hata', detail: 'yok' });
  });
});

describe('checkModule', () => {
  it('passes when the export is there', () => {
    expect(checkModule(() => ({ ad: () => {} }), 'ad')).toEqual({ status: 'tamam' });
  });

  it.each([
    ['without the export', () => ({})],
    ['without the module', () => undefined],
    [
      'when loading throws',
      () => {
        throw new Error('native module missing');
      },
    ],
  ])('fails %s', (_name, load) => {
    expect(checkModule(load, 'ad').status).toBe('hata');
  });
});

describe('checkUpdates', () => {
  it('accepts an empty channel', () => {
    expect(checkUpdates(() => ({ runtimeVersion: 'abc', channel: '' }), 'boş')).toEqual({
      status: 'tamam',
      detail: 'runtimeVersion: abc, channel: boş',
    });
  });

  it('fails when the module cannot be read', () => {
    const load = () => {
      throw new Error('yok');
    };
    expect(checkUpdates(load, 'boş').status).toBe('hata');
  });
});

describe('checkStyledSize', () => {
  it('passes for the size of the class names', () => {
    expect(checkStyledSize(40.2, 39.8, 40)).toEqual({ status: 'tamam', detail: '40 x 40' });
  });

  it('fails for an unstyled view', () => {
    expect(checkStyledSize(0, 0, 40).status).toBe('hata');
  });
});
