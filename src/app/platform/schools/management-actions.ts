"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  account,
  auditLogs,
  platformSchoolDeletionAudits,
  roles,
  schoolMemberships,
  schoolPlanRequests,
  schools,
  uploadedFiles,
  user,
  userRoles,
} from "@/db/schema";
import { isDuplicateEntryError } from "@/lib/db-errors";
import {
  confirmSupabaseAdministratorEmail,
  SupabaseAdministratorEmailError,
} from "@/lib/supabase/administrator-email-confirmation";
import { selectSchoolApprovalAdministrator } from "@/lib/school-approval-policy";
import {
  canApproveSchool,
  canRejectSchool,
  canReopenSchoolReview,
  getPermanentSchoolDeletionBlockReason,
  isSchoolSuspended,
  schoolWorkspaceStatuses,
} from "@/lib/school-lifecycle-policy";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { createTrialSubscriptionForSchool } from "@/lib/school-provisioning";
import { deleteSchoolWorkspaceRows } from "@/lib/school-workspace-deletion";
import { sendTransactionalEmail } from "@/lib/email";
import { buildSchoolApprovalEmail } from "@/lib/school-approval-email";
import { resolveSchoolEmailRecipient } from "@/lib/school-email";
import { getObjectStorage, isObjectStorageConfigured } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { optionalPhoneField } from "@/lib/phone-number-policy";

export type SchoolManagementState = { error?: string; success?: string; warning?: string };

type SchoolTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

class SchoolManagementError extends Error {}

type SchoolApprovalEmailDetails = {
  schoolName: string;
  schoolEmail: string | null;
  administratorEmail: string | null;
};

const reviewSchema = z.object({
  schoolPublicId: z.string().uuid(),
  decision: z.enum(["approve", "reject", "pending"]),
});

const updateSchema = z.object({
  schoolPublicId: z.string().uuid(),
  schoolName: z.string().trim().min(2).max(255),
  schoolEmail: z.union([z.literal(""), z.string().trim().email().max(320)]),
  schoolPhone: optionalPhoneField,
  schoolAddress: z.string().trim().max(1000),
});

const archiveSchema = z.object({
  schoolPublicId: z.string().uuid(),
  decision: z.enum(["archive", "delete", "restore"]),
});

const permanentDeleteSchema = z.object({
  schoolPublicId: z.string().uuid(),
  confirmation: z.string().min(1).max(255),
});
const suspensionSchema = z.object({
  schoolPublicId: z.string().uuid(),
  reason: z.string().trim().min(10).max(1000),
  suspensionEndsOn: z.union([z.literal(""), z.iso.date()]),
});
const reinstateSchema = z.object({
  schoolPublicId: z.string().uuid(),
});

async function writeSchoolAudit(
  tx: SchoolTransaction,
  actorUserId: string,
  schoolId: number,
  schoolPublicId: string,
  action: string,
  changedFields: string[],
  metadata?: Record<string, string | null>,
) {
  await tx.insert(auditLogs).values({
    schoolId,
    actorUserId,
    action,
    resourceType: "school",
    resourcePublicId: schoolPublicId,
    changedFields,
    ...(metadata ? { metadata } : {}),
  });
}

export async function reviewSchool(
  _previousState: SchoolManagementState,
  formData: FormData,
): Promise<SchoolManagementState> {
  const actor = await requirePlatformAdmin();
  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Select a valid school and review decision." };
  const { schoolPublicId, decision } = parsed.data;
  let manuallyConfirmedAdministratorId: string | null = null;
  let supabaseEmailConfirmation: "confirmed" | "already-confirmed" | "missing" | null = null;
  let approvalEmailWarning: string | undefined;

  try {
    if (decision === "approve") {
      const [preflightSchool] = await db.select({
        id: schools.id,
        status: schools.status,
        archivedAt: schools.archivedAt,
        deletedAt: schools.deletedAt,
      }).from(schools).where(eq(schools.publicId, schoolPublicId)).limit(1);
      if (!preflightSchool) throw new SchoolManagementError("That school workspace no longer exists.");
      if (preflightSchool.archivedAt || preflightSchool.deletedAt) {
        throw new SchoolManagementError("Restore the archived or deleted school before reviewing it.");
      }
      if (!canApproveSchool(preflightSchool.status)) {
        throw new SchoolManagementError("Only pending or rejected school applications can be approved.");
      }

      const administrators = await db.select({
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
      }).from(schoolMemberships)
        .innerJoin(user, eq(user.id, schoolMemberships.userId))
        .innerJoin(userRoles, eq(userRoles.membershipId, schoolMemberships.id))
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(and(
          eq(schoolMemberships.schoolId, preflightSchool.id),
          eq(schoolMemberships.status, "active"),
          eq(roles.name, "School administrator"),
        ));
      const administrator = selectSchoolApprovalAdministrator(administrators);
      if (!administrator) {
        throw new SchoolManagementError("An active school administrator is required before approving this workspace.");
      }
      if (!administrator.emailVerified) {
        try {
          supabaseEmailConfirmation = await confirmSupabaseAdministratorEmail(
            administrator.id,
            administrator.email,
            createSupabaseAdminClient,
          );
        } catch (error) {
          if (error instanceof SupabaseAdministratorEmailError) {
            throw new SchoolManagementError(error.message);
          }
          throw error;
        }
        manuallyConfirmedAdministratorId = administrator.id;
        if (supabaseEmailConfirmation === "missing") {
          const [credential] = await db.select({ password: account.password })
            .from(account)
            .where(and(
              eq(account.userId, administrator.id),
              eq(account.providerId, "credential"),
            ))
            .limit(1);
          if (!credential?.password) {
            throw new SchoolManagementError(
              "No Supabase sign-in or saved password was found for this administrator. Restore the sign-in identity before approving the school.",
            );
          }
        }
      }
    }

    const approvalEmailDetails = await db.transaction(async (tx) => {
      let emailDetails: SchoolApprovalEmailDetails | null = null;
      const [school] = await tx.select({
        id: schools.id,
        publicId: schools.publicId,
        name: schools.name,
        email: schools.email,
        status: schools.status,
        archivedAt: schools.archivedAt,
        deletedAt: schools.deletedAt,
      }).from(schools).where(eq(schools.publicId, schoolPublicId)).for("update").limit(1);
      if (!school) throw new SchoolManagementError("That school workspace no longer exists.");
      if (school.archivedAt || school.deletedAt) throw new SchoolManagementError("Restore the archived or deleted school before reviewing it.");

      if (decision === "approve") {
        if (!canApproveSchool(school.status)) {
          throw new SchoolManagementError("Only pending or rejected school applications can be approved.");
        }
        const administrators = await tx.select({
          id: user.id,
          email: user.email,
          emailVerified: user.emailVerified,
        })
          .from(schoolMemberships)
          .innerJoin(user, eq(user.id, schoolMemberships.userId))
          .innerJoin(userRoles, eq(userRoles.membershipId, schoolMemberships.id))
          .innerJoin(roles, eq(roles.id, userRoles.roleId))
          .where(and(
            eq(schoolMemberships.schoolId, school.id),
            eq(schoolMemberships.status, "active"),
            eq(roles.name, "School administrator"),
          ));
        const verifiedAdministrator = administrators.find((administrator) => administrator.emailVerified);
        const overrideAdministrator = administrators.find(
          (administrator) => administrator.id === manuallyConfirmedAdministratorId,
        );
        if (!verifiedAdministrator) {
          if (!overrideAdministrator) {
            throw new SchoolManagementError("An active school administrator is required before approving this workspace. Reload and retry.");
          }
          await tx.update(user).set({ emailVerified: true })
            .where(eq(user.id, overrideAdministrator.id));
        }
        const emailAdministrator = verifiedAdministrator ?? overrideAdministrator;
        if (!emailAdministrator) {
          throw new SchoolManagementError("An active school administrator is required before approving this workspace. Reload and retry.");
        }
        emailDetails = {
          schoolName: school.name,
          schoolEmail: school.email,
          administratorEmail: emailAdministrator.email,
        };
        await tx.update(schools).set({
          status: schoolWorkspaceStatuses.active,
          approvedAt: new Date(),
          approvedBy: actor.id,
        }).where(eq(schools.id, school.id));
        const [planRequest] = await tx.select({
          planId: schoolPlanRequests.planId,
        }).from(schoolPlanRequests)
          .where(eq(schoolPlanRequests.schoolId, school.id))
          .limit(1);
        await createTrialSubscriptionForSchool(tx, school.id, actor.id, planRequest?.planId);
        await writeSchoolAudit(tx, actor.id, school.id, school.publicId, "school.approved", [
          "status",
          "approvedAt",
          "approvedBy",
          ...(manuallyConfirmedAdministratorId ? ["administratorEmailVerificationOverridden"] : []),
        ]);
      } else if (decision === "reject") {
        if (!canRejectSchool(school.status)) {
          throw new SchoolManagementError("Only pending school applications can be rejected.");
        }
        await tx.update(schools).set({
          status: schoolWorkspaceStatuses.rejected,
          approvedAt: null,
          approvedBy: null,
        }).where(eq(schools.id, school.id));
        await writeSchoolAudit(tx, actor.id, school.id, school.publicId, "school.rejected", [
          "status",
          "approvedAt",
          "approvedBy",
        ]);
      } else {
        if (!canReopenSchoolReview(school.status)) {
          throw new SchoolManagementError("Only approved schools can be returned to pending review.");
        }
        await tx.update(schools).set({
          status: schoolWorkspaceStatuses.pending,
          approvedAt: null,
          approvedBy: null,
        }).where(eq(schools.id, school.id));
        await writeSchoolAudit(tx, actor.id, school.id, school.publicId, "school.review_reopened", [
          "status",
          "approvedAt",
          "approvedBy",
        ]);
      }
      return emailDetails;
    });
    if (approvalEmailDetails) {
      const recipient = resolveSchoolEmailRecipient(
        approvalEmailDetails.schoolEmail,
        approvalEmailDetails.administratorEmail,
      );
      if (!recipient) {
        approvalEmailWarning = "School approved, but no valid signup or administrator email was available for notification.";
      } else {
        try {
          await sendTransactionalEmail({
            to: recipient,
            ...buildSchoolApprovalEmail({ schoolName: approvalEmailDetails.schoolName }),
          });
        } catch (error) {
          console.error("School approval email delivery failed", {
            schoolPublicId,
            error: error instanceof Error ? error.message : "Unknown email delivery error",
          });
          approvalEmailWarning = "School approved, but the approval email could not be sent. Check SMTP configuration and contact the school directly.";
        }
      }
    }
  } catch (error) {
    if (error instanceof SchoolManagementError) return { error: error.message };
    throw error;
  }

  revalidatePath("/platform/schools");
  revalidatePath("/select-school");
  return {
    success: decision === "approve"
      ? manuallyConfirmedAdministratorId
        ? supabaseEmailConfirmation === "confirmed"
          ? "School approved. The administrator email was confirmed in Supabase for sign-in."
          : supabaseEmailConfirmation === "already-confirmed"
            ? "School approved. The administrator's existing Supabase email confirmation was applied to the workspace account."
          : "School approved without email verification. The administrator can sign in using their existing Kamlytics SchoolOS password."
        : "School approved."
      : decision === "reject"
        ? "School application rejected."
        : "School returned to pending review; access is disabled until approval.",
    ...(approvalEmailWarning ? { warning: approvalEmailWarning } : {}),
  };
}

export async function updateSchool(
  _previousState: SchoolManagementState,
  formData: FormData,
): Promise<SchoolManagementState> {
  const actor = await requirePlatformAdmin();
  const parsed = updateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Check the school name, email, phone, and address." };
  const values = parsed.data;
  const updatedValues = {
    name: values.schoolName,
    email: values.schoolEmail || null,
    phone: values.schoolPhone || null,
    address: values.schoolAddress || null,
  };

  try {
    const changedFields = await db.transaction(async (tx) => {
      const [school] = await tx.select({
        id: schools.id,
        publicId: schools.publicId,
        name: schools.name,
        email: schools.email,
        phone: schools.phone,
        address: schools.address,
      }).from(schools).where(eq(schools.publicId, values.schoolPublicId)).for("update").limit(1);
      if (!school) throw new SchoolManagementError("That school workspace no longer exists.");

      const [nameConflict] = await tx.select({ id: schools.id }).from(schools)
        .where(and(eq(schools.name, updatedValues.name), ne(schools.id, school.id))).limit(1);
      if (nameConflict) throw new SchoolManagementError("Another school already uses that name.");

      const changedFields = (Object.keys(updatedValues) as (keyof typeof updatedValues)[])
        .filter((key) => school[key] !== updatedValues[key]);
      if (!changedFields.length) return changedFields;

      await tx.update(schools).set(updatedValues).where(eq(schools.id, school.id));
      await writeSchoolAudit(tx, actor.id, school.id, school.publicId, "school.updated", changedFields);
      return changedFields;
    });
    if (!changedFields.length) return { success: "No school detail changes to save." };
  } catch (error) {
    if (error instanceof SchoolManagementError) return { error: error.message };
    if (isDuplicateEntryError(error)) return { error: "Another school already uses that name." };
    throw error;
  }

  revalidatePath("/platform/schools");
  return { success: "School details saved." };
}

export async function suspendSchool(
  _previousState: SchoolManagementState,
  formData: FormData,
): Promise<SchoolManagementState> {
  const actor = await requirePlatformAdmin();
  const parsed = suspensionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Provide a reason of at least 10 characters and a valid optional end date." };
  }
  const { schoolPublicId, reason, suspensionEndsOn } = parsed.data;
  const currentDate = new Date().toISOString().slice(0, 10);
  if (suspensionEndsOn && suspensionEndsOn < currentDate) {
    return { error: "The suspension end date must be today or later." };
  }

  try {
    await db.transaction(async (tx) => {
      const [school] = await tx.select({
        id: schools.id,
        publicId: schools.publicId,
        status: schools.status,
        archivedAt: schools.archivedAt,
        deletedAt: schools.deletedAt,
        suspendedAt: schools.suspendedAt,
        suspensionEndsOn: schools.suspensionEndsOn,
      }).from(schools).where(eq(schools.publicId, schoolPublicId)).for("update").limit(1);
      if (!school) throw new SchoolManagementError("That school workspace no longer exists.");
      if (
        school.status !== schoolWorkspaceStatuses.active ||
        school.archivedAt ||
        school.deletedAt
      ) {
        throw new SchoolManagementError("Only active, non-archived school workspaces can be suspended.");
      }
      if (isSchoolSuspended(school.suspendedAt, school.suspensionEndsOn)) {
        throw new SchoolManagementError("This school is already suspended.");
      }

      await tx.update(schools).set({
        suspendedAt: new Date(),
        suspensionEndsOn: suspensionEndsOn || null,
        suspensionReason: reason,
        suspendedBy: actor.id,
      }).where(eq(schools.id, school.id));
      await writeSchoolAudit(
        tx,
        actor.id,
        school.id,
        school.publicId,
        "school.suspended",
        ["suspendedAt", "suspensionEndsOn", "suspensionReason", "suspendedBy"],
        { reason, suspensionEndsOn: suspensionEndsOn || null },
      );
    });
  } catch (error) {
    if (error instanceof SchoolManagementError) return { error: error.message };
    throw error;
  }

  revalidatePath("/platform/schools");
  revalidatePath("/select-school");
  return {
    success: suspensionEndsOn
      ? `School access suspended through ${suspensionEndsOn}. Access resumes the following day.`
      : "School access suspended until it is reinstated.",
  };
}

export async function reinstateSchool(
  _previousState: SchoolManagementState,
  formData: FormData,
): Promise<SchoolManagementState> {
  const actor = await requirePlatformAdmin();
  const parsed = reinstateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Select a valid school workspace." };

  let wasSuspended = false;
  try {
    await db.transaction(async (tx) => {
      const [school] = await tx.select({
        id: schools.id,
        publicId: schools.publicId,
        status: schools.status,
        archivedAt: schools.archivedAt,
        deletedAt: schools.deletedAt,
        suspendedAt: schools.suspendedAt,
        suspensionEndsOn: schools.suspensionEndsOn,
        suspensionReason: schools.suspensionReason,
      }).from(schools).where(eq(schools.publicId, parsed.data.schoolPublicId)).for("update").limit(1);
      if (!school) throw new SchoolManagementError("That school workspace no longer exists.");
      if (
        school.status !== schoolWorkspaceStatuses.active ||
        school.archivedAt ||
        school.deletedAt
      ) {
        throw new SchoolManagementError("Only active, non-archived school workspaces can be reinstated.");
      }
      if (!school.suspendedAt) {
        throw new SchoolManagementError("This school has no suspension record to clear.");
      }

      wasSuspended = isSchoolSuspended(school.suspendedAt, school.suspensionEndsOn);
      await tx.update(schools).set({
        suspendedAt: null,
        suspensionEndsOn: null,
        suspensionReason: null,
        suspendedBy: null,
      }).where(eq(schools.id, school.id));
      await writeSchoolAudit(
        tx,
        actor.id,
        school.id,
        school.publicId,
        wasSuspended ? "school.reinstated" : "school.suspension_record_cleared",
        ["suspendedAt", "suspensionEndsOn", "suspensionReason", "suspendedBy"],
        {
          reason: school.suspensionReason,
          suspensionEndsOn: school.suspensionEndsOn,
        },
      );
    });
  } catch (error) {
    if (error instanceof SchoolManagementError) return { error: error.message };
    throw error;
  }

  revalidatePath("/platform/schools");
  revalidatePath("/select-school");
  return {
    success: wasSuspended
      ? "School access reinstated."
      : "The expired suspension record was cleared; access had already resumed.",
  };
}

export async function archiveSchool(
  _previousState: SchoolManagementState,
  formData: FormData,
): Promise<SchoolManagementState> {
  const actor = await requirePlatformAdmin();
  const parsed = archiveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Select a valid school and archive decision." };
  const { schoolPublicId, decision } = parsed.data;

  try {
    await db.transaction(async (tx) => {
      const [school] = await tx.select({
        id: schools.id,
        publicId: schools.publicId,
        archivedAt: schools.archivedAt,
        deletedAt: schools.deletedAt,
      }).from(schools).where(eq(schools.publicId, schoolPublicId)).for("update").limit(1);
      if (!school) throw new SchoolManagementError("That school workspace no longer exists.");

      if (decision === "archive") {
        if (school.archivedAt) throw new SchoolManagementError("That school is already archived.");
        await tx.update(schools).set({ archivedAt: new Date(), archivedBy: actor.id })
          .where(eq(schools.id, school.id));
        await writeSchoolAudit(tx, actor.id, school.id, school.publicId, "school.archived", [
          "archivedAt",
          "archivedBy",
        ]);
      } else if (decision === "delete") {
        if (school.deletedAt) throw new SchoolManagementError("That workspace is already deleted.");
        const deletedAt = new Date();
        await tx.update(schools).set({ archivedAt: deletedAt, archivedBy: actor.id, deletedAt })
          .where(eq(schools.id, school.id));
        await writeSchoolAudit(tx, actor.id, school.id, school.publicId, "school.deleted", [
          "archivedAt",
          "archivedBy",
          "deletedAt",
        ]);
      } else {
        if (!school.archivedAt) throw new SchoolManagementError("That school is not archived.");
        await tx.update(schools).set({ archivedAt: null, archivedBy: null, deletedAt: null })
          .where(eq(schools.id, school.id));
        await writeSchoolAudit(tx, actor.id, school.id, school.publicId, school.deletedAt ? "school.restored_from_deleted" : "school.restored", [
          "archivedAt",
          "archivedBy",
          "deletedAt",
        ]);
      }
    });
  } catch (error) {
    if (error instanceof SchoolManagementError) return { error: error.message };
    throw error;
  }

  revalidatePath("/platform/schools");
  revalidatePath("/select-school");
  return { success: decision === "delete" ? "Workspace deleted from active lists. Its data is preserved and can be restored from Deleted." : decision === "archive" ? "School archived; its data has been preserved." : "Workspace restored." };
}

async function permanentlyDeleteSchoolFiles(schoolId: number, schoolPublicId: string) {
  const [storedFile] = await db.select({ id: uploadedFiles.id })
    .from(uploadedFiles)
    .where(eq(uploadedFiles.schoolId, schoolId))
    .limit(1);

  let storageConfigured: boolean;
  try {
    storageConfigured = isObjectStorageConfigured();
  } catch (error) {
    console.error("School workspace storage configuration could not be read.", error);
    throw new SchoolManagementError(
      "Workspace data was not deleted because object storage is misconfigured. Correct the storage settings and retry.",
    );
  }

  if (!storageConfigured) {
    if (storedFile) {
      throw new SchoolManagementError(
        "Workspace data was not deleted because object storage is not configured. Configure storage and retry.",
      );
    }
    return;
  }

  try {
    await getObjectStorage().deleteObjectsByPrefix(`${schoolPublicId}/`);
  } catch (error) {
    console.error("School workspace file cleanup failed.", error);
    throw new SchoolManagementError(
      "Workspace data was not deleted because some stored files could not be removed. Retry the action.",
    );
  }
}

export async function permanentlyDeleteSchool(
  _previousState: SchoolManagementState,
  formData: FormData,
): Promise<SchoolManagementState> {
  const actor = await requirePlatformAdmin();
  const parsed = permanentDeleteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Type the workspace name to confirm permanent deletion." };
  const { schoolPublicId, confirmation } = parsed.data;

  try {
    const [school] = await db.select({
      id: schools.id,
      publicId: schools.publicId,
      name: schools.name,
      deletedAt: schools.deletedAt,
    }).from(schools).where(eq(schools.publicId, schoolPublicId)).limit(1);
    if (!school) throw new SchoolManagementError("That school workspace no longer exists.");
    if (confirmation !== school.name) {
      throw new SchoolManagementError("The confirmation text must match the workspace name exactly.");
    }

    const [practiceChild] = await db.select({ id: schools.id }).from(schools)
      .where(eq(schools.practiceParentSchoolId, school.id)).limit(1);
    const blockReason = getPermanentSchoolDeletionBlockReason(Boolean(school.deletedAt), Boolean(practiceChild));
    if (blockReason) throw new SchoolManagementError(blockReason);

    await permanentlyDeleteSchoolFiles(school.id, school.publicId);

    await db.transaction(async (tx) => {
      const [lockedSchool] = await tx.select({
        id: schools.id,
        publicId: schools.publicId,
        name: schools.name,
        deletedAt: schools.deletedAt,
      }).from(schools).where(eq(schools.publicId, schoolPublicId)).for("update").limit(1);
      if (!lockedSchool) throw new SchoolManagementError("That school workspace no longer exists.");
      if (confirmation !== lockedSchool.name) {
        throw new SchoolManagementError("The confirmation text must match the workspace name exactly.");
      }

      const [lockedPracticeChild] = await tx.select({ id: schools.id }).from(schools)
        .where(eq(schools.practiceParentSchoolId, lockedSchool.id)).limit(1);
      const lockedBlockReason = getPermanentSchoolDeletionBlockReason(
        Boolean(lockedSchool.deletedAt),
        Boolean(lockedPracticeChild),
      );
      if (lockedBlockReason) throw new SchoolManagementError(lockedBlockReason);

      const deletedIds = await deleteSchoolWorkspaceRows(tx, lockedSchool.id);
      if (deletedIds.length !== 1 || deletedIds[0] !== lockedSchool.id) {
        throw new SchoolManagementError("The school workspace changed during deletion. No database records were removed; retry the action.");
      }

      await tx.insert(platformSchoolDeletionAudits).values({
        schoolPublicId: lockedSchool.publicId,
        schoolName: lockedSchool.name,
        deletedBy: actor.id,
      });
    });
  } catch (error) {
    if (error instanceof SchoolManagementError) return { error: error.message };
    throw error;
  }

  revalidatePath("/platform/schools");
  revalidatePath("/platform/accounts");
  revalidatePath("/platform/search");
  revalidatePath("/select-school");
  return { success: "Workspace data and stored files were permanently deleted. User login accounts were retained." };
}
