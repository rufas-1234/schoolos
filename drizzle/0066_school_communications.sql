CREATE TABLE `school_communications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`referenceNumber` varchar(32) NOT NULL,
	`category` varchar(32) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'draft',
	`title` varchar(255) NOT NULL,
	`subject` varchar(255) NOT NULL,
	`recipientName` varchar(255),
	`recipientDetails` varchar(1000),
	`audience` varchar(24) NOT NULL DEFAULT 'all',
	`issueDate` date NOT NULL,
	`eventDate` date,
	`eventTime` varchar(40),
	`eventLocation` varchar(255),
	`body` text NOT NULL,
	`footerNote` varchar(500),
	`signerOneName` varchar(255),
	`signerOneTitle` varchar(160),
	`signerTwoName` varchar(255),
	`signerTwoTitle` varchar(160),
	`signerThreeName` varchar(255),
	`signerThreeTitle` varchar(160),
	`createdBy` varchar(36),
	`updatedBy` varchar(36),
	`publishedBy` varchar(36),
	`publishedAt` timestamp,
	`archivedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_communications_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_communications_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_communications_school_reference_uq` UNIQUE(`schoolId`,`referenceNumber`)
);
--> statement-breakpoint
ALTER TABLE `school_communications` ADD CONSTRAINT `school_communications_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_communications` ADD CONSTRAINT `school_communications_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_communications` ADD CONSTRAINT `school_communications_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_communications` ADD CONSTRAINT `school_communications_publishedBy_user_id_fk` FOREIGN KEY (`publishedBy`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_communications_school_status_idx` ON `school_communications` (`schoolId`,`status`,`issueDate`);--> statement-breakpoint
CREATE INDEX `school_communications_school_category_idx` ON `school_communications` (`schoolId`,`category`,`issueDate`);