// Build-time values of the app (A21.5; Mobil mimari 10).
//
// app.config.ts copies APP_FLAVOR, MANIFEST_URL and SENTRY_DSN into `extra`. EAS environment variables are read
// only while app.config.ts is evaluated; the JavaScript app cannot see them through process.env. This is the only
// module that reads `Constants.expoConfig?.extra`; every other module imports from here.
import Constants from 'expo-constants';

export const FLAVORS = ['dev', 'internal', 'public'] as const;
export type Flavor = (typeof FLAVORS)[number];

export interface AppEnv {
  flavor: Flavor;
  /** Address of the pack manifest; null when the build has none. */
  manifestUrl: string | null;
  /** Sentry DSN; null when the build has none (Sentry then stays off). */
  sentryDsn: string | null;
}

/** An empty or whitespace-only string is a missing value (`SENTRY_DSN=` in a .env file). */
function readOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * Reads the build values from the `extra` object of the Expo config.
 * Expo serializes a `null` in the config as `{}`, so anything that is not a non-empty string counts as missing.
 * The flavor has no default: a build without a valid one must fail loudly, not fall back to `dev` content.
 */
export function parseEnv(extra: Record<string, unknown> | null | undefined): AppEnv {
  const flavor = FLAVORS.find((candidate) => candidate === extra?.flavor);
  if (flavor === undefined) {
    throw new Error(
      `extra.flavor gecersiz ya da eksik: ${JSON.stringify(extra?.flavor)} (beklenen: ${FLAVORS.join(', ')}).`,
    );
  }
  return {
    flavor,
    manifestUrl: readOptionalString(extra?.manifestUrl),
    sentryDsn: readOptionalString(extra?.sentryDsn),
  };
}

export const { flavor, manifestUrl, sentryDsn } = parseEnv(Constants.expoConfig?.extra);

/** Scheme of the deep links of each build; app.config.ts registers the same one (K-35 item 6). */
export const LINK_SCHEMES: Readonly<Record<Flavor, string>> = {
  dev: 'mutalaa-dev',
  internal: 'mutalaa-internal',
  public: 'mutalaa',
};
export const linkScheme = LINK_SCHEMES[flavor];
