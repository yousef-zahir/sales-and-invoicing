CREATE TABLE `activities` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`opportunity_id` text NOT NULL,
	`assignee_id` text NOT NULL,
	`created_by` text NOT NULL,
	`type` text NOT NULL,
	`summary` text NOT NULL,
	`due_date` text NOT NULL,
	`state` text DEFAULT 'open' NOT NULL,
	`note` text,
	`closed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `activities_opportunity` ON `activities` (`opportunity_id`);--> statement-breakpoint
CREATE INDEX `activities_assignee` ON `activities` (`org_id`,`assignee_id`,`state`);--> statement-breakpoint
CREATE TABLE `company` (
	`org_id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`is_company` integer DEFAULT false NOT NULL,
	`name` text NOT NULL,
	`company_id` text,
	`email` text DEFAULT '' NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`archived_at` text,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `contacts_org` ON `contacts` (`org_id`,`name`);--> statement-breakpoint
CREATE TABLE `counters` (
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`value` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`org_id`, `name`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`kind` text DEFAULT 'invoice' NOT NULL,
	`number` text,
	`reverses_id` text,
	`quote_id` text,
	`contact_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`invoice_date` text NOT NULL,
	`due_date` text NOT NULL,
	`token` text,
	`untaxed` integer DEFAULT 0 NOT NULL,
	`tax` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`credited` integer DEFAULT 0 NOT NULL,
	`paid` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_token_unique` ON `invoices` (`token`);--> statement-breakpoint
CREATE INDEX `invoices_org` ON `invoices` (`org_id`,`state`);--> statement-breakpoint
CREATE TABLE `lines` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`document_type` text NOT NULL,
	`document_id` text NOT NULL,
	`position` integer NOT NULL,
	`product_id` text,
	`description` text NOT NULL,
	`quantity` real NOT NULL,
	`unit_price` integer NOT NULL,
	`discount_bp` integer DEFAULT 0 NOT NULL,
	`tax_bp` integer DEFAULT 0 NOT NULL,
	`subtotal` integer NOT NULL,
	`tax` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `lines_document` ON `lines` (`document_id`,`position`);--> statement-breakpoint
CREATE TABLE `opportunities` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`title` text NOT NULL,
	`contact_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`stage_id` text NOT NULL,
	`expected_revenue` integer DEFAULT 0 NOT NULL,
	`probability` integer DEFAULT 10 NOT NULL,
	`expected_close` text,
	`priority` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`lost_reason` text,
	`closed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `opportunities_org` ON `opportunities` (`org_id`,`status`);--> statement-breakpoint
CREATE INDEX `opportunities_stage` ON `opportunities` (`stage_id`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`invoice_id` text NOT NULL,
	`amount` integer NOT NULL,
	`date` text NOT NULL,
	`method` text NOT NULL,
	`memo` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `payments_invoice` ON `payments` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`unit_price` integer NOT NULL,
	`tax_bp` integer DEFAULT 0 NOT NULL,
	`archived_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `products_org` ON `products` (`org_id`,`name`);--> statement-breakpoint
CREATE TABLE `quotes` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`number` text NOT NULL,
	`contact_id` text NOT NULL,
	`opportunity_id` text,
	`owner_id` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`valid_until` text NOT NULL,
	`token` text,
	`signed_name` text,
	`responded_at` text,
	`untaxed` integer DEFAULT 0 NOT NULL,
	`tax` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quotes_token_unique` ON `quotes` (`token`);--> statement-breakpoint
CREATE INDEX `quotes_org` ON `quotes` (`org_id`,`state`);--> statement-breakpoint
CREATE TABLE `stages` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`sequence` integer NOT NULL,
	`probability` integer DEFAULT 10 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `stages_org` ON `stages` (`org_id`,`sequence`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`email` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
