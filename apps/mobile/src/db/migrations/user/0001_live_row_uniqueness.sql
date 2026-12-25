DROP INDEX `setting_key_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `setting_key` ON `setting` (`key`) WHERE deleted_at IS NULL;--> statement-breakpoint
DROP INDEX `reading_position_device_context`;--> statement-breakpoint
CREATE UNIQUE INDEX `reading_position_device_context` ON `reading_position` (`device_id`,`context`) WHERE deleted_at IS NULL;