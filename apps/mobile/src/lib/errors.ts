// Errors of the app (Mobil mimari 11). An error is a code and, for some codes, a typed detail. Only `code` may
// leave the device (A21 data sending policy); `detail` is for the screens and for the development log.

/** Also read by telemetry: only a code of this list leaves the device as an error message. */
export const APP_ERROR_CODES = [
  'settings_future_version',
  'settings_invalid',
  'offline',
  'http',
  'integrity',
  'storage_full',
  'pack_missing',
  'not_visible',
  'manifest_invalid',
  'core_missing',
  'migration_failed',
  'db',
  'audio',
  'unknown',
] as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

export type ManifestRejection = 'imzasiz' | 'imza_gecersiz' | 'bicim' | 'eski' | 'cakisma';

/** A code that is not listed has no detail. */
export interface AppErrorDetails {
  http: { status: number; url: string };
  integrity: { packId: string; expected: string; actual: string };
  storage_full: { neededBytes: number; freeBytes: number };
  pack_missing: { packId: string; anchor?: string };
  not_visible: { packId: string };
  manifest_invalid: { reason: ManifestRejection };
  core_missing: { reason: string };
  migration_failed: { database: 'user' | 'device'; cause: unknown };
  db: { op: string; cause?: unknown };
  audio: { code: string };
  unknown: { cause: unknown };
}

type DetailOf<C extends AppErrorCode> = C extends keyof AppErrorDetails
  ? AppErrorDetails[C]
  : undefined;
type DetailArgs<C extends AppErrorCode> = C extends keyof AppErrorDetails
  ? [detail: AppErrorDetails[C]]
  : [];

export class AppError<C extends AppErrorCode = AppErrorCode> extends Error {
  override readonly name = 'AppError';
  readonly code: C;
  readonly detail: DetailOf<C>;

  constructor(code: C, ...detail: DetailArgs<C>) {
    super(code); // The message is the code and nothing else.
    this.code = code;
    this.detail = detail[0] as DetailOf<C>;
  }
}

/** Narrows an unknown error to an AppError with the given code. */
export function isAppError<C extends AppErrorCode>(error: unknown, code: C): error is AppError<C> {
  return error instanceof AppError && error.code === code;
}
