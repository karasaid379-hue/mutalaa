import { integer, text } from 'drizzle-orm/sqlite-core';

/**
 * Columns of every synced user.db table (Kullanici verisi ve senkron 2; K-15, K-56 item 6). A function, because
 * Drizzle builders belong to one table. Only the write helper of the app fills them.
 */
export const syncColumns = () => ({
  /** UUIDv7, made on the device. */
  id: text('id').primaryKey(),
  /** Hybrid logical clock of the last change. */
  hlc: text('hlc').notNull(),
  /** Physical part of `hlc` in epoch milliseconds; for display only. */
  updatedAt: integer('updated_at').notNull(),
  /** Soft delete; null while the row lives. */
  deletedAt: integer('deleted_at'),
  /** Server version the row is based on; 0 until the first sync. A local change never touches it. */
  baseVersion: integer('base_version').notNull().default(0),
  /** Device that made the last change. */
  deviceId: text('device_id').notNull(),
});
