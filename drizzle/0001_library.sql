CREATE TABLE `folders` (
	`id` integer PRIMARY KEY NOT NULL,
	`path` text NOT NULL,
	`parent_id` integer,
	FOREIGN KEY (`parent_id`) REFERENCES `folders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `folders_path_unique` ON `folders` (`path`);--> statement-breakpoint
CREATE INDEX `folders_parent_idx` ON `folders` (`parent_id`);--> statement-breakpoint
CREATE TABLE `models` (
	`id` integer PRIMARY KEY NOT NULL,
	`folder_id` integer,
	`path` text NOT NULL,
	`format` text NOT NULL,
	`size` integer NOT NULL,
	`mtime` integer NOT NULL,
	`checksum` text NOT NULL,
	`missing_since` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`folder_id`) REFERENCES `folders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `models_path_unique` ON `models` (`path`);--> statement-breakpoint
CREATE INDEX `models_folder_idx` ON `models` (`folder_id`);--> statement-breakpoint
CREATE INDEX `models_checksum_idx` ON `models` (`checksum`);--> statement-breakpoint
CREATE TABLE `scans` (
	`id` integer PRIMARY KEY NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer NOT NULL,
	`error` text,
	`unreadable` integer DEFAULT 0 NOT NULL,
	`unsettled` integer DEFAULT 0 NOT NULL
);
