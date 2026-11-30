CREATE TABLE `exam_only_candidates` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`examinationId` bigint unsigned NOT NULL,
	`groupName` varchar(120) NOT NULL,
	`candidateNumber` varchar(60) NOT NULL,
	`firstName` varchar(120) NOT NULL,
	`lastName` varchar(120) NOT NULL,
	`gender` varchar(30),
	`createdBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `exam_only_candidates_id` PRIMARY KEY(`id`),
	CONSTRAINT `exam_only_candidates_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `exam_only_candidates_exam_number_uq` UNIQUE(`schoolId`,`examinationId`,`candidateNumber`)
);
--> statement-breakpoint
CREATE TABLE `exam_only_marks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`examinationId` bigint unsigned NOT NULL,
	`candidateId` bigint unsigned NOT NULL,
	`subjectId` bigint unsigned NOT NULL,
	`marks` decimal(8,2),
	`resultCode` varchar(20),
	`remark` varchar(1000),
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `exam_only_marks_id` PRIMARY KEY(`id`),
	CONSTRAINT `exam_only_marks_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `exam_only_marks_candidate_subject_uq` UNIQUE(`schoolId`,`candidateId`,`subjectId`)
);
--> statement-breakpoint
CREATE TABLE `exam_only_subjects` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`examinationId` bigint unsigned NOT NULL,
	`name` varchar(120) NOT NULL,
	`code` varchar(40),
	`maxMarks` decimal(8,2) NOT NULL DEFAULT '100',
	`weight` decimal(6,2) NOT NULL DEFAULT '1',
	`sortOrder` int unsigned NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `exam_only_subjects_id` PRIMARY KEY(`id`),
	CONSTRAINT `exam_only_subjects_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `exam_only_subjects_exam_name_uq` UNIQUE(`schoolId`,`examinationId`,`name`),
	CONSTRAINT `exam_only_subjects_exam_order_uq` UNIQUE(`schoolId`,`examinationId`,`sortOrder`)
);
--> statement-breakpoint
ALTER TABLE `examinations` ADD `entryMode` varchar(20) DEFAULT 'enrolled' NOT NULL;--> statement-breakpoint
ALTER TABLE `exam_only_candidates` ADD CONSTRAINT `exam_only_candidates_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_candidates` ADD CONSTRAINT `exam_only_candidates_examinationId_examinations_id_fk` FOREIGN KEY (`examinationId`) REFERENCES `examinations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_candidates` ADD CONSTRAINT `exam_only_candidates_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_marks` ADD CONSTRAINT `exam_only_marks_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_marks` ADD CONSTRAINT `exam_only_marks_examinationId_examinations_id_fk` FOREIGN KEY (`examinationId`) REFERENCES `examinations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_marks` ADD CONSTRAINT `exam_only_marks_candidateId_exam_only_candidates_id_fk` FOREIGN KEY (`candidateId`) REFERENCES `exam_only_candidates`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_marks` ADD CONSTRAINT `exam_only_marks_subjectId_exam_only_subjects_id_fk` FOREIGN KEY (`subjectId`) REFERENCES `exam_only_subjects`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_marks` ADD CONSTRAINT `exam_only_marks_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_subjects` ADD CONSTRAINT `exam_only_subjects_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `exam_only_subjects` ADD CONSTRAINT `exam_only_subjects_examinationId_examinations_id_fk` FOREIGN KEY (`examinationId`) REFERENCES `examinations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `exam_only_candidates_exam_group_idx` ON `exam_only_candidates` (`schoolId`,`examinationId`,`groupName`);--> statement-breakpoint
CREATE INDEX `exam_only_marks_exam_subject_idx` ON `exam_only_marks` (`schoolId`,`examinationId`,`subjectId`);