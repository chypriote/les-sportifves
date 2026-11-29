CREATE TABLE `rule_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`r2_key` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rulebooks` (
	`tab` text PRIMARY KEY NOT NULL,
	`text_fr` text NOT NULL,
	`text_en` text
);
