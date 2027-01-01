CREATE TABLE `bank_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`connection_id` integer NOT NULL,
	`identification_hash` text NOT NULL,
	`uid` text,
	`label` text,
	`last_digits` text,
	`account_fingerprint` text,
	`currency` text,
	`account_id` integer,
	`ignored` integer DEFAULT false NOT NULL,
	`sync_from` text,
	`last_synced_date` text,
	`bank_balance` integer,
	`bank_balance_date` text,
	FOREIGN KEY (`connection_id`) REFERENCES `bank_connections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bank_accounts_account_id_unique` ON `bank_accounts` (`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bank_accounts_identification_hash_unique` ON `bank_accounts` (`connection_id`,`identification_hash`);--> statement-breakpoint
CREATE TABLE `bank_connections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bank` text NOT NULL,
	`session_id` text NOT NULL,
	`valid_until` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`connected_at` text NOT NULL,
	`sync_started_at` text,
	`last_attempt_at` text,
	`last_success_at` text,
	`last_failure` text,
	`failure_count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bank_connections_bank_unique` ON `bank_connections` (`bank`);--> statement-breakpoint
CREATE TABLE `bank_rows` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`state` text NOT NULL,
	`fingerprint` text NOT NULL,
	`date` text NOT NULL,
	`amount` integer NOT NULL,
	`label` text NOT NULL,
	`external_id` text,
	`occurrence` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bank_rows_fingerprint_unique` ON `bank_rows` (`account_id`,`fingerprint`);--> statement-breakpoint
ALTER TABLE `transactions` ADD `import_alias` text;--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_import_alias_unique` ON `transactions` (`account_id`,`import_alias`);