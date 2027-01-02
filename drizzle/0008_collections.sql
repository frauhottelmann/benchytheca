CREATE TABLE `collection_items` (
	`id` integer PRIMARY KEY NOT NULL,
	`collection_id` integer NOT NULL,
	`model_id` integer,
	`object_id` integer,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`) REFERENCES `models`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`object_id`) REFERENCES `objects`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "collection_items_one" CHECK(("collection_items"."model_id" IS NULL) <> ("collection_items"."object_id" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collection_items_model_unique` ON `collection_items` (`collection_id`,`model_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `collection_items_object_unique` ON `collection_items` (`collection_id`,`object_id`);--> statement-breakpoint
CREATE INDEX `collection_items_model_idx` ON `collection_items` (`model_id`);--> statement-breakpoint
CREATE INDEX `collection_items_object_idx` ON `collection_items` (`object_id`);--> statement-breakpoint
CREATE TABLE `collections` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`name` text NOT NULL,
	`key` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collections_user_key_unique` ON `collections` (`user_id`,`key`);