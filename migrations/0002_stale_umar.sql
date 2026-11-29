ALTER TABLE `memberships` ADD `team_preference` text;--> statement-breakpoint
ALTER TABLE `people` ADD `phone` text;--> statement-breakpoint
ALTER TABLE `people` ADD `gender` text;--> statement-breakpoint
ALTER TABLE `people` ADD `birth_date` text;--> statement-breakpoint
ALTER TABLE `people` ADD `payer_emails` text DEFAULT '[]' NOT NULL;