CREATE TABLE `contact_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`subject` text NOT NULL,
	`message` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `counters` (
	`name` text PRIMARY KEY NOT NULL,
	`value` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`order_id` text,
	`recipient` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`provider_message_id` text,
	`subject` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_log_once` ON `email_log` (`type`,`order_id`,`recipient`);--> statement-breakpoint
CREATE INDEX `email_log_status` ON `email_log` (`status`,`attempts`);--> statement-breakpoint
CREATE TABLE `idempotency_keys` (
	`scope` text NOT NULL,
	`key` text NOT NULL,
	`request_hash` text NOT NULL,
	`response_status` integer,
	`response_body` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	PRIMARY KEY(`scope`, `key`)
);
--> statement-breakpoint
CREATE INDEX `idempotency_created` ON `idempotency_keys` (`created_at`);--> statement-breakpoint
CREATE TABLE `order_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` text NOT NULL,
	`type` text NOT NULL,
	`from_status` text,
	`to_status` text,
	`actor` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `order_events_order` ON `order_events` (`order_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`order_id` text NOT NULL,
	`sku` text NOT NULL,
	`product_name` text NOT NULL,
	`variant_name` text NOT NULL,
	`unit_price_kurus` integer NOT NULL,
	`qty` integer NOT NULL,
	`line_total_kurus` integer NOT NULL,
	`stock_mode` text NOT NULL,
	`preorder_eta_text` text,
	`reserved` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "order_items_qty" CHECK("order_items"."qty" > 0),
	CONSTRAINT "order_items_line_total" CHECK("order_items"."line_total_kurus" = "order_items"."unit_price_kurus" * "order_items"."qty")
);
--> statement-breakpoint
CREATE INDEX `order_items_order` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`public_no` text NOT NULL,
	`status` text DEFAULT 'pending_payment' NOT NULL,
	`access_token_hash` text NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`ship_city` text NOT NULL,
	`ship_district` text NOT NULL,
	`ship_address` text NOT NULL,
	`ship_postal_code` text,
	`billing_type` text NOT NULL,
	`billing_name` text,
	`billing_tckn` text,
	`billing_company` text,
	`billing_tax_office` text,
	`billing_tax_number` text,
	`billing_same_as_shipping` integer NOT NULL,
	`bill_city` text NOT NULL,
	`bill_district` text NOT NULL,
	`bill_address` text NOT NULL,
	`bill_postal_code` text,
	`subtotal_kurus` integer NOT NULL,
	`shipping_kurus` integer NOT NULL,
	`vat_rate_bp` integer NOT NULL,
	`vat_kurus` integer NOT NULL,
	`total_kurus` integer NOT NULL,
	`refunded_kurus` integer DEFAULT 0 NOT NULL,
	`currency` text DEFAULT 'TRY' NOT NULL,
	`payment_provider` text NOT NULL,
	`payment_ref` text,
	`paid_at` integer,
	`carrier_id` text,
	`carrier_name` text,
	`tracking_number` text,
	`tracking_url` text,
	`shipped_at` integer,
	`delivered_at` integer,
	`cancelled_at` integer,
	`refunded_at` integer,
	`distance_sales_accepted_at` integer NOT NULL,
	`kvkk_acknowledged_at` integer NOT NULL,
	`marketing_consent` integer DEFAULT false NOT NULL,
	`marketing_consent_at` integer,
	`consent_ip` text,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	CONSTRAINT "orders_status" CHECK(status IN ('pending_payment','paid','preparing','shipped','delivered','payment_failed','expired','cancelled','refunded')),
	CONSTRAINT "orders_amounts_non_negative" CHECK("orders"."subtotal_kurus" >= 0 AND "orders"."shipping_kurus" >= 0 AND "orders"."vat_kurus" >= 0),
	CONSTRAINT "orders_total" CHECK("orders"."total_kurus" = "orders"."subtotal_kurus" + "orders"."shipping_kurus"),
	CONSTRAINT "orders_refund_le_total" CHECK("orders"."refunded_kurus" >= 0 AND "orders"."refunded_kurus" <= "orders"."total_kurus"),
	CONSTRAINT "orders_currency" CHECK("orders"."currency" = 'TRY')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_public_no_unique` ON `orders` (`public_no`);--> statement-breakpoint
CREATE INDEX `orders_status_created` ON `orders` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `orders_email` ON `orders` (`email`);--> statement-breakpoint
CREATE INDEX `orders_created` ON `orders` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_payment_ref` ON `orders` (`payment_provider`,`payment_ref`);--> statement-breakpoint
CREATE TABLE `payment_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`order_id` text,
	`provider_ref` text,
	`status` text,
	`amount_kurus` integer,
	`signature_valid` integer NOT NULL,
	`result` text NOT NULL,
	`detail` text,
	`raw` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `payment_events_order` ON `payment_events` (`order_id`);--> statement-breakpoint
CREATE TABLE `payment_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`provider` text NOT NULL,
	`amount_kurus` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`image_url` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_slug_unique` ON `products` (`slug`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`sku` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`color` text NOT NULL,
	`color_name` text NOT NULL,
	`pull` text NOT NULL,
	`pull_name` text NOT NULL,
	`price_kurus` integer NOT NULL,
	`stock_qty` integer DEFAULT 0 NOT NULL,
	`reserved_qty` integer DEFAULT 0 NOT NULL,
	`stock_mode` text DEFAULT 'preorder' NOT NULL,
	`preorder_eta_text` text,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "variants_price_positive" CHECK("variants"."price_kurus" > 0),
	CONSTRAINT "variants_stock_non_negative" CHECK("variants"."stock_qty" >= 0),
	CONSTRAINT "variants_reserved_non_negative" CHECK("variants"."reserved_qty" >= 0),
	CONSTRAINT "variants_reserved_le_stock" CHECK("variants"."reserved_qty" <= "variants"."stock_qty"),
	CONSTRAINT "variants_stock_mode" CHECK("variants"."stock_mode" IN ('in_stock', 'preorder', 'unavailable'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `variants_product_color_pull` ON `variants` (`product_id`,`color`,`pull`);