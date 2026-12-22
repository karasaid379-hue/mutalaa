// Settings store (A21.4; Mobil mimari 5). MMKV is synchronous, so `persist` loads the record while the store is
// created: when this module has been imported, `yuklemeDurumu` is final.
//
// An unreadable record never turns error reporting back on: every setting falls back to its default and
// `hataRaporlari` to false. A record that a later app version could still read is never overwritten.
import { create } from 'zustand';
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware';

import { AppError } from '@/lib/errors';
import { kvDurumu, kvStorage } from '@/lib/kv';
import { KV_KEYS } from '@/lib/kv-keys';

import { DEFAULT_SETTINGS } from './defaults';
import { migrate } from './migrations';
import {
  isRecord,
  parseSettings,
  pickSettings,
  SETTINGS_VERSION,
  type SettingsData,
} from './schema';

/** yeni: no record yet. yuklendi: the record was read. okunamadi: there is a problem, see `okunamadiNedeni`. */
export type YuklemeDurumu = 'yeni' | 'yuklendi' | 'okunamadi';
export type OkunamadiNedeni = 'bozuk' | 'ileri_surum' | 'goc_hatasi' | 'kv_hata';

export interface SettingsState extends SettingsData {
  yuklemeDurumu: YuklemeDurumu;
  okunamadiNedeni: OkunamadiNedeni | null;
  update: (patch: Partial<SettingsData>) => void;
}

let recordFound = false;
let failure: OkunamadiNedeni | null = null;
/** False in a read-only session: the storage wrapper then neither writes nor removes. */
let writable = true;

function fail(reason: OkunamadiNedeni): void {
  failure = reason;
  // A broken record ('bozuk') is replaced by the next write; every other stored record is left as it is.
  if (reason !== 'bozuk') writable = false;
}

/** Checks the `{ state, version }` envelope. A newer record may have any state: `migrate` rejects it. */
function parseEnvelope(raw: string): StorageValue<SettingsData> {
  const value: unknown = JSON.parse(raw);
  if (
    !isRecord(value) ||
    typeof value.version !== 'number' ||
    !Number.isSafeInteger(value.version) ||
    value.version < 0 ||
    (value.version <= SETTINGS_VERSION && !isRecord(value.state))
  ) {
    throw new AppError('settings_invalid');
  }
  return value as unknown as StorageValue<SettingsData>;
}

/** A failed write keeps the value in memory; it must not turn into a load error or crash a button press. */
function write(operation: () => void): void {
  if (!writable) return;
  try {
    operation();
  } catch (error) {
    if (__DEV__) console.warn('Ayarlar yazilamadi.', error);
  }
}

const storage: PersistStorage<SettingsData> = {
  getItem: (name) => {
    let raw: string | null;
    try {
      raw = kvStorage.getItem(name);
    } catch (error) {
      fail('kv_hata');
      throw error;
    }
    if (raw === null) return null;
    recordFound = true;
    return parseEnvelope(raw);
  },
  setItem: (name, value) => write(() => kvStorage.setItem(name, JSON.stringify(value))),
  removeItem: (name) => write(() => kvStorage.removeItem(name)),
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      yuklemeDurumu: 'yeni',
      okunamadiNedeni: null,
      update: (patch) => set(patch),
    }),
    {
      name: KV_KEYS.settings,
      version: SETTINGS_VERSION,
      storage,
      partialize: (state) => pickSettings(state),
      migrate: (persisted, version) => {
        try {
          return migrate(persisted, version);
        } catch (error) {
          fail(
            error instanceof AppError && error.code === 'settings_future_version'
              ? 'ileri_surum'
              : 'goc_hatasi',
          );
          throw error;
        }
      },
      merge: (persisted, current) =>
        persisted === undefined ? current : { ...current, ...parseSettings(persisted) },
      // Without this, zustand would keep the initial state (hataRaporlari: true) after a load error.
      onRehydrateStorage: () => (_state, error) => {
        if (error === undefined) return;
        failure ??= 'bozuk';
        if (__DEV__) console.warn(`Ayarlar okunamadi (${failure}).`, error);
      },
    },
  ),
);

/** Sets the outcome of loading without writing it: a broken record is replaced only by a later change. */
function applyLoadResult(patch: Partial<SettingsState>): void {
  const wasWritable = writable;
  writable = false;
  useSettings.setState(patch);
  writable = wasWritable;
}

function loadFailure(): OkunamadiNedeni | null {
  // With the memory fallback of kv.ts there is no record to read, so the load itself succeeds.
  if (kvDurumu === 'hata') return 'kv_hata';
  return useSettings.persist.hasHydrated() ? null : (failure ?? 'bozuk');
}

const reason = loadFailure();
applyLoadResult(
  reason === null
    ? { yuklemeDurumu: recordFound ? 'yuklendi' : 'yeni' }
    : {
        ...DEFAULT_SETTINGS,
        hataRaporlari: false,
        yuklemeDurumu: 'okunamadi',
        okunamadiNedeni: reason,
      },
);
