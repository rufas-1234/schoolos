-- Custom SQL migration file, put your code below! --
INSERT INTO `permissions` (`key`, `description`)
VALUES ('communications.manage', 'Create, publish, edit, and archive school letters and notices')
ON DUPLICATE KEY UPDATE `description` = VALUES(`description`);
--> statement-breakpoint
INSERT INTO `role_permissions` (`roleId`, `permissionId`)
SELECT `roles`.`id`, `permissions`.`id`
FROM `roles`
INNER JOIN `permissions` ON `permissions`.`key` = 'communications.manage'
WHERE `roles`.`isSystem` = 1
  AND `roles`.`name` IN (
    'Super Admin',
    'Super Administrator',
    'System Admin',
    'System Administrator',
    'System Super Admin',
    'System Super Administrator',
    'Platform Admin',
    'Platform Administrator',
    'School administrator'
  )
ON DUPLICATE KEY UPDATE `permissionId` = VALUES(`permissionId`);
