CREATE TABLE `student_fee_invoice_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`schoolId` bigint unsigned NOT NULL,
	`invoiceId` bigint unsigned NOT NULL,
	`feeStructureId` bigint unsigned NOT NULL,
	`discountId` bigint unsigned,
	`description` varchar(255) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`discountAmount` decimal(12,2) NOT NULL DEFAULT '0',
	`fineType` varchar(20) NOT NULL DEFAULT 'none',
	`fineValue` decimal(10,2) NOT NULL DEFAULT '0',
	`dueDate` date NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `student_fee_invoice_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `student_fee_invoice_items_invoice_structure_uq` UNIQUE(`invoiceId`,`feeStructureId`)
);
--> statement-breakpoint
ALTER TABLE `student_fee_invoice_items` ADD CONSTRAINT `student_fee_invoice_items_schoolId_schools_id_fk` FOREIGN KEY (`schoolId`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `student_fee_invoice_items` ADD CONSTRAINT `student_fee_invoice_items_invoiceId_student_fee_invoices_id_fk` FOREIGN KEY (`invoiceId`) REFERENCES `student_fee_invoices`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `student_fee_invoice_items` ADD CONSTRAINT `student_fee_invoice_items_feeStructureId_fee_structures_id_fk` FOREIGN KEY (`feeStructureId`) REFERENCES `fee_structures`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `student_fee_invoice_items` ADD CONSTRAINT `student_fee_invoice_items_discountId_fee_discounts_id_fk` FOREIGN KEY (`discountId`) REFERENCES `fee_discounts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `student_fee_invoice_items_school_structure_idx` ON `student_fee_invoice_items` (`schoolId`,`feeStructureId`);--> statement-breakpoint
CREATE INDEX `student_fee_invoice_items_school_invoice_idx` ON `student_fee_invoice_items` (`schoolId`,`invoiceId`);--> statement-breakpoint
INSERT INTO `student_fee_invoice_items` (
	`schoolId`,
	`invoiceId`,
	`feeStructureId`,
	`discountId`,
	`description`,
	`amount`,
	`discountAmount`,
	`fineType`,
	`fineValue`,
	`dueDate`
)
SELECT
	`invoice`.`schoolId`,
	`invoice`.`id`,
	`invoice`.`feeStructureId`,
	`invoice`.`discountId`,
	CONCAT(`feeGroup`.`name`, ' · ', `feeType`.`name`),
	`invoice`.`amount`,
	`invoice`.`discountAmount`,
	`invoice`.`fineType`,
	`invoice`.`fineValue`,
	`invoice`.`dueDate`
FROM `student_fee_invoices` AS `invoice`
INNER JOIN `fee_structures` AS `feeStructure`
	ON `feeStructure`.`id` = `invoice`.`feeStructureId`
	AND `feeStructure`.`schoolId` = `invoice`.`schoolId`
INNER JOIN `fee_groups` AS `feeGroup`
	ON `feeGroup`.`id` = `feeStructure`.`feeGroupId`
	AND `feeGroup`.`schoolId` = `invoice`.`schoolId`
INNER JOIN `fee_types` AS `feeType`
	ON `feeType`.`id` = `feeStructure`.`feeTypeId`
	AND `feeType`.`schoolId` = `invoice`.`schoolId`;