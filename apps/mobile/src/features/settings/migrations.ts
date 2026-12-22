// Migration of the persisted settings record to the current version (A21.4).
import { AppError } from '@/lib/errors';

import { DEFAULT_SETTINGS } from './defaults';
import { isRecord, parseSettings, SETTINGS_VERSION, type SettingsData } from './schema';

/** Version 0 has no `hataRaporlari`; any field it lacks takes its default. */
function fromVersion0(data: unknown): unknown {
  return isRecord(data) ? { ...DEFAULT_SETTINGS, ...data } : data;
}

/**
 * Turns the stored state of version `surum` into the current shape. Throws for a record written by a newer app,
 * and when the migrated record does not fit the schema.
 */
export function migrate(kalici: unknown, surum: number): SettingsData {
  if (surum > SETTINGS_VERSION) {
    throw new AppError('settings_future_version');
  }
  return parseSettings(surum < 1 ? fromVersion0(kalici) : kalici);
}
