// Tests for src/lib/env.ts (A21.5): the build values are read from Constants.expoConfig.extra only.
import { describe, expect, it, jest } from '@jest/globals';

let mockExpoConfig: unknown;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

type EnvModule = typeof import('../src/lib/env');

/** Loads a fresh copy of env.ts against a fake Constants.expoConfig. */
function loadEnv(expoConfig: unknown): EnvModule {
  mockExpoConfig = expoConfig;
  let loaded: EnvModule | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<EnvModule>('../src/lib/env');
  });
  return loaded!;
}

describe('env.ts', () => {
  it('reads flavor, manifestUrl and sentryDsn from Constants.expoConfig.extra', () => {
    const env = loadEnv({
      extra: {
        flavor: 'internal',
        manifestUrl: 'http://192.168.1.50:8333/mutalaa/dev/manifest.json',
        sentryDsn: 'https://public@example.invalid/1',
      },
    });
    expect(env.flavor).toBe('internal');
    expect(env.manifestUrl).toBe('http://192.168.1.50:8333/mutalaa/dev/manifest.json');
    expect(env.sentryDsn).toBe('https://public@example.invalid/1');
  });

  it.each(['dev', 'internal', 'public'])('accepts the %s flavor', (flavor) => {
    expect(loadEnv({ extra: { flavor } }).flavor).toBe(flavor);
  });

  it('treats a missing value as null', () => {
    const env = loadEnv({ extra: { flavor: 'dev' } });
    expect(env.manifestUrl).toBeNull();
    expect(env.sentryDsn).toBeNull();
  });

  it('treats null, an empty object, an empty string and a non-string as missing', () => {
    // Expo serializes a null in app.config.ts as {} (Serialize.serializeAndEvaluate), so {} is the usual shape.
    for (const missing of [null, {}, '', '   ', 42, false]) {
      const env = loadEnv({
        extra: { flavor: 'public', manifestUrl: missing, sentryDsn: missing },
      });
      expect(env.manifestUrl).toBeNull();
      expect(env.sentryDsn).toBeNull();
    }
  });

  it('fails loudly without a valid flavor instead of falling back to dev', () => {
    expect(() => loadEnv(null)).toThrow(/extra\.flavor/);
    expect(() => loadEnv({})).toThrow(/extra\.flavor/);
    expect(() => loadEnv({ extra: {} })).toThrow(/extra\.flavor/);
    expect(() => loadEnv({ extra: { flavor: 'staging' } })).toThrow(/staging/);
    expect(() => loadEnv({ extra: { flavor: {} } })).toThrow(/extra\.flavor/);
  });

  it.each(['dev', 'internal', 'public'] as const)(
    'uses the link scheme app.config.ts registers for the %s build',
    (flavor) => {
      const before = process.env.APP_FLAVOR;
      process.env.APP_FLAVOR = flavor;
      let registered: unknown;
      jest.isolateModules(() => {
        const config = jest.requireActual<typeof import('../app.config')>('../app.config');
        registered = config.default({ config: {} } as never).scheme;
      });
      process.env.APP_FLAVOR = before;
      expect(loadEnv({ extra: { flavor } }).linkScheme).toBe(registered);
    },
  );

  it('parseEnv works on a plain extra object', () => {
    const { parseEnv } = loadEnv({ extra: { flavor: 'dev' } });
    expect(parseEnv({ flavor: 'public', manifestUrl: 'https://example.invalid/m.json' })).toEqual({
      flavor: 'public',
      manifestUrl: 'https://example.invalid/m.json',
      sentryDsn: null,
    });
    expect(() => parseEnv(undefined)).toThrow(/extra\.flavor/);
  });
});
