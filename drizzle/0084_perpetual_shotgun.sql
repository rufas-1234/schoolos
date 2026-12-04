CREATE TABLE `school_plan_requests` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`planId` bigint unsigned NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_plan_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_plan_requests_school_uq` UNIQUE(`schoolId`)
);
--> statement-breakpoint
ALTER TABLE `school_plan_requests` ADD CONSTRAINT `school_plan_requests_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `school_plan_requests` ADD CONSTRAINT `school_plan_requests_planId_subscription_plans_id_fk` FOREIGN KEY (`planId`) REFERENCES `subscription_plans`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `school_plan_requests_plan_idx` ON `school_plan_requests` (`planId`);