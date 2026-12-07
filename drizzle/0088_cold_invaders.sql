CREATE TABLE `class_routine_blocks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`classSectionId` bigint unsigned NOT NULL,
	`blockType` varchar(20) NOT NULL,
	`label` varchar(120) NOT NULL,
	`dayOfWeek` int unsigned NOT NULL,
	`startsAt` varchar(5) NOT NULL,
	`endsAt` varchar(5) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `class_routine_blocks_id` PRIMARY KEY(`id`),
	CONSTRAINT `class_routine_blocks_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
ALTER TABLE `class_routine_blocks` ADD CONSTRAINT `class_routine_blocks_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `class_routine_blocks` ADD CONSTRAINT `class_routine_blocks_classSectionId_class_sections_id_fk` FOREIGN KEY (`classSectionId`) REFERENCES `class_sections`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `class_routine_blocks_school_section_day_idx` ON `class_routine_blocks` (`schoolId`,`classSectionId`,`dayOfWeek`);