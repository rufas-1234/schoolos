CREATE TABLE `school_smtp_settings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`host` varchar(255) NOT NULL,
	`port` int unsigned NOT NULL,
	`username` varchar(320) NOT NULL,
	`encryptedPassword` varchar(2048) NOT NULL,
	`fromName` varchar(160) NOT NULL,
	`fromEmail` varchar(320) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_smtp_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_smtp_settings_school_uq` UNIQUE(`schoolId`)
);
--> statement-breakpoint
ALTER TABLE `school_smtp_settings` ADD CONSTRAINT `school_smtp_settings_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;