export type FamilyPortalType = "student" | "parent";

export type FamilyPortalSettings = {
  studentPortalEnabled: boolean;
  parentPortalEnabled: boolean;
};

export function isFamilyPortalEnabled(
  portalType: FamilyPortalType,
  settings: FamilyPortalSettings,
): boolean {
  return portalType === "student"
    ? settings.studentPortalEnabled
    : settings.parentPortalEnabled;
}

export function getFamilyPortalTypeForLoginIdentifier(
  kind: string,
): FamilyPortalType | null {
  if (kind === "student_admission") return "student";
  if (kind === "parent_email" || kind === "parent_phone") return "parent";
  return null;
}

export function getFamilyPortalTypeForRoleName(roleName: string): FamilyPortalType | null {
  const normalized = roleName.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  if (normalized === "student") return "student";
  if (["parent", "parent / guardian", "parent/guardian", "parent or guardian", "guardian"].includes(normalized)) {
    return "parent";
  }
  return null;
}

export function getDisabledFamilyPortal(
  access: Array<{ portalType: FamilyPortalType; enabled: boolean }>,
  hasOtherAccess: boolean,
): FamilyPortalType | null {
  if (hasOtherAccess || access.length === 0 || access.some(({ enabled }) => enabled)) {
    return null;
  }
  return access[0].portalType;
}
