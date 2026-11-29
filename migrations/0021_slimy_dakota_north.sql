CREATE TABLE `fixtures` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`team_id` text NOT NULL,
	`opponent_id` text NOT NULL,
	`field_id` text NOT NULL,
	`date` text NOT NULL,
	`kickoff` text NOT NULL,
	`is_home` integer NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`note` text,
	`our_score` integer,
	`their_score` integer,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`opponent_id`) REFERENCES `opponents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `fixtures_team` ON `fixtures` (`team_id`);--> statement-breakpoint
CREATE INDEX `fixtures_opponent` ON `fixtures` (`opponent_id`);--> statement-breakpoint
CREATE TABLE `opponents` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
