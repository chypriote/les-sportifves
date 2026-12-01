ALTER TABLE `memberships` ADD `questionnaire_received` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `memberships` ADD `questionnaire_key` text;