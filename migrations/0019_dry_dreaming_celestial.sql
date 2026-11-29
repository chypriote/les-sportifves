ALTER TABLE `seasons` ADD `is_draft` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `seasons_one_draft` ON `seasons` (`is_draft`) WHERE "seasons"."is_draft" = 1;