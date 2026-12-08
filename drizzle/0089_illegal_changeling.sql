CREATE TABLE `authKnownDevices` (
	`id` varchar(36) NOT NULL,
	`userId` varchar(36) NOT NULL,
	`deviceHash` varchar(64) NOT NULL,
	`userAgent` varchar(500),
	`firstSeenAt` timestamp NOT NULL DEFAULT (now()),
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `authKnownDevices_id` PRIMARY KEY(`id`),
	CONSTRAINT `authKnownDevices_user_device_uq` UNIQUE(`userId`,`deviceHash`)
);
--> statement-breakpoint
ALTER TABLE `authKnownDevices` ADD CONSTRAINT `authKnownDevices_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `authKnownDevices_userId_idx` ON `authKnownDevices` (`userId`);