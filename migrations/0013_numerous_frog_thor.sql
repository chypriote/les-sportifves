CREATE TABLE `wait_list_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`tournament_id` text NOT NULL,
	`person_id` text NOT NULL,
	`registered_at` text NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	FOREIGN KEY (`tournament_id`) REFERENCES `sunday_tournaments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wait_list_entries_unique` ON `wait_list_entries` (`tournament_id`,`person_id`);