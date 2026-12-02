CREATE TABLE `school_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`title` varchar(160) NOT NULL,
	`category` varchar(40) NOT NULL DEFAULT 'other',
	`description` text NOT NULL,
	`startDate` date NOT NULL,
	`endDate` date NOT NULL,
	`startTime` varchar(5),
	`endTime` varchar(5),
	`venue` varchar(255),
	`organizer` varchar(160),
	`audience` varchar(20) NOT NULL DEFAULT 'all',
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`archivedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_events_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
ALTER TABLE `school_events` ADD CONSTRAINT `school_events_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_events` ADD CONSTRAINT `school_events_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_events` ADD CONSTRAINT `school_events_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_events_school_status_date_idx` ON `school_events` (`schoolId`,`status`,`startDate`);--> statement-breakpoint
CREATE INDEX `school_events_school_category_idx` ON `school_events` (`schoolId`,`category`);