// The only MMKV entry point (A21.4; Mobil mimari 5): no other module imports react-native-mmkv.
// If MMKV cannot be opened the app keeps running on a memory store and reports it through `kvDurumu`.

export type KvDurumu = 'tamam' | 'hata';

export interface KeyValueStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): boolean;
}

function createMemoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getString: (key) => values.get(key),
    set: (key, value) => {
      values.set(key, value);
    },
    remove: (key) => values.delete(key),
  };
}

function openStore(): { store: KeyValueStore; durum: KvDurumu } {
  try {
    // require, not import: loading the module starts the native layer (Nitro) and can itself throw.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
    // MMKV's own default discards a file that fails its CRC or length check. The store would then look like a
    // first install and turn error reporting back on, against the user's choice; so recover what can be read.
    const store = createMMKV({ id: 'mmkv.default', recoveryStrategy: 'recover-on-error' });
    return { store, durum: 'tamam' };
  } catch (error) {
    // Development log only, never telemetry: the settings load as unreadable, so reporting stays off.
    if (__DEV__) console.warn('MMKV acilamadi; bellek yedegi kullaniliyor.', error);
    return { store: createMemoryStore(), durum: 'hata' };
  }
}

const opened = openStore();

export const kv: KeyValueStore = opened.store;
export const kvDurumu: KvDurumu = opened.durum;

/** Synchronous getItem/setItem/removeItem view of the store, for zustand `persist`. */
export const kvStorage = {
  getItem: (name: string): string | null => kv.getString(name) ?? null,
  setItem: (name: string, value: string): void => {
    kv.set(name, value);
  },
  removeItem: (name: string): void => {
    kv.remove(name);
  },
};
