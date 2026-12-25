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
--> statement-breakpoint
CREATE INDEX `bookmark_anchor` ON `bookmark` (`anchor`) WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX `bookmark_collection` ON `bookmark` (`collection_id`,`sort_key`) WHERE deleted_at IS NULL;--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `hatim_page_live` ON `hatim_page` (`hatim_id`,`page`) WHERE deleted_at IS NULL;--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `highlight_anchor` ON `highlight` (`anchor`) WHERE deleted_at IS NULL;--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `note_anchor` ON `note` (`anchor`) WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX `note_conflict` ON `note` (`conflict_of`) WHERE conflict_of IS NOT NULL AND deleted_at IS NULL;--> statement-breakpoint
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
--> statement-breakpoint
CREATE INDEX `outbox_row` ON `outbox` (`tbl`,`row_id`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `reading_position_device_context` ON `reading_position` (`device_id`,`context`);--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `setting_key_unique` ON `setting` (`key`);--> statement-breakpoint
CREATE TABLE `sync_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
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
--> statement-breakpoint
CREATE UNIQUE INDEX `vocab_key` ON `vocab` (`lang`,`key`) WHERE deleted_at IS NULL;