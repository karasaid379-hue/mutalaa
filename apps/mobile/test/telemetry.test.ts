// Tests for src/lib/telemetry (A21.6): the real @sentry/react-native JavaScript SDK with a fake transport that
// keeps the envelopes in memory. Only the native modules and the build values are fake.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import './fake-intervals';

import * as Sentry from '@sentry/react-native';

import { AppError } from '../src/lib/errors';
import * as telemetry from '../src/lib/telemetry';
import { scrubEvent } from '../src/lib/telemetry/scrub';

const DSN = 'https://public@example.invalid/1';
const SECRET = 'GIZLI-DENEME-METNI-7F3A';
// Synthetic secrets that are not ASCII. The Arabic one is the first letters of the alphabet in order, not a text.
const TURKISH_SECRET = 'GİZLİ-DENEME-ŞİFRESİ-çğıöü';
const ARABIC_SECRET = '\u0628\u062A\u062B\u062C\u062D\u062E\u062F\u0630';

const mockEnv: { flavor: string; sentryDsn: string | null } = {
  flavor: 'internal',
  sentryDsn: null,
};
jest.mock('../src/lib/env', () => ({
  get flavor() {
    return mockEnv.flavor;
  },
  get sentryDsn() {
    return mockEnv.sentryDsn;
  },
}));

jest.mock('expo-application', () => ({
  applicationId: 'app.mutalaa.internal',
  nativeApplicationVersion: '1.2.3',
  nativeBuildVersion: '45',
}));

// The exports of the SDK are getters, which jest.spyOn cannot replace: init and close are wrapped instead.
jest.mock('@sentry/react-native', () => {
  const actual = jest.requireActual<typeof import('@sentry/react-native')>('@sentry/react-native');
  return { ...actual, __esModule: true, init: jest.fn(actual.init), close: jest.fn(actual.close) };
});

/** The fields of a sent event that the tests read. */
interface SentEvent {
  exception: { values: { type: string; value: string; stacktrace?: { frames: object[] } }[] };
  contexts: Record<string, unknown>;
  extra: Record<string, unknown>;
  tags: Record<string, unknown>;
  sdk: unknown;
  debug_meta: unknown;
  breadcrumbs: unknown[];
}

type Item = [{ type: string }, SentEvent];
type Envelope = [Record<string, unknown>, Item[]];

const envelopes: Envelope[] = [];
const transport: Sentry.ReactNativeOptions['transport'] = () => ({
  send: async (envelope) => {
    envelopes.push(JSON.parse(JSON.stringify(envelope)) as Envelope);
    return {};
  },
  flush: async () => true,
});

const ON = { yuklemeDurumu: 'yeni', hataRaporlari: true } as const;

function sentEvents(): SentEvent[] {
  return envelopes.flatMap(([, items]) => items.map(([, payload]) => payload));
}

/** Waits until the SDK has processed what was captured, then returns the events that left. */
async function flushed(): Promise<SentEvent[]> {
  await Sentry.flush();
  return sentEvents();
}

function start(): void {
  telemetry.init(ON, { transport });
}

// The SDK replaces the `ota_updates` context of every event with what the expo-updates native module says, so that
// module is faked too.
const expoModules = (globalThis as unknown as { expo: { modules: Record<string, unknown> } }).expo
  .modules;
const realExpoUpdates = expoModules.ExpoUpdates;
const UPDATES = {
  isEnabled: true,
  updateId: '99999999-2222-3333-4444-555555555555',
  channel: 'internal',
  runtimeVersion: 'deneme-runtime-1',
};

function fakeExpoUpdates(fields: Record<string, unknown> = {}): void {
  Object.defineProperty(expoModules, 'ExpoUpdates', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: { ...UPDATES, ...fields },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  envelopes.length = 0;
  mockEnv.flavor = 'internal';
  mockEnv.sentryDsn = DSN;
  fakeExpoUpdates();
});

afterEach(async () => {
  await telemetry.shutdown();
  Sentry.getIsolationScope().clear();
  Sentry.getCurrentScope().clear();
  Object.defineProperty(expoModules, 'ExpoUpdates', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: realExpoUpdates,
  });
});

describe('sentryOptions()', () => {
  it('keeps the native layer, personal data, sessions and captures of the screen off', () => {
    const options = telemetry.sentryOptions();
    expect(options).toMatchObject({
      dsn: DSN,
      environment: 'internal',
      release: 'app.mutalaa.internal@1.2.3+45',
      dist: '45',
      enableNative: false,
      sendDefaultPii: false,
      enableAutoSessionTracking: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
    });
    for (const key of [
      'tracesSampleRate',
      'tracesSampler',
      'profilesSampleRate',
      'replaysSessionSampleRate',
      'replaysOnErrorSampleRate',
    ]) {
      expect(options).not.toHaveProperty(key);
    }
    expect(options.beforeSend).toBeDefined();
    expect(options.beforeBreadcrumb).toBeDefined();
  });
});

describe('start conditions', () => {
  it.each([
    [
      'the record is unreadable',
      { yuklemeDurumu: 'okunamadi', hataRaporlari: true },
      'internal',
      DSN,
    ],
    [
      'the user turned reports off',
      { yuklemeDurumu: 'yuklendi', hataRaporlari: false },
      'internal',
      DSN,
    ],
    ['the build is dev', ON, 'dev', DSN],
    ['there is no DSN', ON, 'public', null],
  ] as const)('does not start when %s', async (_name, settings, flavor, dsn) => {
    mockEnv.flavor = flavor;
    mockEnv.sentryDsn = dsn;
    const sdkInit = jest.mocked(Sentry.init);
    telemetry.init(settings, { transport });
    telemetry.captureError(new Error('deneme'), { errorKind: 'deneme' });
    expect(sdkInit).not.toHaveBeenCalled();
    expect(await flushed()).toEqual([]);
  });

  it('does not start in a dev build when the choice is turned on', async () => {
    mockEnv.flavor = 'dev';
    const sdkInit = jest.mocked(Sentry.init);
    await telemetry.setEnabled(true);
    expect(sdkInit).not.toHaveBeenCalled();
  });

  it('starts on a first install of an internal build', async () => {
    start();
    telemetry.captureError(new Error('deneme'), { errorKind: 'deneme' });
    expect(await flushed()).toHaveLength(1);
  });
});

describe('on, off, on', () => {
  it('sends, stays silent and closes the SDK, then sends again', async () => {
    const close = jest.mocked(Sentry.close);
    start();
    telemetry.captureError(new Error('bir'), { errorKind: 'bir' });
    expect(await flushed()).toHaveLength(1);

    await telemetry.setEnabled(false);
    expect(close).toHaveBeenCalledTimes(1);
    envelopes.length = 0;
    telemetry.captureError(new Error('iki'), { errorKind: 'iki' });
    Sentry.captureException(new Error('iki, dogrudan'));
    expect(await flushed()).toEqual([]);
    expect(envelopes).toEqual([]);

    await telemetry.setEnabled(true);
    telemetry.captureError(new Error('uc'), { errorKind: 'uc' });
    const events = await flushed();
    expect(events.map((event) => event.extra.errorKind)).toEqual(['uc']);
  });

  it('drops an event that is still being processed when reports are turned off', async () => {
    start();
    telemetry.captureError(new Error('yolda'), { errorKind: 'yolda' });
    await telemetry.setEnabled(false);
    expect(sentEvents()).toEqual([]);
  });

  it('works when reports are turned on again before closing has finished', async () => {
    start();
    const closing = telemetry.setEnabled(false);
    await telemetry.setEnabled(true);
    await closing;
    telemetry.captureError(new Error('yeniden'), { errorKind: 'yeniden' });
    expect(await flushed()).toHaveLength(1);
  });
});

describe('data sending policy', () => {
  /** One breadcrumb of every kind; the secret sits wherever the policy does not allow a value. */
  function addEveryBreadcrumb(secret = SECRET): void {
    const others = ['console', 'touch', 'ui.input', 'ui.click', 'http', 'sentry.event', 'deeplink'];
    for (const category of [...others, 'navigation.dispatch', undefined]) {
      Sentry.addBreadcrumb({ category, message: secret, data: { value: secret, to: secret } });
    }
    Sentry.addBreadcrumb({
      category: 'navigation',
      type: 'navigation',
      message: secret,
      data: {
        from: `/kutuphane/hadis/${secret}?arama=${secret}`,
        to: `/not/[id]?metin=${secret}#${secret}`,
        params: { id: secret },
      },
    });
    for (const category of ['xhr', 'fetch']) {
      Sentry.addBreadcrumb({
        category,
        type: 'http',
        message: secret,
        data: {
          url: `https://${secret}@paket.example.invalid/manifest.json?q=${secret}#${secret}`,
          method: 'GET',
          status_code: 200,
          request_body_size: secret,
          body: secret,
        },
      });
    }
  }

  function leakingEvent(secret = SECRET): Parameters<typeof Sentry.captureEvent>[0] {
    return {
      message: secret,
      logentry: { message: secret },
      transaction: secret,
      server_name: secret,
      logger: secret,
      release: secret,
      dist: secret,
      environment: secret,
      fingerprint: [secret],
      modules: { [secret]: secret },
      user: { id: secret, email: secret, ip_address: secret, username: secret },
      request: {
        url: secret,
        data: secret,
        query_string: secret,
        headers: { a: secret },
        cookies: { a: secret },
      },
      extra: { not: secret, errorKind: 'ekran', packId: 'core', packVersion: '3' },
      tags: { flavor: secret, not: secret },
      contexts: {
        device: { name: secret, model: secret },
        app: { app_name: secret },
        expo_constants: { session_id: secret, eas_project_id: secret },
        // The three allowed contexts, each with a field that is not in the list. The third one, `ota_updates`, comes
        // from the expo-updates module.
        os: { name: 'Android', version: '16', kernel_version: secret },
        react_native_context: {
          react_native_version: '0.88.2',
          js_engine: 'hermes',
          hermes_version: 'for RN 0.88.2',
          component_stack: secret,
        },
        baska: { deger: secret },
      },
      exception: {
        values: [
          {
            type: 'Error',
            value: secret,
            module: secret,
            mechanism: { type: 'generic', handled: true, data: { a: secret } },
            stacktrace: {
              frames: [
                {
                  filename: `app:///index.android.bundle?${secret}`,
                  function: 'ciz',
                  lineno: 1,
                  colno: 2,
                  in_app: true,
                  context_line: secret,
                  pre_context: [secret],
                  vars: { a: secret },
                },
              ],
            },
          },
        ],
      },
      debug_meta: {
        images: [
          {
            type: 'sourcemap',
            code_file: 'app:///index.android.bundle',
            debug_id: '11111111-2222-3333-4444-555555555555',
            image_addr: secret,
          } as never,
        ],
      },
    };
  }

  const ALLOWED_KEYS = [
    ...['event_id', 'timestamp', 'platform', 'level', 'release', 'dist', 'environment'],
    ...['exception', 'breadcrumbs', 'sdk', 'debug_meta', 'tags', 'extra', 'contexts'],
  ];

  it.each([
    ['ASCII', SECRET],
    ['Turkish', TURKISH_SECRET],
    ['Arabic', ARABIC_SECRET],
  ])('lets no %s secret leave, whatever field or breadcrumb carries it', async (_name, secret) => {
    fakeExpoUpdates({ checkAutomatically: secret, emergencyLaunchReason: secret });
    start();
    addEveryBreadcrumb(secret);
    Sentry.setUser({ id: secret });
    Sentry.setContext('device', { name: secret });
    Sentry.setExtra('not', secret);
    Sentry.setTag('not', secret);
    Sentry.captureEvent(leakingEvent(secret));
    Sentry.captureMessage(secret);
    telemetry.captureError(new Error(secret), { errorKind: 'ekran' });
    telemetry.captureError(new Error(`${secret}\n    at ${secret} (${secret}:1:2)`), {
      errorKind: 'satirli',
    });
    Sentry.captureFeedback({ message: secret, email: secret });

    const events = await flushed();
    expect(events).toHaveLength(4);
    expect(JSON.stringify(envelopes)).not.toContain(secret);
    for (const [header, items] of envelopes) {
      expect(Object.keys(header).every((key) => ['event_id', 'sent_at', 'sdk'].includes(key))).toBe(
        true,
      );
      expect(items.every(([itemHeader]) => itemHeader.type === 'event')).toBe(true);
    }
    for (const event of events) {
      expect(event).not.toHaveProperty('user');
      expect(ALLOWED_KEYS).toEqual(expect.arrayContaining(Object.keys(event)));
    }
  });

  it('rebuilds the event from the allowed fields', async () => {
    fakeExpoUpdates({ checkAutomatically: SECRET, emergencyLaunchReason: SECRET });
    start();
    Sentry.captureEvent(leakingEvent());
    const [event] = await flushed();

    expect(event).toMatchObject({
      release: 'app.mutalaa.internal@1.2.3+45',
      dist: '45',
      environment: 'internal',
    });
    expect(event!.tags).toEqual({ flavor: 'internal' });
    expect(event!.extra).toEqual({ errorKind: 'ekran', packId: 'core', packVersion: '3' });
    // Exactly these keys: one more context, whatever its name, is a leak.
    expect(Object.keys(event!.contexts).sort()).toEqual([
      'os',
      'ota_updates',
      'react_native_context',
    ]);
    expect(event!.contexts).toEqual({
      os: { name: 'Android', version: '16' },
      ota_updates: {
        channel: 'internal',
        runtime_version: 'deneme-runtime-1',
        update_id: '99999999-2222-3333-4444-555555555555',
      },
      react_native_context: {
        react_native_version: '0.88.2',
        js_engine: 'hermes',
        hermes_version: 'for RN 0.88.2',
      },
    });
    expect(event!.exception.values).toEqual([
      {
        type: 'Error',
        value: '[ayıklandı]',
        mechanism: { type: 'generic', handled: true },
        stacktrace: {
          frames: [
            {
              // Rewritten by the SDK; the Jest platform is iOS.
              filename: 'app:///main.jsbundle',
              function: 'ciz',
              lineno: 1,
              colno: 2,
              in_app: true,
            },
          ],
        },
      },
    ]);
  });

  /** `value` in every allowed field that takes a string from the event. */
  function freeTextEvent(value: string): Parameters<typeof Sentry.captureEvent>[0] {
    const frame = { filename: value, abs_path: value, function: value, lineno: 1 };
    return {
      exception: { values: [{ type: 'Error', value: 'x', stacktrace: { frames: [frame] } }] },
      contexts: {
        os: { name: value, version: value },
        ota_updates: { channel: value, runtime_version: value, update_id: value },
        react_native_context: {
          react_native_version: value,
          js_engine: value,
          hermes_version: value,
        },
      },
      debug_meta: { images: [{ type: 'sourcemap', code_file: value } as never] },
      sdk: { name: value, version: value },
    };
  }

  const IDENTITY = { flavor: 'internal', release: 'deneme@1+1', dist: '1' };

  /** The event as it comes out of the filter alone; the SDK would rewrite some fields on its way. */
  function scrubbed(value: string) {
    return scrubEvent(freeTextEvent(value) as Parameters<typeof scrubEvent>[0], IDENTITY);
  }

  it.each([
    ['Turkish text', TURKISH_SECRET],
    ['Arabic letters', ARABIC_SECRET],
    ['a sentence', 'GIZLI DENEME METNI'],
    ['two lines', 'GIZLI\nDENEME'],
  ])('drops %s from every listed field that takes a string', async (_name, secret) => {
    // As it would be written inside JSON.
    const written = JSON.stringify(secret).slice(1, -1);
    expect(JSON.stringify(scrubbed(secret))).not.toContain(written);

    fakeExpoUpdates({ channel: secret, runtimeVersion: secret, updateId: secret });
    start();
    Sentry.captureEvent(freeTextEvent(secret));
    expect(await flushed()).toHaveLength(1);
    // The SDK writes the update fields in lower case.
    expect(JSON.stringify(envelopes).toLowerCase()).not.toContain(written.toLowerCase());
  });

  it('lets identifiers, versions and bundle paths through the same fields', () => {
    const value = 'app:///index.android.bundle';
    // A colon never belongs to a function name, so the frame keeps everything but that.
    const event = scrubbed(value);
    expect(event.exception!.values![0]!.stacktrace!.frames).toEqual([
      { filename: value, abs_path: value, lineno: 1 },
    ]);
    expect(event.contexts).toEqual(freeTextEvent(value).contexts);
    expect(event.sdk).toEqual({ name: value, version: value });
    expect(event.debug_meta).toEqual({ images: [{ type: 'sourcemap', code_file: value }] });

    for (const name of ['ciz', 'new Ciz', 'async ciz', 'Object.ciz', '?anon_0_']) {
      const frames = scrubbed(name).exception!.values![0]!.stacktrace!.frames!;
      expect(frames[0]!.function).toBe(name);
    }
    expect(scrubbed('for RN 0.88.2').contexts).toEqual({
      react_native_context: { hermes_version: 'for RN 0.88.2' },
    });
  });

  it('drops the function names when a message has several lines', async () => {
    start();
    const message = `ilk satir\n    at ${SECRET} (${SECRET}:7:9)`;
    telemetry.captureError(new Error(message), { errorKind: 'satirli' });
    const [event] = await flushed();
    const frames = event!.exception.values[0]!.stacktrace!.frames as Record<string, unknown>[];
    expect(frames.length).toBeGreaterThan(0);
    for (const frame of frames) expect(frame).not.toHaveProperty('function');
    expect(frames.some((frame) => typeof frame.lineno === 'number')).toBe(true);
    expect(JSON.stringify(envelopes)).not.toContain(SECRET);
  });

  it('does not take the first line of the stack for a function name', async () => {
    start();
    // A name that does not end in "Error": the SDK parses "name: message" as a frame.
    const error = new Error(`${SECRET} /a/b`);
    error.name = 'DenemeHatasi';
    error.stack = `DenemeHatasi: ${SECRET} /a/b\n    at ciz (app.js:1:2)`;
    telemetry.captureError(error, { errorKind: 'ad' });
    const [event] = await flushed();
    const frames = event!.exception.values[0]!.stacktrace!.frames as { function?: string }[];
    expect(frames.map((frame) => frame.function)).toContain('ciz');
    expect(JSON.stringify(envelopes)).not.toContain(SECRET);
  });

  it('keeps type, code_file and debug_id of the debug images and nothing else', async () => {
    start();
    Sentry.captureEvent(leakingEvent());
    const [event] = await flushed();
    expect(event!.debug_meta).toEqual({
      images: [
        {
          type: 'sourcemap',
          code_file: 'app:///index.android.bundle',
          debug_id: '11111111-2222-3333-4444-555555555555',
        },
      ],
    });
  });

  it('sends only the name and version of the SDK, and tells Sentry not to infer the IP address', async () => {
    start();
    telemetry.captureError(new Error('deneme'), { errorKind: 'deneme' });
    const [event] = await flushed();
    expect(event!.sdk).toEqual({
      name: 'sentry.javascript.react-native',
      version: '8.28.1',
      settings: { infer_ip: 'never' },
    });
  });

  it('keeps the code of an AppError and hides every other message', async () => {
    start();
    telemetry.captureError(new AppError('settings_invalid'), { errorKind: 'ayar' });
    telemetry.captureError(new TypeError('serbest metin'), { errorKind: 'tip' });
    const events = await flushed();
    expect(events.map((event) => event.exception.values[0])).toEqual([
      expect.objectContaining({ type: 'AppError', value: 'settings_invalid' }),
      expect.objectContaining({ type: 'TypeError', value: '[ayıklandı]' }),
    ]);
    const frames = events[0]!.exception.values[0]!.stacktrace!.frames as object[];
    expect(frames.length).toBeGreaterThan(0);
  });

  it('keeps only navigation and network breadcrumbs, without parameters and queries', async () => {
    start();
    addEveryBreadcrumb();
    telemetry.captureError(new Error('deneme'), { errorKind: 'deneme' });
    const [event] = await flushed();
    const timestamp = expect.any(Number);
    const network = {
      type: 'http',
      timestamp,
      data: {
        url: 'https://paket.example.invalid/manifest.json',
        method: 'GET',
        status_code: 200,
      },
    };
    expect(event!.breadcrumbs).toEqual([
      {
        type: 'navigation',
        category: 'navigation',
        timestamp,
        data: { from: '/kutuphane/hadis/[param]', to: '/not/[id]' },
      },
      { ...network, category: 'xhr' },
      { ...network, category: 'fetch' },
    ]);
  });
});
