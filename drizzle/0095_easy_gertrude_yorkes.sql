ALTER TABLE `fee_structures` DROP INDEX `fee_structures_school_year_class_group_type_term_uq`;--> statement-breakpoint
ALTER TABLE `fee_structures` ADD `billingCategory` varchar(20) DEFAULT 'all' NOT NULL;--> statement-breakpoint
ALTER TABLE `student_enrollments` ADD `billingCategory` varchar(20) DEFAULT 'day_scholar' NOT NULL;--> statement-breakpoint
ALTER TABLE `fee_structures` ADD CONSTRAINT `fee_structures_school_year_class_group_type_term_uq` UNIQUE(`schoolId`,`academicYearId`,`classLevelId`,`feeGroupId`,`feeTypeId`,`academicTermId`,`studentId`,`billingCategory`);