// Tests for src/features/settings (A21.4). "Reload" means a fresh module registry over the same fake MMKV,
// which is what an app restart does.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { KV_KEYS } from '../src/lib/kv-keys';

const mockRecords = new Map<string, string>();
const mockFaults = { open: false, read: false, write: false };

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    if (mockFaults.open) throw new Error('sahte acma hatasi');
    return {
      getString: (key: string) => {
        if (mockFaults.read) throw new Error('sahte okuma hatasi');
        return mockRecords.get(key);
      },
      set: (key: string, value: string) => {
        if (mockFaults.write) throw new Error('sahte yazma hatasi');
        mockRecords.set(key, value);
      },
      remove: (key: string) => mockRecords.delete(key),
    };
  },
}));

type SettingsModule = typeof import('../src/features/settings/store');
type KvModule = typeof import('../src/lib/kv');

const KEY = KV_KEYS.settings;

const DEFAULTS = {
  theme: 'sistem',
  mushafRender: 'C',
  readingLayout: 'mushaf_meal',
  turnDirection: 'rtl',
  mealId: 'elmalili',
  panelsLinked: true,
  arabicScale: 1,
  turkishScale: 1,
  reciterId: null,
  hataRaporlari: true,
};

/** Loads the store the way an app start does; not through the feature index, which also draws the screens. */
function load(migrationsMock?: () => unknown) {
  let settings: SettingsModule | undefined;
  let kv: KvModule | undefined;
  jest.isolateModules(() => {
    if (migrationsMock) {
      jest.doMock('../src/features/settings/migrations', migrationsMock);
    } else {
      jest.dontMock('../src/features/settings/migrations');
    }
    settings = jest.requireActual<SettingsModule>('../src/features/settings/store');
    // The same instance the store imports: both use the module registry of this isolated load.
    kv = jest.requireActual<KvModule>('../src/lib/kv');
  });
  return { useSettings: settings!.useSettings, kv: kv! };
}

function stored(): unknown {
  return JSON.parse(mockRecords.get(KEY)!);
}

beforeEach(() => {
  mockRecords.clear();
  mockFaults.open = false;
  mockFaults.read = false;
  mockFaults.write = false;
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('settings store: first install and reload', () => {
  it('starts with the defaults, error reports on, and writes nothing', () => {
    const { useSettings } = load();
    expect(useSettings.persist.hasHydrated()).toBe(true);
    expect(useSettings.getState()).toMatchObject({
      ...DEFAULTS,
      yuklemeDurumu: 'yeni',
      okunamadiNedeni: null,
    });
    expect(mockRecords.size).toBe(0);
  });

  it('keeps the chosen theme after the module is loaded again', () => {
    load().useSettings.getState().update({ theme: 'gece' });
    // Only the settings are persisted, never the load status.
    expect(stored()).toEqual({ state: { ...DEFAULTS, theme: 'gece' }, version: 2 });

    const { useSettings } = load();
    expect(useSettings.getState()).toMatchObject({
      theme: 'gece',
      yuklemeDurumu: 'yuklendi',
      okunamadiNedeni: null,
    });
  });

  it('keeps error reports off once the user switched them off', () => {
    load().useSettings.getState().update({ hataRaporlari: false });
    expect(load().useSettings.getState().hataRaporlari).toBe(false);
  });

  it('keeps the chosen meal and the unlinked panels', () => {
    load().useSettings.getState().update({ mealId: 'elmalili-sade', panelsLinked: false });
    expect(load().useSettings.getState()).toMatchObject({
      mealId: 'elmalili-sade',
      panelsLinked: false,
    });
  });

  it('keeps a value in memory when writing fails', () => {
    mockFaults.write = true;
    const { useSettings } = load();
    expect(() => useSettings.getState().update({ theme: 'ahar' })).not.toThrow();
    expect(useSettings.getState().theme).toBe('ahar');
  });
});

describe('settings store: migration from version 0', () => {
  it('fills the missing fields and writes the record in the current version', () => {
    mockRecords.set(KEY, '{"state":{"theme":"ahar","mushafRender":"B"},"version":0}');
    const { useSettings } = load();
    const expected = { ...DEFAULTS, theme: 'ahar', mushafRender: 'B' };
    expect(useSettings.getState()).toMatchObject({ ...expected, yuklemeDurumu: 'yuklendi' });
    expect(stored()).toEqual({ state: expected, version: 2 });
  });

  it('keeps a stored hataRaporlari: false', () => {
    mockRecords.set(KEY, '{"state":{"hataRaporlari":false},"version":0}');
    expect(load().useSettings.getState().hataRaporlari).toBe(false);
  });
});

describe('settings store: migration from version 1', () => {
  // A record as version 1 wrote it: no `mealId`, no `panelsLinked`.
  const version1 = {
    theme: 'ahar',
    mushafRender: 'B',
    readingLayout: 'ayet_ayet',
    turnDirection: 'ltr',
    arabicScale: 1.5,
    turkishScale: 1.25,
    reciterId: 'deneme',
    hataRaporlari: false,
  };

  it('adds the two new fields and keeps every stored value', () => {
    mockRecords.set(KEY, JSON.stringify({ state: version1, version: 1 }));
    const { useSettings } = load();
    const expected = { ...version1, mealId: 'elmalili', panelsLinked: true };
    expect(useSettings.getState()).toMatchObject({ ...expected, yuklemeDurumu: 'yuklendi' });
    expect(stored()).toEqual({ state: expected, version: 2 });
  });

  it('does not fill a field that version 1 had: the record is damaged and stays as it is', () => {
    // JSON leaves an undefined field out: the record lacks its theme.
    const raw = JSON.stringify({ state: { ...version1, theme: undefined }, version: 1 });
    mockRecords.set(KEY, raw);
    expect(load().useSettings.getState()).toMatchObject({
      ...DEFAULTS,
      hataRaporlari: false,
      yuklemeDurumu: 'okunamadi',
      okunamadiNedeni: 'goc_hatasi',
    });
    expect(mockRecords.get(KEY)).toBe(raw);
  });
});

describe('settings store: unreadable record (bozuk)', () => {
  const valid = JSON.stringify(DEFAULTS);

  it.each([
    ['broken JSON', '{"state":{"theme":'],
    ['a value out of range', `{"state":${valid.replace('"sistem"', '"mor"')},"version":2}`],
    ['a missing field', '{"state":{"theme":"gece"},"version":2}'],
    ['an unknown meal', `{"state":${valid.replace('"elmalili"', '"deneme"')},"version":2}`],
    [
      'a wrong type',
      `{"state":${valid.replace('"arabicScale":1', '"arabicScale":"1"')},"version":2}`,
    ],
    ['no version', `{"state":${valid}}`],
    ['no state', '{"version":2}'],
    ['not an object', 'null'],
    ['an empty string', ''],
  ])('%s: defaults, error reports off, replaced only by the next change', (_name, raw) => {
    mockRecords.set(KEY, raw);
    const { useSettings } = load();
    expect(useSettings.persist.hasHydrated()).toBe(false);
    expect(useSettings.getState()).toMatchObject({
      ...DEFAULTS,
      hataRaporlari: false,
      yuklemeDurumu: 'okunamadi',
      okunamadiNedeni: 'bozuk',
    });
    expect(mockRecords.get(KEY)).toBe(raw);

    useSettings.getState().update({ theme: 'gece' });
    expect(stored()).toEqual({
      state: { ...DEFAULTS, theme: 'gece', hataRaporlari: false },
      version: 2,
    });
    expect(load().useSettings.getState()).toMatchObject({
      yuklemeDurumu: 'yuklendi',
      hataRaporlari: false,
    });
  });
});

describe('settings store: read-only session', () => {
  function expectReadOnly(
    { useSettings }: ReturnType<typeof load>,
    reason: 'ileri_surum' | 'goc_hatasi',
    raw: string,
  ) {
    expect(useSettings.getState()).toMatchObject({
      ...DEFAULTS,
      hataRaporlari: false,
      yuklemeDurumu: 'okunamadi',
      okunamadiNedeni: reason,
    });
    useSettings.getState().update({ theme: 'gece', hataRaporlari: true });
    expect(useSettings.getState()).toMatchObject({ theme: 'gece', hataRaporlari: true });
    useSettings.persist.clearStorage();
    // Byte for byte the string the test started with.
    expect(mockRecords.get(KEY)).toBe(raw);
  }

  it('ileri_surum: never writes over the record of a newer app', () => {
    const raw = '{"version":3,  "state":{"theme":"ahar","yeniAlan":[1]},"baska":true}';
    mockRecords.set(KEY, raw);
    expectReadOnly(load(), 'ileri_surum', raw);
  });

  it('ileri_surum: also when the newer state is not an object', () => {
    const raw = '{"state":"baska bicim","version":3}';
    mockRecords.set(KEY, raw);
    expectReadOnly(load(), 'ileri_surum', raw);
  });

  it('goc_hatasi: keeps the record when migrate throws', () => {
    const raw = '{"state":{"theme":"ahar"},  "version":0}';
    mockRecords.set(KEY, raw);
    const loaded = load(() => ({
      migrate: () => {
        throw new Error('sahte goc hatasi');
      },
    }));
    expectReadOnly(loaded, 'goc_hatasi', raw);
  });

  it('goc_hatasi: keeps the record when the migrated data does not fit the schema', () => {
    const raw = '{"state":{"theme":"mor"},"version":0}';
    mockRecords.set(KEY, raw);
    expectReadOnly(load(), 'goc_hatasi', raw);
  });
});

describe('settings store: MMKV errors (kv_hata)', () => {
  it('falls back to memory when MMKV cannot be opened', () => {
    mockRecords.set(KEY, `{"state":${JSON.stringify(DEFAULTS)},"version":2}`);
    mockFaults.open = true;
    const { useSettings, kv } = load();
    expect(kv.kvDurumu).toBe('hata');
    expect(useSettings.getState()).toMatchObject({
      ...DEFAULTS,
      hataRaporlari: false,
      yuklemeDurumu: 'okunamadi',
      okunamadiNedeni: 'kv_hata',
    });
    useSettings.getState().update({ theme: 'gece' });
    expect(useSettings.getState().theme).toBe('gece');
    expect(kv.kvStorage.getItem(KEY)).toContain('"theme":"gece"');
  });

  it('writes nothing when the record cannot be read', () => {
    const raw = `{"state":${JSON.stringify(DEFAULTS)},"version":2}`;
    mockRecords.set(KEY, raw);
    mockFaults.read = true;
    const { useSettings } = load();
    expect(useSettings.getState()).toMatchObject({
      hataRaporlari: false,
      yuklemeDurumu: 'okunamadi',
      okunamadiNedeni: 'kv_hata',
    });
    useSettings.getState().update({ theme: 'gece' });
    expect(mockRecords.get(KEY)).toBe(raw);
  });
});
