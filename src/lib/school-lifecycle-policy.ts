export const schoolWorkspaceStatuses = {
  pending: "pending",
  active: "active",
  rejected: "rejected",
} as const;

export type SchoolWorkspaceStatus = typeof schoolWorkspaceStatuses[keyof typeof schoolWorkspaceStatuses];

export function isSchoolSuspended(
  suspendedAt: Date | null,
  suspensionEndsOn: string | null,
  currentDate = new Date().toISOString().slice(0, 10),
) {
  return suspendedAt !== null && (suspensionEndsOn === null || suspensionEndsOn >= currentDate);
}

export function getSchoolSuspensionResumeDate(suspensionEndsOn: string | null) {
  if (!suspensionEndsOn) return null;
  const resumeDate = new Date(`${suspensionEndsOn}T00:00:00.000Z`);
  resumeDate.setUTCDate(resumeDate.getUTCDate() + 1);
  return resumeDate.toISOString().slice(0, 10);
}

export function isSchoolAvailable(
  status: string,
  archivedAt: Date | null,
  suspendedAt: Date | null = null,
  suspensionEndsOn: string | null = null,
  currentDate?: string,
) {
  return status === schoolWorkspaceStatuses.active &&
    archivedAt === null &&
    !isSchoolSuspended(suspendedAt, suspensionEndsOn, currentDate);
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

export function getSchoolDisplayStatus(
  status: string,
  archivedAt: Date | null,
  deletedAt: Date | null = null,
  suspendedAt: Date | null = null,
  suspensionEndsOn: string | null = null,
  currentDate?: string,
) {
  if (deletedAt) return "deleted";
  if (archivedAt) return "archived";
  return status === schoolWorkspaceStatuses.active &&
    isSchoolSuspended(suspendedAt, suspensionEndsOn, currentDate)
    ? "suspended"
    : status;
}

export function getPermanentSchoolDeletionBlockReason(isDeleted: boolean, hasPracticeChildren: boolean) {
  if (!isDeleted) return "Move this workspace to Deleted before permanently deleting it.";
  if (hasPracticeChildren) return "Permanently delete this school's linked practice workspaces first.";
  return null;
}
