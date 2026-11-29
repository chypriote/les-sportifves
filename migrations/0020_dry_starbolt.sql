CREATE TABLE `sunday_teams` (
	`id` text PRIMARY KEY NOT NULL,
	`tournament_id` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`tournament_id`) REFERENCES `sunday_tournaments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sunday_teams_tournament` ON `sunday_teams` (`tournament_id`);--> statement-breakpoint
ALTER TABLE `tournament_participations` ADD `team_id` text REFERENCES sunday_teams(id) ON DELETE set null;