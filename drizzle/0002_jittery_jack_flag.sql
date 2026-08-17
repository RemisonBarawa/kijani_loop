CREATE TABLE `collector_route_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`collectorUserId` int NOT NULL,
	`capacityKg` double NOT NULL DEFAULT 80,
	`averageSpeedKph` double NOT NULL DEFAULT 22,
	`serviceMinutesPerStop` int NOT NULL DEFAULT 8,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `collector_route_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `collector_route_profiles_collectorUserId_unique` UNIQUE(`collectorUserId`)
);
--> statement-breakpoint
CREATE TABLE `pickup_evidence` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pickupId` int NOT NULL,
	`collectorUserId` int NOT NULL,
	`evidenceType` varchar(32) NOT NULL DEFAULT 'collection_photo',
	`storageKey` varchar(512) NOT NULL,
	`storageUrl` varchar(1024) NOT NULL,
	`verifiedWeightKg` double NOT NULL,
	`note` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `pickup_evidence_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `verifiedWeightKg` double;--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `verifiedValueKes` double;--> statement-breakpoint
ALTER TABLE `pickup_requests` ADD `collectedAt` timestamp;--> statement-breakpoint
ALTER TABLE `settlements` ADD `providerConversationId` varchar(128);--> statement-breakpoint
ALTER TABLE `settlements` ADD `providerOriginatorConversationId` varchar(128);