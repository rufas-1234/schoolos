UPDATE `subscription_plans`
SET `includedModules` = JSON_ARRAY_APPEND(`includedModules`, '$', 'communications')
WHERE JSON_CONTAINS(`includedModules`, JSON_QUOTE('communications')) = 0
  AND JSON_CONTAINS(`includedModules`, JSON_QUOTE('all')) = 0;--> statement-breakpoint
UPDATE `subscription_plans`
SET `includedModules` = JSON_ARRAY_APPEND(`includedModules`, '$', 'user-management')
WHERE JSON_CONTAINS(`includedModules`, JSON_QUOTE('user-management')) = 0
  AND JSON_CONTAINS(`includedModules`, JSON_QUOTE('all')) = 0;
