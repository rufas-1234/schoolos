"use server";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  examReportSignatures,
  examTeacherSignatures,
  schoolCommunications,
  schoolSignatureFiles,
  uploadedFiles,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { capitalizeWords } from "@/lib/capitalize-words";

export type CommunicationActionState = { error?: string; success?: boolean; message?: string };

const categories = ["letter", "announcement", "meeting_notice", "circular", "memo", "invitation", "other"] as const;
const audiences = ["all", "staff", "students", "parents"] as const;
const allowedSignatureTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const signerFields = [
  { signatureId: "signerOneSignatureFilePublicId" },
  { signatureId: "signerTwoSignatureFilePublicId" },
  { signatureId: "signerThreeSignatureFilePublicId" },
] as const;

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
  signerOneSignatureFilePublicId: z.string().uuid().optional(),
  signerTwoName: z.string().trim().max(255),
  signerTwoTitle: z.string().trim().max(160),
  signerTwoSignatureFilePublicId: z.string().uuid().optional(),
  signerThreeName: z.string().trim().max(255),
  signerThreeTitle: z.string().trim().max(160),
  signerThreeSignatureFilePublicId: z.string().uuid().optional(),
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
    signerOneSignatureFilePublicId: field(formData, "signerOneSignatureFilePublicId") || undefined,
    signerTwoName: field(formData, "signerTwoName"),
    signerTwoTitle: field(formData, "signerTwoTitle"),
    signerTwoSignatureFilePublicId: field(formData, "signerTwoSignatureFilePublicId") || undefined,
    signerThreeName: field(formData, "signerThreeName"),
    signerThreeTitle: field(formData, "signerThreeTitle"),
    signerThreeSignatureFilePublicId: field(formData, "signerThreeSignatureFilePublicId") || undefined,
    intent: field(formData, "intent") || "draft",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Review the required fields and try again." };

  const value = parsed.data;
  const selectedSignatureIds = [...new Set(signerFields.flatMap((signer) => {
    const id = value[signer.signatureId];
    return id ? [id] : [];
  }))];
  if (selectedSignatureIds.length) {
    const [selectedFiles, signatureLibrary, reportSignatures, teacherSignatures, priorCommunications] = await Promise.all([
      db.select({
        publicId: uploadedFiles.publicId,
        contentType: uploadedFiles.contentType,
      }).from(uploadedFiles).where(and(
        eq(uploadedFiles.schoolId, context.schoolId),
        inArray(uploadedFiles.publicId, selectedSignatureIds),
      )),
      db.select({ publicId: uploadedFiles.publicId }).from(schoolSignatureFiles)
        .innerJoin(uploadedFiles, and(
          eq(uploadedFiles.id, schoolSignatureFiles.uploadedFileId),
          eq(uploadedFiles.schoolId, schoolSignatureFiles.schoolId),
        ))
        .where(and(
          eq(schoolSignatureFiles.schoolId, context.schoolId),
          inArray(uploadedFiles.publicId, selectedSignatureIds),
        )),
      db.select({ publicId: uploadedFiles.publicId }).from(examReportSignatures)
        .innerJoin(uploadedFiles, and(
          eq(uploadedFiles.storageKey, examReportSignatures.storageKey),
          eq(uploadedFiles.schoolId, examReportSignatures.schoolId),
        ))
        .where(and(
          eq(examReportSignatures.schoolId, context.schoolId),
          inArray(examReportSignatures.role, ["headteacher", "director_of_studies"]),
          inArray(uploadedFiles.publicId, selectedSignatureIds),
        )),
      db.select({ publicId: uploadedFiles.publicId }).from(examTeacherSignatures)
        .innerJoin(uploadedFiles, and(
          eq(uploadedFiles.storageKey, examTeacherSignatures.storageKey),
          eq(uploadedFiles.schoolId, examTeacherSignatures.schoolId),
        ))
        .where(and(
          eq(examTeacherSignatures.schoolId, context.schoolId),
          inArray(uploadedFiles.publicId, selectedSignatureIds),
        )),
      db.select({
        one: schoolCommunications.signerOneSignatureFilePublicId,
        two: schoolCommunications.signerTwoSignatureFilePublicId,
        three: schoolCommunications.signerThreeSignatureFilePublicId,
      }).from(schoolCommunications).where(and(
        eq(schoolCommunications.schoolId, context.schoolId),
        or(
          inArray(schoolCommunications.signerOneSignatureFilePublicId, selectedSignatureIds),
          inArray(schoolCommunications.signerTwoSignatureFilePublicId, selectedSignatureIds),
          inArray(schoolCommunications.signerThreeSignatureFilePublicId, selectedSignatureIds),
        ),
      )),
    ]);
    const allowedSignatureIds = new Set([
      ...signatureLibrary.map((file) => file.publicId),
      ...reportSignatures.map((file) => file.publicId),
      ...teacherSignatures.map((file) => file.publicId),
      ...priorCommunications.flatMap((document) => [document.one, document.two, document.three]
        .filter((id): id is string => id !== null)),
    ]);
    if (selectedFiles.length !== selectedSignatureIds.length ||
      selectedFiles.some((file) => !allowedSignatureTypes.has(file.contentType) || !allowedSignatureIds.has(file.publicId))) {
      return { error: "A selected signature is no longer available. Choose another saved signature or upload a new one." };
    }
  }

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
    signerOneSignatureFilePublicId: value.signerOneSignatureFilePublicId ?? null,
    signerTwoName: value.signerTwoName || null,
    signerTwoTitle: value.signerTwoTitle || null,
    signerTwoSignatureFilePublicId: value.signerTwoSignatureFilePublicId ?? null,
    signerThreeName: value.signerThreeName || null,
    signerThreeTitle: value.signerThreeTitle || null,
    signerThreeSignatureFilePublicId: value.signerThreeSignatureFilePublicId ?? null,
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
        const [existing] = await tx.select({
          id: schoolCommunications.id,
          status: schoolCommunications.status,
          referenceNumber: schoolCommunications.referenceNumber,
        }).from(schoolCommunications).where(and(
          eq(schoolCommunications.publicId, publicId),
          eq(schoolCommunications.schoolId, context.schoolId),
        )).for("update").limit(1);
        if (!existing) return { error: "That school document could not be found." };
        if (existing.status !== "draft") {
          return { error: "Only drafts can be edited. Archive an official document and create a corrected version if needed." };
        }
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
  if ("error" in outcome) {
    return { error: outcome.error };
  }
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
