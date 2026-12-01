CREATE TABLE `school_club_categories` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`code` varchar(40) NOT NULL,
	`name` varchar(80) NOT NULL,
	`createdBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_club_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_categories_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_club_categories_school_code_uq` UNIQUE(`schoolId`,`code`),
	CONSTRAINT `school_club_categories_school_name_uq` UNIQUE(`schoolId`,`name`)
);
--> statement-breakpoint
ALTER TABLE `school_club_categories` ADD CONSTRAINT `school_club_categories_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_categories` ADD CONSTRAINT `school_club_categories_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_club_categories_school_name_idx` ON `school_club_categories` (`schoolId`,`name`);