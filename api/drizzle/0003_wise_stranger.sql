UPDATE `webhooks`
SET `url` = (SELECT `alert_webhook_url` FROM `settings` WHERE `id` = 1),
	`updated_at` = COALESCE(
		(SELECT `updated_at` FROM `settings` WHERE `id` = 1),
		`updated_at`
	)
WHERE `id` = 1;
--> statement-breakpoint
DROP TABLE `settings`;
