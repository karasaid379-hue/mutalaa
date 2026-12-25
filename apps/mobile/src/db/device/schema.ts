// Drizzle schema of device.db (Depolama yoneticisi 2). Device specific: never synced, not in a backup, and it can be
// rebuilt from the disk. Times are epoch milliseconds.
import { index, integer, primaryKey, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';

export const installedPack = sqliteTable('installed_pack', {
  packId: text('pack_id').primaryKey(),
  kind: text('kind', {
    enum: [
      'core',
      'tefsir',
      'hadis',
      'risale',
      'kelime_kok',
      'mushaf_a',
      'mushaf_b',
      'ses',
      'test',
    ],
  }).notNull(),
  version: text('version').notNull(),
  sha256: text('sha256').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  diskBytes: integer('disk_bytes').notNull(),
  minAppVersion: text('min_app_version'),
  /** JSON array of pack ids. */
  dependsOn: text('depends_on').notNull().default('[]'),
  /** Relative to packs/. */
  path: text('path').notNull(),
  source: text('source', { enum: ['embedded', 'download'] }).notNull(),
  state: text('state', { enum: ['active', 'pending_delete', 'disabled', 'broken'] }).notNull(),
  stateReason: text('state_reason', {
    enum: ['not_visible', 'app_version', 'missing_file', 'integrity'],
  }),
  pinned: integer('pinned', { mode: 'boolean' }).notNull().default(false),
  installedAt: integer('installed_at').notNull(),
  lastUsedAt: integer('last_used_at'),
  availableVersion: text('available_version'),
  availableBytes: integer('available_bytes'),
});

/** Written from A29 on. */
export const downloadJob = sqliteTable(
  'download_job',
  {
    id: text('id').primaryKey(),
    packId: text('pack_id').notNull(),
    targetVersion: text('target_version').notNull(),
    scope: text('scope').notNull().default(''),
    url: text('url').notNull(),
    expectedSha256: text('expected_sha256'),
    expectedBytes: integer('expected_bytes'),
    tempPath: text('temp_path'),
    resumeData: text('resume_data'),
    bytesDone: integer('bytes_done').notNull().default(0),
    filesTotal: integer('files_total'),
    filesDone: integer('files_done'),
    state: text('state').notNull(),
    pauseReason: text('pause_reason'),
    allowCellular: integer('allow_cellular', { mode: 'boolean' }).notNull().default(false),
    priority: integer('priority').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    integrityFails: integer('integrity_fails').notNull().default(0),
    nextRetryAt: integer('next_retry_at'),
    lastError: text('last_error'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [unique('download_job_target').on(t.packId, t.targetVersion, t.scope)],
);

/** Written from A27 on; one file per surah (K-41). */
export const audioFile = sqliteTable(
  'audio_file',
  {
    kayit: text('kayit').notNull(),
    sure: integer('sure').notNull(),
    dosyaSurumu: text('dosya_surumu').notNull(),
    bytes: integer('bytes').notNull(),
    sha256: text('sha256').notNull(),
    downloadedAt: integer('downloaded_at').notNull(),
    lastPlayedAt: integer('last_played_at'),
  },
  (t) => [
    primaryKey({ columns: [t.kayit, t.sure, t.dosyaSurumu] }),
    index('audio_file_played').on(t.kayit, t.lastPlayedAt),
  ],
);
