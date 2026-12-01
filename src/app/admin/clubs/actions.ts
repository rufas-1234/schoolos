"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  schoolBranches,
  schoolClubMemberships,
  schoolClubs,
  staffMembers,
  students,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isCalendarDate } from "@/lib/academic-policy";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { clubCategories, clubMeetingDays } from "@/lib/club-policy";

export type ClubActionState = { error?: string; success?: boolean; message?: string };

const idField = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe());
const optionalId = z.union([z.literal(""), idField]).transform((value) => value || null);
const optionalCapacity = z.union([
  z.literal(""),
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(10000)),
]).transform((value) => value || null);
const categorySchema = z.enum(clubCategories.map((category) => category.value) as [string, ...string[]]);
const daySchema = z.union([z.literal(""), z.enum(clubMeetingDays)]).transform((value) => value || null);

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field.trim() : "";
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function revalidateClubs() {
  revalidatePath("/admin/clubs");
  revalidatePath("/admin");
}

const clubFields = {
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).transform((code) => code.toLocaleUpperCase()),
  category: categorySchema,
  branchId: optionalId,
  advisorStaffId: optionalId,
  maxMembers: optionalCapacity,
  meetingDay: daySchema,
  meetingTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).transform((value) => value || null),
  meetingLocation: z.string().trim().max(255).transform((value) => value || null),
  description: z.string().trim().max(1000).transform((value) => value || null),
};

async function validateClubReferences(input: { branchId: number | null; advisorStaffId: number | null }, schoolId: number) {
  if (input.branchId) {
    const [branch] = await db.select({ id: schoolBranches.id }).from(schoolBranches).where(and(
      eq(schoolBranches.id, input.branchId),
      eq(schoolBranches.schoolId, schoolId),
      eq(schoolBranches.status, "active"),
    )).limit(1);
    if (!branch) return "Choose an active branch belonging to this school.";
  }
  if (input.advisorStaffId) {
    const [advisor] = await db.select({ id: staffMembers.id }).from(staffMembers).where(and(
      eq(staffMembers.id, input.advisorStaffId),
      eq(staffMembers.schoolId, schoolId),
      eq(staffMembers.status, "active"),
    )).limit(1);
    if (!advisor) return "Choose an active staff member from this school as the club advisor.";
  }
  return null;
}

export async function createClub(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object(clubFields).safeParse(Object.fromEntries(
    ["name", "code", "category", "branchId", "advisorStaffId", "maxMembers", "meetingDay", "meetingTime", "meetingLocation", "description"]
      .map((key) => [key, value(formData, key)]),
  ));
  if (!parsed.success) return { error: "Enter a club name and code, then check the category, meeting details, and capacity." };
  const referenceError = await validateClubReferences(parsed.data, context.schoolId);
  if (referenceError) return { error: referenceError };

  const publicId = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(schoolClubs).values({
        publicId,
        schoolId: context.schoolId,
        ...parsed.data,
        status: "active",
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "school_club.created",
        resourceType: "school_club",
        resourcePublicId: publicId,
        changedFields: Object.keys(parsed.data),
      });
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "That club code is already in use. Choose a different code." };
    throw error;
  }
  revalidateClubs();
  return { success: true, message: "Club created." };
}

export async function updateClub(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({ id: idField, ...clubFields, status: z.enum(["active", "inactive"]) }).safeParse({
    id: value(formData, "clubId"),
    ...Object.fromEntries(["name", "code", "category", "branchId", "advisorStaffId", "maxMembers", "meetingDay", "meetingTime", "meetingLocation", "description", "status"]
      .map((key) => [key, value(formData, key)])),
  });
  if (!parsed.success) return { error: "Enter valid club details, status, and member capacity." };
  const { id, status, ...updates } = parsed.data;
  const referenceError = await validateClubReferences(updates, context.schoolId);
  if (referenceError) return { error: referenceError };
  const [club] = await db.select({ id: schoolClubs.id }).from(schoolClubs).where(and(
    eq(schoolClubs.id, id), eq(schoolClubs.schoolId, context.schoolId),
  )).limit(1);
  if (!club) return { error: "That club could not be found in this school." };
  if (updates.maxMembers !== null) {
    const [membershipCount] = await db.select({ total: count() }).from(schoolClubMemberships).where(and(
      eq(schoolClubMemberships.schoolId, context.schoolId),
      eq(schoolClubMemberships.clubId, id),
      eq(schoolClubMemberships.status, "active"),
    ));
    if (Number(membershipCount?.total ?? 0) > updates.maxMembers) {
      return { error: "Capacity cannot be lower than the current active membership." };
    }
  }
  try {
    await db.transaction(async (tx) => {
      await tx.update(schoolClubs).set({ ...updates, status, updatedBy: context.user.id })
        .where(and(eq(schoolClubs.id, id), eq(schoolClubs.schoolId, context.schoolId)));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "school_club.updated",
        resourceType: "school_club",
        resourcePublicId: String(id),
        changedFields: [...Object.keys(updates), "status"],
      });
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "That club code is already in use." };
    throw error;
  }
  revalidateClubs();
  return { success: true, message: "Club details updated." };
}

export async function addClubMember(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    clubId: idField,
    studentId: idField,
    joinedAt: z.string().refine((date) => isCalendarDate(date) && date <= today()),
    leadershipTitle: z.string().trim().max(80).transform((title) => title || null),
  }).safeParse({
    clubId: value(formData, "clubId"),
    studentId: value(formData, "studentId"),
    joinedAt: value(formData, "joinedAt"),
    leadershipTitle: value(formData, "leadershipTitle"),
  });
  if (!parsed.success) return { error: "Choose a club and student, and enter a valid join date and leadership title." };
  const [club] = await db.select({ id: schoolClubs.id, branchId: schoolClubs.branchId, maxMembers: schoolClubs.maxMembers })
    .from(schoolClubs).where(and(
      eq(schoolClubs.id, parsed.data.clubId),
      eq(schoolClubs.schoolId, context.schoolId),
      eq(schoolClubs.status, "active"),
    )).limit(1);
  if (!club) return { error: "Choose an active club belonging to this school." };
  const [student] = await db.select({ id: students.id, branchId: students.branchId })
    .from(students).where(and(
      eq(students.id, parsed.data.studentId),
      eq(students.schoolId, context.schoolId),
      inArray(students.status, ["active", "admitted"]),
    )).limit(1);
  if (!student) return { error: "Choose an active or admitted student from this school." };
  if (club.branchId !== null && club.branchId !== student.branchId) {
    return { error: "This club is limited to students in its branch." };
  }

  const result = await db.transaction(async (tx): Promise<ClubActionState> => {
    const [existing] = await tx.select({ id: schoolClubMemberships.id, status: schoolClubMemberships.status })
      .from(schoolClubMemberships).where(and(
        eq(schoolClubMemberships.schoolId, context.schoolId),
        eq(schoolClubMemberships.clubId, club.id),
        eq(schoolClubMemberships.studentId, student.id),
      )).limit(1);
    if (existing?.status === "active") return { error: "This student is already an active member of that club." };
    if (existing?.status !== "active" && club.maxMembers !== null) {
      const [activeCount] = await tx.select({ total: count() }).from(schoolClubMemberships).where(and(
        eq(schoolClubMemberships.schoolId, context.schoolId),
        eq(schoolClubMemberships.clubId, club.id),
        eq(schoolClubMemberships.status, "active"),
      ));
      if (Number(activeCount?.total ?? 0) >= club.maxMembers) return { error: "This club has reached its active member capacity." };
    }
    if (parsed.data.leadershipTitle) {
      const activeLeaders = await tx.select({ id: schoolClubMemberships.id, title: schoolClubMemberships.leadershipTitle })
        .from(schoolClubMemberships).where(and(
          eq(schoolClubMemberships.schoolId, context.schoolId),
          eq(schoolClubMemberships.clubId, club.id),
          eq(schoolClubMemberships.status, "active"),
        ));
      if (activeLeaders.some((leader) => leader.title?.toLocaleLowerCase() === parsed.data.leadershipTitle?.toLocaleLowerCase())) {
        return { error: "That leadership title is already assigned in this club." };
      }
    }
    const publicId = existing ? null : randomUUID();
    if (existing) {
      await tx.update(schoolClubMemberships).set({
        joinedAt: parsed.data.joinedAt,
        leftAt: null,
        status: "active",
        leadershipTitle: parsed.data.leadershipTitle,
        updatedBy: context.user.id,
      }).where(and(eq(schoolClubMemberships.id, existing.id), eq(schoolClubMemberships.schoolId, context.schoolId)));
    } else {
      await tx.insert(schoolClubMemberships).values({
        publicId: publicId!,
        schoolId: context.schoolId,
        clubId: club.id,
        studentId: student.id,
        joinedAt: parsed.data.joinedAt,
        leadershipTitle: parsed.data.leadershipTitle,
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: existing ? "school_club.member_reactivated" : "school_club.member_added",
      resourceType: "school_club_membership",
      resourcePublicId: publicId ?? String(existing!.id),
      changedFields: ["clubId", "studentId", "joinedAt", "leadershipTitle", "status"],
    });
    return { success: true, message: existing ? "Student membership reactivated." : "Student added to the club." };
  });
  if (result.error) return result;
  revalidateClubs();
  return result;
}

export async function updateClubMembership(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    membershipId: idField,
    status: z.enum(["active", "inactive"]),
    leadershipTitle: z.string().trim().max(80).transform((title) => title || null),
  }).safeParse({
    membershipId: value(formData, "membershipId"),
    status: value(formData, "status"),
    leadershipTitle: value(formData, "leadershipTitle"),
  });
  if (!parsed.success) return { error: "Choose a valid membership status and leadership title." };
  const [membership] = await db.select({ id: schoolClubMemberships.id, clubId: schoolClubMemberships.clubId, status: schoolClubMemberships.status })
    .from(schoolClubMemberships).where(and(
      eq(schoolClubMemberships.id, parsed.data.membershipId),
      eq(schoolClubMemberships.schoolId, context.schoolId),
    )).limit(1);
  if (!membership) return { error: "That club membership could not be found." };

  const result = await db.transaction(async (tx): Promise<ClubActionState> => {
    if (parsed.data.status === "active" && membership.status !== "active") {
      const [club] = await tx.select({ capacity: schoolClubs.maxMembers, status: schoolClubs.status })
        .from(schoolClubs).where(and(eq(schoolClubs.id, membership.clubId), eq(schoolClubs.schoolId, context.schoolId))).limit(1);
      if (!club || club.status !== "active") return { error: "Activate the club before reactivating its members." };
      if (club.capacity !== null) {
        const [activeCount] = await tx.select({ total: count() }).from(schoolClubMemberships).where(and(
          eq(schoolClubMemberships.schoolId, context.schoolId),
          eq(schoolClubMemberships.clubId, membership.clubId),
          eq(schoolClubMemberships.status, "active"),
        ));
        if (Number(activeCount?.total ?? 0) >= club.capacity) return { error: "The club has reached its active member capacity." };
      }
    }
    if (parsed.data.status === "active" && parsed.data.leadershipTitle) {
      const leaders = await tx.select({ id: schoolClubMemberships.id, title: schoolClubMemberships.leadershipTitle })
        .from(schoolClubMemberships).where(and(
          eq(schoolClubMemberships.schoolId, context.schoolId),
          eq(schoolClubMemberships.clubId, membership.clubId),
          eq(schoolClubMemberships.status, "active"),
        ));
      if (leaders.some((leader) => leader.id !== membership.id && leader.title?.toLocaleLowerCase() === parsed.data.leadershipTitle?.toLocaleLowerCase())) {
        return { error: "That leadership title is already assigned in this club." };
      }
    }
    await tx.update(schoolClubMemberships).set({
      status: parsed.data.status,
      leadershipTitle: parsed.data.status === "active" ? parsed.data.leadershipTitle : null,
      leftAt: parsed.data.status === "inactive" ? today() : null,
      updatedBy: context.user.id,
    }).where(and(eq(schoolClubMemberships.id, membership.id), eq(schoolClubMemberships.schoolId, context.schoolId)));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: parsed.data.status === "inactive" ? "school_club.member_ended" : "school_club.member_updated",
      resourceType: "school_club_membership",
      resourcePublicId: String(membership.id),
      changedFields: ["status", "leadershipTitle", "leftAt"],
    });
    return { success: true, message: parsed.data.status === "inactive" ? "Membership ended." : "Membership updated." };
  });
  if (result.error) return result;
  revalidateClubs();
  return result;
}
