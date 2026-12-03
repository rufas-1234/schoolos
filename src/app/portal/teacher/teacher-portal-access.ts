import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { permissions, rolePermissions, roles, userRoles } from "@/db/schema";

export async function getTeacherPortalAccess(schoolId: number, membershipId: number) {
  const rows = await db.select({
    roleName: roles.name,
    permissionKey: permissions.key,
  }).from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .leftJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(and(
      eq(userRoles.membershipId, membershipId),
      eq(roles.schoolId, schoolId),
    ));

  return {
    isTeacher: rows.some((row) => row.roleName.trim().toLocaleLowerCase() === "teacher"),
    permissions: [...new Set(rows.flatMap((row) => row.permissionKey ? [row.permissionKey] : []))],
  };
}
