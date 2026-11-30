CREATE TABLE `fsgt_aliases` (
	`alias` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`fsgt_id` text,
	`kind` text NOT NULL,
	`record_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `fsgt_aliases_fsgt_id` ON `fsgt_aliases` (`fsgt_id`);--> statement-breakpoint
CREATE TABLE `fsgt_rests` (
	`tournament_id` text NOT NULL,
	`journee` integer NOT NULL,
	`team_id` text NOT NULL,
	`date` text NOT NULL,
	PRIMARY KEY(`tournament_id`, `journee`, `team_id`),
	FOREIGN KEY (`tournament_id`) REFERENCES `fsgt_tournaments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `fsgt_tournaments` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`fsgt_group` text NOT NULL,
	`label` text NOT NULL,
	`is_past` integer DEFAULT false NOT NULL,
	`is_published` integer DEFAULT false NOT NULL,
	`updated_at` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_fixtures` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`team_id` text NOT NULL,
	`opponent_id` text NOT NULL,
	`field_id` text,
	`date` text NOT NULL,
	`kickoff` text,
	`is_home` integer NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`note` text,
	`our_score` integer,
	`their_score` integer,
	`tournament_id` text,
	`journee` integer,
	`forfeit` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`opponent_id`) REFERENCES `opponents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tournament_id`) REFERENCES `fsgt_tournaments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_fixtures`("id", "season_id", "team_id", "opponent_id", "field_id", "date", "kickoff", "is_home", "status", "note", "our_score", "their_score", "tournament_id", "journee", "forfeit") SELECT "id", "season_id", "team_id", "opponent_id", "field_id", "date", "kickoff", "is_home", "status", "note", "our_score", "their_score", "tournament_id", "journee", "forfeit" FROM `fixtures`;--> statement-breakpoint
DROP TABLE `fixtures`;--> statement-breakpoint
ALTER TABLE `__new_fixtures` RENAME TO `fixtures`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `fixtures_team` ON `fixtures` (`team_id`);--> statement-breakpoint
CREATE INDEX `fixtures_opponent` ON `fixtures` (`opponent_id`);--> statement-breakpoint
CREATE INDEX `fixtures_tournament` ON `fixtures` (`tournament_id`);--> statement-breakpoint
ALTER TABLE `teams` ADD `archived` integer DEFAULT false NOT NULL;