CREATE TABLE `championnat_calendar` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `championnat_cancelled_days` (
	`season_id` text NOT NULL,
	`date` text NOT NULL,
	PRIMARY KEY(`season_id`, `date`),
	FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON UPDATE no action ON DELETE no action
);
