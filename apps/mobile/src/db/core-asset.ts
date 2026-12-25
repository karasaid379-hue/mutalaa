// The embedded core pair (K-56 item 7), written by scripts/fetch-core.mjs and kept out of git. Metro resolves both when
// it bundles, so a missing file stops the bundling, not the app. metro.config.js can point both to the synthetic core.

export interface EmbeddedCoreInfo {
  version: string;
  sha256: string;
  size_bytes: number;
  /** Time and canonical digest of the manifest it came from: the base of the replay check. */
  manifest_generated_at: string;
  manifest_digest: string;
  /** True for the synthetic placeholder; only a dev build opens it. */
  fixture: boolean;
}

/* eslint-disable @typescript-eslint/no-require-imports */
export const embeddedCoreInfo = require('../../assets/db/core.json') as EmbeddedCoreInfo;
/** Asset number of core.db, for expo-asset. */
export const embeddedCoreModule = require('../../assets/db/core.db') as number;
