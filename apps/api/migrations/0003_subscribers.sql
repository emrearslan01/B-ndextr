CREATE TABLE `subscribers` (
	`email` text PRIMARY KEY NOT NULL,
	`lang` text DEFAULT 'tr' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
