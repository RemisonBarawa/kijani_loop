CREATE TABLE `collection_proofs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pickupId` int NOT NULL,
	`uploadedByUserId` int NOT NULL,
	`storageKey` varchar(255) NOT NULL,
	`proofUrl` varchar(512) NOT NULL,
	`contentType` varchar(128) NOT NULL,
	`capturedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `collection_proofs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `collector_capacity_profiles` (
	`collectorUserId` int NOT NULL,
	`capacityKg` double NOT NULL DEFAULT 100,
	`routeTimeBudgetMinutes` int NOT NULL DEFAULT 480,
	`currentLatitude` double,
	`currentLongitude` double,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `collector_capacity_profiles_collectorUserId` PRIMARY KEY(`collectorUserId`)
);
--> statement-breakpoint
CREATE TABLE `route_plan_stops` (
	`id` int AUTO_INCREMENT NOT NULL,
	`routePlanId` int NOT NULL,
	`pickupId` int NOT NULL,
	`routeOrder` int,
	`plannedWeightKg` double NOT NULL,
	`legTravelMinutes` int NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'planned',
	CONSTRAINT `route_plan_stops_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `route_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`collectorUserId` int NOT NULL,
	`capacityKg` double NOT NULL,
	`plannedLoadKg` double NOT NULL,
	`totalTravelMinutes` int NOT NULL,
	`timeBudgetMinutes` int NOT NULL,
	`status` enum('active','completed','superseded') NOT NULL DEFAULT 'active',
	`generatedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `route_plans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `weight_records` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pickupId` int NOT NULL,
	`verifiedByUserId` int NOT NULL,
	`measuredWeightKg` double NOT NULL,
	`verifiedValueKes` double NOT NULL,
	`rewardPoints` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `weight_records_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `verifiedWeightKg` double;--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `verifiedValueKes` double;--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `verifiedAt` timestamp;--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `payoutEligible` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `settlements` ADD `providerConversationId` varchar(128);--> statement-breakpoint
ALTER TABLE `settlements` ADD `providerOriginatorConversationId` varchar(128);--> statement-breakpoint
ALTER TABLE `settlements` ADD `providerResultCode` int;--> statement-breakpoint
ALTER TABLE `settlements` ADD `providerResultDescription` varchar(255);