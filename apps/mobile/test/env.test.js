// Tests for src/lib/env.ts (A21.5): the build values are read from Constants.expoConfig.extra only.
// Jest test files are plain CommonJS for now: the repository has no Jest type declarations (see the A21.5 report).

let mockExpoConfig;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockExpoConfig;
    },
  },
}));

/** Loads a fresh copy of env.ts against a fake Constants.expoConfig. */
function loadEnv(expoConfig) {
  mockExpoConfig = expoConfig;
  let loaded;
  jest.isolateModules(() => {
    loaded = require('../src/lib/env');
  });
  return loaded;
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
