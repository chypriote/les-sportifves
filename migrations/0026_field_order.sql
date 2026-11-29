ALTER TABLE `fields` ADD `position` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE `fields` SET `position` = (SELECT COUNT(*) FROM `fields` AS f WHERE f.`name` <= `fields`.`name`);
