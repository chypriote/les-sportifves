CREATE TABLE `sunday_tournaments` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`month` text NOT NULL,
	`date` text NOT NULL,
	`field_id` text,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`registration_form_slug` text,
	`payment_form_slug` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sunday_tournaments_season_month` ON `sunday_tournaments` (`season_id`,`month`);--> statement-breakpoint
CREATE TABLE `tournament_participations` (
	`id` text PRIMARY KEY NOT NULL,
	`tournament_id` text NOT NULL,
	`person_id` text NOT NULL,
	`payment_id` text,
	FOREIGN KEY (`tournament_id`) REFERENCES `sunday_tournaments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_participations_unique` ON `tournament_participations` (`tournament_id`,`person_id`);--> statement-breakpoint
ALTER TABLE `payments` ADD `tournament_id` text REFERENCES sunday_tournaments(id);