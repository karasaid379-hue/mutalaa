// Migration of the persisted settings record to the current version (A21.4).
import { AppError } from '@/lib/errors';

import { DEFAULT_SETTINGS } from './defaults';
import { isRecord, parseSettings, SETTINGS_VERSION, type SettingsData } from './schema';

/** Version 0 has no `hataRaporlari`; any field it lacks takes its default. */
function fromVersion0(data: unknown): unknown {
  return isRecord(data) ? { ...DEFAULT_SETTINGS, ...data } : data;
}

/** Version 1 has no `mealId` and no `panelsLinked`. Only these are filled: another missing field is damage. */
function fromVersion1(data: unknown): unknown {
  if (!isRecord(data)) return data;
  const { mealId, panelsLinked } = DEFAULT_SETTINGS;
  return { mealId, panelsLinked, ...data };
}

/**
 * Turns the stored state of version `surum` into the current shape. Throws for a record written by a newer app,
 * and when the migrated record does not fit the schema.
 */
export function migrate(kalici: unknown, surum: number): SettingsData {
  if (surum > SETTINGS_VERSION) {
    throw new AppError('settings_future_version');
  }
  if (surum < 1) return parseSettings(fromVersion0(kalici));
  return parseSettings(surum < 2 ? fromVersion1(kalici) : kalici);
}
