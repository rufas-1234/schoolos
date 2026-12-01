CREATE TABLE `school_club_activities` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`clubId` bigint unsigned NOT NULL,
	`name` varchar(160) NOT NULL,
	`description` text,
	`activityDate` date NOT NULL,
	`activityTime` varchar(10),
	`venue` varchar(255),
	`estimatedBudget` decimal(12,2) NOT NULL DEFAULT '0.00',
	`teacherInChargeId` bigint unsigned,
	`approvalStatus` varchar(20) NOT NULL DEFAULT 'pending',
	`report` text,
	`outcomes` text,
	`status` varchar(20) NOT NULL DEFAULT 'planned',
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_club_activities_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_activities_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_club_activity_participants` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`activityId` bigint unsigned NOT NULL,
	`studentId` bigint unsigned NOT NULL,
	`consentStatus` varchar(20) NOT NULL DEFAULT 'not_required',
	`consentedBy` varchar(36),
	`consentedAt` timestamp,
	`consentNote` varchar(500),
	CONSTRAINT `school_club_activity_participants_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_activity_student_uq` UNIQUE(`activityId`,`studentId`)
);
--> statement-breakpoint
CREATE TABLE `school_club_announcements` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`clubId` bigint unsigned NOT NULL,
	`title` varchar(160) NOT NULL,
	`message` text NOT NULL,
	`notifyParents` boolean NOT NULL DEFAULT false,
	`publishedAt` timestamp,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`createdBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_club_announcements_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_announcements_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_club_finance_transactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`clubId` bigint unsigned NOT NULL,
	`transactionType` varchar(20) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`category` varchar(80) NOT NULL,
	`description` varchar(500) NOT NULL,
	`receiptNumber` varchar(40),
	`transactionDate` date NOT NULL,
	`approvalStatus` varchar(20) NOT NULL DEFAULT 'pending',
	`approvedBy` varchar(36),
	`approvedAt` timestamp,
	`recordedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_club_finance_transactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_finance_transactions_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `school_club_finance_receipt_uq` UNIQUE(`schoolId`,`receiptNumber`)
);
--> statement-breakpoint
CREATE TABLE `school_club_meeting_attendance` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`meetingId` bigint unsigned NOT NULL,
	`studentId` bigint unsigned NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'absent',
	`absenceReason` varchar(500),
	`recordedBy` varchar(36) NOT NULL,
	`recordedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_club_meeting_attendance_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_attendance_meeting_student_uq` UNIQUE(`meetingId`,`studentId`)
);
--> statement-breakpoint
CREATE TABLE `school_club_meetings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`clubId` bigint unsigned NOT NULL,
	`meetingDate` date NOT NULL,
	`startTime` varchar(10) NOT NULL,
	`endTime` varchar(10),
	`venue` varchar(255),
	`agenda` text,
	`objectives` text,
	`minutes` text,
	`followUpActions` text,
	`teacherComments` text,
	`status` varchar(20) NOT NULL DEFAULT 'scheduled',
	`createdBy` varchar(36) NOT NULL,
	`updatedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_club_meetings_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_meetings_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
CREATE TABLE `school_club_role_history` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`clubId` bigint unsigned NOT NULL,
	`membershipId` bigint unsigned NOT NULL,
	`studentId` bigint unsigned NOT NULL,
	`role` varchar(30) NOT NULL,
	`title` varchar(80),
	`appointedAt` date NOT NULL,
	`endedAt` date,
	`reason` varchar(500),
	`appointedBy` varchar(36) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_club_role_history_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_club_role_history_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
ALTER TABLE `school_club_memberships` MODIFY COLUMN `status` varchar(20) NOT NULL DEFAULT 'pending';--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD `role` varchar(30) DEFAULT 'member' NOT NULL;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD `requestedAt` timestamp;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD `reviewedBy` varchar(36);--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD `reviewedAt` timestamp;--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD `reviewNote` varchar(500);--> statement-breakpoint
ALTER TABLE `school_clubs` ADD `logoUrl` varchar(2048);--> statement-breakpoint
ALTER TABLE `school_clubs` ADD `registrationStartDate` date;--> statement-breakpoint
ALTER TABLE `school_clubs` ADD `registrationEndDate` date;--> statement-breakpoint
ALTER TABLE `school_club_activities` ADD CONSTRAINT `school_club_activities_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activities` ADD CONSTRAINT `school_club_activities_clubId_school_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `school_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activities` ADD CONSTRAINT `school_club_activities_teacherInChargeId_staff_members_id_fk` FOREIGN KEY (`teacherInChargeId`) REFERENCES `staff_members`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activities` ADD CONSTRAINT `school_club_activities_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activities` ADD CONSTRAINT `school_club_activities_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activity_participants` ADD CONSTRAINT `school_club_activity_participants_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activity_participants` ADD CONSTRAINT `school_club_activity_participants_activityId_school_club_activities_id_fk` FOREIGN KEY (`activityId`) REFERENCES `school_club_activities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activity_participants` ADD CONSTRAINT `school_club_activity_participants_studentId_students_id_fk` FOREIGN KEY (`studentId`) REFERENCES `students`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_activity_participants` ADD CONSTRAINT `school_club_activity_participants_consentedBy_user_id_fk` FOREIGN KEY (`consentedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_announcements` ADD CONSTRAINT `school_club_announcements_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_announcements` ADD CONSTRAINT `school_club_announcements_clubId_school_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `school_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_announcements` ADD CONSTRAINT `school_club_announcements_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_finance_transactions` ADD CONSTRAINT `school_club_finance_transactions_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_finance_transactions` ADD CONSTRAINT `school_club_finance_transactions_clubId_school_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `school_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_finance_transactions` ADD CONSTRAINT `school_club_finance_transactions_approvedBy_user_id_fk` FOREIGN KEY (`approvedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_finance_transactions` ADD CONSTRAINT `school_club_finance_transactions_recordedBy_user_id_fk` FOREIGN KEY (`recordedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meeting_attendance` ADD CONSTRAINT `school_club_meeting_attendance_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meeting_attendance` ADD CONSTRAINT `school_club_meeting_attendance_meetingId_school_club_meetings_id_fk` FOREIGN KEY (`meetingId`) REFERENCES `school_club_meetings`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meeting_attendance` ADD CONSTRAINT `school_club_meeting_attendance_studentId_students_id_fk` FOREIGN KEY (`studentId`) REFERENCES `students`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meeting_attendance` ADD CONSTRAINT `school_club_meeting_attendance_recordedBy_user_id_fk` FOREIGN KEY (`recordedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meetings` ADD CONSTRAINT `school_club_meetings_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meetings` ADD CONSTRAINT `school_club_meetings_clubId_school_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `school_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meetings` ADD CONSTRAINT `school_club_meetings_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_meetings` ADD CONSTRAINT `school_club_meetings_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_role_history` ADD CONSTRAINT `school_club_role_history_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_role_history` ADD CONSTRAINT `school_club_role_history_clubId_school_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `school_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_role_history` ADD CONSTRAINT `school_club_role_history_membershipId_school_club_memberships_id_fk` FOREIGN KEY (`membershipId`) REFERENCES `school_club_memberships`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_role_history` ADD CONSTRAINT `school_club_role_history_studentId_students_id_fk` FOREIGN KEY (`studentId`) REFERENCES `students`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_club_role_history` ADD CONSTRAINT `school_club_role_history_appointedBy_user_id_fk` FOREIGN KEY (`appointedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_club_activities_club_date_idx` ON `school_club_activities` (`schoolId`,`clubId`,`activityDate`);--> statement-breakpoint
CREATE INDEX `school_club_announcements_club_status_idx` ON `school_club_announcements` (`schoolId`,`clubId`,`status`);--> statement-breakpoint
CREATE INDEX `school_club_finance_club_date_idx` ON `school_club_finance_transactions` (`schoolId`,`clubId`,`transactionDate`);--> statement-breakpoint
CREATE INDEX `school_club_attendance_student_idx` ON `school_club_meeting_attendance` (`schoolId`,`studentId`);--> statement-breakpoint
CREATE INDEX `school_club_meetings_club_date_idx` ON `school_club_meetings` (`schoolId`,`clubId`,`meetingDate`);--> statement-breakpoint
CREATE INDEX `school_club_role_history_club_role_idx` ON `school_club_role_history` (`schoolId`,`clubId`,`role`);--> statement-breakpoint
CREATE INDEX `school_club_role_history_student_idx` ON `school_club_role_history` (`schoolId`,`studentId`,`appointedAt`);--> statement-breakpoint
ALTER TABLE `school_club_memberships` ADD CONSTRAINT `school_club_memberships_reviewedBy_user_id_fk` FOREIGN KEY (`reviewedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;