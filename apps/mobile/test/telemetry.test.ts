// Tests for src/lib/telemetry (A21.6): the real @sentry/react-native JavaScript SDK with a fake transport that
// keeps the envelopes in memory. Only the native modules and the build values are fake.
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import './fake-intervals';

import * as Sentry from '@sentry/react-native';

import { AppError } from '../src/lib/errors';
import * as telemetry from '../src/lib/telemetry';

const DSN = 'https://public@example.invalid/1';
const SECRET = 'GIZLI-DENEME-METNI-7F3A';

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

beforeEach(() => {
  jest.clearAllMocks();
  envelopes.length = 0;
  mockEnv.flavor = 'internal';
  mockEnv.sentryDsn = DSN;
});

afterEach(async () => {
  await telemetry.shutdown();
  Sentry.getIsolationScope().clear();
  Sentry.getCurrentScope().clear();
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
  function addEveryBreadcrumb(): void {
    const others = ['console', 'touch', 'ui.input', 'ui.click', 'http', 'sentry.event', 'deeplink'];
    for (const category of [...others, 'navigation.dispatch', undefined]) {
      Sentry.addBreadcrumb({ category, message: SECRET, data: { value: SECRET, to: SECRET } });
    }
    Sentry.addBreadcrumb({
      category: 'navigation',
      type: 'navigation',
      message: SECRET,
      data: {
        from: `/kutuphane/hadis/${SECRET}?arama=${SECRET}`,
        to: `/not/[id]?metin=${SECRET}#${SECRET}`,
        params: { id: SECRET },
      },
    });
    for (const category of ['xhr', 'fetch']) {
      Sentry.addBreadcrumb({
        category,
        type: 'http',
        message: SECRET,
        data: {
          url: `https://${SECRET}@paket.example.invalid/manifest.json?q=${SECRET}#${SECRET}`,
          method: 'GET',
          status_code: 200,
          request_body_size: SECRET,
          body: SECRET,
        },
      });
    }
  }

  function leakingEvent(): Parameters<typeof Sentry.captureEvent>[0] {
    return {
      message: SECRET,
      logentry: { message: SECRET },
      transaction: SECRET,
      server_name: SECRET,
      logger: SECRET,
      release: SECRET,
      dist: SECRET,
      environment: SECRET,
      fingerprint: [SECRET],
      modules: { [SECRET]: SECRET },
      user: { id: SECRET, email: SECRET, ip_address: SECRET, username: SECRET },
      request: {
        url: SECRET,
        data: SECRET,
        query_string: SECRET,
        headers: { a: SECRET },
        cookies: { a: SECRET },
      },
      extra: { not: SECRET, errorKind: 'ekran', packId: 'core', packVersion: '3' },
      tags: { flavor: SECRET, not: SECRET },
      contexts: {
        device: { name: SECRET, model: SECRET },
        app: { app_name: SECRET },
        expo_constants: { session_id: SECRET, eas_project_id: SECRET },
        os: { name: 'Android', version: '16', kernel_version: SECRET },
        baska: { deger: SECRET },
      },
      exception: {
        values: [
          {
            type: 'Error',
            value: SECRET,
            module: SECRET,
            mechanism: { type: 'generic', handled: true, data: { a: SECRET } },
            stacktrace: {
              frames: [
                {
                  filename: `app:///index.android.bundle?${SECRET}`,
                  function: 'ciz',
                  lineno: 1,
                  colno: 2,
                  in_app: true,
                  context_line: SECRET,
                  pre_context: [SECRET],
                  vars: { a: SECRET },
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
            image_addr: SECRET,
          } as never,
        ],
      },
    };
  }

  const ALLOWED_KEYS = [
    ...['event_id', 'timestamp', 'platform', 'level', 'release', 'dist', 'environment'],
    ...['exception', 'breadcrumbs', 'sdk', 'debug_meta', 'tags', 'extra', 'contexts'],
  ];

  it('lets no secret leave, whatever field or breadcrumb carries it', async () => {
    start();
    addEveryBreadcrumb();
    Sentry.setUser({ id: SECRET });
    Sentry.setContext('device', { name: SECRET });
    Sentry.setExtra('not', SECRET);
    Sentry.setTag('not', SECRET);
    Sentry.captureEvent(leakingEvent());
    Sentry.captureMessage(SECRET);
    telemetry.captureError(new Error(SECRET), { errorKind: 'ekran' });
    telemetry.captureError(new Error(`${SECRET}\n    at ${SECRET} (${SECRET}:1:2)`), {
      errorKind: 'satirli',
    });
    Sentry.captureFeedback({ message: SECRET, email: SECRET });

    const events = await flushed();
    expect(events).toHaveLength(4);
    expect(JSON.stringify(envelopes)).not.toContain(SECRET);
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
    expect(event!.contexts.os).toEqual({ name: 'Android', version: '16' });
    expect(Object.keys(event!.contexts)).toEqual(
      expect.not.arrayContaining(['device', 'app', 'expo_constants', 'baska', 'trace']),
    );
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
