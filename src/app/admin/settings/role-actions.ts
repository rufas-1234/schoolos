"use server";

import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  account as authAccount,
  permissions,
  rolePermissions,
  roles,
  schoolMemberships,
  schools,
  staffMembers,
  students,
  user,
  userLoginIdentifiers,
  userRoles,
  userStudentLinks,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolAccountInputSchema } from "@/lib/account-provisioning-policy";
import { issuePasswordSetupLink } from "@/lib/account-setup";
import { isDuplicateEntryError } from "@/lib/db-errors";
import {
  normalizePhoneIdentifier,
  shouldSkipConflictingLoginIdentifier,
} from "@/lib/login-identifier-policy";
import { defaultRolePermissionKeys, initialSchoolRoles, schoolPermissionCatalog } from "@/lib/school-defaults";
import {
  getFamilyPortalTypeForRoleName,
  isFamilyPortalEnabled,
} from "@/lib/family-portal-policy";

export type RoleActionState = { error?: string; success?: boolean; message?: string; setupUrl?: string; temporaryPassword?: string; temporaryUsername?: string };

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function permissionIds(formData: FormData) {
  return formData.getAll("permissionIds").filter((entry): entry is string => typeof entry === "string");
}

function roleIds(formData: FormData) {
  return formData.getAll("roleIds").filter((entry): entry is string => typeof entry === "string");
}

function generatedAccountEmail(kind: "student" | "parent", schoolId: number, recordId: number) {
  return `${kind}-${schoolId}-${recordId}@accounts.schoolos.invalid`;
}

export async function createSchoolAccount(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const parsed = schoolAccountInputSchema.safeParse({
    personType: value(formData, "personType"),
    recordId: value(formData, "recordId"),
    parentLogin: value(formData, "parentLogin"),
    password: value(formData, "password") || undefined,
    passwordConfirmation: value(formData, "passwordConfirmation") || undefined,
    roleIds: roleIds(formData),
  });
  if (!parsed.success) {
    return { error: "Choose a profile and at least one school role. Parent accounts also require a strong password." };
  }

  const selectedRoles = await db.select({ id: roles.id })
    .from(roles)
    .where(and(
      eq(roles.schoolId, context.schoolId),
      inArray(roles.id, parsed.data.roleIds),
    ));
  if (selectedRoles.length !== parsed.data.roleIds.length) {
    return { error: "One or more selected roles are unavailable for this school." };
  }

  let temporaryPassword: string | undefined;
  let temporaryUsername: string | undefined;
  let passwordHash: string | null = null;
  let setupUrl: string | undefined;
  let phoneIdentifierUnavailable = false;
  try {
    const outcome = await db.transaction(async (tx) => {
      const [portalSettings] = await tx.select({
        studentPortalEnabled: schools.studentPortalEnabled,
        parentPortalEnabled: schools.parentPortalEnabled,
      }).from(schools)
        .where(eq(schools.id, context.schoolId))
        .for("update")
        .limit(1);
      if (!portalSettings) return "school-not-found";
      if (parsed.data.personType === "student" && !portalSettings.studentPortalEnabled) {
        return "student-portal-disabled";
      }
      if (parsed.data.personType === "parent" && !portalSettings.parentPortalEnabled) {
        return "parent-portal-disabled";
      }

      let name = "";
      let email = "";
      let identifier: string | null = null;
      let identifierKind = "";
      let additionalPhoneIdentifier: string | null = null;
      let linkedStaffId: number | null = null;
      let linkedStudentIds: number[] = [];

      if (parsed.data.personType === "staff") {
        const [staff] = await tx.select({
          id: staffMembers.id,
          firstName: staffMembers.firstName,
          lastName: staffMembers.lastName,
          email: staffMembers.email,
          phone: staffMembers.phone,
          employeeCode: staffMembers.employeeCode,
          linkedUserId: staffMembers.linkedUserId,
        }).from(staffMembers)
          .where(and(
            eq(staffMembers.id, parsed.data.recordId),
            eq(staffMembers.schoolId, context.schoolId),
            eq(staffMembers.status, "active"),
          ))
          .for("update")
          .limit(1);
        if (!staff) return "profile-not-found";
        if (staff.linkedUserId) return "profile-linked";
        if (!staff.email?.trim()) return "email-required";
        if (!staff.employeeCode?.trim()) return "staff-number-required";
        name = `${staff.firstName} ${staff.lastName}`;
        email = staff.email.trim().toLowerCase();
        linkedStaffId = staff.id;
        identifier = staff.employeeCode.trim().toLocaleUpperCase();
        temporaryUsername = identifier;
        temporaryPassword = `Staff@${identifier}`;
        identifierKind = "staff_employee_code";
        if (staff.phone?.trim()) {
          additionalPhoneIdentifier = normalizePhoneIdentifier(staff.phone);
          if (!additionalPhoneIdentifier) return "invalid-phone";
        }
      } else if (parsed.data.personType === "student") {
        const [student] = await tx.select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          admissionNumber: students.admissionNumber,
        }).from(students)
          .where(and(
            eq(students.id, parsed.data.recordId),
            eq(students.schoolId, context.schoolId),
            inArray(students.status, ["admitted", "active"]),
          ))
          .for("update")
          .limit(1);
        if (!student) return "profile-not-found";
        if (!student.admissionNumber?.trim()) return "admission-required";
        name = `${student.firstName} ${student.lastName}`;
        email = generatedAccountEmail("student", context.schoolId, student.id);
        identifier = student.admissionNumber.trim().toLocaleUpperCase();
        temporaryUsername = identifier;
        temporaryPassword = `Student@${identifier}`;
        identifierKind = "student_admission";
        linkedStudentIds = [student.id];
      } else {
        const [student] = await tx.select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          guardianName: students.guardianName,
          guardianEmail: students.guardianEmail,
          guardianPhone: students.guardianPhone,
        }).from(students)
          .where(and(
            eq(students.id, parsed.data.recordId),
            eq(students.schoolId, context.schoolId),
            inArray(students.status, ["admitted", "active"]),
          ))
          .for("update")
          .limit(1);
        if (!student) return "profile-not-found";
        const loginType = parsed.data.parentLogin;
        if (loginType === "email" && student.guardianEmail?.trim()) {
          email = student.guardianEmail.trim().toLowerCase();
          identifier = email;
          identifierKind = "parent_email";
        } else if (loginType === "phone" && student.guardianPhone?.trim()) {
          identifier = normalizePhoneIdentifier(student.guardianPhone);
          if (!identifier) return "invalid-phone";
          email = generatedAccountEmail("parent", context.schoolId, student.id);
          identifierKind = "parent_phone";
        } else {
          return "parent-contact-required";
        }
        name = student.guardianName?.trim() || `Parent of ${student.firstName} ${student.lastName}`;
        const matchingStudents = await tx.select({ id: students.id })
          .from(students)
          .where(and(
            eq(students.schoolId, context.schoolId),
            inArray(students.status, ["admitted", "active"]),
            loginType === "email"
              ? eq(students.guardianEmail, student.guardianEmail!)
              : eq(students.guardianPhone, student.guardianPhone!),
          ));
        linkedStudentIds = [...new Set([student.id, ...matchingStudents.map(({ id }) => id)])];
      }

      if (identifier) {
        const [existingIdentifier] = await tx.select({
          id: userLoginIdentifiers.id,
          userId: userLoginIdentifiers.userId,
          kind: userLoginIdentifiers.kind,
        })
          .from(userLoginIdentifiers)
          .where(and(
            eq(userLoginIdentifiers.schoolId, context.schoolId),
            eq(userLoginIdentifiers.identifier, identifier),
          ))
          .limit(1);
        if (existingIdentifier) {
          if (parsed.data.personType === "student" && existingIdentifier.kind === "student_admission") {
            const [existingStudentLink] = await tx.select({ studentId: userStudentLinks.studentId })
              .from(userStudentLinks)
              .where(and(
                eq(userStudentLinks.schoolId, context.schoolId),
                eq(userStudentLinks.userId, existingIdentifier.userId),
                eq(userStudentLinks.studentId, parsed.data.recordId),
                eq(userStudentLinks.accessType, "student"),
              ))
              .limit(1);
            if (existingStudentLink) return "student-account-exists";
          }
          if (shouldSkipConflictingLoginIdentifier(parsed.data.personType, existingIdentifier.kind)) {
            identifier = null;
            phoneIdentifierUnavailable = true;
          } else {
            return "identifier-in-use";
          }
        }
      }
      const [existingEmail] = await tx.select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);
      if (existingEmail) return "email-in-use";

      if (parsed.data.personType === "parent") {
        passwordHash = await hashPassword(parsed.data.password!);
      } else if (temporaryPassword) {
        passwordHash = await hashPassword(temporaryPassword);
      }

      const userId = randomUUID();
      await tx.insert(user).values({
        id: userId,
        name,
        email,
        emailVerified: false,
        isActive: parsed.data.personType === "parent" || Boolean(temporaryPassword),
        mustChangePassword: Boolean(temporaryPassword),
      });
      if (passwordHash) {
        await tx.insert(authAccount).values({
          id: randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: passwordHash,
        });
      }
      await tx.insert(schoolMemberships).values({
        schoolId: context.schoolId,
        userId,
        status: "active",
      });
      const [membership] = await tx.select({ id: schoolMemberships.id })
        .from(schoolMemberships)
        .where(and(
          eq(schoolMemberships.schoolId, context.schoolId),
          eq(schoolMemberships.userId, userId),
        ))
        .limit(1);
      if (!membership) throw new Error("The new school account membership could not be loaded.");
      await tx.insert(userRoles).values(selectedRoles.map((role) => ({
        membershipId: membership.id,
        roleId: role.id,
      })));
      if (identifier) {
        await tx.insert(userLoginIdentifiers).values({
          schoolId: context.schoolId,
          userId,
          kind: identifierKind,
          identifier,
        });
      }
      if (additionalPhoneIdentifier) {
        const [phoneOwner] = await tx.select({ userId: userLoginIdentifiers.userId })
          .from(userLoginIdentifiers)
          .where(and(
            eq(userLoginIdentifiers.schoolId, context.schoolId),
            eq(userLoginIdentifiers.identifier, additionalPhoneIdentifier),
          ))
          .limit(1);
        if (!phoneOwner) {
          await tx.insert(userLoginIdentifiers).values({
            schoolId: context.schoolId,
            userId,
            kind: "staff_phone",
            identifier: additionalPhoneIdentifier,
          });
        } else if (phoneOwner.userId !== userId) {
          phoneIdentifierUnavailable = true;
        }
      }
      if (linkedStaffId !== null) {
        await tx.update(staffMembers)
          .set({ linkedUserId: userId })
          .where(and(
            eq(staffMembers.id, linkedStaffId),
            eq(staffMembers.schoolId, context.schoolId),
          ));
      }
      if (linkedStudentIds.length) {
        await tx.insert(userStudentLinks).values(linkedStudentIds.map((studentId) => ({
          schoolId: context.schoolId,
          userId,
          studentId,
          accessType: parsed.data.personType,
        })));
      }
      if (!passwordHash) setupUrl = await issuePasswordSetupLink(tx, userId);
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "school_account.created",
        resourceType: "user",
        resourcePublicId: userId,
        changedFields: [
          "user",
          "credential.password",
          ...(temporaryPassword ? ["user.mustChangePassword"] : []),
          "schoolMembership",
          "roles",
          ...(identifier ? ["loginIdentifier"] : []),
          ...(linkedStaffId !== null ? ["staffMember.linkedUserId"] : []),
          ...(linkedStudentIds.length ? ["studentLinks"] : []),
        ],
      });
      return "created";
    });

    if (outcome === "school-not-found") return { error: "The school could not be found. Refresh and try again." };
    if (outcome === "student-portal-disabled") return { error: "Student portal access and account creation are disabled. Enable the student portal in School settings first." };
    if (outcome === "parent-portal-disabled") return { error: "Parent portal access and account creation are disabled. Enable the parent portal in School settings first." };
    if (outcome === "profile-not-found") return { error: "That active profile was not found in this school." };
    if (outcome === "profile-linked") return { error: "That staff profile is already linked to a login account." };
    if (outcome === "email-required") return { error: "Add an email address to the staff profile before creating its login." };
    if (outcome === "admission-required") return { error: "Add an admission number to the student profile before creating its login." };
    if (outcome === "staff-number-required") return { error: "Add a staff number to this profile before creating its login." };
    if (outcome === "parent-contact-required") return { error: "The selected parent login method is not available on this student profile." };
    if (outcome === "invalid-phone") return { error: "The profile phone number must include 7–15 digits to be used for login." };
    if (outcome === "student-account-exists") {
      revalidatePath("/admin/users");
      revalidatePath("/admin/users/roles");
      return {
        success: true,
        message: "This student already has a login account linked. No duplicate account was created.",
      };
    }
    if (outcome === "identifier-in-use") {
      return parsed.data.personType === "student"
        ? { error: "That admission number is already used by another login in this school. Check the existing account or correct the student record." }
        : { error: "That login identifier is already assigned to an account in this school." };
    }
    if (outcome === "email-in-use") return { error: "An account already uses this email. Assign roles from the existing account instead." };
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "An account or login identifier already exists for that profile. Refresh the page and check the account directory." };
    }
    throw error;
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  revalidatePath("/admin/staff");
  revalidatePath("/portal/student");
  revalidatePath("/portal/parent");
  return {
    success: true,
    ...(temporaryPassword
      ? { message: `Account created. Share this temporary password privately; the ${parsed.data.personType} must change it at first sign-in.` }
      : {}),
    ...(setupUrl ? { setupUrl } : {}),
    ...(temporaryPassword ? { temporaryPassword } : {}),
    ...(temporaryPassword
      ? { temporaryUsername }
      : {}),
    ...(phoneIdentifierUnavailable
      ? {
        message: "Account created and linked. The phone number is already used by another login, so this staff member should sign in with their staff number or email.",
      }
      : {}),
  };
}

export async function quickAddSchoolUser(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const parsed = z.object({
    name: z.string().trim().min(2).max(255),
    email: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
    roleId: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe()),
  }).safeParse({
    name: value(formData, "name"),
    email: value(formData, "email"),
    roleId: value(formData, "roleId"),
  });
  if (!parsed.success) return { error: "Enter a name, a valid email address, and a school role." };

  const [selectedRole] = await db.select({ id: roles.id, name: roles.name })
    .from(roles)
    .where(and(eq(roles.schoolId, context.schoolId), eq(roles.id, parsed.data.roleId)))
    .limit(1);
  if (!selectedRole) return { error: "That role is not available for this school." };

  const [existingUser] = await db.select({ id: user.id })
    .from(user)
    .where(eq(user.email, parsed.data.email))
    .limit(1);
  if (existingUser) return { error: "An account already uses this email. Manage its school access from User roles." };

  const userId = randomUUID();
  let setupUrl: string;
  try {
    const outcome = await db.transaction(async (tx) => {
      const [portalSettings] = await tx.select({
        studentPortalEnabled: schools.studentPortalEnabled,
        parentPortalEnabled: schools.parentPortalEnabled,
      }).from(schools)
        .where(eq(schools.id, context.schoolId))
        .for("update")
        .limit(1);
      if (!portalSettings) return { kind: "school-not-found" } as const;

      const [role] = await tx.select({ id: roles.id, name: roles.name })
        .from(roles)
        .where(and(
          eq(roles.id, selectedRole.id),
          eq(roles.schoolId, context.schoolId),
        ))
        .for("update")
        .limit(1);
      if (!role) return { kind: "role-unavailable" } as const;
      const portalType = getFamilyPortalTypeForRoleName(role.name);
      if (portalType && !isFamilyPortalEnabled(portalType, portalSettings)) {
        return { kind: "portal-disabled", portalType } as const;
      }

      await tx.insert(user).values({
        id: userId,
        name: parsed.data.name,
        email: parsed.data.email,
        emailVerified: false,
        isActive: false,
        mustChangePassword: false,
      });
      await tx.insert(schoolMemberships).values({ schoolId: context.schoolId, userId, status: "active" });
      const [membership] = await tx.select({ id: schoolMemberships.id })
        .from(schoolMemberships)
        .where(and(eq(schoolMemberships.schoolId, context.schoolId), eq(schoolMemberships.userId, userId)))
        .limit(1);
      if (!membership) throw new Error("The new school account membership could not be loaded.");
      await tx.insert(userRoles).values({ membershipId: membership.id, roleId: role.id });
      const link = await issuePasswordSetupLink(tx, userId);
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "school_account.quick_added",
        resourceType: "user",
        resourcePublicId: userId,
        changedFields: ["user", "schoolMembership", "role", "passwordSetupLink"],
      });
      return { kind: "created", setupUrl: link } as const;
    });
    if (outcome.kind === "school-not-found") return { error: "The school could not be found. Refresh and try again." };
    if (outcome.kind === "role-unavailable") return { error: "That role is no longer available for this school. Refresh and try again." };
    if (outcome.kind === "portal-disabled") {
      return { error: `The ${outcome.portalType} portal is disabled. Enable it in School settings before adding an account with this role.` };
    }
    setupUrl = outcome.setupUrl;
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "An account already uses this email. Refresh the page and check the user directory." };
    throw error;
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/users/overview");
  revalidatePath("/admin/users/roles");
  return {
    success: true,
    message: `User added with ${parsed.data.email} as the sign-in email. Share the one-time setup link privately. This account is not an HR staff record.`,
    setupUrl,
  };
}

export async function createSchoolRole(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const parsed = z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(255),
    permissionIds: z.array(z.string().regex(/^\d+$/).transform(Number))
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length),
  }).safeParse({
    name: value(formData, "name"),
    description: value(formData, "description"),
    permissionIds: permissionIds(formData),
  });
  if (!parsed.success) {
    return { error: "Enter a role name and select at least one unique permission." };
  }
  const selectedPermissions = await db.select({ id: permissions.id })
    .from(permissions)
    .where(inArray(permissions.id, parsed.data.permissionIds));
  if (selectedPermissions.length !== parsed.data.permissionIds.length) {
    return { error: "One or more selected permissions are unavailable." };
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(roles).values({
        schoolId: context.schoolId,
        name: parsed.data.name,
        description: parsed.data.description || null,
        isSystem: false,
      });
      const [createdRole] = await tx.select({ id: roles.id })
        .from(roles)
        .where(and(eq(roles.schoolId, context.schoolId), eq(roles.name, parsed.data.name)))
        .limit(1);
      if (!createdRole) throw new Error("The new role could not be loaded.");
      await tx.insert(rolePermissions).values(
        selectedPermissions.map((permission) => ({
          roleId: createdRole.id,
          permissionId: permission.id,
        })),
      );
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "roles.created",
        resourceType: "role",
        resourcePublicId: String(createdRole.id),
        changedFields: ["name", "description", "permissions"],
      });
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "A role with that name already exists." };
    throw error;
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  return { success: true };
}

export async function updateSystemRoleTemplates(
  _previousState: RoleActionState,
  _formData: FormData,
): Promise<RoleActionState> {
  void _previousState;
  void _formData;
  const context = await requireSchoolPermission("roles.manage");
  const result = await db.transaction(async (tx) => {
    for (const [key, description] of schoolPermissionCatalog) {
      await tx.insert(permissions).values({ key, description })
        .onDuplicateKeyUpdate({ set: { description } });
    }
    const permissionKeys = [...new Set(Object.values(defaultRolePermissionKeys).flat())];
    const permissionRows = await tx.select({ id: permissions.id, key: permissions.key })
      .from(permissions).where(inArray(permissions.key, permissionKeys));
    const permissionIdsByKey = new Map(permissionRows.map((permission) => [permission.key, permission.id]));
    const created: string[] = [];
    let addedGrants = 0;
    let skippedNameConflicts = 0;

    for (const name of initialSchoolRoles) {
      let [role] = await tx.select({ id: roles.id, isSystem: roles.isSystem })
        .from(roles).where(and(eq(roles.schoolId, context.schoolId), eq(roles.name, name)))
        .limit(1);
      if (!role) {
        await tx.insert(roles).values({ schoolId: context.schoolId, name, isSystem: true });
        [role] = await tx.select({ id: roles.id, isSystem: roles.isSystem })
          .from(roles).where(and(eq(roles.schoolId, context.schoolId), eq(roles.name, name)))
          .limit(1);
        if (!role) throw new Error(`Could not create the ${name} system role.`);
        created.push(name);
      } else if (!role.isSystem) {
        skippedNameConflicts += 1;
        continue;
      }

      const desiredIds = (defaultRolePermissionKeys[name] ?? [])
        .map((key) => permissionIdsByKey.get(key))
        .filter((id): id is number => id !== undefined);
      const existing = await tx.select({ permissionId: rolePermissions.permissionId })
        .from(rolePermissions).where(eq(rolePermissions.roleId, role.id));
      const existingIds = new Set(existing.map((grant) => grant.permissionId));
      const missing = desiredIds.filter((id) => !existingIds.has(id));
      if (missing.length) {
        await tx.insert(rolePermissions).values(missing.map((permissionId) => ({
          roleId: role.id,
          permissionId,
        })));
        addedGrants += missing.length;
      }
    }

    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "roles.system_templates.updated",
      resourceType: "school",
      resourcePublicId: String(context.schoolId),
      changedFields: ["systemRoles", "systemRolePermissions"],
    });
    return { created, addedGrants, skippedNameConflicts };
  });

  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  return {
    success: true,
    message: `Updated system roles: ${result.created.length} role${result.created.length === 1 ? "" : "s"} created, ${result.addedGrants} permission grant${result.addedGrants === 1 ? "" : "s"} added${result.skippedNameConflicts ? `, ${result.skippedNameConflicts} custom role name conflict${result.skippedNameConflicts === 1 ? "" : "s"} skipped` : ""}. Existing role permissions and custom roles were preserved.`,
  };
}

export async function createCaretakerRoles(
  _previousState: RoleActionState,
  _formData: FormData,
): Promise<RoleActionState> {
  void _previousState;
  void _formData;
  const context = await requireSchoolPermission("roles.manage");
  const templates = [
    {
      name: "Dormitory Caretaker",
      description: "Manage dormitories, rooms, and student room assignments.",
      permissionKey: "dormitories.manage",
    },
    {
      name: "Library Caretaker",
      description: "Manage library books, memberships, and book lending.",
      permissionKey: "library.manage",
    },
    {
      name: "Club Coordinator",
      description: "Manage school clubs, student memberships, advisors, and leadership.",
      permissionKey: "clubs.manage",
    },
  ] as const;
  const created: string[] = [];
  const updated: string[] = [];
  const alreadyPresent: string[] = [];

  try {
    await db.transaction(async (tx) => {
      for (const template of templates) {
        const [permission] = await tx.select({ id: permissions.id }).from(permissions)
          .where(eq(permissions.key, template.permissionKey)).limit(1);
        if (!permission) {
          throw new Error(`The required permission ${template.permissionKey} is not available.`);
        }
        const [existingRole] = await tx.select({ id: roles.id }).from(roles).where(and(
          eq(roles.schoolId, context.schoolId),
          eq(roles.name, template.name),
        )).limit(1);
        if (existingRole) {
          const [existingPermission] = await tx.select({ roleId: rolePermissions.roleId })
            .from(rolePermissions).where(and(
              eq(rolePermissions.roleId, existingRole.id),
              eq(rolePermissions.permissionId, permission.id),
            )).limit(1);
          if (existingPermission) {
            alreadyPresent.push(template.name);
            continue;
          }
          await tx.insert(rolePermissions).values({
            roleId: existingRole.id,
            permissionId: permission.id,
          });
          await tx.insert(auditLogs).values({
            schoolId: context.schoolId,
            actorUserId: context.user.id,
            action: "roles.updated",
            resourceType: "role",
            resourcePublicId: String(existingRole.id),
            changedFields: ["permissions"],
          });
          updated.push(template.name);
          continue;
        }
        await tx.insert(roles).values({
          schoolId: context.schoolId,
          name: template.name,
          description: template.description,
          isSystem: false,
        });
        const [role] = await tx.select({ id: roles.id }).from(roles).where(and(
          eq(roles.schoolId, context.schoolId),
          eq(roles.name, template.name),
        )).limit(1);
        if (!role) throw new Error(`The ${template.name} role could not be loaded.`);
        await tx.insert(rolePermissions).values({ roleId: role.id, permissionId: permission.id });
        await tx.insert(auditLogs).values({
          schoolId: context.schoolId,
          actorUserId: context.user.id,
          action: "roles.created",
          resourceType: "role",
          resourcePublicId: String(role.id),
          changedFields: ["name", "description", "permissions"],
        });
        created.push(template.name);
      }
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "A caretaker role was created at the same time. Refresh the page and check the role list." };
    }
    throw error;
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  const changes = [
    created.length ? `Created: ${created.join(", ")}.` : "",
    updated.length ? `Added the required module access to: ${updated.join(", ")}.` : "",
    alreadyPresent.length ? `Already configured: ${alreadyPresent.join(", ")}.` : "",
  ].filter(Boolean);
  const message = changes.join(" ") || "Caretaker roles are ready.";
  return { success: true, message };
}

export async function updateSchoolRole(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const parsed = z.object({
    id: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe()),
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(255),
    permissionIds: z.array(z.string().regex(/^\d+$/).transform(Number))
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length),
  }).safeParse({
    id: value(formData, "id"),
    name: value(formData, "name"),
    description: value(formData, "description"),
    permissionIds: permissionIds(formData),
  });
  if (!parsed.success) {
    return { error: "Enter a role name and select at least one unique permission." };
  }
  const selectedPermissions = await db.select({ id: permissions.id, key: permissions.key })
    .from(permissions)
    .where(inArray(permissions.id, parsed.data.permissionIds));
  if (selectedPermissions.length !== parsed.data.permissionIds.length) {
    return { error: "One or more selected permissions are unavailable." };
  }

  try {
    const outcome = await db.transaction(async (tx) => {
      const [existing] = await tx.select({
        id: roles.id,
      }).from(roles).where(and(
        eq(roles.id, parsed.data.id),
        eq(roles.schoolId, context.schoolId),
      )).for("update").limit(1);
      if (!existing) return "not-found";

      const assignedToCurrentUser = await tx.select({ roleId: userRoles.roleId })
        .from(userRoles)
        .where(and(
          eq(userRoles.membershipId, context.membershipId),
          eq(userRoles.roleId, existing.id),
        ))
        .limit(1);
      const retainsRoleManagement = selectedPermissions.some(
        (permission) => permission.key === "roles.manage",
      );
      if (assignedToCurrentUser.length && !retainsRoleManagement) {
        const [otherManagementRole] = await tx.select({ id: roles.id })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .innerJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
          .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
          .where(and(
            eq(userRoles.membershipId, context.membershipId),
            ne(userRoles.roleId, existing.id),
            eq(roles.schoolId, context.schoolId),
            eq(permissions.key, "roles.manage"),
          ))
          .limit(1);
        if (!otherManagementRole) return "cannot-remove-own-access";
      }

      await tx.update(roles).set({
        name: parsed.data.name,
        description: parsed.data.description || null,
      }).where(eq(roles.id, existing.id));
      await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, existing.id));
      await tx.insert(rolePermissions).values(
        selectedPermissions.map((permission) => ({
          roleId: existing.id,
          permissionId: permission.id,
        })),
      );
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "roles.updated",
        resourceType: "role",
        resourcePublicId: String(existing.id),
        changedFields: ["name", "description", "permissions"],
      });
      return "updated";
    });
    if (outcome === "not-found") return { error: "That role was not found in this school." };
    if (outcome === "cannot-remove-own-access") {
      return { error: "Keep the role-management permission on this role or another role assigned to you." };
    }
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "A role with that name already exists." };
    throw error;
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  revalidatePath("/admin");
  return { success: true };
}

export async function deleteSchoolRole(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const id = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe())
    .safeParse(value(formData, "id"));
  if (!id.success) return { error: "Choose a valid role." };

  const outcome = await db.transaction(async (tx) => {
    const [existing] = await tx.select({
      id: roles.id,
      isSystem: roles.isSystem,
    }).from(roles).where(and(
      eq(roles.id, id.data),
      eq(roles.schoolId, context.schoolId),
    )).for("update").limit(1);
    if (!existing) return "not-found";
    if (existing.isSystem) return "system-role";

    const [assignment] = await tx.select({ membershipId: userRoles.membershipId })
      .from(userRoles)
      .where(eq(userRoles.roleId, existing.id))
      .limit(1);
    if (assignment) return "in-use";

    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, existing.id));
    await tx.delete(roles).where(and(
      eq(roles.id, existing.id),
      eq(roles.schoolId, context.schoolId),
    ));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "roles.deleted",
      resourceType: "role",
      resourcePublicId: String(existing.id),
      changedFields: ["name", "description", "permissions"],
    });
    return "deleted";
  });

  if (outcome === "not-found") return { error: "That role was not found in this school." };
  if (outcome === "system-role") return { error: "System roles cannot be deleted." };
  if (outcome === "in-use") return { error: "Unassign this role from all accounts before deleting it." };
  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  revalidatePath("/admin");
  return { success: true };
}

export async function assignSchoolRoles(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const parsed = z.object({
    userId: z.string().uuid(),
    roleIds: z.array(z.string().regex(/^\d+$/).transform(Number))
      .refine((ids) => new Set(ids).size === ids.length),
  }).safeParse({
    userId: value(formData, "userId"),
    roleIds: roleIds(formData),
  });
  if (!parsed.success) return { error: "Choose an active school account and valid roles." };

  const outcome = await db.transaction(async (tx) => {
    const [membership] = await tx.select({
      id: schoolMemberships.id,
      userName: user.name,
    }).from(schoolMemberships)
      .innerJoin(user, eq(schoolMemberships.userId, user.id))
      .where(and(
        eq(schoolMemberships.schoolId, context.schoolId),
        eq(schoolMemberships.userId, parsed.data.userId),
        eq(schoolMemberships.status, "active"),
        eq(user.isActive, true),
      )).for("update")
      .limit(1);
    if (!membership) return "account-not-found";

    const selectedRoles = parsed.data.roleIds.length
      ? await tx.select({ id: roles.id }).from(roles).where(and(
        eq(roles.schoolId, context.schoolId),
        inArray(roles.id, parsed.data.roleIds),
      ))
      : [];
    if (selectedRoles.length !== parsed.data.roleIds.length) return "invalid-role";

    if (parsed.data.userId === context.user.id) {
      const [adminRole] = selectedRoles.length
        ? await tx.select({ id: roles.id })
          .from(roles)
          .innerJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
          .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
          .where(and(
            eq(roles.schoolId, context.schoolId),
            inArray(roles.id, selectedRoles.map((role) => role.id)),
            eq(permissions.key, "roles.manage"),
          ))
          .limit(1)
        : [];
      if (!adminRole) return "cannot-remove-own-access";
    }

    await tx.delete(userRoles).where(eq(userRoles.membershipId, membership.id));
    if (selectedRoles.length) {
      await tx.insert(userRoles).values(
        selectedRoles.map((role) => ({ membershipId: membership.id, roleId: role.id })),
      );
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "roles.assigned",
      resourceType: "school_membership",
      resourcePublicId: String(membership.id),
      changedFields: ["roles"],
    });
    return "saved";
  });

  if (outcome === "account-not-found") return { error: "The active account was not found in this school." };
  if (outcome === "invalid-role") return { error: "Select roles that belong to this school." };
  if (outcome === "cannot-remove-own-access") {
    return { error: "Keep at least one role that grants you permission to manage roles." };
  }
  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  revalidatePath("/admin");
  return { success: true };
}

export async function setSchoolAccountAccess(
  _previousState: RoleActionState,
  formData: FormData,
): Promise<RoleActionState> {
  const context = await requireSchoolPermission("roles.manage");
  const parsed = z.object({
    membershipId: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe()),
    status: z.enum(["active", "inactive"]),
  }).safeParse({
    membershipId: value(formData, "membershipId"),
    status: value(formData, "status"),
  });
  if (!parsed.success) return { error: "Choose a valid school account access status." };

  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx.select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return "not-found";
    const [membership] = await tx.select({
      id: schoolMemberships.id,
      userId: schoolMemberships.userId,
      status: schoolMemberships.status,
    }).from(schoolMemberships)
      .innerJoin(user, eq(schoolMemberships.userId, user.id))
      .where(and(
        eq(schoolMemberships.id, parsed.data.membershipId),
        eq(schoolMemberships.schoolId, context.schoolId),
        eq(user.isActive, true),
      ))
      .for("update")
      .limit(1);
    if (!membership) return "not-found";
    if (membership.userId === context.user.id && parsed.data.status === "inactive") {
      return "cannot-disable-self";
    }
    if (membership.status === "active" && parsed.data.status === "inactive") {
      const [anotherRoleManager] = await tx.select({ membershipId: schoolMemberships.id })
        .from(schoolMemberships)
        .innerJoin(user, eq(schoolMemberships.userId, user.id))
        .innerJoin(userRoles, eq(userRoles.membershipId, schoolMemberships.id))
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
        .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
        .where(and(
          eq(schoolMemberships.schoolId, context.schoolId),
          eq(schoolMemberships.status, "active"),
          eq(user.isActive, true),
          ne(schoolMemberships.id, membership.id),
          eq(roles.schoolId, context.schoolId),
          eq(permissions.key, "roles.manage"),
        ))
        .limit(1);
      if (!anotherRoleManager) return "last-role-manager";
    }

    await tx.update(schoolMemberships)
      .set({ status: parsed.data.status })
      .where(and(
        eq(schoolMemberships.id, membership.id),
        eq(schoolMemberships.schoolId, context.schoolId),
      ));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "roles.login_access.updated",
      resourceType: "school_membership",
      resourcePublicId: String(membership.id),
      changedFields: ["status"],
    });
    return "updated";
  });

  if (outcome === "not-found") return { error: "The active account was not found in this school." };
  if (outcome === "cannot-disable-self") {
    return { error: "You cannot disable your own access to this school." };
  }
  if (outcome === "last-role-manager") {
    return { error: "Keep at least one other active account with role-management permission." };
  }
  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  revalidatePath("/admin");
  return { success: true };
}
