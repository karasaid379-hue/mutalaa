// The last manifest that passed every check (K-21, K-56 item 4). Only manifest.ts writes it, after the verification;
// so a rejected manifest never replaces a good one and the app goes on with the last good one.
import { kv } from '@/lib/kv';
import { KV_KEYS } from '@/lib/kv-keys';
import type { Manifest } from './manifest-verify';

export interface StoredManifest {
  manifest: Manifest;
  /** SHA-256 of the signed bytes; with `generated_at` it is the mark of the replay check. */
  digest: string;
  /** For the HTTP cache only. */
  etag: string | null;
}

export function readLastManifest(): StoredManifest | null {
  const text = kv.getString(KV_KEYS.manifest);
  if (text === undefined) return null;
  try {
    return JSON.parse(text) as StoredManifest;
  } catch {
    return null; // A damaged record is like none: the next manifest is measured against the embedded core.
  }
}

export function writeLastManifest(stored: StoredManifest): void {
  kv.set(KV_KEYS.manifest, JSON.stringify(stored));
}
