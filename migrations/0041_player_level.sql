ALTER TABLE `memberships` ADD `player_level` integer;--> statement-breakpoint
ALTER TABLE `payments` ADD `player_level` integer;--> statement-breakpoint
ALTER TABLE `payments` ADD `regularity` text;--> statement-breakpoint
ALTER TABLE `memberships` DROP COLUMN `level`;