CREATE TABLE `platform_branding` (
	`id` int unsigned NOT NULL DEFAULT 1,
	`logoObjectKey` varchar(2048),
	`logoFileName` varchar(160),
	`logoContentType` varchar(100),
	`updatedBy` varchar(36),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `platform_branding_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `platform_branding` ADD CONSTRAINT `platform_branding_updatedBy_user_id_fk` FOREIGN KEY (`updatedBy`) REFERENCES `user`(`id`) ON DELETE set null ON UPDATE no action;