PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_open_events` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`date` text NOT NULL,
	`start_time` text NOT NULL,
	`address` text NOT NULL,
	`description` text
);
--> statement-breakpoint
INSERT INTO `__new_open_events`("id", "name", "date", "start_time", "address") SELECT e."id", e."name", e."date", e."start_time", f."name" || ', ' || f."address" FROM `open_events` e INNER JOIN `fields` f ON f."id" = e."field_id";--> statement-breakpoint
CREATE TABLE `open_event_links` (
	`id` text PRIMARY KEY NOT NULL,
	`open_event_id` text NOT NULL,
	`label` text NOT NULL,
	`url` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`open_event_id`) REFERENCES `open_events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `open_event_links`("id", "open_event_id", "label", "url", "position") SELECT "id" || '-link', "id", 'S''inscrire', "registration_url", 0 FROM `open_events` WHERE "registration_url" IS NOT NULL;--> statement-breakpoint
DROP TABLE `open_events`;--> statement-breakpoint
ALTER TABLE `__new_open_events` RENAME TO `open_events`;--> statement-breakpoint
CREATE INDEX `open_event_links_event` ON `open_event_links` (`open_event_id`,`position`);--> statement-breakpoint
PRAGMA foreign_keys=ON;
