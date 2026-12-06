ALTER TABLE `audit_logs` ADD `metadata` json;--> statement-breakpoint
ALTER TABLE `schools` ADD `suspendedAt` timestamp;--> statement-breakpoint
ALTER TABLE `schools` ADD `suspensionEndsOn` date;--> statement-breakpoint
ALTER TABLE `schools` ADD `suspensionReason` varchar(1000);--> statement-breakpoint
ALTER TABLE `schools` ADD `suspendedBy` varchar(36);--> statement-breakpoint
ALTER TABLE `schools` ADD CONSTRAINT `schools_suspendedBy_user_id_fk` FOREIGN KEY (`suspendedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;