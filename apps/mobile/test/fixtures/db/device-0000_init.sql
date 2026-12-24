-- device.db as schema version 0000_init left it, with synthetic rows (A23.6). Frozen: when a migration is added, a new
-- fixture is added next to this one and this file does not change.
CREATE TABLE `audio_file` (
	`kayit` text NOT NULL,
	`sure` integer NOT NULL,
	`dosya_surumu` text NOT NULL,
	`bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`downloaded_at` integer NOT NULL,
	`last_played_at` integer,
	PRIMARY KEY(`kayit`, `sure`, `dosya_surumu`)
);
CREATE INDEX `audio_file_played` ON `audio_file` (`kayit`,`last_played_at`);
CREATE TABLE `download_job` (
	`id` text PRIMARY KEY NOT NULL,
	`pack_id` text NOT NULL,
	`target_version` text NOT NULL,
	`scope` text DEFAULT '' NOT NULL,
	`url` text NOT NULL,
	`expected_sha256` text,
	`expected_bytes` integer,
	`temp_path` text,
	`resume_data` text,
	`bytes_done` integer DEFAULT 0 NOT NULL,
	`files_total` integer,
	`files_done` integer,
	`state` text NOT NULL,
	`pause_reason` text,
	`allow_cellular` integer DEFAULT false NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`integrity_fails` integer DEFAULT 0 NOT NULL,
	`next_retry_at` integer,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
CREATE UNIQUE INDEX `download_job_target` ON `download_job` (`pack_id`,`target_version`,`scope`);
CREATE TABLE `installed_pack` (
	`pack_id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`version` text NOT NULL,
	`sha256` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`disk_bytes` integer NOT NULL,
	`min_app_version` text,
	`depends_on` text DEFAULT '[]' NOT NULL,
	`path` text NOT NULL,
	`source` text NOT NULL,
	`state` text NOT NULL,
	`state_reason` text,
	`pinned` integer DEFAULT false NOT NULL,
	`installed_at` integer NOT NULL,
	`last_used_at` integer,
	`available_version` text,
	`available_bytes` integer
);
CREATE TABLE `__drizzle_migrations` (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);
INSERT INTO `__drizzle_migrations` (hash, created_at) VALUES ('', 1798060494452);
INSERT INTO installed_pack
  (pack_id, kind, version, sha256, size_bytes, disk_bytes, path, source, state, pinned, installed_at) VALUES
  ('core', 'core', '2026.12.1', 'deneme', 4096, 4096, 'core/2026.12.1/pack.db', 'embedded', 'active', 1, 1798060500000),
  ('test-kucuk', 'test', '2026.12.1', 'deneme', 4096, 4096, 'test-kucuk/2026.12.1/pack.db', 'download', 'broken', 0, 1798060500001);
INSERT INTO download_job (id, pack_id, target_version, url, state, created_at, updated_at) VALUES
  ('deneme-1', 'test-kucuk', '2026.12.2', 'https://example.invalid/pack.db', 'deneme', 1, 2);
INSERT INTO audio_file (kayit, sure, dosya_surumu, bytes, sha256, downloaded_at) VALUES
  ('deneme', 1, '1', 10, 'deneme', 3);
