CREATE TABLE `notes` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`model_id` integer NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`) REFERENCES `models`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notes_user_model_unique` ON `notes` (`user_id`,`model_id`);--> statement-breakpoint
CREATE INDEX `notes_model_idx` ON `notes` (`model_id`);--> statement-breakpoint
CREATE TABLE `recovery_codes` (
	`user_id` integer NOT NULL,
	`hash` text NOT NULL,
	PRIMARY KEY(`user_id`, `hash`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`key` text NOT NULL,
	`role` text NOT NULL,
	`password_hash` text NOT NULL,
	`must_change_password` integer DEFAULT false NOT NULL,
	`totp_secret` text,
	`totp_enabled` integer DEFAULT false NOT NULL,
	`totp_step` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_key_unique` ON `users` (`key`);--> statement-breakpoint
-- The first admin. The app sets the password when it starts, see src/lib/server/users.ts.
INSERT INTO `users` (`id`, `name`, `key`, `role`, `password_hash`) VALUES (1, 'admin', 'admin', 'admin', '');--> statement-breakpoint
-- Sessions from before there were users belong to nobody, so everyone signs in again
DROP TABLE `sessions`;--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
INSERT INTO `notes` (`user_id`, `model_id`, `text`) SELECT 1, `id`, `notes` FROM `models` WHERE `notes` <> '';--> statement-breakpoint
ALTER TABLE `models` DROP COLUMN `notes`;--> statement-breakpoint
-- Notes are personal now, so they get an index of their own with rowid = notes.id.
-- Both are filled by completeIndex() in src/lib/server/library/search-index.ts.
DROP TABLE `models_search`;--> statement-breakpoint
CREATE VIRTUAL TABLE `models_search` USING fts5(title, path, tags, source, tokenize = "trigram remove_diacritics 1");--> statement-breakpoint
CREATE VIRTUAL TABLE `notes_search` USING fts5(text, tokenize = "trigram remove_diacritics 1");--> statement-breakpoint
-- Notes also disappear together with their user or model
CREATE TRIGGER `notes_deleted` AFTER DELETE ON `notes` BEGIN
	DELETE FROM `notes_search` WHERE rowid = old.`id`;
END;
