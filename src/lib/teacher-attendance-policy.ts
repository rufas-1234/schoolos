const allSectionAttendancePermissions = [
  "academics.manage",
  "school.settings.manage",
  "attendance.approve",
] as const;

export function canManageAllAttendanceSections(permissions: readonly string[]): boolean {
  return allSectionAttendancePermissions.some((permission) => permissions.includes(permission));
}

export function canRecordAttendanceForSection(
  permissions: readonly string[],
  assignment: { isClassTeacher: boolean; isSubjectTeacher: boolean },
): boolean {
  return canManageAllAttendanceSections(permissions) ||
    assignment.isClassTeacher ||
    assignment.isSubjectTeacher;
}
