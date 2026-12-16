import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "../src/db";
import {
  account,
  chartOfAccounts,
  permissions,
  rolePermissions,
  roles,
  schoolMemberships,
  schoolBranches,
  schools,
  user,
  userRoles,
} from "../src/db/schema";
import {
  defaultChartAccounts,
  initialSchoolRoles as initialRoles,
  schoolAdminPermissionKeys,
  schoolPermissionCatalog as permissionCatalog,
} from "../src/lib/school-defaults";

async function seed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Initial administrator seeding is disabled in production.");
  }
  if (process.env.ALLOW_INITIAL_ADMIN_SEED !== "true") {
    throw new Error("Set ALLOW_INITIAL_ADMIN_SEED=true to explicitly enable this non-production seed.");
  }

  const credentials = z
    .object({
      name: z.string().trim().min(2).max(255),
      email: z.string().trim().email().max(320),
      password: z.string().min(12).max(128),
      schoolName: z.string().trim().min(2).max(255),
    })
    .safeParse({
      name: process.env.INITIAL_ADMIN_NAME,
      email: process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase(),
      password: process.env.INITIAL_ADMIN_PASSWORD,
      schoolName: process.env.INITIAL_SCHOOL_NAME,
    });
  if (!credentials.success) {
    throw new Error(
      "Provide a valid admin name/email, a 12–128 character password, and a school name using the INITIAL_ADMIN_* and INITIAL_SCHOOL_NAME settings.",
    );
  }

  const { name, email, password, schoolName } = credentials.data;

  await db.transaction(async (tx) => {
    let [admin] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    if (!admin) {
      const userId = randomUUID();
      const passwordHash = await hashPassword(password);
      await tx.insert(user).values({
        id: userId,
        name,
        email,
        emailVerified: true,
        isActive: true,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      });
      admin = { id: userId };
    }

    let [school] = await tx.select({ id: schools.id }).from(schools).where(eq(schools.name, schoolName)).limit(1);
    if (!school) {
      await tx.insert(schools).values({ publicId: randomUUID(), name: schoolName });
      [school] = await tx.select({ id: schools.id }).from(schools).where(eq(schools.name, schoolName)).limit(1);
    }
    if (!school) throw new Error("The school record could not be created.");

    for (const [code, accountName, accountType, description] of defaultChartAccounts) {
      const [existingAccount] = await tx.select({ id: chartOfAccounts.id }).from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.schoolId, school.id), eq(chartOfAccounts.code, code))).limit(1);
      if (!existingAccount) {
        await tx.insert(chartOfAccounts).values({
          publicId: randomUUID(),
          schoolId: school.id,
          code,
          name: accountName,
          accountType,
          description,
        });
      }
    }

    const [mainBranch] = await tx
      .select({ id: schoolBranches.id })
      .from(schoolBranches)
      .where(and(eq(schoolBranches.schoolId, school.id), eq(schoolBranches.code, "MAIN")))
      .limit(1);
    if (!mainBranch) {
      await tx.insert(schoolBranches).values({
        publicId: randomUUID(),
        schoolId: school.id,
        name: "Main campus",
        code: "MAIN",
      });
    }

    for (const [key, description] of permissionCatalog) {
      const [existingPermission] = await tx
        .select({ id: permissions.id })
        .from(permissions)
        .where(eq(permissions.key, key))
        .limit(1);
      if (!existingPermission) {
        await tx.insert(permissions).values({ key, description });
      }
    }

    for (const roleName of initialRoles) {
      const [existingRole] = await tx
        .select({ id: roles.id })
        .from(roles)
        .where(and(eq(roles.schoolId, school.id), eq(roles.name, roleName)))
        .limit(1);
      if (!existingRole) {
        await tx.insert(roles).values({
          schoolId: school.id,
          name: roleName,
          isSystem: true,
        });
      }
    }

    const [adminRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "School administrator")))
      .limit(1);
    if (!adminRole) throw new Error("The school administrator role could not be created.");

    const [membership] = await tx
      .select({ id: schoolMemberships.id })
      .from(schoolMemberships)
      .where(and(eq(schoolMemberships.schoolId, school.id), eq(schoolMemberships.userId, admin.id)))
      .limit(1);
    let membershipId = membership?.id;
    if (!membershipId) {
      await tx.insert(schoolMemberships).values({
        schoolId: school.id,
        userId: admin.id,
      });
      const [createdMembership] = await tx
        .select({ id: schoolMemberships.id })
        .from(schoolMemberships)
        .where(and(eq(schoolMemberships.schoolId, school.id), eq(schoolMemberships.userId, admin.id)))
        .limit(1);
      if (!createdMembership) throw new Error("The administrator membership could not be created.");
      membershipId = createdMembership.id;
    }

    const [existingUserRole] = await tx
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(and(eq(userRoles.membershipId, membershipId), eq(userRoles.roleId, adminRole.id)))
      .limit(1);
    if (!existingUserRole) {
      await tx.insert(userRoles).values({ membershipId, roleId: adminRole.id });
    }

    const adminPermissions = schoolAdminPermissionKeys;
    const rolePermissionIds = new Set(
      (
        await tx
          .select({ permissionId: rolePermissions.permissionId })
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, adminRole.id))
      ).map(({ permissionId }) => permissionId),
    );
    for (const permissionKey of adminPermissions) {
      const [permission] = await tx
        .select({ id: permissions.id })
        .from(permissions)
        .where(eq(permissions.key, permissionKey))
        .limit(1);
      if (permission && !rolePermissionIds.has(permission.id)) {
        await tx.insert(rolePermissions).values({ roleId: adminRole.id, permissionId: permission.id });
      }
    }

    const [superAdminRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "Super Admin")))
      .limit(1);
    if (superAdminRole) {
      const superAdminRolePermissionIds = new Set(
        (await tx.select({ permissionId: rolePermissions.permissionId })
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, superAdminRole.id)))
          .map(({ permissionId }) => permissionId),
      );
      for (const permissionKey of schoolAdminPermissionKeys) {
        const [permission] = await tx.select({ id: permissions.id })
          .from(permissions).where(eq(permissions.key, permissionKey)).limit(1);
        if (permission && !superAdminRolePermissionIds.has(permission.id)) {
          await tx.insert(rolePermissions).values({ roleId: superAdminRole.id, permissionId: permission.id });
        }
      }
    }

    const [hrRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "Human resources officer")))
      .limit(1);
    const [staffPermission] = await tx
      .select({ id: permissions.id })
      .from(permissions)
      .where(eq(permissions.key, "staff.manage"))
      .limit(1);
    if (!hrRole || !staffPermission) {
      throw new Error("The Human resources officer role or staff permission could not be created.");
    }
    const [hrRolePermission] = await tx
      .select({ roleId: rolePermissions.roleId })
      .from(rolePermissions)
      .where(and(
        eq(rolePermissions.roleId, hrRole.id),
        eq(rolePermissions.permissionId, staffPermission.id),
      ))
      .limit(1);
    if (!hrRolePermission) {
      await tx.insert(rolePermissions).values({
        roleId: hrRole.id,
        permissionId: staffPermission.id,
      });
    }

    const [hostelRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "Hostel administrator")))
      .limit(1);
    const [dormitoryPermission] = await tx
      .select({ id: permissions.id })
      .from(permissions)
      .where(eq(permissions.key, "dormitories.manage"))
      .limit(1);
    if (!hostelRole || !dormitoryPermission) {
      throw new Error("The Hostel administrator role or dormitory permission could not be created.");
    }
    const [hostelRolePermission] = await tx
      .select({ roleId: rolePermissions.roleId })
      .from(rolePermissions)
      .where(and(
        eq(rolePermissions.roleId, hostelRole.id),
        eq(rolePermissions.permissionId, dormitoryPermission.id),
      ))
      .limit(1);
    if (!hostelRolePermission) {
      await tx.insert(rolePermissions).values({
        roleId: hostelRole.id,
        permissionId: dormitoryPermission.id,
      });
    }

    const [librarianRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "Librarian")))
      .limit(1);
    const [libraryPermission] = await tx
      .select({ id: permissions.id })
      .from(permissions)
      .where(eq(permissions.key, "library.manage"))
      .limit(1);
    if (!librarianRole || !libraryPermission) {
      throw new Error("The Librarian role or library permission could not be created.");
    }
    const [librarianRolePermission] = await tx
      .select({ roleId: rolePermissions.roleId })
      .from(rolePermissions)
      .where(and(
        eq(rolePermissions.roleId, librarianRole.id),
        eq(rolePermissions.permissionId, libraryPermission.id),
      ))
      .limit(1);
    if (!librarianRolePermission) {
      await tx.insert(rolePermissions).values({
        roleId: librarianRole.id,
        permissionId: libraryPermission.id,
      });
    }

    const [teacherRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "Teacher")))
      .limit(1);
    if (!teacherRole) throw new Error("The Teacher role could not be created.");
    await tx.update(roles).set({
      description: "Access the teacher portal, enter marks for assigned subjects, and record attendance for appointed classes.",
    }).where(and(
      eq(roles.id, teacherRole.id),
      eq(roles.isSystem, true),
    ));
    for (const permissionKey of ["results.enter"]) {
      const [permission] = await tx
        .select({ id: permissions.id })
        .from(permissions)
        .where(eq(permissions.key, permissionKey))
        .limit(1);
      if (!permission) throw new Error(`Permission ${permissionKey} could not be created.`);
      const [rolePermission] = await tx
        .select({ roleId: rolePermissions.roleId })
        .from(rolePermissions)
        .where(and(
          eq(rolePermissions.roleId, teacherRole.id),
          eq(rolePermissions.permissionId, permission.id),
        ))
        .limit(1);
      if (!rolePermission) {
        await tx.insert(rolePermissions).values({
          roleId: teacherRole.id,
          permissionId: permission.id,
        });
      }
    }

    const [accountantRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.schoolId, school.id), eq(roles.name, "Accountant")))
      .limit(1);
    const financePermissions = await tx
      .select({ id: permissions.id })
      .from(permissions)
      .where(inArray(permissions.key, [
        "fees.manage",
        "payments.record",
        "reports.export",
        "accounts.manage",
        "inventory.manage",
        "staff.payroll.manage",
      ]));
    if (!accountantRole || financePermissions.length !== 6) {
      throw new Error("The Accountant role or finance permissions could not be created.");
    }
    const existingAccountantPermissions = new Set(
      (
        await tx
          .select({ permissionId: rolePermissions.permissionId })
          .from(rolePermissions)
          .where(eq(rolePermissions.roleId, accountantRole.id))
      ).map(({ permissionId }) => permissionId),
    );
    for (const permission of financePermissions) {
      if (!existingAccountantPermissions.has(permission.id)) {
        await tx.insert(rolePermissions).values({ roleId: accountantRole.id, permissionId: permission.id });
      }
    }
  });

  console.log(`Administrator ${email} is provisioned for ${schoolName}.`);
}

seed()
  .catch((error: unknown) => {
    console.error("Initial administrator seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
