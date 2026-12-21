ALTER TABLE `milestones` ADD `client_id` text;--> statement-breakpoint
ALTER TABLE `milestones` ADD `offline` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `milestones_client_uq` ON `milestones` (`user_id`,`client_id`) WHERE client_id IS NOT NULL;--> statement-breakpoint
ALTER TABLE `reports` ADD `client_id` text;--> statement-breakpoint
ALTER TABLE `reports` ADD `offline` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `reports_client_uq` ON `reports` (`user_id`,`client_id`) WHERE client_id IS NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `last_seen_at` integer;--> statement-breakpoint
ALTER TABLE `sessions` ADD `gap_start` integer;