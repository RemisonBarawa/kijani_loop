CREATE TABLE `addresses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`label` varchar(96) NOT NULL,
	`formattedAddress` varchar(255) NOT NULL,
	`latitude` double NOT NULL,
	`longitude` double NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `addresses_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `collector_assignments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pickupId` int NOT NULL,
	`collectorUserId` int NOT NULL,
	`assignedByUserId` int NOT NULL,
	`routeOrder` int,
	`status` varchar(32) NOT NULL DEFAULT 'active',
	`assignedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `collector_assignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `phone_verification_codes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`phone` varchar(32) NOT NULL,
	`codeHash` varchar(128) NOT NULL,
	`purpose` varchar(32) NOT NULL DEFAULT 'sign_in',
	`expiresAt` timestamp NOT NULL,
	`consumedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `phone_verification_codes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pickup_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pickupId` int NOT NULL,
	`actorUserId` int,
	`eventType` varchar(64) NOT NULL,
	`message` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `pickup_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pickup_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`citizenUserId` int NOT NULL,
	`addressId` int NOT NULL,
	`collectorUserId` int,
	`materialType` varchar(64) NOT NULL,
	`estimatedWeightKg` double NOT NULL,
	`estimatedValueKes` double NOT NULL,
	`rewardPoints` int NOT NULL,
	`pickupWindow` varchar(128) NOT NULL,
	`status` enum('requested','assigned','en_route','collected','cancelled') NOT NULL DEFAULT 'requested',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `pickup_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settlement_ledger_entries` (
	`id` int AUTO_INCREMENT NOT NULL,
	`settlementId` int NOT NULL,
	`entryType` varchar(48) NOT NULL,
	`amountKes` double NOT NULL,
	`narrative` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `settlement_ledger_entries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settlements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pickupId` int,
	`userId` int NOT NULL,
	`phone` varchar(32) NOT NULL,
	`direction` enum('collection','payout') NOT NULL,
	`amountKes` double NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'KES',
	`provider` varchar(32) NOT NULL DEFAULT 'mpesa',
	`status` enum('pending','initiated','confirmed','failed','manual_review','reversed') NOT NULL DEFAULT 'pending',
	`providerMerchantRequestId` varchar(128),
	`providerCheckoutRequestId` varchar(128),
	`providerReceipt` varchar(128),
	`failureReason` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `settlements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','admin','citizen','collector','recycler','county_officer') NOT NULL DEFAULT 'citizen';--> statement-breakpoint
ALTER TABLE `users` ADD `phone` varchar(32);--> statement-breakpoint
ALTER TABLE `users` ADD `onboardingComplete` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_phone_unique` UNIQUE(`phone`);