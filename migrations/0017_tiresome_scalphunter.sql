CREATE TABLE `monday_invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`person_id` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `monday_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `monday_invitations_session_person` ON `monday_invitations` (`session_id`,`person_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `monday_sessions` ADD `note` text;--> statement-breakpoint
ALTER TABLE `monday_sessions` ADD `note_saved_by` text REFERENCES people(id);--> statement-breakpoint
ALTER TABLE `monday_sessions` ADD `note_saved_at` text;