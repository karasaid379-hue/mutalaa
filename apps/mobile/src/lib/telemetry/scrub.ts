// The data sending policy of A21 ("Veri gönderim politikası" in the phase file), as pure functions.
//
// Nothing here deletes fields from an incoming object. Every event and breadcrumb is built anew from the listed
// fields, so a field that a later SDK version adds is dropped until the policy names it.
import type { Breadcrumb, ErrorEvent, Exception, StackFrame } from '@sentry/react-native';

import { APP_ERROR_CODES } from '@/lib/errors';

export const REDACTED = '[ayıklandı]';

/** Values of the build. They are written by the app, never copied from the incoming event. */
export interface ReportIdentity {
  flavor: string;
  release: string | undefined;
  dist: string | undefined;
}

const LEVELS = ['fatal', 'error', 'warning', 'log', 'info', 'debug'] as const;

/** Segments of the route tree (Mobil ekranlar 2). Any other segment of a navigation breadcrumb is a value. */
const ROUTE_SEGMENTS = new Set([
  ...['(tabs)', '[...capa]', '_sitemap', 'index', 'onboarding', 'not', 'hatim', 'yeni', 'sayfa'],
  ...['oku', 'fihrist', 'tefsir', 'kutuphane', 'hadis', 'risale', 'ara', 'defterim', 'koleksiyon'],
  ...[
    'ayarlar',
    'gorunum',
    'okuma',
    'mushaf',
    'okuyucu',
    'depolama',
    'ilerleme',
    'erisilebilirlik',
  ],
  ...['kaynaklar', 'hakkinda', 'gelistirici', 'vitrin', 'veri-katmani', 'cizim-sinamasi'],
  ...['arama-olcumu', 'oz-test', 'meal-secimi', 'baglanti-olcumu', 'mushaf-a'],
  ...['[sure]', '[ayet]', '[koleksiyon]', '[no]', '[kitap]', '[...bolum]', '[id]', '[packId]'],
  ...['[...capa]', '[param]'],
]);

// The fields that take a string from the event let printable ASCII without spaces through: identifiers, versions
// and bundle paths pass, sentences, Turkish and Arabic text and line breaks do not. The two other patterns are the
// same filter with the one prefix that has a space.
const PLAIN = /^[\x21-\x7e]{1,300}$/;
/**
 * A function name, as opposed to text, without a colon. For an error whose name does not end in "Error" the first
 * line of the stack, "Name: message", is parsed as a frame too; its "function" holds a colon and spaces.
 */
const FUNCTION_NAME = /^((new|async) )?[\x21-\x39\x3b-\x7e]{1,120}$/;
/** Hermes reports its version as a number or as "for RN 0.88.2". */
const HERMES_VERSION = /^(for RN )?[\x21-\x7e]{1,80}$/;

type Fields = Record<string, unknown>;

function record(value: unknown): Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Fields)
    : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function matching(value: unknown, pattern: RegExp): string | undefined {
  return typeof value === 'string' && pattern.test(value) ? value : undefined;
}

function plain(value: unknown): string | undefined {
  return matching(value, PLAIN);
}

function number(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function flag(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

/** A short identifier; free text (spaces, non-ASCII letters, line breaks) does not pass. */
function token(value: unknown): string | undefined {
  return typeof value === 'string' && /^[A-Za-z0-9_$.:+-]{1,80}$/.test(value) ? value : undefined;
}

function level(value: unknown): (typeof LEVELS)[number] | undefined {
  return LEVELS.find((candidate) => candidate === value);
}

/** The object without its undefined fields; undefined when no field is left. */
function compact<T extends object>(value: T): T | undefined {
  const entries = Object.entries(value).filter(([, field]) => field !== undefined);
  return entries.length === 0 ? undefined : (Object.fromEntries(entries) as T);
}

function withoutQuery(value: string): string {
  return value.split(/[?#]/, 1)[0] ?? '';
}

function routeTemplate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return withoutQuery(value)
    .split('/')
    .map((segment) => (segment === '' || ROUTE_SEGMENTS.has(segment) ? segment : '[param]'))
    .join('/');
}

/** Only network addresses; no query, fragment or user information. */
function plainUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return undefined;
  return withoutQuery(value).replace(/^([A-Za-z]+:\/\/)[^/]*@/, '$1');
}

/** The breadcrumb to keep, or null: only navigation and network breadcrumbs are sent. */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  const { category } = breadcrumb;
  const data = record(breadcrumb.data);
  let kept: Fields | undefined;
  if (category === 'navigation') {
    kept = compact({ from: routeTemplate(data.from), to: routeTemplate(data.to) });
  } else if (category === 'xhr' || category === 'fetch') {
    kept = compact({
      url: plainUrl(data.url),
      method: token(data.method),
      status_code: number(data.status_code),
    });
  } else {
    return null;
  }
  return (
    compact<Breadcrumb>({
      type: token(breadcrumb.type),
      category,
      level: level(breadcrumb.level),
      timestamp: number(breadcrumb.timestamp),
      data: kept,
    }) ?? null
  );
}

function scrubFrame(input: unknown, withName: boolean): StackFrame | undefined {
  const frame = record(input);
  const filename = text(frame.filename);
  const path = text(frame.abs_path);
  return compact<StackFrame>({
    filename: filename === undefined ? undefined : plain(withoutQuery(filename)),
    abs_path: path === undefined ? undefined : plain(withoutQuery(path)),
    function: withName ? matching(frame.function, FUNCTION_NAME) : undefined,
    lineno: number(frame.lineno),
    colno: number(frame.colno),
    in_app: flag(frame.in_app),
  });
}

function scrubException(input: unknown): Exception {
  const exception = record(input);
  const type = token(exception.type) ?? 'Error';
  // The message of an AppError is its code; every other message may carry user data.
  const code =
    type === 'AppError' ? APP_ERROR_CODES.find((known) => known === exception.value) : undefined;
  const mechanism = record(exception.mechanism);
  // The stack text starts with the message, so a later line of a message can be parsed as a frame and end up in
  // `function`. The file name does not give such a frame away: on Expo every file name is rewritten to the bundle
  // name before this runs. Line and column stay, and the source map gives the function names back.
  const withName = !/[\r\n]/.test(text(exception.value) ?? '');
  const frames = list(record(exception.stacktrace).frames)
    .map((frame) => scrubFrame(frame, withName))
    .filter((frame) => frame !== undefined);
  return {
    type,
    value: code ?? REDACTED,
    ...(exception.mechanism === undefined
      ? {}
      : {
          mechanism: {
            type: token(mechanism.type) ?? 'generic',
            handled: flag(mechanism.handled),
          },
        }),
    ...(frames.length === 0 ? {} : { stacktrace: { frames } }),
  };
}

function scrubContexts(input: unknown): ErrorEvent['contexts'] {
  const contexts = record(input);
  const os = record(contexts.os);
  const updates = record(contexts.ota_updates);
  const native = record(contexts.react_native_context);
  return compact({
    os: compact({ name: plain(os.name), version: plain(os.version) }),
    ota_updates: compact({
      channel: plain(updates.channel),
      runtime_version: plain(updates.runtime_version),
      update_id: plain(updates.update_id),
    }),
    react_native_context: compact({
      react_native_version: plain(native.react_native_version),
      js_engine: plain(native.js_engine),
      hermes_version: matching(native.hermes_version, HERMES_VERSION),
    }),
  });
}

/** Builds the event that may leave the device from the listed fields of `event`. */
export function scrubEvent(event: ErrorEvent, identity: ReportIdentity): ErrorEvent {
  const extra = record(event.extra);
  const sdk = record(event.sdk);
  const values = list(event.exception?.values).map(scrubException);
  const breadcrumbs = list(event.breadcrumbs)
    .map((breadcrumb) => scrubBreadcrumb(record(breadcrumb) as Breadcrumb))
    .filter((breadcrumb) => breadcrumb !== null);
  const images = list(record(event.debug_meta).images)
    .map((input) => {
      const image = record(input);
      return compact({
        type: token(image.type),
        code_file: plain(image.code_file),
        debug_id: token(image.debug_id),
      });
    })
    .filter((image) => image !== undefined);

  return {
    type: undefined,
    ...compact({
      event_id: token(event.event_id),
      timestamp: number(event.timestamp),
      platform: token(event.platform),
      level: level(event.level),
      release: identity.release,
      dist: identity.dist,
      environment: identity.flavor,
      exception: values.length === 0 ? undefined : { values },
      breadcrumbs: breadcrumbs.length === 0 ? undefined : breadcrumbs,
      sdk: compact({ name: plain(sdk.name), version: plain(sdk.version) }),
      debug_meta:
        images.length === 0
          ? undefined
          : { images: images as NonNullable<ErrorEvent['debug_meta']>['images'] },
      tags: { flavor: identity.flavor },
      extra: compact({
        errorKind: token(extra.errorKind),
        packId: token(extra.packId),
        packVersion: token(extra.packVersion) ?? number(extra.packVersion),
      }),
      contexts: scrubContexts(event.contexts),
    }),
  };
}

/**
 * Last gate before the transport, run on the finished envelope. It is needed because the SDK adds `sdk.packages`
 * and `sdk.integrations` after `beforeSend`, and because some item types never pass `beforeSend`.
 * Changes the envelope in place: only error events stay, scrubbed again; with `open` false nothing stays.
 */
export function gateEnvelope(envelope: unknown, open: boolean, identity: ReportIdentity): void {
  const [header, items] = envelope as [Fields, [Fields, unknown][]];
  for (const key of Object.keys(header)) {
    if (key !== 'event_id' && key !== 'sent_at' && key !== 'sdk') delete header[key];
  }
  const kept: [Fields, unknown][] = [];
  for (const [itemHeader, payload] of open ? items : []) {
    if (itemHeader.type !== 'event') continue;
    const event = scrubEvent(payload as ErrorEvent, identity);
    // `infer_ip: 'never'` carries no data. Without it Sentry may fill in the address of the connection as the
    // IP of the user for JavaScript events.
    const sdk = { ...event.sdk, settings: { infer_ip: 'never' } };
    kept.push([itemHeader, { ...event, sdk }]);
  }
  items.splice(0, items.length, ...kept);
}
