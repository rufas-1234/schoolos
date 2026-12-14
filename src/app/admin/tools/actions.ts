"use server";

import { randomUUID } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, schoolPrintFormats, schoolPrintHeadings, schoolPrintSettings, schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { sidebarColorSchema } from "@/lib/sidebar-appearance";
import {
  printDocumentTypeSchema,
  printOrientationSchema,
  printPageSizeSchema,
  reportCardTemplateSchema,
} from "@/lib/tools-policy";

export type ToolsActionState = { error?: string; success?: string };

function readString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function refreshTools() {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/tools");
  revalidatePath("/portal/student");
}

const settingsSchema = z.object({
  pageSize: printPageSizeSchema,
  orientation: printOrientationSchema,
  reportCardTemplate: reportCardTemplateSchema,
  marginMm: z.coerce.number().int().min(0).max(30),
  footerText: z.string().trim().max(500),
  showFooterLogo: z.boolean(),
});

export async function savePrintSettings(
  _previousState: ToolsActionState,
  formData: FormData,
): Promise<ToolsActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const parsed = settingsSchema.safeParse({
    pageSize: readString(formData, "pageSize"),
    orientation: readString(formData, "orientation"),
    reportCardTemplate: readString(formData, "reportCardTemplate"),
    marginMm: readString(formData, "marginMm"),
    footerText: readString(formData, "footerText"),
    showFooterLogo: formData.get("showFooterLogo") === "on",
  });
  if (!parsed.success) return { error: "Check the page size, orientation, margin, and footer (up to 500 characters)." };

  const showSchoolLogo = formData.get("showSchoolLogo") === "on";
  await db.transaction(async (tx) => {
    await tx.insert(schoolPrintSettings).values({
      schoolId: context.schoolId,
      pageSize: parsed.data.pageSize,
      orientation: parsed.data.orientation,
      reportCardTemplate: parsed.data.reportCardTemplate,
      marginMm: parsed.data.marginMm,
      showSchoolLogo,
      footerText: parsed.data.footerText || null,
      showFooterLogo: parsed.data.showFooterLogo,
    }).onDuplicateKeyUpdate({
      set: {
        pageSize: parsed.data.pageSize,
        orientation: parsed.data.orientation,
        reportCardTemplate: parsed.data.reportCardTemplate,
        marginMm: parsed.data.marginMm,
        showSchoolLogo,
        footerText: parsed.data.footerText || null,
        showFooterLogo: parsed.data.showFooterLogo,
      },
    });
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school.print_settings.updated",
      resourceType: "school_print_settings",
      resourcePublicId: context.schoolPublicId,
      changedFields: ["pageSize", "orientation", "reportCardTemplate", "marginMm", "showSchoolLogo", "footerText", "showFooterLogo"],
    });
  });

  refreshTools();
  return { success: "Print settings saved. Refresh open report cards to see the plain table layout." };
}

export async function saveSidebarAppearance(
  _previousState: ToolsActionState,
  formData: FormData,
): Promise<ToolsActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const parsed = sidebarColorSchema.safeParse(readString(formData, "sidebarColor"));
  if (!parsed.success) return { error: "Choose one of the available sidebar colors." };

  await db.transaction(async (tx) => {
    await tx.update(schools)
      .set({ sidebarColor: parsed.data })
      .where(eq(schools.id, context.schoolId));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school.sidebar_appearance.updated",
      resourceType: "school_sidebar_appearance",
      resourcePublicId: context.schoolPublicId,
      changedFields: ["sidebarColor"],
    });
  });

  refreshTools();
  return { success: "Sidebar appearance saved." };
}

const headingSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().max(250),
});

export async function savePrintHeading(
  _previousState: ToolsActionState,
  formData: FormData,
): Promise<ToolsActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const publicId = readString(formData, "publicId").trim();
  const parsed = headingSchema.safeParse({
    title: readString(formData, "title"),
    subtitle: readString(formData, "subtitle"),
  });
  if (!parsed.success) return { error: "Enter a heading title and keep the subtitle within 250 characters." };

  const duplicate = await db.select({ id: schoolPrintHeadings.id }).from(schoolPrintHeadings)
    .where(and(
      eq(schoolPrintHeadings.schoolId, context.schoolId),
      eq(schoolPrintHeadings.title, parsed.data.title),
      ...(publicId ? [ne(schoolPrintHeadings.publicId, publicId)] : []),
    )).limit(1);
  if (duplicate.length) return { error: "A print heading with this title already exists." };

  const makeDefault = formData.get("isDefault") === "on";
  const resourcePublicId = publicId || randomUUID();
  await db.transaction(async (tx) => {
    let existing: { id: number } | undefined;
    if (publicId) {
      [existing] = await tx.select({ id: schoolPrintHeadings.id }).from(schoolPrintHeadings)
        .where(and(
          eq(schoolPrintHeadings.schoolId, context.schoolId),
          eq(schoolPrintHeadings.publicId, publicId),
        )).limit(1);
      if (!existing) throw new Error("Print heading was not found for this school.");
    }

    if (makeDefault) {
      await tx.update(schoolPrintHeadings).set({ isDefault: false })
        .where(eq(schoolPrintHeadings.schoolId, context.schoolId));
    }
    if (existing) {
      await tx.update(schoolPrintHeadings).set({
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        isDefault: makeDefault,
      }).where(and(
        eq(schoolPrintHeadings.id, existing.id),
        eq(schoolPrintHeadings.schoolId, context.schoolId),
      ));
    } else {
      await tx.insert(schoolPrintHeadings).values({
        publicId: resourcePublicId,
        schoolId: context.schoolId,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle,
        isDefault: makeDefault,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: existing ? "school.print_heading.updated" : "school.print_heading.created",
      resourceType: "school_print_heading",
      resourcePublicId,
      changedFields: ["title", "subtitle", "isDefault"],
    });
  });

  refreshTools();
  return { success: publicId ? "Print heading updated." : "Print heading created." };
}

export async function setDefaultPrintHeading(formData: FormData) {
  const context = await requireSchoolPermission("school.settings.manage");
  const publicId = readString(formData, "publicId").trim();

  await db.transaction(async (tx) => {
    await tx.update(schoolPrintHeadings).set({ isDefault: false })
      .where(eq(schoolPrintHeadings.schoolId, context.schoolId));
    if (publicId) {
      const [heading] = await tx.select({ id: schoolPrintHeadings.id }).from(schoolPrintHeadings)
        .where(and(
          eq(schoolPrintHeadings.schoolId, context.schoolId),
          eq(schoolPrintHeadings.publicId, publicId),
        )).limit(1);
      if (!heading) throw new Error("Print heading was not found for this school.");
      await tx.update(schoolPrintHeadings).set({ isDefault: true })
        .where(and(
          eq(schoolPrintHeadings.id, heading.id),
          eq(schoolPrintHeadings.schoolId, context.schoolId),
        ));
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: publicId ? "school.print_heading.default_set" : "school.print_heading.default_cleared",
      resourceType: "school_print_heading",
      resourcePublicId: publicId || context.schoolPublicId,
      changedFields: ["isDefault"],
    });
  });
  refreshTools();
}

const formatSchema = z.object({
  name: z.string().trim().min(1).max(120),
  documentType: printDocumentTypeSchema,
  pageSize: printPageSizeSchema,
  orientation: printOrientationSchema,
  marginMm: z.coerce.number().int().min(0).max(30),
  headingId: z.string().regex(/^\d*$/),
  footerText: z.string().trim().max(500),
  showFooterLogo: z.enum(["default", "include", "exclude"]),
});

export async function savePrintFormat(
  _previousState: ToolsActionState,
  formData: FormData,
): Promise<ToolsActionState> {
  const context = await requireSchoolPermission("school.settings.manage");
  const publicId = readString(formData, "publicId").trim();
  const parsed = formatSchema.safeParse({
    name: readString(formData, "name"),
    documentType: readString(formData, "documentType"),
    pageSize: readString(formData, "pageSize"),
    orientation: readString(formData, "orientation"),
    marginMm: readString(formData, "marginMm"),
    headingId: readString(formData, "headingId"),
    footerText: readString(formData, "footerText"),
    showFooterLogo: readString(formData, "showFooterLogo") || "default",
  });
  if (!parsed.success) return { error: "Check the format name, document type, page size, orientation, margin, and footer (up to 500 characters)." };

  const headingId = parsed.data.headingId ? Number(parsed.data.headingId) : null;
  if (headingId !== null) {
    const [heading] = await db.select({ id: schoolPrintHeadings.id }).from(schoolPrintHeadings)
      .where(and(
        eq(schoolPrintHeadings.id, headingId),
        eq(schoolPrintHeadings.schoolId, context.schoolId),
      )).limit(1);
    if (!heading) return { error: "Choose a print heading from this school." };
  }

  const duplicateConditions = [
    eq(schoolPrintFormats.schoolId, context.schoolId),
    eq(schoolPrintFormats.name, parsed.data.name),
    ...(publicId ? [ne(schoolPrintFormats.publicId, publicId)] : []),
  ];
  const [duplicate] = await db.select({ id: schoolPrintFormats.id }).from(schoolPrintFormats)
    .where(and(...duplicateConditions)).limit(1);
  if (duplicate) return { error: "A print format with this name already exists." };

  const duplicateTypeConditions = [
    eq(schoolPrintFormats.schoolId, context.schoolId),
    eq(schoolPrintFormats.documentType, parsed.data.documentType),
    ...(publicId ? [ne(schoolPrintFormats.publicId, publicId)] : []),
  ];
  const [duplicateType] = await db.select({ id: schoolPrintFormats.id }).from(schoolPrintFormats)
    .where(and(...duplicateTypeConditions)).limit(1);
  if (duplicateType) return { error: "A format already exists for this document type. Edit that format instead." };

  const resourcePublicId = publicId || randomUUID();
  await db.transaction(async (tx) => {
    let existing: { id: number } | undefined;
    if (publicId) {
      [existing] = await tx.select({ id: schoolPrintFormats.id }).from(schoolPrintFormats)
        .where(and(
          eq(schoolPrintFormats.schoolId, context.schoolId),
          eq(schoolPrintFormats.publicId, publicId),
        )).limit(1);
      if (!existing) throw new Error("Print format was not found for this school.");
    }

    const values = {
      name: parsed.data.name,
      documentType: parsed.data.documentType,
      pageSize: parsed.data.pageSize,
      orientation: parsed.data.orientation,
      marginMm: parsed.data.marginMm,
      headingId,
      showSchoolLogo: formData.get("showSchoolLogo") === "on",
      footerText: parsed.data.footerText || null,
      showFooterLogo: parsed.data.showFooterLogo === "default"
        ? null
        : parsed.data.showFooterLogo === "include",
      status: "active",
    };
    if (existing) {
      await tx.update(schoolPrintFormats).set(values)
        .where(and(
          eq(schoolPrintFormats.id, existing.id),
          eq(schoolPrintFormats.schoolId, context.schoolId),
        ));
    } else {
      await tx.insert(schoolPrintFormats).values({
        ...values,
        publicId: resourcePublicId,
        schoolId: context.schoolId,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: existing ? "school.print_format.updated" : "school.print_format.created",
      resourceType: "school_print_format",
      resourcePublicId,
      changedFields: ["name", "documentType", "pageSize", "orientation", "marginMm", "headingId", "showSchoolLogo", "footerText", "showFooterLogo"],
    });
  });

  refreshTools();
  return { success: publicId ? "Print format updated." : "Print format created." };
}
