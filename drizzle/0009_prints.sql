CREATE TABLE `prints` (
	`user_id` integer NOT NULL,
	`model_id` integer NOT NULL,
	`date` text,
	PRIMARY KEY(`user_id`, `model_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`) REFERENCES `models`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `prints_model_idx` ON `prints` (`model_id`);