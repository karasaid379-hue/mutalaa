// Every MMKV key of the app (A21.4). A key is `area.name` in lower-case ASCII.
export const KV_KEYS = {
  /** Persisted record of useSettings. */
  settings: 'ayarlar.tercihler',
  /** Last manifest that passed every check, with its digest and ETag (src/packs/last-manifest.ts). */
  manifest: 'paketler.manifest',
  /** Copy of the last Quran reading position that user.db took (features/reader/reading-position.ts). */
  readingPosition: 'okuma.konum',
  /** Written and removed again by the MMKV check of the developer screen. */
  developerCheck: 'gelistirici.denetim',
} as const;
