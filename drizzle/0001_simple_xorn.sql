CREATE TABLE `generation_records` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`originalUri` text NOT NULL,
	`generatedImages` json NOT NULL DEFAULT ('[]'),
	`isComplete` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `generation_records_id` PRIMARY KEY(`id`)
);
