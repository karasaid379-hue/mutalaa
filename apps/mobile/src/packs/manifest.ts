// Manifest client (A23.4): asks for {flavor}/manifest.json, verifies it and keeps the last good one. When to ask is
// decided by A29 (storage screen, every six hours).
import { queryOptions } from '@tanstack/react-query';
import { embeddedCoreInfo } from '@/db/core-asset';
import { flavor, manifestUrl } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { qk } from '@/lib/query';
import { captureError } from '@/lib/telemetry';
import keys from './keys.json';
import { readLastManifest, writeLastManifest } from './last-manifest';
import { verifyManifest, type Manifest, type ManifestMark } from './manifest-verify';

const TIMEOUT_MS = 15_000;

/** The newest accepted manifest: the stored one, or the one that the embedded core came from. */
function newestAccepted(): ManifestMark {
  const stored = readLastManifest();
  if (stored !== null) {
    return { generated_at: stored.manifest.generated_at, digest: stored.digest };
  }
  return {
    generated_at: embeddedCoreInfo.manifest_generated_at,
    digest: embeddedCoreInfo.manifest_digest,
  };
}

async function request(url: string, etag: string | null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: etag === null ? {} : { 'If-None-Match': etag },
      cache: 'no-store',
      // Two libraries declare the global AbortSignal with different types.
      signal: controller.signal as RequestInit['signal'],
    });
    // The body is read inside the time limit too.
    const body = response.status === 200 ? new Uint8Array(await response.arrayBuffer()) : null;
    return { status: response.status, etag: response.headers.get('etag'), body };
  } catch {
    throw new AppError('offline');
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches and verifies the manifest of this build type. Throws `offline`, `http` or `manifest_invalid`. */
export async function fetchManifest(): Promise<Manifest> {
  if (manifestUrl === null) throw new Error('MANIFEST_URL tanimli degil.');
  if (flavor !== 'dev' && !manifestUrl.startsWith('https://')) {
    throw new Error('MANIFEST_URL https olmali.');
  }
  const stored = readLastManifest();
  const { status, etag, body } = await request(manifestUrl, stored?.etag ?? null);
  if (status === 304 && stored !== null) return stored.manifest;
  if (body === null) throw new AppError('http', { status, url: manifestUrl });

  const result = verifyManifest(body, { flavor, keys: keys[flavor], accepted: newestAccepted() });
  if (!result.ok) {
    if (__DEV__) console.warn(`Manifest reddedildi (${result.reason}): ${result.detail}`);
    const error = new AppError('manifest_invalid', { reason: result.reason });
    captureError(error, { errorKind: 'manifest' });
    throw error;
  }
  writeLastManifest({ manifest: result.manifest, digest: result.digest, etag });
  return result.manifest;
}

/** The last good manifest is shown at once and stays when the new one is rejected or the device is offline. */
export const manifestQuery = queryOptions({
  queryKey: qk.manifest(flavor),
  queryFn: fetchManifest,
  enabled: manifestUrl !== null,
  // A rejected manifest is asked for again at the next check, not at once (Mobil mimari 11).
  retry: (failures, error) => failures < 2 && !isAppError(error, 'manifest_invalid'),
  initialData: () => readLastManifest()?.manifest,
  initialDataUpdatedAt: 0,
});
