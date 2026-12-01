"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  schoolBranches,
  schoolClubActivities,
  schoolClubAnnouncements,
  schoolClubFinanceTransactions,
  schoolClubMemberships,
  schoolClubCategories,
  schoolClubMeetings,
  schoolClubRoleHistory,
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
const categorySchema = z.string().trim().min(2).max(40).regex(/^[a-z0-9_-]+$/);
const daySchema = z.union([z.literal(""), z.enum(clubMeetingDays)]).transform((value) => value || null);
const optionalDate = z.union([z.literal(""), z.string().refine(isCalendarDate)]).transform((value) => value || null);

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

async function validCategory(category: string, schoolId: number) {
  if (clubCategories.some((item) => item.value === category)) return true;
  const [record] = await db.select({ id: schoolClubCategories.id }).from(schoolClubCategories).where(and(
    eq(schoolClubCategories.schoolId, schoolId), eq(schoolClubCategories.code, category),
  )).limit(1);
  return Boolean(record);
}

export async function createClubCategory(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.string().trim().min(2).max(80).safeParse(value(formData, "name"));
  if (!parsed.success) return { error: "Enter a category name between 2 and 80 characters." };
  const slug = parsed.data.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 31);
  if (!slug) return { error: "Use letters or numbers in the category name." };
  const code = `custom_${slug}`;
  if (clubCategories.some((item) => item.value === code)) return { error: "That category already exists." };
  const publicId = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(schoolClubCategories).values({ publicId, schoolId: context.schoolId, code, name: parsed.data, createdBy: context.user.id });
      await tx.insert(auditLogs).values({ schoolId: context.schoolId, actorUserId: context.user.id, action: "school_club.category_created", resourceType: "school_club_category", resourcePublicId: publicId, changedFields: ["name", "code"] });
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "A category with that name or a similar name already exists." };
    throw error;
  }
  revalidateClubs();
  return { success: true, message: "Club category created." };
}

const clubFields = {
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).transform((code) => code.toLocaleUpperCase()),
  category: categorySchema,
  logoUrl: z.string().trim().url().max(2048).transform((value) => value || null).or(z.literal("").transform(() => null)),
  branchId: optionalId,
  advisorStaffId: optionalId,
  maxMembers: optionalCapacity,
  meetingDay: daySchema,
  meetingTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).transform((value) => value || null),
  meetingLocation: z.string().trim().max(255).transform((value) => value || null),
  description: z.string().trim().max(1000).transform((value) => value || null),
  registrationStartDate: optionalDate,
  registrationEndDate: optionalDate,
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
    ["name", "code", "category", "logoUrl", "branchId", "advisorStaffId", "maxMembers", "meetingDay", "meetingTime", "meetingLocation", "description", "registrationStartDate", "registrationEndDate"]
      .map((key) => [key, value(formData, key)]),
  ));
  if (!parsed.success) return { error: "Enter a club name and code, then check the category, meeting details, and capacity." };
  if (!await validCategory(parsed.data.category, context.schoolId)) return { error: "Choose a category available to this school." };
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
  const parsed = z.object({ id: idField, ...clubFields, status: z.enum(["active", "inactive", "suspended", "archived"]) }).safeParse({
    id: value(formData, "clubId"),
    ...Object.fromEntries(["name", "code", "category", "logoUrl", "branchId", "advisorStaffId", "maxMembers", "meetingDay", "meetingTime", "meetingLocation", "description", "registrationStartDate", "registrationEndDate", "status"]
      .map((key) => [key, value(formData, key)])),
  });
  if (!parsed.success) return { error: "Enter valid club details, status, and member capacity." };
  const { id, status, ...updates } = parsed.data;
  if (!await validCategory(updates.category, context.schoolId)) return { error: "Choose a category available to this school." };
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
        role: parsed.data.leadershipTitle ? "leader" : "member",
        status: "active",
        reviewedBy: context.user.id,
        reviewedAt: new Date(),
        createdBy: context.user.id,
        updatedBy: context.user.id,
      });
    }
    if (parsed.data.leadershipTitle) {
      const membershipId = existing?.id ?? (await tx.select({ id: schoolClubMemberships.id })
        .from(schoolClubMemberships)
        .where(and(eq(schoolClubMemberships.schoolId, context.schoolId), eq(schoolClubMemberships.publicId, publicId!)))
        .limit(1))[0]?.id;
      if (membershipId) {
        await tx.insert(schoolClubRoleHistory).values({
          publicId: randomUUID(),
          schoolId: context.schoolId,
          clubId: club.id,
          membershipId,
          studentId: student.id,
          role: "leader",
          title: parsed.data.leadershipTitle,
          appointedAt: parsed.data.joinedAt,
          appointedBy: context.user.id,
        });
      }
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

export async function reviewClubMembership(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    membershipId: idField,
    decision: z.enum(["active", "rejected"]),
    note: z.string().trim().max(500).transform((value) => value || null),
  }).safeParse({
    membershipId: value(formData, "membershipId"),
    decision: value(formData, "decision"),
    note: value(formData, "note"),
  });
  if (!parsed.success) return { error: "Choose a valid membership and review decision." };
  const result = await db.transaction(async (tx): Promise<ClubActionState> => {
    const [membership] = await tx.select({
      id: schoolClubMemberships.id,
      clubId: schoolClubMemberships.clubId,
      studentId: schoolClubMemberships.studentId,
      status: schoolClubMemberships.status,
    }).from(schoolClubMemberships).where(and(
      eq(schoolClubMemberships.id, parsed.data.membershipId),
      eq(schoolClubMemberships.schoolId, context.schoolId),
    )).for("update").limit(1);
    if (!membership) return { error: "That membership request could not be found." };
    if (membership.status !== "pending") return { error: "Only pending membership requests can be reviewed." };
    if (parsed.data.decision === "active") {
      const [club] = await tx.select({ status: schoolClubs.status, capacity: schoolClubs.maxMembers })
        .from(schoolClubs).where(and(eq(schoolClubs.id, membership.clubId), eq(schoolClubs.schoolId, context.schoolId))).limit(1);
      if (!club || club.status !== "active") return { error: "The club must be active before membership requests can be approved." };
      if (club.capacity !== null) {
        const [activeCount] = await tx.select({ total: count() }).from(schoolClubMemberships).where(and(
          eq(schoolClubMemberships.schoolId, context.schoolId),
          eq(schoolClubMemberships.clubId, membership.clubId),
          eq(schoolClubMemberships.status, "active"),
        ));
        if (Number(activeCount?.total ?? 0) >= club.capacity) return { error: "The club has reached its active member capacity." };
      }
    }
    await tx.update(schoolClubMemberships).set({
      status: parsed.data.decision,
      joinedAt: parsed.data.decision === "active" ? today() : new Date().toISOString().slice(0, 10),
      leftAt: parsed.data.decision === "rejected" ? today() : null,
      reviewedBy: context.user.id,
      reviewedAt: new Date(),
      reviewNote: parsed.data.note,
      updatedBy: context.user.id,
    }).where(and(eq(schoolClubMemberships.id, membership.id), eq(schoolClubMemberships.schoolId, context.schoolId)));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: parsed.data.decision === "active" ? "school_club.member_request_approved" : "school_club.member_request_rejected",
      resourceType: "school_club_membership",
      resourcePublicId: String(membership.id),
      changedFields: ["status", "reviewedBy", "reviewedAt", "reviewNote"],
    });
    return { success: true, message: parsed.data.decision === "active" ? "Membership approved." : "Membership request rejected." };
  });
  if (result.error) return result;
  revalidateClubs();
  return result;
}

export async function transferClubMembership(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({ membershipId: idField, targetClubId: idField }).safeParse({
    membershipId: value(formData, "membershipId"),
    targetClubId: value(formData, "targetClubId"),
  });
  if (!parsed.success) return { error: "Choose a membership and destination club." };
  const result = await db.transaction(async (tx): Promise<ClubActionState> => {
    const [membership] = await tx.select({
      id: schoolClubMemberships.id,
      clubId: schoolClubMemberships.clubId,
      studentId: schoolClubMemberships.studentId,
      status: schoolClubMemberships.status,
    }).from(schoolClubMemberships).where(and(
      eq(schoolClubMemberships.id, parsed.data.membershipId),
      eq(schoolClubMemberships.schoolId, context.schoolId),
    )).for("update").limit(1);
    if (!membership || membership.status !== "active") return { error: "Choose an active membership to transfer." };
    if (membership.clubId === parsed.data.targetClubId) return { error: "The student is already in that club." };
    const [target] = await tx.select({ id: schoolClubs.id, status: schoolClubs.status, capacity: schoolClubs.maxMembers })
      .from(schoolClubs).where(and(eq(schoolClubs.id, parsed.data.targetClubId), eq(schoolClubs.schoolId, context.schoolId))).limit(1);
    if (!target || target.status !== "active") return { error: "Choose an active destination club." };
    if (target.capacity !== null) {
      const [activeCount] = await tx.select({ total: count() }).from(schoolClubMemberships).where(and(
        eq(schoolClubMemberships.schoolId, context.schoolId),
        eq(schoolClubMemberships.clubId, target.id),
        eq(schoolClubMemberships.status, "active"),
      ));
      if (Number(activeCount?.total ?? 0) >= target.capacity) return { error: "The destination club has reached its member capacity." };
    }
    await tx.update(schoolClubMemberships).set({
      clubId: target.id,
      joinedAt: today(),
      leftAt: null,
      updatedBy: context.user.id,
    }).where(and(eq(schoolClubMemberships.id, membership.id), eq(schoolClubMemberships.schoolId, context.schoolId)));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "school_club.member_transferred",
      resourceType: "school_club_membership",
      resourcePublicId: String(membership.id),
      changedFields: ["clubId"],
    });
    return { success: true, message: "Student transferred to the destination club." };
  });
  if (result.error) return result;
  revalidateClubs();
  return result;
}

export async function saveClubMeeting(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    clubId: idField,
    meetingDate: z.string().refine(isCalendarDate),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).transform((value) => value || null),
    venue: z.string().trim().max(255).transform((value) => value || null),
    agenda: z.string().trim().max(5000).transform((value) => value || null),
    objectives: z.string().trim().max(5000).transform((value) => value || null),
  }).safeParse({
    clubId: value(formData, "clubId"),
    meetingDate: value(formData, "meetingDate"),
    startTime: value(formData, "startTime"),
    endTime: value(formData, "endTime"),
    venue: value(formData, "venue"),
    agenda: value(formData, "agenda"),
    objectives: value(formData, "objectives"),
  });
  if (!parsed.success) return { error: "Enter a club, valid date and time, venue, agenda, and objectives." };
  const [club] = await db.select({ id: schoolClubs.id }).from(schoolClubs).where(and(
    eq(schoolClubs.id, parsed.data.clubId), eq(schoolClubs.schoolId, context.schoolId),
  )).limit(1);
  if (!club) return { error: "Choose a club belonging to this school." };
  await db.insert(schoolClubMeetings).values({
    publicId: randomUUID(),
    schoolId: context.schoolId,
    ...parsed.data,
    clubId: club.id,
    createdBy: context.user.id,
    updatedBy: context.user.id,
  });
  revalidateClubs();
  return { success: true, message: "Club meeting scheduled." };
}

export async function saveClubActivity(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    clubId: idField,
    name: z.string().trim().min(3).max(160),
    description: z.string().trim().max(5000).transform((value) => value || null),
    activityDate: z.string().refine(isCalendarDate),
    activityTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).transform((value) => value || null),
    venue: z.string().trim().max(255).transform((value) => value || null),
    estimatedBudget: z.union([z.literal(""), z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number).pipe(z.number().nonnegative())]).transform((value) => value === "" ? "0.00" : String(value)),
  }).safeParse({
    clubId: value(formData, "clubId"),
    name: value(formData, "name"),
    description: value(formData, "description"),
    activityDate: value(formData, "activityDate"),
    activityTime: value(formData, "activityTime"),
    venue: value(formData, "venue"),
    estimatedBudget: value(formData, "estimatedBudget"),
  });
  if (!parsed.success) return { error: "Enter valid activity details, date, venue, and budget." };
  const [club] = await db.select({ id: schoolClubs.id }).from(schoolClubs).where(and(
    eq(schoolClubs.id, parsed.data.clubId), eq(schoolClubs.schoolId, context.schoolId),
  )).limit(1);
  if (!club) return { error: "Choose a club belonging to this school." };
  await db.insert(schoolClubActivities).values({
    publicId: randomUUID(),
    schoolId: context.schoolId,
    clubId: club.id,
    name: parsed.data.name,
    description: parsed.data.description,
    activityDate: parsed.data.activityDate,
    activityTime: parsed.data.activityTime,
    venue: parsed.data.venue,
    estimatedBudget: parsed.data.estimatedBudget,
    createdBy: context.user.id,
    updatedBy: context.user.id,
  });
  revalidateClubs();
  return { success: true, message: "Club activity submitted for approval." };
}

export async function saveClubFinanceTransaction(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    clubId: idField,
    transactionType: z.enum(["budget", "income", "expense"]),
    amount: z.string().regex(/^\d+(\.\d{1,2})?$/).transform(Number).pipe(z.number().positive()),
    category: z.string().trim().min(2).max(80),
    description: z.string().trim().min(2).max(500),
    receiptNumber: z.string().trim().max(40).transform((value) => value || null),
    transactionDate: z.string().refine(isCalendarDate),
  }).safeParse({
    clubId: value(formData, "clubId"),
    transactionType: value(formData, "transactionType"),
    amount: value(formData, "amount"),
    category: value(formData, "category"),
    description: value(formData, "description"),
    receiptNumber: value(formData, "receiptNumber"),
    transactionDate: value(formData, "transactionDate"),
  });
  if (!parsed.success) return { error: "Enter valid club, amount, category, description, and transaction date." };
  const [club] = await db.select({ id: schoolClubs.id }).from(schoolClubs).where(and(
    eq(schoolClubs.id, parsed.data.clubId), eq(schoolClubs.schoolId, context.schoolId),
  )).limit(1);
  if (!club) return { error: "Choose a club belonging to this school." };
  await db.insert(schoolClubFinanceTransactions).values({
    publicId: randomUUID(),
    schoolId: context.schoolId,
    clubId: club.id,
    transactionType: parsed.data.transactionType,
    amount: String(parsed.data.amount),
    category: parsed.data.category,
    description: parsed.data.description,
    receiptNumber: parsed.data.receiptNumber,
    transactionDate: parsed.data.transactionDate,
    recordedBy: context.user.id,
  });
  revalidateClubs();
  return { success: true, message: "Club finance transaction recorded." };
}

export async function publishClubAnnouncement(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    clubId: idField,
    title: z.string().trim().min(3).max(160),
    message: z.string().trim().min(3).max(12000),
    notifyParents: z.enum(["true", "false"]).transform((value) => value === "true"),
  }).safeParse({
    clubId: value(formData, "clubId"),
    title: value(formData, "title"),
    message: value(formData, "message"),
    notifyParents: value(formData, "notifyParents") || "false",
  });
  if (!parsed.success) return { error: "Enter a club, title, and announcement message." };
  const [club] = await db.select({ id: schoolClubs.id }).from(schoolClubs).where(and(
    eq(schoolClubs.id, parsed.data.clubId), eq(schoolClubs.schoolId, context.schoolId),
  )).limit(1);
  if (!club) return { error: "Choose a club belonging to this school." };
  await db.insert(schoolClubAnnouncements).values({
    publicId: randomUUID(),
    schoolId: context.schoolId,
    clubId: club.id,
    title: parsed.data.title,
    message: parsed.data.message,
    notifyParents: parsed.data.notifyParents,
    status: "published",
    publishedAt: new Date(),
    createdBy: context.user.id,
  });
  revalidateClubs();
  return { success: true, message: "Club announcement published." };
}

export async function updateClubMembership(_state: ClubActionState, formData: FormData): Promise<ClubActionState> {
  const context = await requireSchoolPermission("clubs.manage");
  const parsed = z.object({
    membershipId: idField,
    status: z.enum(["pending", "active", "rejected", "withdrawn", "inactive"]),
    leadershipTitle: z.string().trim().max(80).transform((title) => title || null),
  }).safeParse({
    membershipId: value(formData, "membershipId"),
    status: value(formData, "status"),
    leadershipTitle: value(formData, "leadershipTitle"),
  });
  if (!parsed.success) return { error: "Choose a valid membership status and leadership title." };
  const [membership] = await db.select({
    id: schoolClubMemberships.id,
    clubId: schoolClubMemberships.clubId,
    studentId: schoolClubMemberships.studentId,
    status: schoolClubMemberships.status,
    leadershipTitle: schoolClubMemberships.leadershipTitle,
  })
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
      role: parsed.data.status === "active" ? (parsed.data.leadershipTitle ? "leader" : "member") : "member",
      leftAt: ["inactive", "withdrawn", "rejected"].includes(parsed.data.status) ? today() : null,
      updatedBy: context.user.id,
    }).where(and(eq(schoolClubMemberships.id, membership.id), eq(schoolClubMemberships.schoolId, context.schoolId)));
    if (membership.leadershipTitle !== parsed.data.leadershipTitle) {
      await tx.update(schoolClubRoleHistory).set({ endedAt: today(), reason: parsed.data.status === "active" ? "Role changed" : "Role ended" })
        .where(and(
          eq(schoolClubRoleHistory.schoolId, context.schoolId),
          eq(schoolClubRoleHistory.membershipId, membership.id),
          isNull(schoolClubRoleHistory.endedAt),
        ));
      if (parsed.data.status === "active" && parsed.data.leadershipTitle) {
        await tx.insert(schoolClubRoleHistory).values({
          publicId: randomUUID(),
          schoolId: context.schoolId,
          clubId: membership.clubId,
          membershipId: membership.id,
          studentId: membership.studentId,
          role: "leader",
          title: parsed.data.leadershipTitle,
          appointedAt: today(),
          appointedBy: context.user.id,
        });
      }
    }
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
