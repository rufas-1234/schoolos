"use server";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, schoolEvents } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolCalendarEventsCacheTag } from "@/lib/school-calendar";
import { schoolEventInputSchema } from "@/lib/school-event-policy";

export type SchoolEventActionState = { error?: string; success?: boolean; message?: string };

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateEvents(schoolId: number, publicId?: string) {
  updateTag(schoolCalendarEventsCacheTag(schoolId));
  revalidatePath("/admin/events");
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/dashboard");
  if (publicId) revalidatePath(`/admin/events/${publicId}`);
}

export async function saveSchoolEvent(
  _previousState: SchoolEventActionState,
  formData: FormData,
): Promise<SchoolEventActionState> {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const parsed = schoolEventInputSchema.safeParse({
    publicId: field(formData, "publicId") || undefined,
    title: field(formData, "title"),
    category: field(formData, "category"),
    description: field(formData, "description"),
    startDate: field(formData, "startDate"),
    endDate: field(formData, "endDate"),
    startTime: field(formData, "startTime"),
    endTime: field(formData, "endTime"),
    venue: field(formData, "venue"),
    organizer: field(formData, "organizer"),
    audience: field(formData, "audience"),
    status: field(formData, "status"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Review the event details and try again." };

  const value = parsed.data;
  const publicId = value.publicId ?? randomUUID();
  const startDate = value.startDate;
  const endDate = value.endDate || startDate;
  const outcome = await db.transaction(async (tx) => {
    let isNew = !value.publicId;
    if (value.publicId) {
      const [existing] = await tx.select({ id: schoolEvents.id, status: schoolEvents.status })
        .from(schoolEvents).where(and(
          eq(schoolEvents.publicId, value.publicId),
          eq(schoolEvents.schoolId, context.schoolId),
        )).for("update").limit(1);
      if (!existing) return "not-found";
      if (existing.status === "archived") return "archived";
      await tx.update(schoolEvents).set({
        title: value.title,
        category: value.category,
        description: value.description,
        startDate,
        endDate,
        startTime: value.startTime || null,
        endTime: value.endTime || null,
        venue: value.venue || null,
        organizer: value.organizer || null,
        audience: value.audience,
        status: value.status,
        updatedBy: context.user.id,
      }).where(and(
        eq(schoolEvents.id, existing.id),
        eq(schoolEvents.schoolId, context.schoolId),
      ));
      isNew = false;
    } else {
      await tx.insert(schoolEvents).values({
        publicId,
        schoolId: context.schoolId,
        title: value.title,
        category: value.category,
        description: value.description,
        startDate,
        endDate,
        startTime: value.startTime || null,
        endTime: value.endTime || null,
        venue: value.venue || null,
        organizer: value.organizer || null,
        audience: value.audience,
        status: value.status,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }

    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: isNew ? "events.created" : "events.updated",
      resourceType: "school_event",
      resourcePublicId: publicId,
      changedFields: ["title", "category", "description", "dates", "times", "venue", "organizer", "audience", "status"],
    });
    return "saved";
  });

  if (outcome === "not-found") return { error: "That school event could not be found." };
  if (outcome === "archived") return { error: "Archived events cannot be edited." };
  revalidateEvents(context.schoolId, publicId);
  return { success: true, message: value.publicId ? "Event updated." : "Event created." };
}

export async function archiveSchoolEvent(
  _previousState: SchoolEventActionState,
  formData: FormData,
): Promise<SchoolEventActionState> {
  const context = await requireSchoolPermission(["communications.manage", "school.settings.manage", "roles.manage"]);
  const publicId = field(formData, "publicId");
  if (!z.string().uuid().safeParse(publicId).success) return { error: "Choose a valid school event." };

  const outcome = await db.transaction(async (tx) => {
    const [event] = await tx.select({ id: schoolEvents.id, status: schoolEvents.status })
      .from(schoolEvents).where(and(
        eq(schoolEvents.publicId, publicId),
        eq(schoolEvents.schoolId, context.schoolId),
      )).for("update").limit(1);
    if (!event) return "not-found";
    if (event.status === "archived") return "already-archived";
    await tx.update(schoolEvents).set({
      status: "archived",
      archivedAt: new Date(),
      updatedBy: context.user.id,
    }).where(and(eq(schoolEvents.id, event.id), eq(schoolEvents.schoolId, context.schoolId)));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "events.archived",
      resourceType: "school_event",
      resourcePublicId: publicId,
      changedFields: ["status", "archivedAt"],
    });
    return "archived";
  });

  if (outcome === "not-found") return { error: "That school event could not be found." };
  if (outcome === "already-archived") return { success: true, message: "This event is already archived." };
  revalidateEvents(context.schoolId, publicId);
  return { success: true, message: "Event archived." };
}
