// Drizzle schema of user.db; the DDL and its rules are in Kullanici verisi ve senkron 2.
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { syncColumns } from './columns.js';

export const collection = sqliteTable('collection', {
  ...syncColumns(),
  name: text('name').notNull(),
  color: integer('color'),
  sortKey: text('sort_key').notNull(),
});

export const bookmark = sqliteTable(
  'bookmark',
  {
    ...syncColumns(),
    /** Unit anchor, or an ayah range such as 'q:2:255-257'. */
    anchor: text('anchor').notNull(),
    /** Readable address, copied from the pack when the row is made. */
    label: text('label').notNull(),
    excerpt: text('excerpt'),
    /** Hash of the unit at that time; null for an ayah range. */
    contentHash: text('content_hash'),
    title: text('title'),
    collectionId: text('collection_id'),
    sortKey: text('sort_key').notNull(),
  },
  (t) => [
    index('bookmark_anchor')
      .on(t.anchor)
      .where(sql`deleted_at IS NULL`),
    index('bookmark_collection')
      .on(t.collectionId, t.sortKey)
      .where(sql`deleted_at IS NULL`),
  ],
);

export const highlight = sqliteTable(
  'highlight',
  {
    ...syncColumns(),
    anchor: text('anchor').notNull(),
    /** Word positions in the Quran, code points in other text; half open; both null for the whole unit. */
    spanStart: integer('span_start'),
    spanEnd: integer('span_end'),
    contentHash: text('content_hash').notNull(),
    label: text('label').notNull(),
    excerpt: text('excerpt'),
    quote: text('quote'),
    prefix: text('prefix'),
    suffix: text('suffix'),
    /** Color slot 1-5; the color itself comes from the design tokens. */
    color: integer('color').notNull(),
    groupId: text('group_id'),
  },
  (t) => [
    index('highlight_anchor')
      .on(t.anchor)
      .where(sql`deleted_at IS NULL`),
    check('highlight_color', sql`color BETWEEN 1 AND 5`),
    check('highlight_span_pair', sql`(span_start IS NULL) = (span_end IS NULL)`),
    check('highlight_span_order', sql`span_start IS NULL OR span_start < span_end`),
  ],
);

export const note = sqliteTable(
  'note',
  {
    ...syncColumns(),
    /** Null for a note that belongs to no text. */
    anchor: text('anchor'),
    spanStart: integer('span_start'),
    spanEnd: integer('span_end'),
    contentHash: text('content_hash'),
    label: text('label'),
    excerpt: text('excerpt'),
    quote: text('quote'),
    prefix: text('prefix'),
    suffix: text('suffix'),
    highlightId: text('highlight_id'),
    title: text('title'),
    /** Markdown; links are written [[anchor]]. */
    body: text('body').notNull(),
    /** JSON array of strings. */
    tags: text('tags').notNull().default('[]'),
    collectionId: text('collection_id'),
    /** Id of the original note when this row is a conflict copy. */
    conflictOf: text('conflict_of'),
  },
  (t) => [
    index('note_anchor')
      .on(t.anchor)
      .where(sql`deleted_at IS NULL`),
    index('note_conflict')
      .on(t.conflictOf)
      .where(sql`conflict_of IS NOT NULL AND deleted_at IS NULL`),
    check('note_tags_json', sql`json_valid(tags)`),
  ],
);

export const readingPosition = sqliteTable(
  'reading_position',
  {
    ...syncColumns(),
    /** 'kuran', 'tefsir:elmalili', 'risale:sozler', 'hadis:tecrid'. */
    context: text('context').notNull(),
    anchor: text('anchor').notNull(),
    /** Place inside the unit, 0-1; survives a change of font size or rotation. */
    offsetRatio: real('offset_ratio').notNull().default(0),
    view: text('view').notNull(),
    page: integer('page'),
  },
  // Deletes are soft: a deleted row does not hold its place against a new one.
  (t) => [
    uniqueIndex('reading_position_device_context')
      .on(t.deviceId, t.context)
      .where(sql`deleted_at IS NULL`),
  ],
);

export const hatim = sqliteTable('hatim', {
  ...syncColumns(),
  name: text('name').notNull(),
  layout: text('layout').notNull().default('medine-604'),
  startedAt: integer('started_at').notNull(),
  targetDate: integer('target_date'),
  completedAt: integer('completed_at'),
});

export const hatimPage = sqliteTable(
  'hatim_page',
  {
    ...syncColumns(),
    hatimId: text('hatim_id').notNull(),
    page: integer('page').notNull(),
    readAt: integer('read_at').notNull(),
  },
  (t) => [
    index('hatim_page_live')
      .on(t.hatimId, t.page)
      .where(sql`deleted_at IS NULL`),
  ],
);

export const setting = sqliteTable(
  'setting',
  {
    ...syncColumns(),
    key: text('key').notNull(),
    /** JSON value. */
    value: text('value').notNull(),
  },
  (t) => [
    uniqueIndex('setting_key')
      .on(t.key)
      .where(sql`deleted_at IS NULL`),
    check('setting_value_json', sql`json_valid(value)`),
  ],
);

/** Word book of v1.x; the table exists from the first version. */
export const vocab = sqliteTable(
  'vocab',
  {
    ...syncColumns(),
    lang: text('lang').notNull(),
    key: text('key').notNull(),
    display: text('display').notNull(),
    firstAnchor: text('first_anchor'),
    seenCount: integer('seen_count').notNull().default(1),
    state: text('state').notNull().default('yeni'),
    note: text('note'),
  },
  (t) => [
    uniqueIndex('vocab_key')
      .on(t.lang, t.key)
      .where(sql`deleted_at IS NULL`),
    check('vocab_lang', sql`lang IN ('ar','ota','tr')`),
    check('vocab_state', sql`state IN ('yeni','calisiyor','ogrenildi')`),
  ],
);

/** Queue of changes for the server. Local only; nothing writes it before A36. */
export const outbox = sqliteTable(
  'outbox',
  {
    opId: text('op_id').primaryKey(),
    tbl: text('tbl').notNull(),
    rowId: text('row_id').notNull(),
    hlc: text('hlc').notNull(),
    createdAt: integer('created_at').notNull(),
    sentAt: integer('sent_at'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
  },
  (t) => [index('outbox_row').on(t.tbl, t.rowId)],
);

/** Local only; not synced and not in a backup. Keys: SYNC_STATE_KEYS. */
export const syncState = sqliteTable('sync_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const SYNC_STATE_KEYS = {
  /** UUIDv4 of this device, made at the first start. */
  deviceId: 'device_id',
  /** Last hybrid logical clock value of this device. */
  hlcLast: 'hlc_last',
} as const;

/** The synced tables by SQL name; each carries syncColumns. */
export const syncedTables = {
  collection,
  bookmark,
  highlight,
  note,
  reading_position: readingPosition,
  hatim,
  hatim_page: hatimPage,
  setting,
  vocab,
} as const;

export type SyncedTableName = keyof typeof syncedTables;
