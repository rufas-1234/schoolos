INSERT IGNORE INTO `permissions` (`key`, `description`) VALUES
  ('staff.payroll.manage', 'Prepare and manage staff payroll records');
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permissions` p ON p.`key` = 'staff.payroll.manage'
WHERE r.`name` IN ('Accountant', 'Payroll officer');
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permissions` p ON p.`key` = 'results.enter'
WHERE r.`name` IN ('School administrator', 'School Admin');
