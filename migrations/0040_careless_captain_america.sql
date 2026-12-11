CREATE TABLE `vault_logins` (
	`id` text PRIMARY KEY NOT NULL,
	`service` text NOT NULL,
	`link` text DEFAULT '' NOT NULL,
	`username` text DEFAULT '' NOT NULL,
	`password` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`changed_by` text NOT NULL,
	`changed_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`changed_by`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `vault_reveals` (
	`id` text PRIMARY KEY NOT NULL,
	`login_id` text NOT NULL,
	`person_id` text NOT NULL,
	`at` text NOT NULL,
	FOREIGN KEY (`login_id`) REFERENCES `vault_logins`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `people`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `vault_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`login_id` text NOT NULL,
	`service` text NOT NULL,
	`link` text NOT NULL,
	`username` text NOT NULL,
	`password` text NOT NULL,
	`note` text NOT NULL,
	`replaced_at` text NOT NULL,
	FOREIGN KEY (`login_id`) REFERENCES `vault_logins`(`id`) ON UPDATE no action ON DELETE no action
);
