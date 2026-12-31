CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`alert_webhook_url` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT "settings_singleton_check" CHECK("settings"."id" = 1)
);
--> statement-breakpoint
INSERT INTO `settings` (`id`, `alert_webhook_url`) VALUES (1, NULL);
