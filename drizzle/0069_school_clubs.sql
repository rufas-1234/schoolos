CREATE TABLE `school_club_memberships` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`clubId` bigint unsigned NOT NULL,
	`studentId` bigint unsigned NOT NULL,
	`leadershipTitle` varchar(80),
	`joinedAt` date NOT NULL,
	`leftAt` date,
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_club_memberships_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_memberships_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_club_memberships_student_uq` UNIQUE(`schoolId`,`clubId`,`studentId`)
);
--> statement-breakpoint
CREATE TABLE `school_clubs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`branchId` bigint unsigned,
	`code` varchar(40) NOT NULL,
	`name` varchar(120) NOT NULL,
	`category` varchar(40) NOT NULL DEFAULT 'other',
	`description` varchar(1000),
	`meetingDay` varchar(20),
	`meetingTime` varchar(10),
	`meetingLocation` varchar(255),
	`advisorStaffId` bigint unsigned,
	`maxMembers` int unsigned,
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_clubs_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_clubs_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_clubs_school_code_uq` UNIQUE(`schoolId`,`code`)
);
--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD CONSTRAINT `school_club_memberships_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD CONSTRAINT `school_club_memberships_clubId_school_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `school_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD CONSTRAINT `school_club_memberships_studentId_students_id_fk` FOREIGN KEY (`studentId`) REFERENCES `students`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD CONSTRAINT `school_club_memberships_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD CONSTRAINT `school_club_memberships_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_clubs` ADD CONSTRAINT `school_clubs_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_clubs` ADD CONSTRAINT `school_clubs_branchId_school_branches_id_fk` FOREIGN KEY (`branchId`) REFERENCES `school_branches`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_clubs` ADD CONSTRAINT `school_clubs_advisorStaffId_staff_members_id_fk` FOREIGN KEY (`advisorStaffId`) REFERENCES `staff_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_clubs` ADD CONSTRAINT `school_clubs_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_clubs` ADD CONSTRAINT `school_clubs_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_club_memberships_club_status_idx` ON `school_club_memberships` (`schoolId`,`clubId`,`status`);--> statement-breakpoint
CREATE INDEX `school_club_memberships_student_status_idx` ON `school_club_memberships` (`schoolId`,`studentId`,`status`);--> statement-breakpoint
CREATE INDEX `school_club_memberships_leadership_idx` ON `school_club_memberships` (`schoolId`,`clubId`,`leadershipTitle`);--> statement-breakpoint
CREATE INDEX `school_clubs_school_status_idx` ON `school_clubs` (`schoolId`,`status`);--> statement-breakpoint
CREATE INDEX `school_clubs_school_category_idx` ON `school_clubs` (`schoolId`,`category`);--> statement-breakpoint
CREATE INDEX `school_clubs_school_advisor_idx` ON `school_clubs` (`schoolId`,`advisorStaffId`);--> statement-breakpoint
INSERT INTO `permissions` (`key`, `description`)
VALUES ('clubs.manage', 'Manage school clubs, student memberships, and club leadership')
ON DUPLICATE KEY UPDATE `description` = VALUES(`description`);--> statement-breakpoint
INSERT INTO `roles` (`schoolId`, `name`, `description`, `isSystem`)
SELECT `id`, 'Club Coordinator', 'Manage school clubs, student memberships, and club leadership.', 1
FROM `schools`
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);--> statement-breakpoint
INSERT INTO `role_permissions` (`roleId`, `permissionId`)
SELECT `roles`.`id`, `permissions`.`id`
FROM `roles`
INNER JOIN `permissions` ON `permissions`.`key` = 'clubs.manage'
WHERE `roles`.`isSystem` = 1
  AND `roles`.`name` IN (
    'Super Admin', 'Super Administrator', 'System Admin', 'System Administrator',
    'System Super Admin', 'System Super Administrator', 'Platform Admin',
    'Platform Administrator', 'School administrator', 'Principal',
    'Deputy principal', 'Club Coordinator'
  )
ON DUPLICATE KEY UPDATE `permissionId` = VALUES(`permissionId`);--> statement-breakpoint
UPDATE `subscription_plans`
SET `includedModules` = JSON_ARRAY_APPEND(`includedModules`, '$', 'clubs')
WHERE JSON_CONTAINS(`includedModules`, JSON_QUOTE('all'), '$') = 0
  AND JSON_CONTAINS(`includedModules`, JSON_QUOTE('clubs'), '$') = 0;
