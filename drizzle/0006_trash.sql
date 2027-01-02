CREATE TABLE `trash` (
	`id` integer PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`path` text NOT NULL,
	`location` text NOT NULL,
	`user_id` integer,
	`deleted_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
DROP INDEX `models_path_unique`;--> statement-breakpoint
ALTER TABLE `models` ADD `trash_id` integer REFERENCES trash(id) ON DELETE set null;--> statement-breakpoint
CREATE UNIQUE INDEX `models_present_path_unique` ON `models` (`path`) WHERE "models"."missing_since" IS NULL;--> statement-breakpoint
CREATE INDEX `models_path_idx` ON `models` (`path`);--> statement-breakpoint
CREATE INDEX `models_trash_idx` ON `models` (`trash_id`);