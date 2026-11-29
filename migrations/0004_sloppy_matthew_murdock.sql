CREATE TABLE `sections` (
	`id` text PRIMARY KEY NOT NULL,
	`page` text NOT NULL,
	`position` integer NOT NULL,
	`kind` text NOT NULL,
	`content` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sections_page_position` ON `sections` (`page`,`position`);