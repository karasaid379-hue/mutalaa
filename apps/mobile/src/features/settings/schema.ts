// Shape of the persisted settings record and its validation (A21.4; Mobil mimari 5).
import { AppError } from '@/lib/errors';
import { THEME_PREFERENCES, type ThemePreference } from '@/lib/theme';

export const SETTINGS_VERSION = 1;

const MUSHAF_RENDERS = ['A', 'B', 'C'] as const;
const READING_LAYOUTS = ['mushaf', 'mushaf_meal', 'ayet_ayet'] as const;
const TURN_DIRECTIONS = ['rtl', 'ltr'] as const;

export type MushafRender = (typeof MUSHAF_RENDERS)[number];
export type ReadingLayout = (typeof READING_LAYOUTS)[number];
export type TurnDirection = (typeof TURN_DIRECTIONS)[number];

export interface SettingsData {
  theme: ThemePreference;
  mushafRender: MushafRender;
  readingLayout: ReadingLayout;
  /** Page turn direction of the mushaf, not the direction of the interface. */
  turnDirection: TurnDirection;
  /** 1 = default; set separately from the Turkish scale. */
  arabicScale: number;
  turkishScale: number;
  reciterId: string | null;
  /** Error reports (A21 data sending policy). */
  hataRaporlari: boolean;
}

type Check<T> = (value: unknown) => value is T;

function oneOf<T extends string>(allowed: readonly T[]): Check<T> {
  return (value): value is T => (allowed as readonly unknown[]).includes(value);
}

const isScale: Check<number> = (value): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

// One check per field: the type makes a new field of SettingsData fail here until it has its check.
const CHECKS: { [Key in keyof SettingsData]: Check<SettingsData[Key]> } = {
  theme: oneOf(THEME_PREFERENCES),
  mushafRender: oneOf(MUSHAF_RENDERS),
  readingLayout: oneOf(READING_LAYOUTS),
  turnDirection: oneOf(TURN_DIRECTIONS),
  arabicScale: isScale,
  turkishScale: isScale,
  reciterId: (value): value is string | null => value === null || typeof value === 'string',
  hataRaporlari: (value): value is boolean => typeof value === 'boolean',
};

const FIELDS = Object.keys(CHECKS) as (keyof SettingsData)[];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copies the settings fields and nothing else (no load status, no actions). */
export function pickSettings(source: SettingsData): SettingsData {
  return Object.fromEntries(
    FIELDS.map((field) => [field, source[field]]),
  ) as unknown as SettingsData;
}

/** Every field must be present and valid; unknown fields are dropped. */
export function parseSettings(value: unknown): SettingsData {
  if (!isRecord(value) || !FIELDS.every((field) => CHECKS[field](value[field]))) {
    throw new AppError('settings_invalid');
  }
  return pickSettings(value as unknown as SettingsData);
}
