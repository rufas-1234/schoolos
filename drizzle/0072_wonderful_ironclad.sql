CREATE TABLE `general_ledger_entries` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`publicId` varchar(36) NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`entryNumber` varchar(40) NOT NULL,
	`sourceType` varchar(40) NOT NULL,
	`sourcePublicId` varchar(36) NOT NULL,
	`reversalOfPublicId` varchar(36),
	`postingDate` date NOT NULL,
	`currency` varchar(3) NOT NULL,
	`description` varchar(1000) NOT NULL,
	`createdBy` varchar(36),
	`postedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_ledger_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `general_ledger_entries_publicId_unique` UNIQUE(`publicId`),
	CONSTRAINT `general_ledger_entries_school_number_uq` UNIQUE(`schoolId`,`entryNumber`),
	CONSTRAINT `general_ledger_entries_school_source_uq` UNIQUE(`schoolId`,`sourceType`,`sourcePublicId`)
);
--> statement-breakpoint
CREATE TABLE `general_ledger_lines` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`entryId` bigint unsigned NOT NULL,
	`lineNumber` int unsigned NOT NULL,
	`accountId` bigint unsigned NOT NULL,
	`bankAccountId` bigint unsigned,
	`debitAmount` decimal(12,2) NOT NULL DEFAULT '0',
	`creditAmount` decimal(12,2) NOT NULL DEFAULT '0',
	`description` varchar(500),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `general_ledger_lines_id` PRIMARY KEY(`id`),
	CONSTRAINT `general_ledger_lines_entry_number_uq` UNIQUE(`entryId`,`lineNumber`)
);
--> statement-breakpoint
ALTER TABLE `general_ledger_entries` ADD CONSTRAINT `general_ledger_entries_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `general_ledger_entries` ADD CONSTRAINT `general_ledger_entries_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `general_ledger_lines` ADD CONSTRAINT `general_ledger_lines_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `general_ledger_lines` ADD CONSTRAINT `general_ledger_lines_entryId_general_ledger_entries_id_fk` FOREIGN KEY (`entryId`) REFERENCES `general_ledger_entries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `general_ledger_lines` ADD CONSTRAINT `general_ledger_lines_accountId_chart_of_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `chart_of_accounts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `general_ledger_lines` ADD CONSTRAINT `general_ledger_lines_bankAccountId_school_bank_accounts_id_fk` FOREIGN KEY (`bankAccountId`) REFERENCES `school_bank_accounts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `general_ledger_entries_school_date_idx` ON `general_ledger_entries` (`schoolId`,`postingDate`,`id`);--> statement-breakpoint
CREATE INDEX `general_ledger_entries_school_reversal_idx` ON `general_ledger_entries` (`schoolId`,`reversalOfPublicId`);--> statement-breakpoint
CREATE INDEX `general_ledger_lines_school_account_entry_idx` ON `general_ledger_lines` (`schoolId`,`accountId`,`entryId`);--> statement-breakpoint
CREATE INDEX `general_ledger_lines_school_bank_entry_idx` ON `general_ledger_lines` (`schoolId`,`bankAccountId`,`entryId`);--> statement-breakpoint
INSERT INTO `chart_of_accounts` (`publicId`, `schoolId`, `code`, `name`, `accountType`, `description`)
SELECT UUID(), s.`id`, required.`code`, required.`name`, required.`accountType`, required.`description`
FROM `schools` s
CROSS JOIN (
	SELECT '1000' AS `code`, 'Cash on hand' AS `name`, 'asset' AS `accountType`, 'Cash held by the school' AS `description`
	UNION ALL SELECT '1020', 'Unallocated fee receipts', 'asset', 'Non-cash fee receipts not yet assigned to a specific bank account'
	UNION ALL SELECT '2100', 'Student fee advances', 'liability', 'Unapplied student fee credits held by the school'
	UNION ALL SELECT '3000', 'Accumulated school funds', 'equity', 'Opening and retained school funds'
	UNION ALL SELECT '4000', 'School fee income', 'income', 'Tuition and other student fee receipts'
) required
LEFT JOIN `chart_of_accounts` existing ON existing.`schoolId` = s.`id` AND existing.`code` = required.`code`
WHERE existing.`id` IS NULL;--> statement-breakpoint
INSERT INTO `general_ledger_entries`
	(`publicId`, `schoolId`, `entryNumber`, `sourceType`, `sourcePublicId`, `postingDate`, `currency`, `description`, `createdBy`, `postedAt`, `createdAt`)
SELECT UUID(), t.`schoolId`, CONCAT('GL-', REPLACE(UPPER(t.`publicId`), '-', '')), 'account_transaction', t.`publicId`,
	t.`transactionDate`, t.`currency`, t.`description`, t.`approvedBy`, COALESCE(t.`approvedAt`, t.`createdAt`), t.`createdAt`
FROM `account_transactions` t
JOIN `chart_of_accounts` category ON category.`id` = t.`categoryAccountId`
	AND category.`schoolId` = t.`schoolId` AND category.`accountType` = t.`transactionType`
LEFT JOIN `school_bank_accounts` bank ON bank.`id` = t.`bankAccountId` AND bank.`schoolId` = t.`schoolId`
LEFT JOIN `chart_of_accounts` bank_chart ON bank_chart.`id` = bank.`chartAccountId`
	AND bank_chart.`schoolId` = t.`schoolId` AND bank_chart.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` cash ON cash.`schoolId` = t.`schoolId`
	AND cash.`code` = '1000' AND cash.`accountType` = 'asset'
WHERE t.`status` = 'approved' AND t.`transactionType` IN ('income', 'expense') AND t.`amount` > 0
	AND ((t.`bankAccountId` IS NULL AND cash.`id` IS NOT NULL)
		OR (bank.`id` IS NOT NULL AND bank_chart.`id` IS NOT NULL AND bank.`currency` = t.`currency`))
	AND NOT EXISTS (
		SELECT 1 FROM `general_ledger_entries` existing
		WHERE existing.`schoolId` = t.`schoolId`
			AND existing.`sourceType` = 'account_transaction'
			AND existing.`sourcePublicId` = t.`publicId`
	);--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `bankAccountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 1,
	CASE WHEN t.`transactionType` = 'income' THEN COALESCE(bank_chart.`id`, cash.`id`) ELSE category.`id` END,
	CASE WHEN t.`bankAccountId` IS NULL THEN NULL ELSE bank.`id` END,
	CASE WHEN t.`transactionType` = 'income' THEN t.`amount` ELSE 0 END,
	CASE WHEN t.`transactionType` = 'expense' THEN t.`amount` ELSE 0 END
FROM `general_ledger_entries` e
JOIN `account_transactions` t ON t.`schoolId` = e.`schoolId` AND t.`publicId` = e.`sourcePublicId`
JOIN `chart_of_accounts` category ON category.`id` = t.`categoryAccountId`
	AND category.`schoolId` = t.`schoolId` AND category.`accountType` = t.`transactionType`
LEFT JOIN `school_bank_accounts` bank ON bank.`id` = t.`bankAccountId` AND bank.`schoolId` = t.`schoolId`
LEFT JOIN `chart_of_accounts` bank_chart ON bank_chart.`id` = bank.`chartAccountId`
	AND bank_chart.`schoolId` = t.`schoolId` AND bank_chart.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` cash ON cash.`schoolId` = t.`schoolId`
	AND cash.`code` = '1000' AND cash.`accountType` = 'asset'
WHERE e.`sourceType` = 'account_transaction' AND t.`status` = 'approved'
	AND ((t.`bankAccountId` IS NULL AND cash.`id` IS NOT NULL)
		OR (bank.`id` IS NOT NULL AND bank_chart.`id` IS NOT NULL AND bank.`currency` = t.`currency`));--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 2, category.`id`,
	CASE WHEN t.`transactionType` = 'expense' THEN t.`amount` ELSE 0 END,
	CASE WHEN t.`transactionType` = 'income' THEN t.`amount` ELSE 0 END
FROM `general_ledger_entries` e
JOIN `account_transactions` t ON t.`schoolId` = e.`schoolId` AND t.`publicId` = e.`sourcePublicId`
JOIN `chart_of_accounts` category ON category.`id` = t.`categoryAccountId`
	AND category.`schoolId` = t.`schoolId` AND category.`accountType` = t.`transactionType`
WHERE e.`sourceType` = 'account_transaction' AND t.`status` = 'approved';--> statement-breakpoint
INSERT INTO `general_ledger_entries`
	(`publicId`, `schoolId`, `entryNumber`, `sourceType`, `sourcePublicId`, `postingDate`, `currency`, `description`, `createdBy`, `postedAt`, `createdAt`)
SELECT UUID(), b.`schoolId`, CONCAT('GL-', REPLACE(UPPER(b.`publicId`), '-', '')), 'bank_account_opening_balance',
	b.`publicId`, DATE(b.`createdAt`), b.`currency`, CONCAT('Opening balance for ', b.`accountName`),
	NULL, b.`createdAt`, b.`createdAt`
FROM `school_bank_accounts` b
JOIN `chart_of_accounts` asset ON asset.`id` = b.`chartAccountId`
	AND asset.`schoolId` = b.`schoolId` AND asset.`accountType` = 'asset'
JOIN `chart_of_accounts` equity ON equity.`schoolId` = b.`schoolId`
	AND equity.`code` = '3000' AND equity.`accountType` = 'equity'
WHERE b.`openingBalance` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `bankAccountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 1, asset.`id`, b.`id`, b.`openingBalance`, 0
FROM `general_ledger_entries` e
JOIN `school_bank_accounts` b ON b.`schoolId` = e.`schoolId` AND b.`publicId` = e.`sourcePublicId`
JOIN `chart_of_accounts` asset ON asset.`id` = b.`chartAccountId`
	AND asset.`schoolId` = b.`schoolId` AND asset.`accountType` = 'asset'
WHERE e.`sourceType` = 'bank_account_opening_balance' AND b.`openingBalance` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 2, equity.`id`, 0, b.`openingBalance`
FROM `general_ledger_entries` e
JOIN `school_bank_accounts` b ON b.`schoolId` = e.`schoolId` AND b.`publicId` = e.`sourcePublicId`
JOIN `chart_of_accounts` equity ON equity.`schoolId` = b.`schoolId`
	AND equity.`code` = '3000' AND equity.`accountType` = 'equity'
WHERE e.`sourceType` = 'bank_account_opening_balance' AND b.`openingBalance` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_entries`
	(`publicId`, `schoolId`, `entryNumber`, `sourceType`, `sourcePublicId`, `postingDate`, `currency`, `description`, `createdBy`, `postedAt`, `createdAt`)
SELECT UUID(), t.`schoolId`, CONCAT('GL-', REPLACE(UPPER(t.`publicId`), '-', '')), 'fund_transfer',
	t.`publicId`, t.`transferDate`, t.`currency`,
	COALESCE(NULLIF(t.`note`, ''), CONCAT('Fund transfer', IF(t.`reference` IS NULL, '', CONCAT(' · ', t.`reference`)))),
	t.`recordedBy`, t.`createdAt`, t.`createdAt`
FROM `fund_transfers` t
JOIN `school_bank_accounts` source_bank ON source_bank.`id` = t.`sourceBankAccountId`
	AND source_bank.`schoolId` = t.`schoolId`
JOIN `school_bank_accounts` destination_bank ON destination_bank.`id` = t.`destinationBankAccountId`
	AND destination_bank.`schoolId` = t.`schoolId`
JOIN `chart_of_accounts` source_account ON source_account.`id` = source_bank.`chartAccountId`
	AND source_account.`schoolId` = t.`schoolId` AND source_account.`accountType` = 'asset'
JOIN `chart_of_accounts` destination_account ON destination_account.`id` = destination_bank.`chartAccountId`
	AND destination_account.`schoolId` = t.`schoolId` AND destination_account.`accountType` = 'asset'
WHERE t.`amount` > 0 AND source_bank.`currency` = t.`currency`
	AND destination_bank.`currency` = t.`currency`;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `bankAccountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 1, destination_account.`id`, destination_bank.`id`, t.`amount`, 0
FROM `general_ledger_entries` e
JOIN `fund_transfers` t ON t.`schoolId` = e.`schoolId` AND t.`publicId` = e.`sourcePublicId`
JOIN `school_bank_accounts` destination_bank ON destination_bank.`id` = t.`destinationBankAccountId`
	AND destination_bank.`schoolId` = t.`schoolId`
JOIN `chart_of_accounts` destination_account ON destination_account.`id` = destination_bank.`chartAccountId`
	AND destination_account.`schoolId` = t.`schoolId` AND destination_account.`accountType` = 'asset'
WHERE e.`sourceType` = 'fund_transfer' AND t.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `bankAccountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 2, source_account.`id`, source_bank.`id`, 0, t.`amount`
FROM `general_ledger_entries` e
JOIN `fund_transfers` t ON t.`schoolId` = e.`schoolId` AND t.`publicId` = e.`sourcePublicId`
JOIN `school_bank_accounts` source_bank ON source_bank.`id` = t.`sourceBankAccountId`
	AND source_bank.`schoolId` = t.`schoolId`
JOIN `chart_of_accounts` source_account ON source_account.`id` = source_bank.`chartAccountId`
	AND source_account.`schoolId` = t.`schoolId` AND source_account.`accountType` = 'asset'
WHERE e.`sourceType` = 'fund_transfer' AND t.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_entries`
	(`publicId`, `schoolId`, `entryNumber`, `sourceType`, `sourcePublicId`, `postingDate`, `currency`, `description`, `createdBy`, `postedAt`, `createdAt`)
SELECT UUID(), p.`schoolId`, CONCAT('GL-', REPLACE(UPPER(p.`publicId`), '-', '')), 'fee_payment',
	p.`publicId`, DATE(p.`paidAt`), i.`currency`, CONCAT('Fee receipt ', p.`receiptNumber`),
	p.`recordedBy`, p.`paidAt`, p.`createdAt`
FROM `fee_payments` p
JOIN `student_fee_invoices` i ON i.`id` = p.`invoiceId` AND i.`schoolId` = p.`schoolId`
JOIN `chart_of_accounts` income ON income.`schoolId` = p.`schoolId`
	AND income.`code` = '4000' AND income.`accountType` = 'income'
LEFT JOIN `chart_of_accounts` cash ON cash.`schoolId` = p.`schoolId`
	AND cash.`code` = '1000' AND cash.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` unallocated ON unallocated.`schoolId` = p.`schoolId`
	AND unallocated.`code` = '1020' AND unallocated.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` advances ON advances.`schoolId` = p.`schoolId`
	AND advances.`code` = '2100' AND advances.`accountType` = 'liability'
WHERE p.`amount` > 0
	AND ((p.`paymentMethod` = 'advance_credit' AND advances.`id` IS NOT NULL)
		OR (p.`paymentMethod` = 'cash' AND cash.`id` IS NOT NULL)
		OR (p.`paymentMethod` <> 'advance_credit' AND p.`paymentMethod` <> 'cash' AND unallocated.`id` IS NOT NULL))
	AND NOT EXISTS (
		SELECT 1 FROM `general_ledger_entries` existing
		WHERE existing.`schoolId` = p.`schoolId`
			AND existing.`sourceType` = 'fee_payment'
			AND existing.`sourcePublicId` = p.`publicId`
	);--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 1,
	CASE WHEN p.`paymentMethod` = 'advance_credit' THEN advances.`id`
		WHEN p.`paymentMethod` = 'cash' THEN cash.`id` ELSE unallocated.`id` END,
	p.`amount`, 0
FROM `general_ledger_entries` e
JOIN `fee_payments` p ON p.`schoolId` = e.`schoolId` AND p.`publicId` = e.`sourcePublicId`
LEFT JOIN `chart_of_accounts` cash ON cash.`schoolId` = p.`schoolId`
	AND cash.`code` = '1000' AND cash.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` unallocated ON unallocated.`schoolId` = p.`schoolId`
	AND unallocated.`code` = '1020' AND unallocated.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` advances ON advances.`schoolId` = p.`schoolId`
	AND advances.`code` = '2100' AND advances.`accountType` = 'liability'
WHERE e.`sourceType` = 'fee_payment' AND p.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 2, income.`id`, 0, p.`amount`
FROM `general_ledger_entries` e
JOIN `fee_payments` p ON p.`schoolId` = e.`schoolId` AND p.`publicId` = e.`sourcePublicId`
JOIN `chart_of_accounts` income ON income.`schoolId` = p.`schoolId`
	AND income.`code` = '4000' AND income.`accountType` = 'income'
WHERE e.`sourceType` = 'fee_payment' AND p.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_entries`
	(`publicId`, `schoolId`, `entryNumber`, `sourceType`, `sourcePublicId`, `postingDate`, `currency`, `description`, `createdBy`, `postedAt`, `createdAt`)
SELECT UUID(), a.`schoolId`, CONCAT('GL-', REPLACE(UPPER(a.`publicId`), '-', '')), 'fee_advance_received',
	a.`publicId`, DATE(a.`createdAt`), a.`currency`, CONCAT('Student fee advance receipt ', COALESCE(a.`receiptNumber`, a.`publicId`)),
	a.`recordedBy`, a.`createdAt`, a.`createdAt`
FROM `fee_advance_transactions` a
JOIN `chart_of_accounts` liability ON liability.`schoolId` = a.`schoolId`
	AND liability.`code` = '2100' AND liability.`accountType` = 'liability'
LEFT JOIN `chart_of_accounts` cash ON cash.`schoolId` = a.`schoolId`
	AND cash.`code` = '1000' AND cash.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` unallocated ON unallocated.`schoolId` = a.`schoolId`
	AND unallocated.`code` = '1020' AND unallocated.`accountType` = 'asset'
WHERE a.`transactionType` = 'received' AND a.`amount` > 0
	AND ((a.`paymentMethod` = 'cash' AND cash.`id` IS NOT NULL)
		OR (a.`paymentMethod` <> 'cash' AND unallocated.`id` IS NOT NULL));--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 1,
	CASE WHEN a.`paymentMethod` = 'cash' THEN cash.`id` ELSE unallocated.`id` END,
	a.`amount`, 0
FROM `general_ledger_entries` e
JOIN `fee_advance_transactions` a ON a.`schoolId` = e.`schoolId` AND a.`publicId` = e.`sourcePublicId`
LEFT JOIN `chart_of_accounts` cash ON cash.`schoolId` = a.`schoolId`
	AND cash.`code` = '1000' AND cash.`accountType` = 'asset'
LEFT JOIN `chart_of_accounts` unallocated ON unallocated.`schoolId` = a.`schoolId`
	AND unallocated.`code` = '1020' AND unallocated.`accountType` = 'asset'
WHERE e.`sourceType` = 'fee_advance_received' AND a.`transactionType` = 'received' AND a.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `debitAmount`, `creditAmount`)
SELECT e.`schoolId`, e.`id`, 2, liability.`id`, 0, a.`amount`
FROM `general_ledger_entries` e
JOIN `fee_advance_transactions` a ON a.`schoolId` = e.`schoolId` AND a.`publicId` = e.`sourcePublicId`
JOIN `chart_of_accounts` liability ON liability.`schoolId` = a.`schoolId`
	AND liability.`code` = '2100' AND liability.`accountType` = 'liability'
WHERE e.`sourceType` = 'fee_advance_received' AND a.`transactionType` = 'received' AND a.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_entries`
	(`publicId`, `schoolId`, `entryNumber`, `sourceType`, `sourcePublicId`, `reversalOfPublicId`, `postingDate`, `currency`, `description`, `createdBy`, `postedAt`, `createdAt`)
SELECT UUID(), r.`schoolId`, CONCAT('GL-', REPLACE(UPPER(r.`publicId`), '-', '')), 'fee_payment_reversal',
	r.`publicId`, p.`publicId`, DATE(r.`createdAt`), i.`currency`,
	LEFT(CONCAT('Reversal of fee receipt: ', r.`reason`), 1000), r.`recordedBy`, r.`createdAt`, r.`createdAt`
FROM `fee_payment_reversals` r
JOIN `fee_payments` p ON p.`id` = r.`paymentId` AND p.`schoolId` = r.`schoolId`
JOIN `student_fee_invoices` i ON i.`id` = p.`invoiceId` AND i.`schoolId` = p.`schoolId`
JOIN `general_ledger_entries` original ON original.`schoolId` = p.`schoolId`
	AND original.`sourceType` = 'fee_payment' AND original.`sourcePublicId` = p.`publicId`
WHERE r.`amount` > 0;--> statement-breakpoint
INSERT INTO `general_ledger_lines`
	(`schoolId`, `entryId`, `lineNumber`, `accountId`, `bankAccountId`, `debitAmount`, `creditAmount`)
SELECT reversal.`schoolId`, reversal.`id`, original_line.`lineNumber`, original_line.`accountId`,
	original_line.`bankAccountId`,
	CASE WHEN original_line.`creditAmount` > 0 THEN r.`amount` ELSE 0 END,
	CASE WHEN original_line.`debitAmount` > 0 THEN r.`amount` ELSE 0 END
FROM `general_ledger_entries` reversal
JOIN `fee_payment_reversals` r ON r.`schoolId` = reversal.`schoolId` AND r.`publicId` = reversal.`sourcePublicId`
JOIN `fee_payments` p ON p.`id` = r.`paymentId` AND p.`schoolId` = r.`schoolId`
JOIN `general_ledger_entries` original ON original.`schoolId` = p.`schoolId`
	AND original.`sourceType` = 'fee_payment' AND original.`sourcePublicId` = p.`publicId`
JOIN `general_ledger_lines` original_line ON original_line.`schoolId` = original.`schoolId`
	AND original_line.`entryId` = original.`id`
WHERE reversal.`sourceType` = 'fee_payment_reversal' AND r.`amount` > 0;--> statement-breakpoint