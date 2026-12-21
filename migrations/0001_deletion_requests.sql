CREATE TABLE `deletion_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`requested_by` text NOT NULL,
	`kind` text NOT NULL,
	`target_id` text,
	`summary` text NOT NULL,
	`reason` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`resolved_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `deletion_requests_team_status_idx` ON `deletion_requests` (`team_id`,`status`);--> statement-breakpoint
CREATE TABLE `deletion_votes` (
	`request_id` text NOT NULL,
	`user_id` text NOT NULL,
	`vote` text DEFAULT 'pending' NOT NULL,
	`voted_at` integer,
	PRIMARY KEY(`request_id`, `user_id`),
	FOREIGN KEY (`request_id`) REFERENCES `deletion_requests`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
