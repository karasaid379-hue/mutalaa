// Every MMKV key of the app (A21.4). A key is `area.name` in lower-case ASCII.
export const KV_KEYS = {
  /** Persisted record of useSettings. */
  settings: 'ayarlar.tercihler',
  /** Written and removed again by the MMKV check of the developer screen. */
  developerCheck: 'gelistirici.denetim',
} as const;
