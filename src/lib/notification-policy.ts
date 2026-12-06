const noticeAudiences = ["all", "staff", "students", "parents"] as const;

export type NoticeAudienceAccess = {
  isStaff: boolean;
  accessTypes: readonly string[];
  canManageCommunications: boolean;
};

export function getVisibleNoticeAudiences(access: NoticeAudienceAccess) {
  if (access.canManageCommunications) return [...noticeAudiences];

  const audiences = new Set<string>(["all"]);
  if (access.isStaff) audiences.add("staff");
  if (access.accessTypes.includes("student")) audiences.add("students");
  if (access.accessTypes.includes("parent")) audiences.add("parents");
  return [...audiences];
}
