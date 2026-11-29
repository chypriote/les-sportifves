CREATE TABLE `shoe_advice` (
	`id` text PRIMARY KEY NOT NULL,
	`name_fr` text NOT NULL,
	`name_en` text,
	`text_fr` text NOT NULL,
	`text_en` text,
	`r2_key` text
);
--> statement-breakpoint
ALTER TABLE `fields` ADD `shoe_advice_id` text REFERENCES shoe_advice(id);
--> statement-breakpoint
INSERT INTO `shoe_advice` (`id`, `name_fr`, `text_fr`, `text_en`) SELECT 'field-' || `id`, 'Chaussures conseillées', `shoe_advice_fr`, `shoe_advice_en` FROM `fields` WHERE `shoe_advice_fr` IS NOT NULL;
--> statement-breakpoint
UPDATE `fields` SET `shoe_advice_id` = 'field-' || `id` WHERE `shoe_advice_fr` IS NOT NULL;
