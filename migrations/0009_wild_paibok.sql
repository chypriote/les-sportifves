CREATE TABLE `licences` (
	`number` text PRIMARY KEY NOT NULL,
	`person_id` text,
	`skipped` integer DEFAULT false NOT NULL,
	`first_name` text NOT NULL,
	`surname` text NOT NULL,
	`sex` text,
	`birth_date` text,
	`state` text NOT NULL,
	`issued_on` text,
	`valid_from` text NOT NULL,
	`valid_until` text NOT NULL,
	`email` text,
	`phone` text,
	`address` text,
	`postal_code` text,
	`city` text,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `licences_person` ON `licences` (`person_id`);