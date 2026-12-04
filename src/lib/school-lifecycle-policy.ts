export const schoolWorkspaceStatuses = {
  pending: "pending",
  active: "active",
  rejected: "rejected",
} as const;

export type SchoolWorkspaceStatus = typeof schoolWorkspaceStatuses[keyof typeof schoolWorkspaceStatuses];

export function isSchoolAvailable(status: string, archivedAt: Date | null) {
  return status === schoolWorkspaceStatuses.active && archivedAt === null;
}

export function canApproveSchool(status: string) {
  return status === schoolWorkspaceStatuses.pending || status === schoolWorkspaceStatuses.rejected;
}

export function canRejectSchool(status: string) {
  return status === schoolWorkspaceStatuses.pending;
}

export function canReopenSchoolReview(status: string) {
  return status === schoolWorkspaceStatuses.active;
}

export function getSchoolDisplayStatus(status: string, archivedAt: Date | null, deletedAt: Date | null = null) {
  if (deletedAt) return "deleted";
  return archivedAt ? "archived" : status;
}

export function getPermanentSchoolDeletionBlockReason(isDeleted: boolean, hasPracticeChildren: boolean) {
  if (!isDeleted) return "Move this workspace to Deleted before permanently deleting it.";
  if (hasPracticeChildren) return "Permanently delete this school's linked practice workspaces first.";
  return null;
}
