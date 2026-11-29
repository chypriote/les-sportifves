CREATE TABLE `medical_certificates` (
	`id` text PRIMARY KEY NOT NULL,
	`person_id` text NOT NULL,
	`season_id` text NOT NULL,
	`valid_until` text NOT NULL,
	`r2_key` text NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `medical_certificates_person_season` ON `medical_certificates` (`person_id`,`season_id`);--> statement-breakpoint
ALTER TABLE `people` ADD `photo_key` text;