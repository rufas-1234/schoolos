CREATE TABLE `school_print_formats` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`name` varchar(120) NOT NULL,
	`documentType` varchar(40) NOT NULL,
	`pageSize` varchar(20) NOT NULL DEFAULT 'A4',
	`orientation` varchar(20) NOT NULL DEFAULT 'portrait',
	`marginMm` int unsigned NOT NULL DEFAULT 12,
	`headingId` bigint unsigned,
	`showSchoolLogo` boolean NOT NULL DEFAULT true,
	`footerText` varchar(500),
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_print_formats_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_print_formats_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_print_formats_school_name_uq` UNIQUE(`schoolId`,`name`),
	CONSTRAINT `school_print_formats_school_type_uq` UNIQUE(`schoolId`,`documentType`)
);
--> statement-breakpoint
CREATE TABLE `school_print_headings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`title` varchar(120) NOT NULL,
	`subtitle` varchar(250) NOT NULL DEFAULT '',
	`isDefault` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_print_headings_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_print_headings_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_print_heading_school_title_uq` UNIQUE(`schoolId`,`title`)
);
--> statement-breakpoint
CREATE TABLE `school_print_settings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`pageSize` varchar(20) NOT NULL DEFAULT 'A4',
	`orientation` varchar(20) NOT NULL DEFAULT 'portrait',
	`marginMm` int unsigned NOT NULL DEFAULT 12,
	`showSchoolLogo` boolean NOT NULL DEFAULT true,
	`footerText` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_print_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_print_settings_schoolId_unique` UNIQUE(`schoolId`)
);
--> statement-breakpoint
ALTER TABLE `school_print_formats` ADD CONSTRAINT `school_print_formats_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_print_formats` ADD CONSTRAINT `school_print_formats_heading_fk` FOREIGN KEY (`headingId`) REFERENCES `school_print_headings`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_print_headings` ADD CONSTRAINT `school_print_headings_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_print_settings` ADD CONSTRAINT `school_print_settings_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_print_heading_school_default_idx` ON `school_print_headings` (`schoolId`,`isDefault`);