CREATE TABLE `platform_school_deletion_audits` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolPublicId` varchar(36) NOT NULL,
	`schoolName` varchar(255) NOT NULL,
	`deletedBy` varchar(36) NOT NULL,
	`deletedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `platform_school_deletion_audits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `platform_school_deletion_audits` ADD CONSTRAINT `platform_school_deletion_audits_deletedBy_user_id_fk` FOREIGN KEY (`deletedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `platform_school_deletion_audits_school_idx` ON `platform_school_deletion_audits` (`schoolPublicId`);--> statement-breakpoint
CREATE INDEX `platform_school_deletion_audits_deleted_at_idx` ON `platform_school_deletion_audits` (`deletedAt`);