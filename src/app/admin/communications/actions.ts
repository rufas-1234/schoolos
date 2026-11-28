"use server";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, schoolCommunications } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { capitalizeWords } from "@/lib/capitalize-words";

export type CommunicationActionState = { error?: string; success?: boolean; message?: string };

const categories = ["letter", "announcement", "meeting_notice", "circular", "memo", "invitation", "other"] as const;
const audiences = ["all", "staff", "students", "parents"] as const;

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

const inputSchema = z.object({
  publicId: z.string().uuid().optional(),
  category: z.enum(categories),
  title: z.string().trim().min(3).max(255),
  subject: z.string().trim().min(2).max(255),
  recipientName: z.string().trim().max(255),
  recipientDetails: z.string().trim().max(1000),
  audience: z.enum(audiences),
  issueDate: z.iso.date(),
  eventDate: z.union([z.iso.date(), z.literal("")]),
  eventTime: z.string().trim().max(40),
  eventLocation: z.string().trim().max(255),
  body: z.string().trim().min(10).max(12000),
  footerNote: z.string().trim().max(500),
  signerOneName: z.string().trim().max(255),
  signerOneTitle: z.string().trim().max(160),
  signerTwoName: z.string().trim().max(255),
  signerTwoTitle: z.string().trim().max(160),
  signerThreeName: z.string().trim().max(255),
  signerThreeTitle: z.string().trim().max(160),
  intent: z.enum(["draft", "publish"]),
}).superRefine((value, ctx) => {
  if (value.category === "meeting_notice" && !value.eventDate) {
    ctx.addIssue({ code: "custom", path: ["eventDate"], message: "A meeting notice needs a meeting date." });
  }
});

export async function saveCommunication(
  _previousState: CommunicationActionState,
  formData: FormData,
): Promise<CommunicationActionState> {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const parsed = inputSchema.safeParse({
    publicId: field(formData, "publicId") || undefined,
    category: field(formData, "category"),
    title: field(formData, "title"),
    subject: field(formData, "subject"),
    recipientName: field(formData, "recipientName"),
    recipientDetails: field(formData, "recipientDetails"),
    audience: field(formData, "audience"),
    issueDate: field(formData, "issueDate"),
    eventDate: field(formData, "eventDate"),
    eventTime: field(formData, "eventTime"),
    eventLocation: field(formData, "eventLocation"),
    body: typeof formData.get("body") === "string" ? String(formData.get("body")) : "",
    footerNote: field(formData, "footerNote"),
    signerOneName: field(formData, "signerOneName"),
    signerOneTitle: field(formData, "signerOneTitle"),
    signerTwoName: field(formData, "signerTwoName"),
    signerTwoTitle: field(formData, "signerTwoTitle"),
    signerThreeName: field(formData, "signerThreeName"),
    signerThreeTitle: field(formData, "signerThreeTitle"),
    intent: field(formData, "intent") || "draft",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Review the required fields and try again." };

  const value = parsed.data;
  const publish = value.intent === "publish";
  const content = {
    category: value.category,
    status: publish ? "published" : "draft",
    title: capitalizeWords(value.title),
    subject: capitalizeWords(value.subject),
    recipientName: value.recipientName || null,
    recipientDetails: value.recipientDetails || null,
    audience: value.audience,
    issueDate: value.issueDate,
    eventDate: value.eventDate || null,
    eventTime: value.eventTime || null,
    eventLocation: value.eventLocation || null,
    body: value.body,
    footerNote: value.footerNote || null,
    signerOneName: value.signerOneName || null,
    signerOneTitle: value.signerOneTitle || null,
    signerTwoName: value.signerTwoName || null,
    signerTwoTitle: value.signerTwoTitle || null,
    signerThreeName: value.signerThreeName || null,
    signerThreeTitle: value.signerThreeTitle || null,
    updatedBy: context.user.id,
  };

  const publicId = value.publicId ?? randomUUID();
  const isNew = !value.publicId;
  const outcome = await db.transaction(async (tx) => {
    let referenceNumber: string;
    if (isNew) {
      await tx.insert(schoolCommunications).values({
        publicId,
        schoolId: context.schoolId,
        referenceNumber: `PENDING-${publicId.slice(0, 12)}`,
        createdBy: context.user.id,
        ...content,
        ...(publish ? { publishedBy: context.user.id, publishedAt: new Date() } : {}),
      });
      const [created] = await tx.select({ id: schoolCommunications.id })
        .from(schoolCommunications).where(and(
          eq(schoolCommunications.publicId, publicId),
          eq(schoolCommunications.schoolId, context.schoolId),
        )).limit(1);
      if (!created) throw new Error("The school document could not be loaded after saving.");
      referenceNumber = `COM-${value.issueDate.slice(0, 4)}-${String(created.id).padStart(6, "0")}`;
      await tx.update(schoolCommunications).set({ referenceNumber })
        .where(and(eq(schoolCommunications.id, created.id), eq(schoolCommunications.schoolId, context.schoolId)));
    } else {
      const [existing] = await tx.select({ id: schoolCommunications.id, status: schoolCommunications.status, referenceNumber: schoolCommunications.referenceNumber })
        .from(schoolCommunications).where(and(
          eq(schoolCommunications.publicId, publicId),
          eq(schoolCommunications.schoolId, context.schoolId),
        )).for("update").limit(1);
      if (!existing) return { error: "That school document could not be found." };
      if (existing.status !== "draft") return { error: "Only drafts can be edited. Archive an official document and create a corrected version if needed." };
      referenceNumber = existing.referenceNumber;
      await tx.update(schoolCommunications).set({
        ...content,
        ...(publish ? { publishedBy: context.user.id, publishedAt: new Date() } : {}),
      }).where(and(
        eq(schoolCommunications.id, existing.id),
        eq(schoolCommunications.schoolId, context.schoolId),
      ));
    }

    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew
        ? (publish ? "communications.created_and_published" : "communications.created")
        : (publish ? "communications.published" : "communications.draft_saved"),
      resourceType: "school_communication",
      resourcePublicId: publicId,
      changedFields: ["content", "status", "signatures", "audience"],
    });
    return { referenceNumber };
  });
  if ("error" in outcome) return { error: outcome.error };
  revalidatePath("/admin/communications");
  revalidatePath("/admin/dashboard");
  revalidatePath("/portal/communications");
  return { success: true, message: `${publish ? "Published" : "Saved draft"} ${outcome.referenceNumber}.` };
}

export async function archiveCommunication(
  _previousState: CommunicationActionState,
  formData: FormData,
): Promise<CommunicationActionState> {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const publicId = field(formData, "publicId");
  if (!z.string().uuid().safeParse(publicId).success) return { error: "Choose a valid school document." };
  const outcome = await db.transaction(async (tx) => {
    const [document] = await tx.select({ id: schoolCommunications.id, status: schoolCommunications.status })
      .from(schoolCommunications).where(and(
        eq(schoolCommunications.publicId, publicId),
        eq(schoolCommunications.schoolId, context.schoolId),
      )).for("update").limit(1);
    if (!document) return "not-found";
    if (document.status === "archived") return "already-archived";
    await tx.update(schoolCommunications).set({ status: "archived", archivedAt: new Date(), updatedBy: context.user.id })
      .where(and(eq(schoolCommunications.id, document.id), eq(schoolCommunications.schoolId, context.schoolId)));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "communications.archived",
      resourceType: "school_communication",
      resourcePublicId: publicId,
      changedFields: ["status", "archivedAt"],
    });
    return "archived";
  });
  if (outcome === "not-found") return { error: "That school document could not be found." };
  if (outcome === "already-archived") return { success: true, message: "This document is already archived." };
  revalidatePath("/admin/communications");
  revalidatePath("/portal/communications");
  return { success: true, message: "Document archived." };
}
