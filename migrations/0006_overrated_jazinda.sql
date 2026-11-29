CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`helloasso_id` text NOT NULL,
	`season_id` text NOT NULL,
	`person_id` text,
	`amount_cents` integer NOT NULL,
	`paid_at` text NOT NULL,
	`payer_email` text NOT NULL,
	`payer_first_name` text NOT NULL,
	`payer_surname` text NOT NULL,
	`team_preference` text,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_helloasso_id` ON `payments` (`helloasso_id`);--> statement-breakpoint
CREATE INDEX `payments_person` ON `payments` (`person_id`);--> statement-breakpoint
ALTER TABLE `seasons` ADD `helloasso_form_slug` text;