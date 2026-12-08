import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { schoolWorkspaceStatuses, type SchoolWorkspaceStatus } from "@/lib/school-lifecycle-policy";
import {
  auditLogs,
  chartOfAccounts,
  permissions,
  rolePermissions,
  roles,
  schoolBranches,
  schoolCurrencies,
  schoolMemberships,
  schoolPlanRequests,
  schoolSubscriptions,
  schools,
  subscriptionPlans,
  userRoles,
} from "@/db/schema";
import { defaultChartAccounts, defaultRolePermissionKeys, initialSchoolRoles, schoolPermissionCatalog } from "@/lib/school-defaults";

type SchoolTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class SchoolNameConflictError extends Error {}

export async function ensureSchoolAdministratorRole(tx: SchoolTransaction, schoolId: number) {
  const roleName = "School administrator";
  const permissionKeys = [...defaultRolePermissionKeys[roleName]];
  const permissionKeySet = new Set(permissionKeys);
  const requiredPermissions = schoolPermissionCatalog.filter(([key]) => permissionKeySet.has(key));
  for (const [key, description] of requiredPermissions) {
    await tx.insert(permissions).values({ key, description })
      .onDuplicateKeyUpdate({ set: { description } });
  }

  let [administratorRole] = await tx.select({ id: roles.id }).from(roles)
    .where(and(eq(roles.schoolId, schoolId), eq(roles.name, roleName)))
    .limit(1);
  if (!administratorRole) {
    await tx.insert(roles).values({ schoolId, name: roleName, isSystem: true });
    [administratorRole] = await tx.select({ id: roles.id }).from(roles)
      .where(and(eq(roles.schoolId, schoolId), eq(roles.name, roleName)))
      .limit(1);
  }
  if (!administratorRole) throw new Error("The school administrator role could not be created.");

  const permissionRows = await tx.select({
    id: permissions.id,
    key: permissions.key,
  }).from(permissions).where(inArray(permissions.key, permissionKeys));
  const permissionIdsByKey = new Map(permissionRows.map((permission) => [permission.key, permission.id]));
  const missingPermission = permissionKeys.find((key) => !permissionIdsByKey.has(key));
  if (missingPermission) throw new Error(`The required ${missingPermission} permission is not available.`);

  const existingAssignments = await tx.select({ permissionId: rolePermissions.permissionId })
    .from(rolePermissions).where(eq(rolePermissions.roleId, administratorRole.id));
  const assignedPermissionIds = new Set(existingAssignments.map((assignment) => assignment.permissionId));
  const missingAssignments = permissionKeys.flatMap((key) => {
    const permissionId = permissionIdsByKey.get(key);
    return permissionId && !assignedPermissionIds.has(permissionId)
      ? [{ roleId: administratorRole.id, permissionId }]
      : [];
  });
  if (missingAssignments.length) await tx.insert(rolePermissions).values(missingAssignments);
  return administratorRole.id;
}

export async function createTrialSubscriptionForSchool(
  tx: SchoolTransaction,
  schoolId: number,
  actorUserId: string,
  requestedPlanId?: number,
) {
  const [existing] = await tx.select({ id: schoolSubscriptions.id }).from(schoolSubscriptions)
    .where(eq(schoolSubscriptions.schoolId, schoolId)).limit(1);
  if (existing) return;
  const [trialPlan] = await tx.select({ id: subscriptionPlans.id, trialDays: subscriptionPlans.trialDays })
    .from(subscriptionPlans).where(and(
      eq(subscriptionPlans.isTrial, true),
      eq(subscriptionPlans.isActive, true),
    )).limit(1);
  if (!trialPlan) return;
  const planId = requestedPlanId ?? trialPlan.id;
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + Math.max(trialPlan.trialDays, 1) * 86_400_000);
  await tx.insert(schoolSubscriptions).values({
    publicId: randomUUID(), schoolId, planId, status: "trialing",
    billingMode: "manual", currentPeriodStart: now, currentPeriodEnd: trialEndsAt,
    trialEndsAt, createdBy: actorUserId,
  });
}

export async function provisionSchoolWorkspace(
  tx: SchoolTransaction,
  {
    name,
    email,
    phone,
    address,
    administratorUserId,
    actorUserId,
    requestedPlanId,
    status = schoolWorkspaceStatuses.active,
    currency = "USD",
    timezone = "UTC",
    currencies,
    isPracticeWorkspace = false,
    practiceParentSchoolId = null,
  }: {
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    administratorUserId: string;
    actorUserId: string;
    requestedPlanId?: number;
    status?: SchoolWorkspaceStatus;
    currency?: string;
    timezone?: string;
    currencies?: { code: string; name: string; symbol: string; isDefault: boolean }[];
    isPracticeWorkspace?: boolean;
    practiceParentSchoolId?: number | null;
  },
) {
  const [existingSchool] = await tx.select({ id: schools.id })
    .from(schools).where(eq(schools.name, name)).limit(1);
  if (existingSchool) throw new SchoolNameConflictError("A school with this name already exists.");

  const schoolPublicId = randomUUID();
  const isApproved = status === schoolWorkspaceStatuses.active;
  await tx.insert(schools).values({
    publicId: schoolPublicId,
    name,
    email,
    phone,
    address,
    currency,
    timezone,
    status,
    approvedAt: isApproved ? new Date() : null,
    approvedBy: isApproved ? actorUserId : null,
    isPracticeWorkspace,
    practiceParentSchoolId,
  });
  const [school] = await tx.select({ id: schools.id }).from(schools)
    .where(eq(schools.publicId, schoolPublicId)).limit(1);
  if (!school) throw new Error("The new school record could not be loaded.");
  if (requestedPlanId !== undefined) {
    await tx.insert(schoolPlanRequests).values({
      schoolId: school.id,
      planId: requestedPlanId,
    });
  }
  if (isApproved && !isPracticeWorkspace) {
    await createTrialSubscriptionForSchool(tx, school.id, actorUserId, requestedPlanId);
  }
  const currencyRows = currencies?.length
    ? currencies
    : [{
        code: currency,
        name: currency === "USD" ? "US Dollar" : currency,
        symbol: currency === "USD" ? "$" : currency,
        isDefault: true,
      }];
  await tx.insert(schoolCurrencies).values(currencyRows.map((currencyRow) => ({
    publicId: randomUUID(),
    schoolId: school.id,
    ...currencyRow,
  })));

  await tx.insert(schoolBranches).values({
    publicId: randomUUID(),
    schoolId: school.id,
    name: "Main campus",
    code: "MAIN",
    email,
    contactNumber: phone,
    address,
  });

  await tx.insert(chartOfAccounts).values(defaultChartAccounts.map(([code, accountName, accountType, description]) => ({
    publicId: randomUUID(),
    schoolId: school.id,
    code,
    name: accountName,
    accountType,
    description,
  })));

  for (const [key, description] of schoolPermissionCatalog) {
    await tx.insert(permissions).values({ key, description })
      .onDuplicateKeyUpdate({ set: { description } });
  }

  await tx.insert(roles).values(initialSchoolRoles.map((roleName) => ({
    schoolId: school.id,
    name: roleName,
    isSystem: true,
  })));
  const createdRoles = await tx.select({ id: roles.id, name: roles.name })
    .from(roles).where(eq(roles.schoolId, school.id));
  const roleIdsByName = new Map(createdRoles.map((role) => [role.name, role.id]));

  const requiredPermissionKeys = [...new Set(Object.values(defaultRolePermissionKeys).flat())];
  const permissionRows = await tx.select({ id: permissions.id, key: permissions.key })
    .from(permissions).where(inArray(permissions.key, requiredPermissionKeys));
  const permissionIdsByKey = new Map(permissionRows.map((permission) => [permission.key, permission.id]));

  const rolePermissionAssignments = Object.entries(defaultRolePermissionKeys).flatMap(([roleName, permissionKeys]) => {
    const roleId = roleIdsByName.get(roleName);
    if (!roleId) throw new Error(`The default ${roleName} role was not created.`);
    return permissionKeys.map((key) => {
      const permissionId = permissionIdsByKey.get(key);
      if (!permissionId) throw new Error(`The required ${key} permission is not available.`);
      return { roleId, permissionId };
    });
  });
  await tx.insert(rolePermissions).values(rolePermissionAssignments);

  const administratorRoleId = roleIdsByName.get("School administrator");
  if (!administratorRoleId) throw new Error("The school administrator role was not created.");
  await tx.insert(schoolMemberships).values({ schoolId: school.id, userId: administratorUserId });
  const [membership] = await tx.select({ id: schoolMemberships.id })
    .from(schoolMemberships)
    .where(and(
      eq(schoolMemberships.schoolId, school.id),
      eq(schoolMemberships.userId, administratorUserId),
    ))
    .limit(1);
  if (!membership) throw new Error("The administrator membership could not be loaded.");
  await tx.insert(userRoles).values({ membershipId: membership.id, roleId: administratorRoleId });

  await tx.insert(auditLogs).values({
    schoolId: school.id,
    actorUserId,
    action: "school.provisioned",
    resourceType: "school",
    resourcePublicId: schoolPublicId,
    changedFields: [
      "name",
      "email",
      "phone",
      "address",
      "administrator",
      ...(requestedPlanId === undefined ? [] : ["requestedPlan"]),
    ],
  });

  return { schoolPublicId };
}
