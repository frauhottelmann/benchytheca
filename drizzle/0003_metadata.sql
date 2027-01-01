CREATE TABLE `model_tags` (
	`model_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`model_id`, `tag_id`),
	FOREIGN KEY (`model_id`) REFERENCES `models`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `model_tags_tag_idx` ON `model_tags` (`tag_id`);--> statement-breakpoint
CREATE TABLE `tags` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`key` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tags_key_unique` ON `tags` (`key`);--> statement-breakpoint
ALTER TABLE `models` ADD `title` text;--> statement-breakpoint
ALTER TABLE `models` ADD `notes` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `models` ADD `source` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `models` ADD `license` text DEFAULT '' NOT NULL;