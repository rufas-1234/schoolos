"use server";

import { and, eq, inArray, or } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import {
  permissions,
  rolePermissions,
  roles,
  students,
  staffMembers,
  userRoles,
  userStudentLinks,
} from "@/db/schema";
import { getCurrentUserSchoolMemberships, requireSchoolMember } from "@/lib/access-control";
import { getWorkspaceHomePath } from "@/lib/workspace-home-policy";
import { activeSchoolCookieName, isMultiSchoolEnabled, resolveSchoolChoice } from "@/lib/school-context-policy";
import { isPlatformAdminEmail } from "@/lib/platform-admin-policy";

export async function getSignedInWorkspacePath(): Promise<string> {
  const { user: signedInUser, memberships } = await getCurrentUserSchoolMemberships();
  if (!memberships.length) {
    return isPlatformAdminEmail(signedInUser.email) && isMultiSchoolEnabled()
      ? "/platform/schools"
      : "/select-school?reason=no-school-access";
  }
  const selectedSchoolPublicId = (await cookies()).get(activeSchoolCookieName)?.value;
  const selectedMembership = resolveSchoolChoice(
    memberships,
    selectedSchoolPublicId,
    isMultiSchoolEnabled(),
    process.env.DEFAULT_SCHOOL_PUBLIC_ID,
  );
  if (!selectedMembership) return "/select-school";

  const context = await requireSchoolMember();
  const [granted, studentLinks] = await Promise.all([
    db.select({ key: permissions.key })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .innerJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(and(
        eq(userRoles.membershipId, context.membershipId),
        eq(roles.schoolId, context.schoolId),
      )),
    db.select({ studentId: userStudentLinks.studentId, accessType: userStudentLinks.accessType })
      .from(userStudentLinks)
      .where(and(
        eq(userStudentLinks.schoolId, context.schoolId),
        eq(userStudentLinks.userId, context.user.id),
        inArray(userStudentLinks.accessType, ["student", "parent"]),
      )),
  ]);
  const permissionKeys = [...new Set(granted.map(({ key }) => key))];
  const parentLinks = studentLinks.filter(({ accessType }) => accessType === "parent");
  const linkedStudentIds = studentLinks
    .filter(({ accessType }) => accessType === "student")
    .map(({ studentId }) => studentId);
  const linkedParentStudentIds = parentLinks.map(({ studentId }) => studentId);
  const [studentRecord, parentRecord, staffRecord] = await Promise.all([
    db.select({ id: students.id }).from(students)
      .where(and(
        eq(students.schoolId, context.schoolId),
        inArray(students.status, ["admitted", "active"]),
        linkedStudentIds.length
          ? or(
            eq(students.email, context.user.email),
            inArray(students.id, linkedStudentIds),
          )
          : eq(students.email, context.user.email),
      ))
      .limit(1),
    db.select({ id: students.id }).from(students)
      .where(and(
        eq(students.schoolId, context.schoolId),
        inArray(students.status, ["admitted", "active"]),
        linkedParentStudentIds.length
          ? or(
            eq(students.guardianEmail, context.user.email),
            inArray(students.id, linkedParentStudentIds),
          )
          : eq(students.guardianEmail, context.user.email),
      ))
      .limit(1),
    db.select({ id: staffMembers.id, personnelRole: staffMembers.personnelRole }).from(staffMembers)
      .where(and(
        eq(staffMembers.schoolId, context.schoolId),
        eq(staffMembers.linkedUserId, context.user.id),
        eq(staffMembers.status, "active"),
      )),
  ]);
  return getWorkspaceHomePath(permissionKeys, {
    student: context.studentPortalEnabled && studentRecord.length > 0,
    parent: context.parentPortalEnabled && parentRecord.length > 0,
    staff: staffRecord.length > 0,
    teacher: staffRecord.some((record) => record.personnelRole === "teacher"),
  });
}
