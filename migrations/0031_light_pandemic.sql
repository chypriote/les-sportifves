CREATE TABLE `opponent_groups` (
	`opponent_id` text NOT NULL,
	`season_id` text NOT NULL,
	`name` text NOT NULL,
	PRIMARY KEY(`opponent_id`, `season_id`),
	FOREIGN KEY (`opponent_id`) REFERENCES `opponents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `opponents` ADD `archived` integer DEFAULT false NOT NULL;