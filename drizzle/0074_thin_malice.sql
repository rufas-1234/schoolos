CREATE TABLE `school_budget_lines` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`budgetId` bigint unsigned NOT NULL,
	`accountId` bigint unsigned NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`note` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_budget_lines_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_budget_lines_budget_account_uq` UNIQUE(`budgetId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `school_budgets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`name` varchar(160) NOT NULL,
	`startDate` date NOT NULL,
	`endDate` date NOT NULL,
	`currency` varchar(3) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`createdBy` varchar(36) NOT NULL,
	`approvedBy` varchar(36),
	`approvedAt` timestamp,
	`archivedBy` varchar(36),
	`archivedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_budgets_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_budgets_publicId_unique` UNIQUE(`publicId`)
);
--> statement-breakpoint
ALTER TABLE `school_budget_lines` ADD CONSTRAINT `school_budget_lines_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_budget_lines` ADD CONSTRAINT `school_budget_lines_budgetId_school_budgets_id_fk` FOREIGN KEY (`budgetId`) REFERENCES `school_budgets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_budget_lines` ADD CONSTRAINT `school_budget_lines_accountId_chart_of_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `chart_of_accounts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_budgets` ADD CONSTRAINT `school_budgets_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_budgets` ADD CONSTRAINT `school_budgets_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_budgets` ADD CONSTRAINT `school_budgets_approvedBy_user_id_fk` FOREIGN KEY (`approvedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_budgets` ADD CONSTRAINT `school_budgets_archivedBy_user_id_fk` FOREIGN KEY (`archivedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_budget_lines_school_budget_idx` ON `school_budget_lines` (`schoolId`,`budgetId`);--> statement-breakpoint
CREATE INDEX `school_budgets_school_name_idx` ON `school_budgets` (`schoolId`,`name`);--> statement-breakpoint
CREATE INDEX `school_budgets_school_status_period_idx` ON `school_budgets` (`schoolId`,`status`,`startDate`,`endDate`);