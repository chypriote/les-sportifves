CREATE TABLE `field_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`field_id` text NOT NULL,
	`kind` text NOT NULL,
	`position` integer NOT NULL,
	`r2_key` text NOT NULL,
	`caption_fr` text,
	`caption_en` text,
	FOREIGN KEY (`field_id`) REFERENCES `fields`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `field_photos_field` ON `field_photos` (`field_id`,`kind`,`position`);--> statement-breakpoint
CREATE TABLE `fields` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`address` text NOT NULL,
	`is_used` integer DEFAULT false NOT NULL,
	`five_a_side` integer DEFAULT false NOT NULL,
	`seven_a_side` integer DEFAULT false NOT NULL,
	`description_fr` text,
	`description_en` text,
	`shoe_advice_fr` text,
	`shoe_advice_en` text,
	`maps_url` text
);
