ALTER TABLE `memberships` ADD `registered_at` text;--> statement-breakpoint
ALTER TABLE `memberships` ADD `medical_certificate_needed` integer;--> statement-breakpoint
ALTER TABLE `people` ADD `nationality` text;--> statement-breakpoint
ALTER TABLE `people` ADD `address` text;--> statement-breakpoint
ALTER TABLE `people` ADD `postal_code` text;--> statement-breakpoint
ALTER TABLE `people` ADD `city` text;