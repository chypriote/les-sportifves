CREATE TABLE `monday_registrations` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`person_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `monday_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `monday_registrations_session_person` ON `monday_registrations` (`session_id`,`person_id`);--> statement-breakpoint
CREATE TABLE `monday_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`season_id` text NOT NULL,
	`date` text NOT NULL,
	`cancelled` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `monday_sessions_season_date` ON `monday_sessions` (`season_id`,`date`);--> statement-breakpoint
CREATE TABLE `session_leads` (
	`person_id` text NOT NULL,
	`season_id` text NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_leads_person_season` ON `session_leads` (`person_id`,`season_id`);