ALTER TABLE `school_print_formats` ADD `showFooterLogo` boolean;--> statement-breakpoint
ALTER TABLE `school_print_settings` ADD `showFooterLogo` boolean DEFAULT false NOT NULL;