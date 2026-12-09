CREATE TABLE `school_governance_actions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`bodyId` bigint unsigned NOT NULL,
	`meetingId` bigint unsigned,
	`title` varchar(180) NOT NULL,
	`ownerName` varchar(160),
	`dueDate` date,
	`status` varchar(20) NOT NULL DEFAULT 'open',
	`completionNotes` text,
	`completedAt` timestamp,
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_actions_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_actions_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_bodies` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`name` varchar(150) NOT NULL,
	`bodyType` varchar(40) NOT NULL DEFAULT 'other',
	`mandate` text,
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`establishedOn` date,
	`termEndsOn` date,
	`meetingFrequency` varchar(40),
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_bodies_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_bodies_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_governance_bodies_school_name_uq` UNIQUE(`schoolId`,`name`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_compliance` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`title` varchar(180) NOT NULL,
	`sourceName` varchar(160),
	`sourceUrl` varchar(2048),
	`obligation` text,
	`ownerName` varchar(160),
	`dueDate` date,
	`evidenceUrl` varchar(2048),
	`status` varchar(30) NOT NULL DEFAULT 'not_started',
	`lastReviewedOn` date,
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_compliance_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_compliance_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_meetings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`bodyId` bigint unsigned NOT NULL,
	`title` varchar(160) NOT NULL,
	`meetingDate` date NOT NULL,
	`startTime` varchar(5),
	`venue` varchar(255),
	`chairName` varchar(160),
	`attendanceNotes` text,
	`quorumMet` boolean,
	`agenda` text,
	`minutes` text,
	`decisions` text,
	`minuteStatus` varchar(20) NOT NULL DEFAULT 'draft',
	`nextMeetingDate` date,
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_meetings_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_meetings_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_members` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`bodyId` bigint unsigned NOT NULL,
	`name` varchar(160) NOT NULL,
	`position` varchar(100),
	`representation` varchar(100),
	`email` varchar(320),
	`phone` varchar(40),
	`appointedOn` date,
	`termEndsOn` date,
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`conflictDisclosure` text,
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_members_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_policies` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`title` varchar(180) NOT NULL,
	`category` varchar(40) NOT NULL DEFAULT 'other',
	`version` varchar(40),
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`ownerName` varchar(160),
	`approvedByName` varchar(160),
	`approvedOn` date,
	`reviewDueDate` date,
	`sourceUrl` varchar(2048),
	`notes` text,
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_policies_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_policies_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_risks` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`title` varchar(180) NOT NULL,
	`category` varchar(40) NOT NULL DEFAULT 'operational',
	`description` text,
	`likelihood` varchar(20) NOT NULL DEFAULT 'medium',
	`impact` varchar(20) NOT NULL DEFAULT 'medium',
	`mitigation` text,
	`ownerName` varchar(160),
	`reviewDueDate` date,
	`status` varchar(20) NOT NULL DEFAULT 'open',
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_risks_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_risks_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_governance_settings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`jurisdiction` varchar(20) NOT NULL DEFAULT 'unspecified',
	`schoolType` varchar(30) NOT NULL DEFAULT 'unspecified',
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_governance_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_governance_settings_schoolId_unique` UNIQUE(`schoolId`)
);
--> statement-breakpoint
ALTER TABLE `school_governance_actions` ADD CONSTRAINT `school_governance_actions_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_actions` ADD CONSTRAINT `school_governance_actions_bodyId_school_governance_bodies_id_fk` FOREIGN KEY (`bodyId`) REFERENCES `school_governance_bodies`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_actions` ADD CONSTRAINT `school_governance_actions_meetingId_school_governance_meetings_id_fk` FOREIGN KEY (`meetingId`) REFERENCES `school_governance_meetings`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_actions` ADD CONSTRAINT `school_governance_actions_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_actions` ADD CONSTRAINT `school_governance_actions_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_bodies` ADD CONSTRAINT `school_governance_bodies_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_bodies` ADD CONSTRAINT `school_governance_bodies_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_bodies` ADD CONSTRAINT `school_governance_bodies_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_compliance` ADD CONSTRAINT `school_governance_compliance_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_compliance` ADD CONSTRAINT `school_governance_compliance_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_compliance` ADD CONSTRAINT `school_governance_compliance_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_meetings` ADD CONSTRAINT `school_governance_meetings_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_meetings` ADD CONSTRAINT `school_governance_meetings_bodyId_school_governance_bodies_id_fk` FOREIGN KEY (`bodyId`) REFERENCES `school_governance_bodies`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_meetings` ADD CONSTRAINT `school_governance_meetings_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_meetings` ADD CONSTRAINT `school_governance_meetings_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_members` ADD CONSTRAINT `school_governance_members_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_members` ADD CONSTRAINT `school_governance_members_bodyId_school_governance_bodies_id_fk` FOREIGN KEY (`bodyId`) REFERENCES `school_governance_bodies`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_members` ADD CONSTRAINT `school_governance_members_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_members` ADD CONSTRAINT `school_governance_members_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_policies` ADD CONSTRAINT `school_governance_policies_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_policies` ADD CONSTRAINT `school_governance_policies_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_policies` ADD CONSTRAINT `school_governance_policies_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_risks` ADD CONSTRAINT `school_governance_risks_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_risks` ADD CONSTRAINT `school_governance_risks_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_risks` ADD CONSTRAINT `school_governance_risks_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_settings` ADD CONSTRAINT `school_governance_settings_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_governance_settings` ADD CONSTRAINT `school_governance_settings_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_governance_actions_school_status_due_idx` ON `school_governance_actions` (`schoolId`,`status`,`dueDate`);--> statement-breakpoint
CREATE INDEX `school_governance_actions_school_body_idx` ON `school_governance_actions` (`schoolId`,`bodyId`);--> statement-breakpoint
CREATE INDEX `school_governance_actions_meeting_idx` ON `school_governance_actions` (`meetingId`);--> statement-breakpoint
CREATE INDEX `school_governance_bodies_school_status_idx` ON `school_governance_bodies` (`schoolId`,`status`);--> statement-breakpoint
CREATE INDEX `school_governance_bodies_school_type_idx` ON `school_governance_bodies` (`schoolId`,`bodyType`);--> statement-breakpoint
CREATE INDEX `school_governance_compliance_school_status_idx` ON `school_governance_compliance` (`schoolId`,`status`);--> statement-breakpoint
CREATE INDEX `school_governance_compliance_school_due_idx` ON `school_governance_compliance` (`schoolId`,`dueDate`);--> statement-breakpoint
CREATE INDEX `school_governance_meetings_school_body_date_idx` ON `school_governance_meetings` (`schoolId`,`bodyId`,`meetingDate`);--> statement-breakpoint
CREATE INDEX `school_governance_meetings_school_status_date_idx` ON `school_governance_meetings` (`schoolId`,`minuteStatus`,`meetingDate`);--> statement-breakpoint
CREATE INDEX `school_governance_members_school_body_status_idx` ON `school_governance_members` (`schoolId`,`bodyId`,`status`);--> statement-breakpoint
CREATE INDEX `school_governance_members_school_name_idx` ON `school_governance_members` (`schoolId`,`name`);--> statement-breakpoint
CREATE INDEX `school_governance_members_body_term_idx` ON `school_governance_members` (`bodyId`,`termEndsOn`);--> statement-breakpoint
CREATE INDEX `school_governance_policies_school_status_idx` ON `school_governance_policies` (`schoolId`,`status`);--> statement-breakpoint
CREATE INDEX `school_governance_policies_school_review_idx` ON `school_governance_policies` (`schoolId`,`reviewDueDate`);--> statement-breakpoint
CREATE INDEX `school_governance_policies_school_category_idx` ON `school_governance_policies` (`schoolId`,`category`);--> statement-breakpoint
CREATE INDEX `school_governance_risks_school_status_idx` ON `school_governance_risks` (`schoolId`,`status`);--> statement-breakpoint
CREATE INDEX `school_governance_risks_school_review_idx` ON `school_governance_risks` (`schoolId`,`reviewDueDate`);--> statement-breakpoint
CREATE INDEX `school_governance_risks_school_category_idx` ON `school_governance_risks` (`schoolId`,`category`);--> statement-breakpoint
CREATE INDEX `school_governance_settings_jurisdiction_idx` ON `school_governance_settings` (`jurisdiction`);--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`key`, `description`) VALUES
  ('governance.view', 'View school governance records'),
  ('governance.manage', 'Manage school governance records, decisions, policies, and registers');
--> statement-breakpoint
INSERT IGNORE INTO `roles` (`schoolId`, `name`, `isSystem`)
SELECT s.`id`, roleNames.`name`, true
FROM `schools` s
CROSS JOIN (
  SELECT 'Governance secretary' AS `name`
  UNION ALL
  SELECT 'Governing body member'
) roleNames;
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permissions` p ON p.`key` = 'governance.view'
WHERE r.`name` IN (
  'Super Admin',
  'School administrator',
  'Principal',
  'Deputy principal',
  'Governance secretary',
  'Governing body member'
);
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permissions` p ON p.`key` = 'governance.manage'
WHERE r.`name` IN (
  'Super Admin',
  'School administrator',
  'Principal',
  'Governance secretary'
);
--> statement-breakpoint
UPDATE `subscription_plans`
SET `includedModules` = JSON_ARRAY_APPEND(`includedModules`, '$', 'governance')
WHERE JSON_CONTAINS(`includedModules`, JSON_QUOTE('governance')) = 0
  AND JSON_CONTAINS(`includedModules`, JSON_QUOTE('all')) = 0;