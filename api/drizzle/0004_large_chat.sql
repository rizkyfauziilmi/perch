ALTER TABLE `webhooks` ADD `enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `webhooks` SET `enabled` = true WHERE `url` IS NOT NULL;
