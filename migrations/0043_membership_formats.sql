CREATE TABLE `season_prices` (
	`season_id` text NOT NULL,
	`name` text NOT NULL,
	`five_a_side` integer DEFAULT false NOT NULL,
	`seven_a_side` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`season_id`, `name`),
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `memberships` ADD `five_a_side` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `memberships` ADD `seven_a_side` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `payments` ADD `price_name` text;