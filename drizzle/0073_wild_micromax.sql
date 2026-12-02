CREATE TABLE `bank_reconciliation_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`reconciliationId` bigint unsigned NOT NULL,
	`lineNumber` int unsigned NOT NULL,
	`transactionDate` date NOT NULL,
	`description` varchar(500) NOT NULL,
	`reference` varchar(120),
	`amount` decimal(12,2) NOT NULL,
	`matchedLedgerLineId` bigint unsigned,
	`matchedBy` varchar(36),
	`matchedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `bank_reconciliation_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `bank_reconciliation_items_recon_line_uq` UNIQUE(`reconciliationId`,`lineNumber`),
	CONSTRAINT `bank_reconciliation_items_matched_line_uq` UNIQUE(`matchedLedgerLineId`)
);
--> statement-breakpoint
CREATE TABLE `bank_reconciliations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`bankAccountId` bigint unsigned NOT NULL,
	`statementStartDate` date NOT NULL,
	`statementEndDate` date NOT NULL,
	`openingBalance` decimal(12,2) NOT NULL,
	`closingBalance` decimal(12,2) NOT NULL,
	`currency` varchar(3) NOT NULL,
	`status` varchar(20) NOT NULL DEFAULT 'draft',
	`createdBy` varchar(36) NOT NULL,
	`completedBy` varchar(36),
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bank_reconciliations_id` PRIMARY KEY(`id`),
	CONSTRAINT `bank_reconciliations_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `bank_reconciliations_school_bank_period_uq` UNIQUE(`schoolId`,`bankAccountId`,`statementStartDate`,`statementEndDate`)
);
--> statement-breakpoint
ALTER TABLE `bank_reconciliation_items` ADD CONSTRAINT `bank_reconciliation_items_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliation_items` ADD CONSTRAINT `bank_recon_items_reconciliation_fk` FOREIGN KEY (`reconciliationId`) REFERENCES `bank_reconciliations`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliation_items` ADD CONSTRAINT `bank_recon_items_ledger_line_fk` FOREIGN KEY (`matchedLedgerLineId`) REFERENCES `general_ledger_lines`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliation_items` ADD CONSTRAINT `bank_reconciliation_items_matchedBy_user_id_fk` FOREIGN KEY (`matchedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliations` ADD CONSTRAINT `bank_reconciliations_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliations` ADD CONSTRAINT `bank_reconciliations_bankAccountId_school_bank_accounts_id_fk` FOREIGN KEY (`bankAccountId`) REFERENCES `school_bank_accounts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliations` ADD CONSTRAINT `bank_reconciliations_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bank_reconciliations` ADD CONSTRAINT `bank_reconciliations_completedBy_user_id_fk` FOREIGN KEY (`completedBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `bank_reconciliation_items_school_recon_date_idx` ON `bank_reconciliation_items` (`schoolId`,`reconciliationId`,`transactionDate`);--> statement-breakpoint
CREATE INDEX `bank_reconciliations_school_status_end_idx` ON `bank_reconciliations` (`schoolId`,`status`,`statementEndDate`);