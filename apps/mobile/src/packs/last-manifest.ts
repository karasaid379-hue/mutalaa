// The last manifest that passed every check (K-21, K-56 item 4). Only manifest.ts writes it, after the verification;
// so a rejected manifest never replaces a good one and the app goes on with the last good one.
import { embeddedCoreInfo } from '@/db/core-asset';
import { kv } from '@/lib/kv';
import { KV_KEYS } from '@/lib/kv-keys';
import { compareUtc, type Manifest } from './manifest-verify';

export interface StoredManifest {
  manifest: Manifest;
  /** SHA-256 of the signed bytes; with `generated_at` it is the mark of the replay check. */
  digest: string;
  /** For the HTTP cache only. */
  etag: string | null;
}

/**
 * Null when there is none, and when an app update brought a core from a newer manifest: the stored one is then older
 * than the base of the replay check (or another one of the same time), so neither its packs nor its ETag count.
 */
export function readLastManifest(): StoredManifest | null {
  const text = kv.getString(KV_KEYS.manifest);
  if (text === undefined) return null;
  try {
    const stored = JSON.parse(text) as StoredManifest;
    const base = embeddedCoreInfo;
    const order = compareUtc(stored.manifest.generated_at, base.manifest_generated_at);
    return order > 0 || (order === 0 && stored.digest === base.manifest_digest) ? stored : null;
  } catch {
    return null; // A damaged record is like none: the next manifest is measured against the embedded core.
  }
}

export function writeLastManifest(stored: StoredManifest): void {
  kv.set(KV_KEYS.manifest, JSON.stringify(stored));
}
