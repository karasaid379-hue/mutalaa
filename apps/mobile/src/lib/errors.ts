// Smallest form of the app error (A21.4). `code` is the only part of an error that a report may carry (A21 data
// sending policy). The other kinds of Mobil mimari 11 are added in A23.

/** Also read by telemetry: only a code of this list leaves the device as an error message. */
export const APP_ERROR_CODES = ['settings_future_version', 'settings_invalid'] as const;

export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: AppErrorCode;

  constructor(code: AppErrorCode) {
    super(code);
    this.code = code;
  }
}
