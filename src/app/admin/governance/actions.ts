"use server";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  schoolGovernanceActions,
  schoolGovernanceBodies,
  schoolGovernanceCompliance,
  schoolGovernanceMeetings,
  schoolGovernanceMembers,
  schoolGovernancePolicies,
  schoolGovernanceRisks,
  schoolGovernanceSettings,
  schools,
  auditLogs,
} from "@/db/schema";
import { db } from "@/db";
import { requireSchoolPermission } from "@/lib/access-control";
import {
  governanceActionSchema,
  governanceBodySchema,
  governanceComplianceSchema,
  governanceMeetingSchema,
  governanceMemberSchema,
  governancePolicySchema,
  governanceRiskSchema,
  governanceSettingsSchema,
} from "@/lib/school-governance-policy";
import { getGovernanceRiskScore } from "@/lib/school-governance-policy";

export type GovernanceActionState = { error?: string; success?: boolean; message?: string };

function parseForm<T>(schema: z.ZodType<T>, formData: FormData): { data: T } | { error: string } {
  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  return parsed.success
    ? { data: parsed.data }
    : { error: parsed.error.issues[0]?.message ?? "Review the details and try again." };
}

function completeAction(message: string): GovernanceActionState {
  revalidatePath("/admin/governance");
  revalidatePath("/admin");
  return { success: true, message };
}

export async function saveGovernanceSettings(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceSettingsSchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  await db.transaction(async (tx) => {
    const [school] = await tx.select({ publicId: schools.publicId }).from(schools)
      .where(eq(schools.id, context.schoolId)).limit(1);
    if (!school) throw new Error("The school could not be found.");
    await tx.insert(schoolGovernanceSettings).values({
      schoolId: context.schoolId,
      jurisdiction: value.jurisdiction,
      schoolType: value.schoolType,
      updatedBy: context.user.id,
    }).onDuplicateKeyUpdate({
      set: {
        jurisdiction: value.jurisdiction,
        schoolType: value.schoolType,
        updatedBy: context.user.id,
      },
    });
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "governance.settings.updated",
      resourceType: "school_governance_settings",
      resourcePublicId: school.publicId,
      changedFields: ["jurisdiction", "schoolType"],
    });
  });

  return completeAction("Governance profile saved.");
}

export async function saveGovernanceBody(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceBodySchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const outcome = await db.transaction(async (tx) => {
    let isNew = !value.publicId;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernanceBodies.id })
        .from(schoolGovernanceBodies).where(and(
          eq(schoolGovernanceBodies.schoolId, context.schoolId),
          eq(schoolGovernanceBodies.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernanceBodies).set({
        name: value.name,
        bodyType: value.bodyType,
        mandate: value.mandate ?? null,
        status: value.status,
        establishedOn: value.establishedOn ?? null,
        termEndsOn: value.termEndsOn ?? null,
        meetingFrequency: value.meetingFrequency ?? null,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernanceBodies.id, existing.id),
        eq(schoolGovernanceBodies.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernanceBodies).values({
        publicId,
        schoolId: context.schoolId,
        name: value.name,
        bodyType: value.bodyType,
        mandate: value.mandate ?? null,
        status: value.status,
        establishedOn: value.establishedOn ?? null,
        termEndsOn: value.termEndsOn ?? null,
        meetingFrequency: value.meetingFrequency ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.body.created" : "governance.body.updated",
      resourceType: "school_governance_body",
      resourcePublicId: publicId,
      changedFields: ["name", "bodyType", "mandate", "status", "establishedOn", "termEndsOn", "meetingFrequency"],
    });
    return "saved";
  });
  if (outcome === "not-found") return { error: "That governing body could not be found." };
  return completeAction(value.publicId ? "Governing body updated." : "Governing body created.");
}

export async function saveGovernanceMember(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceMemberSchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [body] = await tx.select({ id: schoolGovernanceBodies.id, status: schoolGovernanceBodies.status })
      .from(schoolGovernanceBodies).where(and(
        eq(schoolGovernanceBodies.schoolId, context.schoolId),
        eq(schoolGovernanceBodies.publicId, value.bodyPublicId),
      )).limit(1);
    if (!body) return "body-not-found";

    let isNew = !value.publicId;
    if (isNew && body.status !== "active") return "body-inactive";
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernanceMembers.id })
        .from(schoolGovernanceMembers).where(and(
          eq(schoolGovernanceMembers.schoolId, context.schoolId),
          eq(schoolGovernanceMembers.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernanceMembers).set({
        bodyId: body.id,
        name: value.name,
        position: value.position ?? null,
        representation: value.representation ?? null,
        email: value.email ?? null,
        phone: value.phone ?? null,
        appointedOn: value.appointedOn ?? null,
        termEndsOn: value.termEndsOn ?? null,
        status: value.status,
        conflictDisclosure: value.conflictDisclosure ?? null,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernanceMembers.id, existing.id),
        eq(schoolGovernanceMembers.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernanceMembers).values({
        publicId,
        schoolId: context.schoolId,
        bodyId: body.id,
        name: value.name,
        position: value.position ?? null,
        representation: value.representation ?? null,
        email: value.email ?? null,
        phone: value.phone ?? null,
        appointedOn: value.appointedOn ?? null,
        termEndsOn: value.termEndsOn ?? null,
        status: value.status,
        conflictDisclosure: value.conflictDisclosure ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.member.created" : "governance.member.updated",
      resourceType: "school_governance_member",
      resourcePublicId: publicId,
      changedFields: ["bodyId", "name", "position", "representation", "email", "phone", "appointedOn", "termEndsOn", "status", "conflictDisclosure"],
    });
    return "saved";
  });
  if (outcome === "body-not-found") return { error: "Choose an active governing body." };
  if (outcome === "body-inactive") return { error: "New members can only be added to an active governing body." };
  if (outcome === "not-found") return { error: "That member could not be found." };
  return completeAction(value.publicId ? "Member updated." : "Member added.");
}

export async function saveGovernanceMeeting(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceMeetingSchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [body] = await tx.select({ id: schoolGovernanceBodies.id })
      .from(schoolGovernanceBodies).where(and(
        eq(schoolGovernanceBodies.schoolId, context.schoolId),
        eq(schoolGovernanceBodies.publicId, value.bodyPublicId),
      )).limit(1);
    if (!body) return "body-not-found";

    let isNew = !value.publicId;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernanceMeetings.id })
        .from(schoolGovernanceMeetings).where(and(
          eq(schoolGovernanceMeetings.schoolId, context.schoolId),
          eq(schoolGovernanceMeetings.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernanceMeetings).set({
        bodyId: body.id,
        title: value.title,
        meetingDate: value.meetingDate,
        startTime: value.startTime ?? null,
        venue: value.venue ?? null,
        chairName: value.chairName ?? null,
        attendanceNotes: value.attendanceNotes ?? null,
        quorumMet: value.quorumMet,
        agenda: value.agenda ?? null,
        minutes: value.minutes ?? null,
        decisions: value.decisions ?? null,
        minuteStatus: value.minuteStatus,
        nextMeetingDate: value.nextMeetingDate ?? null,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernanceMeetings.id, existing.id),
        eq(schoolGovernanceMeetings.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernanceMeetings).values({
        publicId,
        schoolId: context.schoolId,
        bodyId: body.id,
        title: value.title,
        meetingDate: value.meetingDate,
        startTime: value.startTime ?? null,
        venue: value.venue ?? null,
        chairName: value.chairName ?? null,
        attendanceNotes: value.attendanceNotes ?? null,
        quorumMet: value.quorumMet,
        agenda: value.agenda ?? null,
        minutes: value.minutes ?? null,
        decisions: value.decisions ?? null,
        minuteStatus: value.minuteStatus,
        nextMeetingDate: value.nextMeetingDate ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.meeting.created" : "governance.meeting.updated",
      resourceType: "school_governance_meeting",
      resourcePublicId: publicId,
      changedFields: ["bodyId", "title", "meetingDate", "startTime", "venue", "chairName", "attendanceNotes", "quorumMet", "agenda", "minutes", "decisions", "minuteStatus", "nextMeetingDate"],
    });
    return "saved";
  });
  if (outcome === "body-not-found") return { error: "Choose a governing body." };
  if (outcome === "not-found") return { error: "That meeting could not be found." };
  return completeAction(value.publicId ? "Meeting updated." : "Meeting created.");
}

export async function saveGovernanceAction(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceActionSchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [body] = await tx.select({ id: schoolGovernanceBodies.id })
      .from(schoolGovernanceBodies).where(and(
        eq(schoolGovernanceBodies.schoolId, context.schoolId),
        eq(schoolGovernanceBodies.publicId, value.bodyPublicId),
      )).limit(1);
    if (!body) return "body-not-found";
    let meetingId: number | null = null;
    if (value.meetingPublicId) {
      const [meeting] = await tx.select({ id: schoolGovernanceMeetings.id })
        .from(schoolGovernanceMeetings).where(and(
          eq(schoolGovernanceMeetings.schoolId, context.schoolId),
          eq(schoolGovernanceMeetings.bodyId, body.id),
          eq(schoolGovernanceMeetings.publicId, value.meetingPublicId),
        )).limit(1);
      if (!meeting) return "meeting-not-found";
      meetingId = meeting.id;
    }

    let isNew = !value.publicId;
    const completedAt = value.status === "completed" ? new Date() : null;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernanceActions.id })
        .from(schoolGovernanceActions).where(and(
          eq(schoolGovernanceActions.schoolId, context.schoolId),
          eq(schoolGovernanceActions.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernanceActions).set({
        bodyId: body.id,
        meetingId,
        title: value.title,
        ownerName: value.ownerName ?? null,
        dueDate: value.dueDate ?? null,
        status: value.status,
        completionNotes: value.completionNotes ?? null,
        completedAt,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernanceActions.id, existing.id),
        eq(schoolGovernanceActions.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernanceActions).values({
        publicId,
        schoolId: context.schoolId,
        bodyId: body.id,
        meetingId,
        title: value.title,
        ownerName: value.ownerName ?? null,
        dueDate: value.dueDate ?? null,
        status: value.status,
        completionNotes: value.completionNotes ?? null,
        completedAt,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.action.created" : "governance.action.updated",
      resourceType: "school_governance_action",
      resourcePublicId: publicId,
      changedFields: ["bodyId", "meetingId", "title", "ownerName", "dueDate", "status", "completionNotes", "completedAt"],
    });
    return "saved";
  });
  if (outcome === "body-not-found") return { error: "Choose a governing body." };
  if (outcome === "meeting-not-found") return { error: "Choose a meeting from that governing body." };
  if (outcome === "not-found") return { error: "That follow-up action could not be found." };
  return completeAction(value.publicId ? "Follow-up action updated." : "Follow-up action created.");
}

export async function saveGovernancePolicy(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governancePolicySchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const outcome = await db.transaction(async (tx) => {
    let isNew = !value.publicId;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernancePolicies.id })
        .from(schoolGovernancePolicies).where(and(
          eq(schoolGovernancePolicies.schoolId, context.schoolId),
          eq(schoolGovernancePolicies.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernancePolicies).set({
        title: value.title,
        category: value.category,
        version: value.version ?? null,
        status: value.status,
        ownerName: value.ownerName ?? null,
        approvedByName: value.approvedByName ?? null,
        approvedOn: value.approvedOn ?? null,
        reviewDueDate: value.reviewDueDate ?? null,
        sourceUrl: value.sourceUrl ?? null,
        notes: value.notes ?? null,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernancePolicies.id, existing.id),
        eq(schoolGovernancePolicies.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernancePolicies).values({
        publicId,
        schoolId: context.schoolId,
        title: value.title,
        category: value.category,
        version: value.version ?? null,
        status: value.status,
        ownerName: value.ownerName ?? null,
        approvedByName: value.approvedByName ?? null,
        approvedOn: value.approvedOn ?? null,
        reviewDueDate: value.reviewDueDate ?? null,
        sourceUrl: value.sourceUrl ?? null,
        notes: value.notes ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.policy.created" : "governance.policy.updated",
      resourceType: "school_governance_policy",
      resourcePublicId: publicId,
      changedFields: ["title", "category", "version", "status", "ownerName", "approvedByName", "approvedOn", "reviewDueDate", "sourceUrl", "notes"],
    });
    return "saved";
  });
  if (outcome === "not-found") return { error: "That policy record could not be found." };
  return completeAction(value.publicId ? "Policy record updated." : "Policy record created.");
}

export async function saveGovernanceRisk(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceRiskSchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const riskScore = getGovernanceRiskScore(value.likelihood, value.impact);
  const outcome = await db.transaction(async (tx) => {
    let isNew = !value.publicId;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernanceRisks.id })
        .from(schoolGovernanceRisks).where(and(
          eq(schoolGovernanceRisks.schoolId, context.schoolId),
          eq(schoolGovernanceRisks.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernanceRisks).set({
        title: value.title,
        category: value.category,
        description: value.description ?? null,
        likelihood: value.likelihood,
        impact: value.impact,
        mitigation: value.mitigation ?? null,
        ownerName: value.ownerName ?? null,
        reviewDueDate: value.reviewDueDate ?? null,
        status: value.status,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernanceRisks.id, existing.id),
        eq(schoolGovernanceRisks.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernanceRisks).values({
        publicId,
        schoolId: context.schoolId,
        title: value.title,
        category: value.category,
        description: value.description ?? null,
        likelihood: value.likelihood,
        impact: value.impact,
        mitigation: value.mitigation ?? null,
        ownerName: value.ownerName ?? null,
        reviewDueDate: value.reviewDueDate ?? null,
        status: value.status,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.risk.created" : "governance.risk.updated",
      resourceType: "school_governance_risk",
      resourcePublicId: publicId,
      changedFields: ["title", "category", "description", "likelihood", "impact", "mitigation", "ownerName", "reviewDueDate", "status"],
      metadata: { riskScore: String(riskScore) },
    });
    return "saved";
  });
  if (outcome === "not-found") return { error: "That risk could not be found." };
  return completeAction(value.publicId ? "Risk record updated." : "Risk record created.");
}

export async function saveGovernanceCompliance(
  _previousState: GovernanceActionState,
  formData: FormData,
): Promise<GovernanceActionState> {
  const context = await requireSchoolPermission("governance.manage");
  const parsed = parseForm(governanceComplianceSchema, formData);
  if ("error" in parsed) return parsed;
  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const outcome = await db.transaction(async (tx) => {
    let isNew = !value.publicId;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolGovernanceCompliance.id })
        .from(schoolGovernanceCompliance).where(and(
          eq(schoolGovernanceCompliance.schoolId, context.schoolId),
          eq(schoolGovernanceCompliance.publicId, value.publicId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      await tx.update(schoolGovernanceCompliance).set({
        title: value.title,
        sourceName: value.sourceName ?? null,
        sourceUrl: value.sourceUrl ?? null,
        obligation: value.obligation ?? null,
        ownerName: value.ownerName ?? null,
        dueDate: value.dueDate ?? null,
        evidenceUrl: value.evidenceUrl ?? null,
        status: value.status,
        lastReviewedOn: value.lastReviewedOn ?? null,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolGovernanceCompliance.id, existing.id),
        eq(schoolGovernanceCompliance.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolGovernanceCompliance).values({
        publicId,
        schoolId: context.schoolId,
        title: value.title,
        sourceName: value.sourceName ?? null,
        sourceUrl: value.sourceUrl ?? null,
        obligation: value.obligation ?? null,
        ownerName: value.ownerName ?? null,
        dueDate: value.dueDate ?? null,
        evidenceUrl: value.evidenceUrl ?? null,
        status: value.status,
        lastReviewedOn: value.lastReviewedOn ?? null,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "governance.compliance.created" : "governance.compliance.updated",
      resourceType: "school_governance_compliance",
      resourcePublicId: publicId,
      changedFields: ["title", "sourceName", "sourceUrl", "obligation", "ownerName", "dueDate", "evidenceUrl", "status", "lastReviewedOn"],
    });
    return "saved";
  });
  if (outcome === "not-found") return { error: "That compliance record could not be found." };
  return completeAction(value.publicId ? "Compliance record updated." : "Compliance record created.");
}
