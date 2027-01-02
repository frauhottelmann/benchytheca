CREATE TABLE `object_notes` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`object_id` integer NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`object_id`) REFERENCES `objects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `object_notes_user_object_unique` ON `object_notes` (`user_id`,`object_id`);--> statement-breakpoint
CREATE INDEX `object_notes_object_idx` ON `object_notes` (`object_id`);--> statement-breakpoint
CREATE TABLE `object_tags` (
	`object_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`object_id`, `tag_id`),
	FOREIGN KEY (`object_id`) REFERENCES `objects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `object_tags_tag_idx` ON `object_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `objects` (
	`id` integer PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`license` text DEFAULT '' NOT NULL,
	`cover_id` integer,
	FOREIGN KEY (`cover_id`) REFERENCES `models`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `models` ADD `object_id` integer REFERENCES objects(id) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `models_object_idx` ON `models` (`object_id`);--> statement-breakpoint
-- rowid = object_notes.id, like the index of the notes on models
CREATE VIRTUAL TABLE `object_notes_search` USING fts5(text, tokenize = "trigram remove_diacritics 1");--> statement-breakpoint
CREATE TRIGGER `object_notes_deleted` AFTER DELETE ON `object_notes` BEGIN
	DELETE FROM `object_notes_search` WHERE rowid = old.`id`;
END;
