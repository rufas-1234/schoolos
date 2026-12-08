"use server";

import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { account, auditLogs, schoolMemberships, schools, user, userRoles } from "@/db/schema";
import { issuePasswordSetupLink } from "@/lib/account-setup";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { sendTransactionalEmail } from "@/lib/email";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { buildSchoolAdministratorEmail } from "@/lib/school-administrator-email";
import { ensureSchoolAdministratorRole, provisionSchoolWorkspace, SchoolNameConflictError } from "@/lib/school-provisioning";
import { optionalPhoneField } from "@/lib/phone-number-policy";

export type CreateSchoolState = { error?: string; success?: string };
export type SchoolAdministratorSetupState = {
  error?: string;
  success?: string;
  warning?: string;
  setupUrl?: string;
};

const createSchoolSchema = z.object({
  schoolName: z.string().trim().min(2).max(255),
  schoolEmail: z.union([z.literal(""), z.string().trim().email().max(320)]),
  schoolPhone: optionalPhoneField,
  schoolAddress: z.string().trim().max(1000),
  adminName: z.string().trim().max(255).optional().refine((name) => !name || name.length >= 2),
  adminEmail: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
  adminPassword: z.string().max(128).optional().refine((password) => !password || password.length >= 12),
});

class ProvisioningError extends Error {}
class SchoolAdministratorError extends Error {}

const schoolAdministratorSchema = z.object({
  schoolPublicId: z.string().uuid(),
  adminName: z.string().trim().min(2).max(255),
  adminEmail: z.string().trim().email().max(320).transform((email) => email.toLowerCase()),
});

export async function provisionSchoolAdministrator(
  _previousState: SchoolAdministratorSetupState,
  formData: FormData,
): Promise<SchoolAdministratorSetupState> {
  const actor = await requirePlatformAdmin();
  const parsed = schoolAdministratorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter the administrator's name and a valid login email." };

  let provisioned: {
    schoolId: number;
    schoolName: string;
    requiresApproval: boolean;
    setupUrl: string | null;
  };
  try {
    provisioned = await db.transaction(async (tx) => {
      const [school] = await tx.select({
        id: schools.id,
        name: schools.name,
        status: schools.status,
        archivedAt: schools.archivedAt,
        deletedAt: schools.deletedAt,
        isPracticeWorkspace: schools.isPracticeWorkspace,
      }).from(schools)
        .where(eq(schools.publicId, parsed.data.schoolPublicId))
        .for("update")
        .limit(1);
      if (!school) throw new SchoolAdministratorError("That school workspace could not be found.");
      if (school.archivedAt || school.deletedAt || school.isPracticeWorkspace) {
        throw new SchoolAdministratorError("Restore the live school workspace before setting up its administrator.");
      }

      const administratorRoleId = await ensureSchoolAdministratorRole(tx, school.id);
      const [existingUser] = await tx.select({
        id: user.id,
        isActive: user.isActive,
      }).from(user)
        .where(eq(user.email, parsed.data.adminEmail))
        .for("update")
        .limit(1);
      const userId = existingUser?.id ?? randomUUID();
      const createdUser = !existingUser;
      if (createdUser) {
        await tx.insert(user).values({
          id: userId,
          name: parsed.data.adminName,
          email: parsed.data.adminEmail,
          emailVerified: false,
          isActive: false,
        });
      }

      const [existingMembership] = await tx.select({
        id: schoolMemberships.id,
        status: schoolMemberships.status,
      }).from(schoolMemberships)
        .where(and(
          eq(schoolMemberships.schoolId, school.id),
          eq(schoolMemberships.userId, userId),
        ))
        .for("update")
        .limit(1);
      let membershipId = existingMembership?.id;
      let createdMembership = false;
      const reactivatedMembership = Boolean(existingMembership && existingMembership.status !== "active");
      if (existingMembership) {
        if (reactivatedMembership) {
          await tx.update(schoolMemberships).set({ status: "active" })
            .where(eq(schoolMemberships.id, existingMembership.id));
        }
      } else {
        await tx.insert(schoolMemberships).values({
          schoolId: school.id,
          userId,
          status: "active",
        });
        const [membership] = await tx.select({ id: schoolMemberships.id })
          .from(schoolMemberships)
          .where(and(
            eq(schoolMemberships.schoolId, school.id),
            eq(schoolMemberships.userId, userId),
          ))
          .limit(1);
        if (!membership) throw new Error("The new administrator membership could not be loaded.");
        membershipId = membership.id;
        createdMembership = true;
      }
      if (membershipId === undefined) throw new Error("The administrator membership could not be established.");

      const [existingRole] = await tx.select({ membershipId: userRoles.membershipId })
        .from(userRoles)
        .where(and(
          eq(userRoles.membershipId, membershipId),
          eq(userRoles.roleId, administratorRoleId),
        ))
        .limit(1);
      if (existingUser && existingMembership?.status === "active" && existingRole && existingUser.isActive) {
        throw new SchoolAdministratorError("That account is already an active administrator for this school.");
      }
      if (!existingRole) {
        await tx.insert(userRoles).values({
          membershipId,
          roleId: administratorRoleId,
        });
      }

      const setupUrl = !existingUser || !existingUser.isActive
        ? await issuePasswordSetupLink(tx, userId)
        : null;
      await tx.insert(auditLogs).values({
        schoolId: school.id,
        actorUserId: actor.id,
        action: "school.administrator.provisioned",
        resourceType: "user",
        resourcePublicId: userId,
        changedFields: [
          ...(createdUser ? ["user"] : []),
          ...(createdMembership || reactivatedMembership ? ["schoolMembership"] : []),
          ...(!existingRole ? ["schoolAdministratorRole"] : []),
          ...(setupUrl ? ["passwordSetupLink"] : []),
        ],
      });

      return {
        schoolId: school.id,
        schoolName: school.name,
        requiresApproval: school.status !== "active",
        setupUrl,
      };
    });
  } catch (error) {
    if (error instanceof SchoolAdministratorError) return { error: error.message };
    if (isDuplicateEntryError(error)) return { error: "That email or school account conflicts with an existing record. Refresh and try again." };
    throw error;
  }

  revalidatePath("/platform/schools");
  revalidatePath("/platform/accounts");
  revalidatePath("/admin/users");
  revalidatePath("/admin/users/roles");
  revalidatePath("/select-school");

  try {
    await sendTransactionalEmail({
      to: parsed.data.adminEmail,
      ...buildSchoolAdministratorEmail({
        schoolName: provisioned.schoolName,
        setupUrl: provisioned.setupUrl,
        requiresApproval: provisioned.requiresApproval,
      }),
    });
  } catch (error) {
    console.error("School administrator notification could not be sent", {
      schoolId: provisioned.schoolId,
      error: error instanceof Error ? error.message : "Unknown email delivery error",
    });
    return {
      success: provisioned.setupUrl
        ? `Administrator account created for ${parsed.data.adminEmail}.`
        : `Administrator access granted to ${parsed.data.adminEmail}.`,
      warning: provisioned.setupUrl
        ? "The setup email could not be sent. Copy the one-time link below and share it privately with the administrator."
        : "The account was linked, but the access notification could not be sent. The administrator can use their existing password.",
      ...(provisioned.setupUrl ? { setupUrl: provisioned.setupUrl } : {}),
    };
  }

  return {
    success: provisioned.setupUrl
      ? `Administrator account created and setup email sent to ${parsed.data.adminEmail}.`
      : `Administrator access granted and notification sent to ${parsed.data.adminEmail}.`,
  };
}

export async function createSchool(
  _previousState: CreateSchoolState,
  formData: FormData,
): Promise<CreateSchoolState> {
  const actor = await requirePlatformAdmin();
  const parsed = createSchoolSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Enter a school name, a valid administrator name and email, and a password of 12–128 characters." };
  }

  const values = parsed.data;

  try {
    await db.transaction(async (tx) => {
      let [adminUser] = await tx.select({ id: user.id, isActive: user.isActive })
        .from(user).where(eq(user.email, values.adminEmail)).limit(1);
      if (adminUser && !adminUser.isActive) {
        throw new ProvisioningError("The administrator account exists but is disabled.");
      }

      if (!adminUser) {
        if (!values.adminName || !values.adminPassword) {
          throw new ProvisioningError("Enter an administrator name and a password of at least 12 characters for a new account.");
        }
        const userId = randomUUID();
        const passwordHash = await hashPassword(values.adminPassword);
        await tx.insert(user).values({
          id: userId,
          name: values.adminName,
          email: values.adminEmail,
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
        adminUser = { id: userId, isActive: true };
      }
      await provisionSchoolWorkspace(tx, {
        name: values.schoolName,
        email: values.schoolEmail || null,
        phone: values.schoolPhone || null,
        address: values.schoolAddress || null,
        administratorUserId: adminUser.id,
        actorUserId: actor.id,
      });
    });
  } catch (error) {
    if (error instanceof ProvisioningError) return { error: error.message };
    if (error instanceof SchoolNameConflictError) return { error: error.message };
    if (isDuplicateEntryError(error)) return { error: "A conflicting school or administrator record already exists." };
    throw error;
  }

  revalidatePath("/platform/schools");
  return { success: `${values.schoolName} was created. ${values.adminEmail} now has the School administrator role.` };
}
