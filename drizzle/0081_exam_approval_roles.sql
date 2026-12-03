INSERT IGNORE INTO `permissions` (`key`, `description`) VALUES
  ('results.approve', 'Approve submitted assessments across classes');
--> statement-breakpoint

UPDATE `permissions`
SET `description` = 'Approve submitted assessments across classes'
WHERE `key` = 'results.approve';
--> statement-breakpoint

UPDATE `permissions`
SET `description` = 'Enter marks for assigned assessments; appointed class teachers may approve their classes'
WHERE `key` = 'results.enter';
--> statement-breakpoint

UPDATE `permissions`
SET `description` = 'Publish approved examination results'
WHERE `key` = 'results.publish';
--> statement-breakpoint

INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
SELECT existingGrant.`roleId`, approvalPermission.`id`
FROM `role_permissions` existingGrant
JOIN `permissions` existingPermission
  ON existingPermission.`id` = existingGrant.`permissionId`
  AND existingPermission.`key` = 'results.publish'
JOIN `permissions` approvalPermission
  ON approvalPermission.`key` = 'results.approve';
--> statement-breakpoint

INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`)
SELECT r.`id`, p.`id`
FROM `roles` r
JOIN `permissions` p ON p.`key` = 'results.approve'
WHERE r.`isSystem` = true
  AND r.`name` IN (
    'Super Admin',
    'School administrator',
    'Principal',
    'Deputy principal',
    'Examinations coordinator'
  );
