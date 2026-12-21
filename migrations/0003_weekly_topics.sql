CREATE TABLE `topics` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`week_start` text NOT NULL,
	`host_id` text,
	`title` text,
	`prompt` text,
	`link` text,
	`set_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`host_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `topics_team_week_uq` ON `topics` (`team_id`,`week_start`);--> statement-breakpoint
DROP INDEX `reports_freeform_day_uq`;--> statement-breakpoint
ALTER TABLE `reports` ADD `topic_id` text REFERENCES topics(id) ON DELETE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX `reports_topic_user_uq` ON `reports` (`topic_id`,`user_id`) WHERE topic_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `reports_freeform_day_uq` ON `reports` (`team_id`,`user_id`,`report_date`) WHERE milestone_id IS NULL AND topic_id IS NULL;