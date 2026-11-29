CREATE TABLE `championnat_fixtures` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`date` text NOT NULL,
	`field_id` text NOT NULL,
	`start_time` text NOT NULL,
	`team_a_id` text NOT NULL,
	`team_b_id` text NOT NULL,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_a_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_b_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `championnat_fixtures_season` ON `championnat_fixtures` (`season_id`,`date`);--> statement-breakpoint
CREATE TABLE `championnat_plans` (
	`season_id` text PRIMARY KEY NOT NULL,
	`first_date` text NOT NULL,
	`last_date` text NOT NULL,
	`published_at` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `championnat_slot_changes` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`slot_id` text,
	`field_id` text,
	`start_time` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`slot_id`) REFERENCES `championnat_slots`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `championnat_slot_changes_season` ON `championnat_slot_changes` (`season_id`,`date`);--> statement-breakpoint
CREATE TABLE `championnat_slots` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`field_id` text NOT NULL,
	`start_time` text NOT NULL,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `championnat_slots_unique` ON `championnat_slots` (`season_id`,`field_id`,`start_time`);