-- user.db as schema version 0001_live_row_uniqueness left it, with synthetic rows (A23.6). Frozen: when a migration is added, a new
-- fixture is added next to this one and this file does not change.
CREATE TABLE `bookmark` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`anchor` text NOT NULL,
	`label` text NOT NULL,
	`excerpt` text,
	`content_hash` text,
	`title` text,
	`collection_id` text,
	`sort_key` text NOT NULL
);
CREATE INDEX `bookmark_anchor` ON `bookmark` (`anchor`) WHERE deleted_at IS NULL;
CREATE INDEX `bookmark_collection` ON `bookmark` (`collection_id`,`sort_key`) WHERE deleted_at IS NULL;
CREATE TABLE `collection` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`name` text NOT NULL,
	`color` integer,
	`sort_key` text NOT NULL
);
CREATE TABLE `hatim` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`name` text NOT NULL,
	`layout` text DEFAULT 'medine-604' NOT NULL,
	`started_at` integer NOT NULL,
	`target_date` integer,
	`completed_at` integer
);
CREATE TABLE `hatim_page` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`hatim_id` text NOT NULL,
	`page` integer NOT NULL,
	`read_at` integer NOT NULL
);
CREATE INDEX `hatim_page_live` ON `hatim_page` (`hatim_id`,`page`) WHERE deleted_at IS NULL;
CREATE TABLE `highlight` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`anchor` text NOT NULL,
	`span_start` integer,
	`span_end` integer,
	`content_hash` text NOT NULL,
	`label` text NOT NULL,
	`excerpt` text,
	`quote` text,
	`prefix` text,
	`suffix` text,
	`color` integer NOT NULL,
	`group_id` text,
	CONSTRAINT "highlight_color" CHECK(color BETWEEN 1 AND 5),
	CONSTRAINT "highlight_span_pair" CHECK((span_start IS NULL) = (span_end IS NULL)),
	CONSTRAINT "highlight_span_order" CHECK(span_start IS NULL OR span_start < span_end)
);
CREATE INDEX `highlight_anchor` ON `highlight` (`anchor`) WHERE deleted_at IS NULL;
CREATE TABLE `note` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`anchor` text,
	`span_start` integer,
	`span_end` integer,
	`content_hash` text,
	`label` text,
	`excerpt` text,
	`quote` text,
	`prefix` text,
	`suffix` text,
	`highlight_id` text,
	`title` text,
	`body` text NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`collection_id` text,
	`conflict_of` text,
	CONSTRAINT "note_tags_json" CHECK(json_valid(tags))
);
CREATE INDEX `note_anchor` ON `note` (`anchor`) WHERE deleted_at IS NULL;
CREATE INDEX `note_conflict` ON `note` (`conflict_of`) WHERE conflict_of IS NOT NULL AND deleted_at IS NULL;
CREATE TABLE `outbox` (
	`op_id` text PRIMARY KEY NOT NULL,
	`tbl` text NOT NULL,
	`row_id` text NOT NULL,
	`hlc` text NOT NULL,
	`created_at` integer NOT NULL,
	`sent_at` integer,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text
);
CREATE INDEX `outbox_row` ON `outbox` (`tbl`,`row_id`);
CREATE TABLE `reading_position` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`context` text NOT NULL,
	`anchor` text NOT NULL,
	`offset_ratio` real DEFAULT 0 NOT NULL,
	`view` text NOT NULL,
	`page` integer
);
CREATE UNIQUE INDEX `reading_position_device_context` ON `reading_position` (`device_id`,`context`) WHERE deleted_at IS NULL;
CREATE TABLE `setting` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	CONSTRAINT "setting_value_json" CHECK(json_valid(value))
);
CREATE UNIQUE INDEX `setting_key` ON `setting` (`key`) WHERE deleted_at IS NULL;
CREATE TABLE `sync_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
CREATE TABLE `vocab` (
	`id` text PRIMARY KEY NOT NULL,
	`hlc` text NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`base_version` integer DEFAULT 0 NOT NULL,
	`device_id` text NOT NULL,
	`lang` text NOT NULL,
	`key` text NOT NULL,
	`display` text NOT NULL,
	`first_anchor` text,
	`seen_count` integer DEFAULT 1 NOT NULL,
	`state` text DEFAULT 'yeni' NOT NULL,
	`note` text,
	CONSTRAINT "vocab_lang" CHECK(lang IN ('ar','ota','tr')),
	CONSTRAINT "vocab_state" CHECK(state IN ('yeni','calisiyor','ogrenildi'))
);
CREATE UNIQUE INDEX `vocab_key` ON `vocab` (`lang`,`key`) WHERE deleted_at IS NULL;
CREATE TABLE `__drizzle_migrations` (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);
INSERT INTO `__drizzle_migrations` (hash, created_at) VALUES ('', 1798060493743), ('', 1798143727519);
INSERT INTO sync_state (key, value) VALUES
  ('device_id', '0f8fad5b-d9cb-469f-a165-70867728950e'),
  ('hlc_last', '01a2a4c1e429-0000-0f8fad5bd9cb469f');
INSERT INTO note (id, hlc, updated_at, deleted_at, base_version, device_id, body, tags) VALUES
  ('019a0000-0000-7000-8000-000000000001', '01a2a4c1e421-0000-0f8fad5bd9cb469f', 1798060500001, NULL, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'Deneme notu 1', '["deneme"]'),
  ('019a0000-0000-7000-8000-000000000002', '01a2a4c1e422-0000-0f8fad5bd9cb469f', 1798060500002, NULL, 7, '0f8fad5b-d9cb-469f-a165-70867728950e', 'Deneme notu 2: ığüşöç İ', '[]'),
  ('019a0000-0000-7000-8000-000000000003', '01a2a4c1e423-0000-0f8fad5bd9cb469f', 1798060500003, 1798060500003, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'Deneme notu 3', '[]');
INSERT INTO collection (id, hlc, updated_at, deleted_at, base_version, device_id, name, sort_key) VALUES
  ('019a0000-0000-7000-8000-000000000004', '01a2a4c1e424-0000-0f8fad5bd9cb469f', 1798060500004, NULL, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'Deneme koleksiyonu 1', 'a0');
INSERT INTO bookmark (id, hlc, updated_at, deleted_at, base_version, device_id, anchor, label, collection_id, sort_key) VALUES
  ('019a0000-0000-7000-8000-000000000005', '01a2a4c1e425-0000-0f8fad5bd9cb469f', 1798060500005, NULL, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'rn:test:p1', 'Deneme 1', '019a0000-0000-7000-8000-000000000004', 'a0');
INSERT INTO reading_position (id, hlc, updated_at, deleted_at, base_version, device_id, context, anchor, offset_ratio, view) VALUES
  ('019a0000-0000-7000-8000-000000000006', '01a2a4c1e426-0000-0f8fad5bd9cb469f', 1798060500006, NULL, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'risale:test', 'rn:test:p2', 0.25, 'deneme'),
  ('019a0000-0000-7000-8000-000000000007', '01a2a4c1e427-0000-0f8fad5bd9cb469f', 1798060500007, 1798060500007, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'risale:test', 'rn:test:p1', 0.5, 'deneme');
INSERT INTO setting (id, hlc, updated_at, deleted_at, base_version, device_id, key, value) VALUES
  ('019a0000-0000-7000-8000-000000000008', '01a2a4c1e428-0000-0f8fad5bd9cb469f', 1798060500008, 1798060500008, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'deneme.ayar', '1'),
  ('019a0000-0000-7000-8000-000000000009', '01a2a4c1e429-0000-0f8fad5bd9cb469f', 1798060500009, NULL, 0, '0f8fad5b-d9cb-469f-a165-70867728950e', 'deneme.ayar', '2');
