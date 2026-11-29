ALTER TABLE `teams` ADD `ical_token` text;--> statement-breakpoint
CREATE UNIQUE INDEX `teams_ical_token` ON `teams` (`ical_token`);