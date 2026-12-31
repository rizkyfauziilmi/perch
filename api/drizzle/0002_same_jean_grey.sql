CREATE TABLE `webhook_deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`webhook_id` integer NOT NULL,
	`monitor_id` integer NOT NULL,
	`monitor_name` text NOT NULL,
	`monitor_url` text NOT NULL,
	`event` text NOT NULL,
	`outcome` text NOT NULL,
	`http_status` integer,
	`duration_ms` integer NOT NULL,
	`error` text,
	`attempted_at` integer NOT NULL,
	`payload` text NOT NULL,
	FOREIGN KEY (`webhook_id`) REFERENCES `webhooks`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "webhook_deliveries_event_check" CHECK("webhook_deliveries"."event" in ('down', 'up')),
	CONSTRAINT "webhook_deliveries_outcome_check" CHECK("webhook_deliveries"."outcome" in ('delivered', 'failed'))
);
--> statement-breakpoint
CREATE INDEX `webhook_deliveries_webhook_id_attempted_at_idx` ON `webhook_deliveries` (`webhook_id`,`attempted_at`);--> statement-breakpoint
CREATE TABLE `webhooks` (
	`id` integer PRIMARY KEY NOT NULL,
	`url` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT "webhooks_singleton_check" CHECK("webhooks"."id" = 1)
);
--> statement-breakpoint
INSERT INTO `webhooks` (`id`, `url`) VALUES (1, NULL);
