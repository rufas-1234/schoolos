CREATE TABLE `school_signature_files` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`uploadedFileId` bigint unsigned NOT NULL,
	`uploadedBy` varchar(36),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_signature_files_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_signature_files_school_file_uq` UNIQUE(`schoolId`,`uploadedFileId`)
);
--> statement-breakpoint
ALTER TABLE `school_signature_files` ADD CONSTRAINT `school_signature_files_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_signature_files` ADD CONSTRAINT `school_signature_files_uploadedFileId_uploaded_files_id_fk` FOREIGN KEY (`uploadedFileId`) REFERENCES `uploaded_files`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_signature_files` ADD CONSTRAINT `school_signature_files_uploadedBy_user_id_fk` FOREIGN KEY (`uploadedBy`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_signature_files_school_created_idx` ON `school_signature_files` (`schoolId`,`createdAt`);