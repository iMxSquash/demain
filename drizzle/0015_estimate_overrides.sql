CREATE TABLE `estimate_overrides` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`category_id` integer,
	`monthly_amount` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "estimate_overrides_amount_non_negative" CHECK("estimate_overrides"."monthly_amount" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `estimate_overrides_line_unique` ON `estimate_overrides` (`account_id`,coalesce("category_id", 0));