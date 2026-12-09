import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  roles,
  schoolMemberships,
  schools,
  staffMembers,
  userLoginIdentifiers,
  userRoles,
  userStudentLinks,
} from "@/db/schema";
import { schoolWorkspaceStatuses } from "@/lib/school-lifecycle-policy";
import {
  getDisabledFamilyPortal,
  getFamilyPortalTypeForLoginIdentifier,
  getFamilyPortalTypeForRoleName,
  type FamilyPortalType,
} from "@/lib/family-portal-policy";

export async function getDisabledFamilyPortalForUser(userId: string): Promise<FamilyPortalType | null> {
  const [roleRows, linkedPortalRows, identifierRows, staffRows] = await Promise.all([
    db.select({
      roleName: roles.name,
      studentPortalEnabled: schools.studentPortalEnabled,
      parentPortalEnabled: schools.parentPortalEnabled,
    })
      .from(schoolMemberships)
      .innerJoin(schools, and(
        eq(schools.id, schoolMemberships.schoolId),
        eq(schools.status, schoolWorkspaceStatuses.active),
        isNull(schools.archivedAt),
      ))
      .innerJoin(userRoles, eq(userRoles.membershipId, schoolMemberships.id))
      .innerJoin(roles, and(
        eq(roles.id, userRoles.roleId),
        eq(roles.schoolId, schools.id),
      ))
      .where(and(
        eq(schoolMemberships.userId, userId),
        eq(schoolMemberships.status, "active"),
      )),
    db.select({
      accessType: userStudentLinks.accessType,
      studentPortalEnabled: schools.studentPortalEnabled,
      parentPortalEnabled: schools.parentPortalEnabled,
    })
      .from(userStudentLinks)
      .innerJoin(schoolMemberships, and(
        eq(schoolMemberships.schoolId, userStudentLinks.schoolId),
        eq(schoolMemberships.userId, userStudentLinks.userId),
        eq(schoolMemberships.status, "active"),
      ))
      .innerJoin(schools, and(
        eq(schools.id, userStudentLinks.schoolId),
        eq(schools.status, schoolWorkspaceStatuses.active),
        isNull(schools.archivedAt),
      ))
      .where(eq(userStudentLinks.userId, userId)),
    db.select({
      kind: userLoginIdentifiers.kind,
      studentPortalEnabled: schools.studentPortalEnabled,
      parentPortalEnabled: schools.parentPortalEnabled,
    })
      .from(userLoginIdentifiers)
      .innerJoin(schoolMemberships, and(
        eq(schoolMemberships.schoolId, userLoginIdentifiers.schoolId),
        eq(schoolMemberships.userId, userLoginIdentifiers.userId),
        eq(schoolMemberships.status, "active"),
      ))
      .innerJoin(schools, and(
        eq(schools.id, userLoginIdentifiers.schoolId),
        eq(schools.status, schoolWorkspaceStatuses.active),
        isNull(schools.archivedAt),
      ))
      .where(eq(userLoginIdentifiers.userId, userId)),
    db.select({ id: staffMembers.id })
      .from(staffMembers)
      .innerJoin(schoolMemberships, and(
        eq(schoolMemberships.schoolId, staffMembers.schoolId),
        eq(schoolMemberships.userId, userId),
        eq(schoolMemberships.status, "active"),
      ))
      .innerJoin(schools, and(
        eq(schools.id, staffMembers.schoolId),
        eq(schools.status, schoolWorkspaceStatuses.active),
        isNull(schools.archivedAt),
      ))
      .where(and(
        eq(staffMembers.linkedUserId, userId),
        eq(staffMembers.status, "active"),
      )),
  ]);

  const access = [
    ...roleRows.map((row) => ({
      portalType: getFamilyPortalTypeForRoleName(row.roleName),
      enabled: row.roleName.trim().toLocaleLowerCase() === "student"
        ? row.studentPortalEnabled
        : row.parentPortalEnabled,
    })),
    ...linkedPortalRows.map((row) => ({
      portalType: row.accessType === "student" || row.accessType === "parent"
        ? row.accessType
        : null,
      enabled: row.accessType === "student"
        ? row.studentPortalEnabled
        : row.parentPortalEnabled,
    })),
    ...identifierRows.map((row) => ({
      portalType: getFamilyPortalTypeForLoginIdentifier(row.kind),
      enabled: row.kind === "student_admission"
        ? row.studentPortalEnabled
        : row.parentPortalEnabled,
    })),
  ].filter((entry): entry is { portalType: FamilyPortalType; enabled: boolean } =>
    entry.portalType !== null,
  );
  const hasOtherAccess = staffRows.length > 0 ||
    roleRows.some((row) => getFamilyPortalTypeForRoleName(row.roleName) === null);

  return getDisabledFamilyPortal(access, hasOtherAccess);
}
