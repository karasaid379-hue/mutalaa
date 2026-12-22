// Error reporting (A21.6). This is the only module of the app that imports Sentry, and `captureError` is the only
// way to report. Only the JavaScript layer sends (`enableNative: false`, K-54); scrub.ts holds the data policy.
//
// lib/ does not import features/, so the settings are passed in: src/features/startup calls `init` once the
// settings store is loaded and `setEnabled` when the user changes the choice.
import * as Sentry from '@sentry/react-native';
import * as Application from 'expo-application';

import { flavor, sentryDsn } from '@/lib/env';

import { gateEnvelope, scrubBreadcrumb, scrubEvent, type ReportIdentity } from './scrub';

/** The part of the settings state that decides whether reporting starts. */
export interface TelemetrySettings {
  yuklemeDurumu: 'yeni' | 'yuklendi' | 'okunamadi';
  hataRaporlari: boolean;
}

export interface ErrorReport {
  errorKind: string;
  packId?: string;
  packVersion?: string | number;
}

export interface TelemetryOverrides {
  /** Replaces the network transport; tests collect the envelopes with it. */
  transport?: Sentry.ReactNativeOptions['transport'];
}

/** Number of the running client; a client whose number is no longer current may not send anything. */
let generation = 0;
let running = false;
let overrides: TelemetryOverrides = {};

/** `release` and `dist` as the source map upload names them (A21 data sending policy). */
function reportIdentity(): ReportIdentity {
  const { applicationId, nativeApplicationVersion, nativeBuildVersion } = Application;
  const complete = applicationId && nativeApplicationVersion && nativeBuildVersion;
  return {
    flavor,
    release: complete
      ? `${applicationId}@${nativeApplicationVersion}+${nativeBuildVersion}`
      : undefined,
    dist: nativeBuildVersion ?? undefined,
  };
}

/** Every option of Sentry.init. `isOpen` turns false when the client that got these options is shut down. */
export function sentryOptions(isOpen: () => boolean = () => true): Sentry.ReactNativeOptions {
  const identity = reportIdentity();
  return {
    dsn: sentryDsn ?? undefined,
    environment: identity.flavor,
    release: identity.release,
    dist: identity.dist,
    enableNative: false,
    sendDefaultPii: false,
    enableAutoSessionTracking: false,
    sendClientReports: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    // No performance tracing and no session replay: no sample rate is set at all.
    enableAutoPerformanceTracing: false,
    enableAppStartTracking: false,
    enableNativeFramesTracking: false,
    enableStallTracking: false,
    enableUserInteractionTracing: false,
    enableCaptureFailedRequests: false,
    integrations: [Sentry.expoRouterIntegration()],
    beforeSend: (event) => (isOpen() ? scrubEvent(event, identity) : null),
    beforeBreadcrumb: (breadcrumb) => (isOpen() ? scrubBreadcrumb(breadcrumb) : null),
  };
}

/** Starts Sentry unless it runs already, the build is `dev` or there is no DSN. */
function start(): void {
  if (running || flavor === 'dev' || sentryDsn === null) return;
  generation += 1;
  const own = generation;
  const isOpen = () => own === generation;
  const identity = reportIdentity();
  Sentry.init({ ...sentryOptions(isOpen), ...overrides });
  Sentry.getClient()?.on('beforeEnvelope', (envelope) => {
    gateEnvelope(envelope, isOpen(), identity);
  });
  running = true;
}

/** Call once, after the settings are loaded. An unreadable record keeps reporting off. */
export function init(ayarlar: TelemetrySettings, options: TelemetryOverrides = {}): void {
  overrides = options;
  if (ayarlar.yuklemeDurumu !== 'okunamadi' && ayarlar.hataRaporlari) start();
}

/** Follows the user's choice. Turning off takes effect before this function returns. */
export async function setEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    start();
    return;
  }
  if (!running) return;
  running = false;
  generation += 1;
  Sentry.getIsolationScope().clearBreadcrumbs();
  await Sentry.close();
}

export function captureError(error: unknown, report: ErrorReport): void {
  if (!running) return;
  const { errorKind, packId, packVersion } = report;
  Sentry.captureException(error, { extra: { errorKind, packId, packVersion } });
}

export function shutdown(): Promise<void> {
  return setEnabled(false);
}
