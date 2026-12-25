// Tests for src/features/startup (A21.6): the real settings store, telemetry module and Sentry SDK, over a fake
// MMKV. "Load" is a fresh module registry, which is what an app start does.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import './fake-intervals';

import { KV_KEYS } from '../src/lib/kv-keys';

const KEY = KV_KEYS.settings;

const mockRecords = new Map<string, string>();
const mockCalls: string[] = [];
const mockEnv = { flavor: 'internal', sentryDsn: 'https://public@example.invalid/1' };

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => {
      mockCalls.push('kayit okundu');
      return mockRecords.get(key);
    },
    set: (key: string, value: string) => mockRecords.set(key, value),
    remove: (key: string) => mockRecords.delete(key),
  }),
}));

jest.mock('../src/lib/env', () => ({
  get flavor() {
    return mockEnv.flavor;
  },
  get sentryDsn() {
    return mockEnv.sentryDsn;
  },
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => mockCalls.push('acilis ekrani tutuldu'),
}));

jest.mock('expo-application', () => ({
  applicationId: 'app.mutalaa.internal',
  nativeApplicationVersion: '0.0.0',
  nativeBuildVersion: '1',
}));

// The exports of the SDK are getters, which jest.spyOn cannot replace: init and close are wrapped instead.
jest.mock('@sentry/react-native', () => {
  const actual = jest.requireActual<typeof import('@sentry/react-native')>('@sentry/react-native');
  return { ...actual, __esModule: true, init: jest.fn(actual.init), close: jest.fn(actual.close) };
});

type SentryModule = typeof import('@sentry/react-native');
type SettingsModule = typeof import('../src/features/settings');
type TelemetryModule = typeof import('../src/lib/telemetry');

interface App {
  sentry: SentryModule;
  settings: SettingsModule;
  telemetry: TelemetryModule;
}

const started: App[] = [];

function startApp(): App {
  delete (globalThis as { __SENTRY__?: unknown }).__SENTRY__;
  let app: App | undefined;
  jest.isolateModules(() => {
    jest.requireActual('../src/features/startup');
    app = {
      sentry: jest.requireMock<SentryModule>('@sentry/react-native'),
      settings: jest.requireActual<SettingsModule>('../src/features/settings'),
      telemetry: jest.requireActual<TelemetryModule>('../src/lib/telemetry'),
    };
  });
  started.push(app!);
  return app!;
}

/** True when Sentry has a client that may send. */
function reporting({ sentry }: App): boolean {
  return sentry.getClient()?.getOptions().enabled !== false && sentry.getClient() !== undefined;
}

function storeRecord(hataRaporlari: boolean): void {
  const { useSettings } = startApp().settings;
  useSettings.getState().update({ theme: 'gece' });
  useSettings.getState().update({ hataRaporlari });
}

beforeEach(() => {
  mockRecords.clear();
  mockCalls.length = 0;
  mockEnv.flavor = 'internal';
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  for (const app of started.splice(0)) await app.telemetry.shutdown();
  jest.restoreAllMocks();
  jest.dontMock('../src/lib/telemetry');
});

describe('app start', () => {
  it('loads the settings record before telemetry is initialised', () => {
    mockRecords.set(
      KEY,
      JSON.stringify({
        state: {
          theme: 'gece',
          mushafRender: 'C',
          readingLayout: 'mushaf_meal',
          turnDirection: 'rtl',
          arabicScale: 1,
          turkishScale: 1,
          reciterId: null,
          hataRaporlari: false,
        },
        version: 1,
      }),
    );
    const init = jest.fn((settings: { yuklemeDurumu: string; hataRaporlari: boolean }) => {
      mockCalls.push(`init ${settings.yuklemeDurumu} ${String(settings.hataRaporlari)}`);
    });
    jest.isolateModules(() => {
      jest.doMock('../src/lib/telemetry', () => ({
        init,
        setEnabled: jest.fn(),
        shutdown: jest.fn(),
      }));
      jest.requireActual('../src/features/startup');
    });
    expect(init).toHaveBeenCalledTimes(1);
    expect(mockCalls).toEqual(['kayit okundu', 'acilis ekrani tutuldu', 'init yuklendi false']);
  });

  it('starts reporting on a first install of an internal build', () => {
    expect(reporting(startApp())).toBe(true);
  });

  it('does not start reporting in a dev build', () => {
    mockEnv.flavor = 'dev';
    expect(reporting(startApp())).toBe(false);
  });

  it('does not start reporting when the stored choice is off', () => {
    storeRecord(false);
    expect(reporting(startApp())).toBe(false);
  });

  it('does not start reporting when the record cannot be read', () => {
    mockRecords.set(KEY, '{bozuk');
    const app = startApp();
    expect(app.settings.useSettings.getState().yuklemeDurumu).toBe('okunamadi');
    expect(reporting(app)).toBe(false);
  });

  it('follows the choice while the app runs', async () => {
    const app = startApp();
    const { useSettings } = app.settings;
    const close = jest.mocked(app.sentry.close);

    useSettings.getState().update({ theme: 'ahar' });
    expect(close).not.toHaveBeenCalled();

    useSettings.getState().update({ hataRaporlari: false });
    expect(close).toHaveBeenCalledTimes(1);
    await close.mock.results[0]!.value;
    expect(reporting(app)).toBe(false);

    useSettings.getState().update({ hataRaporlari: true });
    expect(reporting(app)).toBe(true);
  });
});
