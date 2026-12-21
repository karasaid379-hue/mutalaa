// Tests for src/lib/kv.ts and kv-keys.ts (A21.4): MMKV entry point and its memory fallback.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { KV_KEYS } from '../src/lib/kv-keys';

type KvModule = typeof import('../src/lib/kv');

/** Loads kv.ts against the given fake of react-native-mmkv. */
function loadKv(mmkv: () => unknown): KvModule {
  let loaded: KvModule | undefined;
  jest.isolateModules(() => {
    jest.doMock('react-native-mmkv', mmkv);
    loaded = jest.requireActual<KvModule>('../src/lib/kv');
  });
  return loaded!;
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('kv.ts', () => {
  it('uses MMKV when it opens', () => {
    const values = new Map<string, string>();
    const { kvDurumu, kvStorage } = loadKv(() => ({
      createMMKV: () => ({
        getString: (key: string) => values.get(key),
        set: (key: string, value: string) => values.set(key, value),
        remove: (key: string) => values.delete(key),
      }),
    }));
    expect(kvDurumu).toBe('tamam');
    expect(kvStorage.getItem('alan.ad')).toBeNull();
    kvStorage.setItem('alan.ad', 'deger');
    expect(values.get('alan.ad')).toBe('deger');
    expect(kvStorage.getItem('alan.ad')).toBe('deger');
    kvStorage.removeItem('alan.ad');
    expect(values.has('alan.ad')).toBe(false);
  });

  it('asks MMKV to recover a damaged file instead of discarding it', () => {
    const configs: unknown[] = [];
    loadKv(() => ({
      createMMKV: (config: unknown) => {
        configs.push(config);
        return { getString: () => undefined, set: () => {}, remove: () => false };
      },
    }));
    expect(configs).toEqual([{ id: 'mmkv.default', recoveryStrategy: 'recover-on-error' }]);
  });

  it.each([
    [
      'creating the store fails',
      () => ({
        createMMKV: () => {
          throw new Error('sahte acma hatasi');
        },
      }),
    ],
    [
      'loading the native module fails',
      (): unknown => {
        throw new Error('sahte yerel modul hatasi');
      },
    ],
  ])('falls back to memory when %s', (_name, mmkv) => {
    const { kvDurumu, kvStorage } = loadKv(mmkv);
    expect(kvDurumu).toBe('hata');
    kvStorage.setItem('alan.ad', 'deger');
    expect(kvStorage.getItem('alan.ad')).toBe('deger');
    kvStorage.removeItem('alan.ad');
    expect(kvStorage.getItem('alan.ad')).toBeNull();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('lists every key once, as lower-case ASCII area.name', () => {
    const keys = Object.values(KV_KEYS);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*$/);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });
});
