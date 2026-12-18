"use server";

import { createHash, randomUUID } from "node:crypto";
import { and, count, eq, inArray, isNotNull, ne, or } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  academicHolidays,
  academicTerms,
  academicYears,
  auditLogs,
  classRooms,
  classRoutineBlocks,
  classRoutines,
  classLevels,
  classSections,
  classSectionSubjectTeachers,
  classSubjects,
  examClasses,
  examinations,
  schools,
  schoolBranches,
  studentAcademicEvents,
  studentEnrollments,
  students,
  subjects,
  teachers,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { createEnrollmentFeeInvoices } from "@/lib/automatic-fee-invoicing";
import { refreshOpenPerStudentSubscriptionInvoice } from "@/lib/subscription-billing";
import { getBranchCapacityError } from "@/lib/subscription-entitlements";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { getSectionSubjectTeacherScopeError } from "@/lib/subject-teacher-policy";
import { schoolAcademicYearsCacheTag } from "@/lib/academic-year-selection";
import { schoolCalendarEventsCacheTag } from "@/lib/school-calendar";
import {
  canReceiveEnrollmentOperation,
  canTransitionAcademicYear,
  enrollmentOperationTypes,
  isCalendarDate,
  isDateRangeWithin,
  doTimeRangesOverlap,
  findTimetableConflict,
  isValidDateRange,
  isValidEnrollmentOperation,
  isValidTimeRange,
  type TimetableSlot,
} from "@/lib/academic-policy";
import { generateTimetable } from "@/lib/timetable-generator";
import type { AcademicActionState } from "./actions";

const idField = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe());
const optionalIdField = z.union([z.literal(""), idField]).transform((value) =>
  value === "" ? null : value,
);
const dateField = z.string().refine(isCalendarDate);
const MAX_SECTION_CAPACITY = 4_294_967_295;
const requiredText = (max: number) => z.string().trim().min(1).max(max);

function readFormValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readRecordId(formData: FormData): number | null | undefined {
  const value = formData.get("recordId");
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const result = idField.safeParse(value);
  return result.success ? result.data : undefined;
}

export type TimetablePreviewEntry = {
  classSubjectId: number;
  subjectName: string;
  openSlotId: number;
  dayOfWeek: number;
  startsAt: string;
  endsAt: string;
  doubleGroupKey: string | null;
};

export type TimetableGenerationActionState = AcademicActionState & {
  preview?: {
    sectionId: number;
    complete: boolean;
    entries: TimetablePreviewEntry[];
    unplaced: { classSubjectId: number; subjectName: string; count: number }[];
    searchLimitReached: boolean;
    token: string;
  };
};

function revalidateTeacherProfiles() {
  revalidatePath("/admin/academics/teachers/[teacherPublicId]", "page");
}

async function writeAudit(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  context: Awaited<ReturnType<typeof requireSchoolPermission>>,
  action: string,
  resourceType: string,
  resourcePublicId: string,
  changedFields: string[],
) {
  await tx.insert(auditLogs).values({
    schoolId: context.schoolId,
    actorUserId: context.user.id,
    action,
    resourceType,
    resourcePublicId,
    changedFields,
  });
}

function fallsInsideDoublePeriodGap(
  candidate: Pick<TimetableSlot, "classSectionId" | "dayOfWeek" | "startsAt" | "endsAt">,
  routines: readonly {
    classSectionId: number;
    dayOfWeek: number;
    startsAt: string;
    endsAt: string;
    doubleGroupId: string | null;
  }[],
): boolean {
  const grouped = new Map<string, typeof routines[number][]>();
  for (const routine of routines) {
    if (routine.doubleGroupId === null) continue;
    const key = `${routine.classSectionId}:${routine.doubleGroupId}`;
    grouped.set(key, [...(grouped.get(key) ?? []), routine]);
  }

  for (const pair of grouped.values()) {
    if (pair.length !== 2 || pair.some((routine) => routine.classSectionId !== candidate.classSectionId)) {
      continue;
    }
    const [first, second] = [...pair].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (
      first.dayOfWeek === candidate.dayOfWeek &&
      second.dayOfWeek === candidate.dayOfWeek &&
      candidate.startsAt >= first.endsAt &&
      candidate.endsAt <= second.startsAt
    ) {
      return true;
    }
  }
  return false;
}

export async function setAcademicYearStatus(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = z
    .object({
      academicYearId: idField,
      status: z.enum(["active", "archived"]),
    })
    .safeParse({
      academicYearId: readFormValue(formData, "academicYearId"),
      status: readFormValue(formData, "status"),
    });
  if (!result.success) return { error: "Choose an academic year and a valid action." };

  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return "year-not-found";

    const [year] = await tx
      .select({
        id: academicYears.id,
        publicId: academicYears.publicId,
        status: academicYears.status,
      })
      .from(academicYears)
      .where(
        and(
          eq(academicYears.id, result.data.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!year) return "year-not-found";
    if (!canTransitionAcademicYear(year.status, result.data.status)) return "invalid-transition";

    if (result.data.status === "active") {
      const [activeYear] = await tx
        .select({ id: academicYears.id })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.schoolId, context.schoolId),
            eq(academicYears.status, "active"),
            ne(academicYears.id, year.id),
          ),
        )
        .for("update")
        .limit(1);
      if (activeYear) {
        const [currentEnrollments] = await tx
          .select({ total: count() })
          .from(studentEnrollments)
          .where(
            and(
              eq(studentEnrollments.schoolId, context.schoolId),
              eq(studentEnrollments.academicYearId, activeYear.id),
              eq(studentEnrollments.status, "enrolled"),
            ),
          );
        if (Number(currentEnrollments.total) > 0) return "current-year-has-enrollments";
      }
      await tx
        .update(academicYears)
        .set({ status: "planned" })
        .where(
          and(
            eq(academicYears.schoolId, context.schoolId),
            eq(academicYears.status, "active"),
            ne(academicYears.id, year.id),
          ),
        );
    }
    if (result.data.status === "archived") {
      const [currentEnrollments] = await tx
        .select({ total: count() })
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.academicYearId, year.id),
            eq(studentEnrollments.status, "enrolled"),
          ),
        );
      if (Number(currentEnrollments.total) > 0) return "current-year-has-enrollments";
    }
    await tx
      .update(academicYears)
      .set({ status: result.data.status })
      .where(and(eq(academicYears.id, year.id), eq(academicYears.schoolId, context.schoolId)));
    await writeAudit(
      tx,
      context,
      `academic.year.${result.data.status}`,
      "academic_year",
      year.publicId,
      ["status"],
    );
    return "updated";
  });

  if (outcome === "year-not-found") return { error: "Choose an academic year belonging to your school." };
  if (outcome === "invalid-transition") {
    return { error: "Archived academic years cannot be changed; choose a planned or active year." };
  }
  if (outcome === "current-year-has-enrollments") {
    return { error: "Finish or transfer all current student enrollments before changing or archiving this year." };
  }
  updateTag(schoolAcademicYearsCacheTag(context.schoolId));
  revalidatePath("/admin/academics");
  return { success: true };
}

const branchSchema = z.object({
  name: requiredText(120),
  code: z.string().trim().min(1).max(30).transform((value) => value.toUpperCase()),
  contactNumber: z.string().trim().max(40),
  email: z.union([z.literal(""), z.string().trim().email().max(320)]),
  address: z.string().trim().max(1000),
});

export async function createSchoolBranch(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (recordId === undefined) return { error: "Invalid branch." };
  const result = branchSchema.safeParse({
    name: readFormValue(formData, "name"),
    code: readFormValue(formData, "code"),
    contactNumber: readFormValue(formData, "contactNumber"),
    email: readFormValue(formData, "email"),
    address: readFormValue(formData, "address"),
  });
  if (!result.success) return { error: "Enter a branch name, short code, and valid contact details." };
  if (recordId === null) {
    const capacityError = await getBranchCapacityError(context.schoolId);
    if (capacityError) return { error: capacityError };
  }

  const publicId = randomUUID();
  try {
    const outcome = await db.transaction(async (tx) => {
      if (recordId !== null) {
        const [branch] = await tx
          .select({ id: schoolBranches.id, publicId: schoolBranches.publicId })
          .from(schoolBranches)
          .where(and(eq(schoolBranches.id, recordId), eq(schoolBranches.schoolId, context.schoolId)))
          .for("update")
          .limit(1);
        if (!branch) return "branch-not-found";

        await tx
          .update(schoolBranches)
          .set({
            ...result.data,
            contactNumber: result.data.contactNumber || null,
            email: result.data.email || null,
            address: result.data.address || null,
          })
          .where(and(eq(schoolBranches.id, recordId), eq(schoolBranches.schoolId, context.schoolId)));
        await writeAudit(tx, context, "academic.branch.updated", "school_branch", branch.publicId, [
          "name",
          "code",
          "contactNumber",
          "email",
          "address",
        ]);
        return "updated";
      }

      await tx.insert(schoolBranches).values({
        publicId,
        schoolId: context.schoolId,
        ...result.data,
        contactNumber: result.data.contactNumber || null,
        email: result.data.email || null,
        address: result.data.address || null,
      });
      await writeAudit(tx, context, "academic.branch.created", "school_branch", publicId, [
        "name",
        "code",
        "contactNumber",
        "email",
        "address",
      ]);
      return "created";
    });
    if (outcome === "branch-not-found") return { error: "Branch was not found in this school." };
  } catch (error) {
    if (isDuplicateEntryError(error)) return { error: "A branch with that name or code already exists." };
    throw error;
  }

  revalidatePath("/admin/academics");
  return { success: true };
}

export async function setSchoolBranchStatus(formData: FormData): Promise<void> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = z
    .object({
      branchId: idField,
      status: z.enum(["active", "inactive"]),
    })
    .safeParse({
      branchId: readFormValue(formData, "branchId"),
      status: readFormValue(formData, "status"),
    });
  if (!result.success) throw new Error("Invalid branch status request.");

  await db.transaction(async (tx) => {
    const [branch] = await tx
      .select({
        id: schoolBranches.id,
        publicId: schoolBranches.publicId,
        status: schoolBranches.status,
      })
      .from(schoolBranches)
      .where(
        and(
          eq(schoolBranches.id, result.data.branchId),
          eq(schoolBranches.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!branch) throw new Error("Branch was not found in this school.");
    if (branch.status === result.data.status) return;

    if (result.data.status === "inactive") {
      const [classes] = await tx
        .select({ total: count() })
        .from(classLevels)
        .where(
          and(eq(classLevels.schoolId, context.schoolId), eq(classLevels.branchId, branch.id)),
        );
      const [subjectsCount] = await tx
        .select({ total: count() })
        .from(subjects)
        .where(and(eq(subjects.schoolId, context.schoolId), eq(subjects.branchId, branch.id)));
      const [teachersCount] = await tx
        .select({ total: count() })
        .from(teachers)
        .where(and(eq(teachers.schoolId, context.schoolId), eq(teachers.branchId, branch.id)));
      const [rooms] = await tx
        .select({ total: count() })
        .from(classRooms)
        .where(and(eq(classRooms.schoolId, context.schoolId), eq(classRooms.branchId, branch.id)));
      if (
        Number(classes.total) + Number(subjectsCount.total) +
          Number(teachersCount.total) + Number(rooms.total) >
        0
      ) {
        throw new Error("Move or remove this branch's academic records before deactivating it.");
      }
    }

    await tx
      .update(schoolBranches)
      .set({ status: result.data.status })
      .where(and(eq(schoolBranches.id, branch.id), eq(schoolBranches.schoolId, context.schoolId)));
    await writeAudit(
      tx,
      context,
      `academic.branch.${result.data.status}`,
      "school_branch",
      branch.publicId,
      ["status"],
    );
  });

  revalidatePath("/admin/academics");
}

const classRoomSchema = z.object({
  branchId: idField,
  roomNumber: requiredText(80),
  capacity: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .refine((value) => Number.isSafeInteger(value) && value <= 4_294_967_295),
  location: z.string().trim().max(255),
});

export async function createClassRoom(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (recordId === undefined) return { error: "Invalid classroom." };
  const result = classRoomSchema.safeParse({
    branchId: readFormValue(formData, "branchId"),
    roomNumber: readFormValue(formData, "roomNumber"),
    capacity: readFormValue(formData, "capacity"),
    location: readFormValue(formData, "location"),
  });
  if (!result.success) return { error: "Enter a room number, a positive capacity, and valid details." };

  const [branch] = await db
    .select({ id: schoolBranches.id })
    .from(schoolBranches)
    .where(
      and(
        eq(schoolBranches.id, result.data.branchId),
        eq(schoolBranches.schoolId, context.schoolId),
        eq(schoolBranches.status, "active"),
      ),
    )
    .limit(1);
  if (!branch) return { error: "Choose an active branch belonging to your school." };

  const publicId = randomUUID();
  try {
    const outcome = await db.transaction(async (tx) => {
      if (recordId !== null) {
        const [room] = await tx
          .select({ id: classRooms.id, publicId: classRooms.publicId, branchId: classRooms.branchId })
          .from(classRooms)
          .where(and(eq(classRooms.id, recordId), eq(classRooms.schoolId, context.schoolId)))
          .for("update")
          .limit(1);
        if (!room) return "room-not-found";

        if (room.branchId !== result.data.branchId) {
          const [routineCount] = await tx
            .select({ total: count() })
            .from(classRoutines)
            .where(and(eq(classRoutines.schoolId, context.schoolId), eq(classRoutines.classRoomId, recordId)));
          if (Number(routineCount.total) > 0) return "room-has-routines";
        }

        await tx
          .update(classRooms)
          .set({
            branchId: result.data.branchId,
            roomNumber: result.data.roomNumber,
            capacity: result.data.capacity,
            location: result.data.location || null,
          })
          .where(and(eq(classRooms.id, recordId), eq(classRooms.schoolId, context.schoolId)));
        await writeAudit(tx, context, "academic.classroom.updated", "class_room", room.publicId, [
          "branchId",
          "roomNumber",
          "capacity",
          "location",
        ]);
        return "updated";
      }

      await tx.insert(classRooms).values({
        publicId,
        schoolId: context.schoolId,
        branchId: result.data.branchId,
        roomNumber: result.data.roomNumber,
        capacity: result.data.capacity,
        location: result.data.location || null,
      });
      await writeAudit(tx, context, "academic.classroom.created", "class_room", publicId, [
        "branchId",
        "roomNumber",
        "capacity",
        "location",
      ]);
      return "created";
    });
    if (outcome === "room-not-found") return { error: "Classroom was not found in this school." };
    if (outcome === "room-has-routines") {
      return { error: "A classroom's branch cannot be changed while it is used in the timetable." };
    }
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "That room number already exists at this branch." };
    }
    throw error;
  }

  revalidatePath("/admin/academics");
  return { success: true };
}

const classRoutineSchema = z
  .object({
    sectionId: idField,
    classSubjectId: idField,
    classRoomId: optionalIdField,
    dayOfWeek: z.string().regex(/^[1-7]$/).transform(Number),
    startsAt: z.string(),
    endsAt: z.string(),
  })
  .refine((value) => isValidTimeRange(value.startsAt, value.endsAt), {
    path: ["endsAt"],
  });

type TimetableBuildResult =
  | { error: string }
  | {
    sectionId: number;
    subjectNames: Map<number, string>;
    openPeriodLabels: Map<number, string>;
    result: ReturnType<typeof generateTimetable>;
  };

async function buildTimetablePreview(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  schoolId: number,
  sectionId: number,
): Promise<TimetableBuildResult> {
  const [section] = await tx
    .select({
      id: classSections.id,
      classLevelId: classSections.classLevelId,
      academicYearId: classSections.academicYearId,
      yearStatus: academicYears.status,
    })
    .from(classSections)
    .innerJoin(classLevels, and(
      eq(classLevels.id, classSections.classLevelId),
      eq(classLevels.schoolId, schoolId),
    ))
    .innerJoin(academicYears, and(
      eq(academicYears.id, classSections.academicYearId),
      eq(academicYears.schoolId, schoolId),
    ))
    .where(and(
      eq(classSections.id, sectionId),
      eq(classSections.schoolId, schoolId),
    ))
    .limit(1);
  if (!section) return { error: "Choose a class section belonging to your school." };
  if (section.yearStatus === "archived") {
    return { error: "Archived academic years cannot generate timetables." };
  }

  const assignments = await tx
    .select({
      id: classSubjects.id,
      subjectName: subjects.name,
      weeklyLessons: classSubjects.weeklyLessons,
      doubleLessonsPerWeek: classSubjects.doubleLessonsPerWeek,
      teacherId: classSubjects.teacherId,
    })
    .from(classSubjects)
    .innerJoin(subjects, and(
      eq(subjects.id, classSubjects.subjectId),
      eq(subjects.schoolId, schoolId),
    ))
    .where(and(
      eq(classSubjects.schoolId, schoolId),
      eq(classSubjects.classLevelId, section.classLevelId),
    ));
  const subjectNames = new Map(assignments.map((assignment) => [
    assignment.id,
    assignment.subjectName,
  ]));
  const configuredAssignments = assignments.filter((assignment) => assignment.weeklyLessons > 0);
  if (configuredAssignments.length === 0) {
    return { error: "Set at least one subject's Lessons per week before generating a timetable." };
  }

  const routineRows = await tx
    .select({
      classSectionId: classRoutines.classSectionId,
      classSubjectId: classRoutines.classSubjectId,
      classRoomId: classRoutines.classRoomId,
      dayOfWeek: classRoutines.dayOfWeek,
      startsAt: classRoutines.startsAt,
      endsAt: classRoutines.endsAt,
      doubleGroupId: classRoutines.doubleGroupId,
      teacherId: classSubjects.teacherId,
    })
    .from(classRoutines)
    .innerJoin(classSubjects, and(
      eq(classSubjects.id, classRoutines.classSubjectId),
      eq(classSubjects.schoolId, schoolId),
    ))
    .innerJoin(classSections, and(
      eq(classSections.id, classRoutines.classSectionId),
      eq(classSections.schoolId, schoolId),
      eq(classSections.academicYearId, section.academicYearId),
    ))
    .where(eq(classRoutines.schoolId, schoolId));
  const sectionTeacherRows = await tx
    .select({
      classSectionId: classSectionSubjectTeachers.classSectionId,
      classSubjectId: classSectionSubjectTeachers.classSubjectId,
      teacherId: classSectionSubjectTeachers.teacherId,
    })
    .from(classSectionSubjectTeachers)
    .innerJoin(classSections, and(
      eq(classSections.id, classSectionSubjectTeachers.classSectionId),
      eq(classSections.schoolId, schoolId),
      eq(classSections.academicYearId, section.academicYearId),
    ))
    .where(eq(classSectionSubjectTeachers.schoolId, schoolId));
  const teacherIdsBySectionSubject = new Map<string, number[]>();
  for (const assignment of sectionTeacherRows) {
    const key = `${assignment.classSectionId}:${assignment.classSubjectId}`;
    const ids = teacherIdsBySectionSubject.get(key) ?? [];
    ids.push(assignment.teacherId);
    teacherIdsBySectionSubject.set(key, ids);
  }

  const sectionBlocks = await tx
    .select({
      id: classRoutineBlocks.id,
      blockType: classRoutineBlocks.blockType,
      label: classRoutineBlocks.label,
      dayOfWeek: classRoutineBlocks.dayOfWeek,
      startsAt: classRoutineBlocks.startsAt,
      endsAt: classRoutineBlocks.endsAt,
    })
    .from(classRoutineBlocks)
    .where(and(
      eq(classRoutineBlocks.schoolId, schoolId),
      eq(classRoutineBlocks.classSectionId, section.id),
    ));
  const openBlocks = sectionBlocks.filter((block) => block.blockType === "free_period");
  const openPeriodLabels = new Map(openBlocks.map((block) => [block.id, block.label]));
  const fixedBlocks: TimetableSlot[] = sectionBlocks
    .filter((block) => block.blockType !== "free_period")
    .map((block) => ({
      classSectionId: section.id,
      classSubjectId: null,
      classRoomId: null,
      teacherIds: [],
      dayOfWeek: block.dayOfWeek,
      startsAt: block.startsAt,
      endsAt: block.endsAt,
    }));
  const existingSlots: TimetableSlot[] = [
    ...routineRows.map((routine) => ({
      classSectionId: routine.classSectionId,
      classSubjectId: routine.classSubjectId,
      classRoomId: routine.classRoomId,
      teacherIds: [...new Set([
        ...(routine.teacherId === null ? [] : [routine.teacherId]),
        ...(teacherIdsBySectionSubject.get(
          `${routine.classSectionId}:${routine.classSubjectId}`,
        ) ?? []),
      ])],
      dayOfWeek: routine.dayOfWeek,
      startsAt: routine.startsAt,
      endsAt: routine.endsAt,
    })),
    ...fixedBlocks,
  ];
  const scheduledCounts = new Map<number, number>();
  const scheduledDoubleGroupCounts = new Map<string, {
    classSectionId: number;
    classSubjectId: number;
    count: number;
  }>();
  for (const routine of routineRows) {
    if (routine.classSectionId === section.id) {
      scheduledCounts.set(
        routine.classSubjectId,
        (scheduledCounts.get(routine.classSubjectId) ?? 0) + 1,
      );
    }
    if (routine.classSectionId === section.id && routine.doubleGroupId !== null) {
      const key = `${routine.classSectionId}:${routine.doubleGroupId}`;
      const group = scheduledDoubleGroupCounts.get(key) ?? {
        classSectionId: routine.classSectionId,
        classSubjectId: routine.classSubjectId,
        count: 0,
      };
      group.count += 1;
      scheduledDoubleGroupCounts.set(key, group);
    }
  }
  const scheduledDoubleCounts = new Map<number, number>();
  for (const group of scheduledDoubleGroupCounts.values()) {
    if (group.count !== 2) {
      return {
        error: "An existing double period is incomplete. Undo its generated timetable batch before generating again.",
      };
    }
    if (group.classSectionId === section.id) {
      scheduledDoubleCounts.set(
        group.classSubjectId,
        (scheduledDoubleCounts.get(group.classSubjectId) ?? 0) + 1,
      );
    }
  }
  const requirements = configuredAssignments.map((assignment) => ({
    classSubjectId: assignment.id,
    weeklyLessons: assignment.weeklyLessons,
    scheduledLessons: scheduledCounts.get(assignment.id) ?? 0,
    doubleLessonsPerWeek: assignment.doubleLessonsPerWeek,
    scheduledDoubleLessons: scheduledDoubleCounts.get(assignment.id) ?? 0,
    teacherIds: [...new Set([
      ...(assignment.teacherId === null ? [] : [assignment.teacherId]),
      ...(teacherIdsBySectionSubject.get(`${section.id}:${assignment.id}`) ?? []),
    ])],
  }));
  const invalidDoubleRequirement = requirements.find((requirement) =>
    requirement.doubleLessonsPerWeek * 2 > requirement.weeklyLessons ||
    Math.max(0, requirement.doubleLessonsPerWeek - requirement.scheduledDoubleLessons) * 2 >
      Math.max(0, requirement.weeklyLessons - requirement.scheduledLessons),
  );
  if (invalidDoubleRequirement) {
    const subjectName = subjectNames.get(invalidDoubleRequirement.classSubjectId) ?? "A subject";
    return {
      error: `${subjectName} has existing lessons that leave too few periods for its configured double periods. Adjust the weekly targets or existing timetable first.`,
    };
  }
  const result = generateTimetable({
    classSectionId: section.id,
    requirements,
    openSlots: openBlocks.map((block) => ({
      id: block.id,
      dayOfWeek: block.dayOfWeek,
      startsAt: block.startsAt,
      endsAt: block.endsAt,
    })),
    existingSlots,
  });

  return { sectionId: section.id, subjectNames, openPeriodLabels, result };
}

function timetablePreviewToken(
  sectionId: number,
  entries: readonly TimetablePreviewEntry[],
): string {
  return createHash("sha256")
    .update(JSON.stringify({ sectionId, entries }))
    .digest("hex");
}

function toTimetablePreview(
  build: Exclude<TimetableBuildResult, { error: string }>,
): TimetableGenerationActionState["preview"] {
  const entries = build.result.entries.map((entry) => ({
    classSubjectId: entry.classSubjectId,
    subjectName: build.subjectNames.get(entry.classSubjectId) ?? "Subject",
    openSlotId: entry.openSlotId,
    dayOfWeek: entry.dayOfWeek,
    startsAt: entry.startsAt,
    endsAt: entry.endsAt,
    doubleGroupKey: entry.doubleGroupKey,
  }));
  return {
    sectionId: build.sectionId,
    complete: build.result.complete,
    entries,
    unplaced: build.result.unplaced.map((requirement) => ({
      ...requirement,
      subjectName: build.subjectNames.get(requirement.classSubjectId) ?? "Subject",
    })),
    searchLimitReached: build.result.searchLimitReached,
    token: timetablePreviewToken(build.sectionId, entries),
  };
}

export async function generateTimetablePreview(
  _previousState: TimetableGenerationActionState,
  formData: FormData,
): Promise<TimetableGenerationActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const sectionResult = idField.safeParse(readFormValue(formData, "sectionId"));
  if (!sectionResult.success) return { error: "Choose a valid class section." };

  const build = await db.transaction((tx) =>
    buildTimetablePreview(tx, context.schoolId, sectionResult.data),
  );
  if ("error" in build) return { error: build.error };
  return { preview: toTimetablePreview(build) };
}

export async function publishGeneratedTimetable(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const parsed = z.object({
    sectionId: idField,
    previewToken: z.string().regex(/^[a-f0-9]{64}$/),
  }).safeParse({
    sectionId: readFormValue(formData, "sectionId"),
    previewToken: readFormValue(formData, "previewToken"),
  });
  if (!parsed.success) return { error: "Generate a valid timetable preview before publishing." };

  const batchId = randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return { error: "The school record could not be verified." };

    const build = await buildTimetablePreview(tx, context.schoolId, parsed.data.sectionId);
    if ("error" in build) return { error: build.error };
    const preview = toTimetablePreview(build);
    if (preview?.token !== parsed.data.previewToken) {
      return { error: "The timetable changed after preview. Generate a fresh preview and review it." };
    }
    if (!build.result.complete) {
      return { error: "Some lessons cannot fit into the available periods. Adjust the setup before publishing." };
    }
    if (build.result.entries.length === 0) {
      return { error: "There are no missing lessons to publish." };
    }

    const openSlotIds = [...new Set(build.result.entries.map((entry) => entry.openSlotId))];
    const lockedBlocks = await tx
      .select({ id: classRoutineBlocks.id })
      .from(classRoutineBlocks)
      .where(and(
        eq(classRoutineBlocks.schoolId, context.schoolId),
        eq(classRoutineBlocks.classSectionId, parsed.data.sectionId),
        eq(classRoutineBlocks.blockType, "free_period"),
        inArray(classRoutineBlocks.id, openSlotIds),
      ))
      .for("update");
    if (lockedBlocks.length !== openSlotIds.length) {
      return { error: "An available period changed after preview. Generate a fresh preview." };
    }

    const openSlotLabels = new Map(openSlotIds.map((id) => [
      id,
      build.openPeriodLabels.get(id) ?? "Free period",
    ]));
    await tx
      .delete(classRoutineBlocks)
      .where(and(
        eq(classRoutineBlocks.schoolId, context.schoolId),
        eq(classRoutineBlocks.classSectionId, parsed.data.sectionId),
        inArray(classRoutineBlocks.id, openSlotIds),
      ));

    const doubleGroupIds = new Map<string, string>();
    for (const entry of build.result.entries) {
      const publicId = randomUUID();
      let doubleGroupId: string | null = null;
      if (entry.doubleGroupKey !== null) {
        doubleGroupId = doubleGroupIds.get(entry.doubleGroupKey) ?? randomUUID();
        doubleGroupIds.set(entry.doubleGroupKey, doubleGroupId);
      }
      await tx.insert(classRoutines).values({
        publicId,
        schoolId: context.schoolId,
        classSectionId: parsed.data.sectionId,
        classSubjectId: entry.classSubjectId,
        classRoomId: entry.classRoomId,
        generationBatchId: batchId,
        doubleGroupId,
        sourceFreePeriodLabel: openSlotLabels.get(entry.openSlotId) ?? "Free period",
        dayOfWeek: entry.dayOfWeek,
        startsAt: entry.startsAt,
        endsAt: entry.endsAt,
      });
      await writeAudit(
        tx,
        context,
        "academic.class_routine.generated",
        "class_routine",
        publicId,
        ["classSectionId", "classSubjectId", "dayOfWeek", "startsAt", "endsAt"],
      );
    }

    return { count: build.result.entries.length };
  });
  if ("error" in outcome) return { error: outcome.error };

  revalidatePath("/admin/academics");
  revalidatePath("/portal/student");
  revalidatePath("/portal/teacher");
  return {
    success: true,
    message: `Published ${outcome.count} generated lesson${outcome.count === 1 ? "" : "s"}.`,
  };
}

export async function rollbackGeneratedTimetable(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const parsed = z.object({
    sectionId: idField,
    batchId: z.string().uuid(),
  }).safeParse({
    sectionId: readFormValue(formData, "sectionId"),
    batchId: readFormValue(formData, "batchId"),
  });
  if (!parsed.success) return { error: "Choose a valid generated timetable batch." };

  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return { error: "The school record could not be verified." };

    const [section] = await tx
      .select({ id: classSections.id, yearStatus: academicYears.status })
      .from(classSections)
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSections.id, parsed.data.sectionId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .for("update")
      .limit(1);
    if (!section) return { error: "Choose a class section belonging to your school." };
    if (section.yearStatus === "archived") {
      return { error: "Archived academic years cannot change their timetables." };
    }

    const generatedRoutines = await tx
      .select({
        id: classRoutines.id,
        publicId: classRoutines.publicId,
        dayOfWeek: classRoutines.dayOfWeek,
        startsAt: classRoutines.startsAt,
        endsAt: classRoutines.endsAt,
        sourceFreePeriodLabel: classRoutines.sourceFreePeriodLabel,
      })
      .from(classRoutines)
      .where(and(
        eq(classRoutines.schoolId, context.schoolId),
        eq(classRoutines.classSectionId, section.id),
        eq(classRoutines.generationBatchId, parsed.data.batchId),
      ))
      .for("update");
    if (generatedRoutines.length === 0) {
      return { error: "That generated timetable batch is no longer available to undo." };
    }

    await tx
      .delete(classRoutines)
      .where(and(
        eq(classRoutines.schoolId, context.schoolId),
        eq(classRoutines.classSectionId, section.id),
        eq(classRoutines.generationBatchId, parsed.data.batchId),
      ));
    for (const routine of generatedRoutines) {
      const publicId = randomUUID();
      await tx.insert(classRoutineBlocks).values({
        publicId,
        schoolId: context.schoolId,
        classSectionId: section.id,
        blockType: "free_period",
        label: routine.sourceFreePeriodLabel ?? "Free period",
        dayOfWeek: routine.dayOfWeek,
        startsAt: routine.startsAt,
        endsAt: routine.endsAt,
      });
      await writeAudit(
        tx,
        context,
        "academic.class_routine.generation_rolled_back",
        "class_routine",
        routine.publicId,
        ["generationBatchId"],
      );
    }

    return { count: generatedRoutines.length };
  });
  if ("error" in outcome) return { error: outcome.error };

  revalidatePath("/admin/academics");
  revalidatePath("/portal/student");
  revalidatePath("/portal/teacher");
  return {
    success: true,
    message: `Undid ${outcome.count} generated lesson${outcome.count === 1 ? "" : "s"} and restored their free periods.`,
  };
}

export async function createClassRoutine(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (recordId === undefined) return { error: "Invalid class routine." };
  const result = classRoutineSchema.safeParse({
    sectionId: readFormValue(formData, "sectionId"),
    classSubjectId: readFormValue(formData, "classSubjectId"),
    classRoomId: readFormValue(formData, "classRoomId"),
    dayOfWeek: readFormValue(formData, "dayOfWeek"),
    startsAt: readFormValue(formData, "startsAt"),
    endsAt: readFormValue(formData, "endsAt"),
  });
  if (!result.success) return { error: "Choose the class details and enter a valid time period." };

  const publicId = randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return "school-not-found";

    const [existingRoutine] =
      recordId === null
        ? []
        : await tx
            .select({
              id: classRoutines.id,
              publicId: classRoutines.publicId,
              classSectionId: classRoutines.classSectionId,
              dayOfWeek: classRoutines.dayOfWeek,
              startsAt: classRoutines.startsAt,
              endsAt: classRoutines.endsAt,
              generationBatchId: classRoutines.generationBatchId,
              doubleGroupId: classRoutines.doubleGroupId,
              sourceFreePeriodLabel: classRoutines.sourceFreePeriodLabel,
            })
            .from(classRoutines)
            .where(and(eq(classRoutines.id, recordId), eq(classRoutines.schoolId, context.schoolId)))
            .for("update")
            .limit(1);
    if (recordId !== null && !existingRoutine) return "routine-not-found";
    if (existingRoutine?.doubleGroupId !== null && existingRoutine?.doubleGroupId !== undefined) {
      return "paired-routine-immutable";
    }

    const [section] = await tx
      .select({
        id: classSections.id,
        classLevelId: classSections.classLevelId,
        academicYearId: classSections.academicYearId,
        branchId: classLevels.branchId,
        yearStatus: academicYears.status,
      })
      .from(classSections)
      .innerJoin(classLevels, eq(classSections.classLevelId, classLevels.id))
      .innerJoin(academicYears, eq(classSections.academicYearId, academicYears.id))
      .where(
        and(
          eq(classSections.id, result.data.sectionId),
          eq(classSections.schoolId, context.schoolId),
          eq(classLevels.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!section) return "section-not-found";
    if (section.yearStatus === "archived") return "year-archived";

    const [assignment] = await tx
      .select({
        id: classSubjects.id,
        classLevelId: classSubjects.classLevelId,
        teacherId: classSubjects.teacherId,
      })
      .from(classSubjects)
      .where(
        and(
          eq(classSubjects.id, result.data.classSubjectId),
          eq(classSubjects.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!assignment) return "subject-not-found";
    if (assignment.classLevelId !== section.classLevelId) return "subject-class-mismatch";

    if (result.data.classRoomId !== null) {
      const [room] = await tx
        .select({ id: classRooms.id, branchId: classRooms.branchId })
        .from(classRooms)
        .where(
          and(
            eq(classRooms.id, result.data.classRoomId),
            eq(classRooms.schoolId, context.schoolId),
          ),
        )
        .for("update")
        .limit(1);
      if (!room) return "room-not-found";
      if (room.branchId !== section.branchId) return "room-branch-mismatch";
    }

    const existingRoutines = await tx
      .select({
        id: classRoutines.id,
        classSectionId: classRoutines.classSectionId,
        classSubjectId: classRoutines.classSubjectId,
        classRoomId: classRoutines.classRoomId,
        dayOfWeek: classRoutines.dayOfWeek,
        teacherId: classSubjects.teacherId,
        doubleGroupId: classRoutines.doubleGroupId,
        startsAt: classRoutines.startsAt,
        endsAt: classRoutines.endsAt,
      })
      .from(classRoutines)
      .innerJoin(classSubjects, and(
        eq(classRoutines.classSubjectId, classSubjects.id),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(classSections, and(
        eq(classSections.id, classRoutines.classSectionId),
        eq(classSections.schoolId, context.schoolId),
        eq(classSections.academicYearId, section.academicYearId),
      ))
      .where(
        and(
          eq(classRoutines.schoolId, context.schoolId),
          eq(classRoutines.dayOfWeek, result.data.dayOfWeek),
        ),
      );
    const existingBlocks = await tx
      .select({
        classSectionId: classRoutineBlocks.classSectionId,
        startsAt: classRoutineBlocks.startsAt,
        endsAt: classRoutineBlocks.endsAt,
      })
      .from(classRoutineBlocks)
      .innerJoin(classSections, and(
        eq(classSections.id, classRoutineBlocks.classSectionId),
        eq(classSections.schoolId, context.schoolId),
        eq(classSections.academicYearId, section.academicYearId),
      ))
      .where(and(
        eq(classRoutineBlocks.schoolId, context.schoolId),
        eq(classRoutineBlocks.dayOfWeek, result.data.dayOfWeek),
      ));
    const sectionIds = [...new Set([section.id, ...existingRoutines.map((routine) => routine.classSectionId)])];
    const sectionTeacherAssignments = sectionIds.length
      ? await tx
          .select({
            classSectionId: classSectionSubjectTeachers.classSectionId,
            classSubjectId: classSectionSubjectTeachers.classSubjectId,
            teacherId: classSectionSubjectTeachers.teacherId,
          })
          .from(classSectionSubjectTeachers)
          .where(and(
            eq(classSectionSubjectTeachers.schoolId, context.schoolId),
            inArray(classSectionSubjectTeachers.classSectionId, sectionIds),
          ))
      : [];
    const teachersByAssignment = new Map<string, number[]>();
    for (const sectionTeacher of sectionTeacherAssignments) {
      const key = `${sectionTeacher.classSectionId}:${sectionTeacher.classSubjectId}`;
      const teachersForAssignment = teachersByAssignment.get(key) ?? [];
      teachersForAssignment.push(sectionTeacher.teacherId);
      teachersByAssignment.set(key, teachersForAssignment);
    }
    const candidateTeacherIds = [
      ...(assignment.teacherId === null ? [] : [assignment.teacherId]),
      ...(teachersByAssignment.get(`${section.id}:${assignment.id}`) ?? []),
    ];
    const existingSlots: TimetableSlot[] = [
      ...existingRoutines
        .filter((routine) => routine.id !== recordId)
        .map((routine) => ({
          classSectionId: routine.classSectionId,
          classSubjectId: routine.classSubjectId,
          classRoomId: routine.classRoomId,
          teacherIds: [
            ...(routine.teacherId === null ? [] : [routine.teacherId]),
            ...(teachersByAssignment.get(`${routine.classSectionId}:${routine.classSubjectId}`) ?? []),
          ],
          dayOfWeek: result.data.dayOfWeek,
          startsAt: routine.startsAt,
          endsAt: routine.endsAt,
        })),
      ...existingBlocks.map((block) => ({
        classSectionId: block.classSectionId,
        classSubjectId: null,
        classRoomId: null,
        teacherIds: [],
        dayOfWeek: result.data.dayOfWeek,
        startsAt: block.startsAt,
        endsAt: block.endsAt,
      })),
    ];
    const conflict = findTimetableConflict({
      classSectionId: section.id,
      classSubjectId: assignment.id,
      classRoomId: result.data.classRoomId,
      teacherIds: candidateTeacherIds,
      dayOfWeek: result.data.dayOfWeek,
      startsAt: result.data.startsAt,
      endsAt: result.data.endsAt,
    }, existingSlots);
    if (fallsInsideDoublePeriodGap({
      classSectionId: section.id,
      dayOfWeek: result.data.dayOfWeek,
      startsAt: result.data.startsAt,
      endsAt: result.data.endsAt,
    }, existingRoutines)) {
      return "double-period-gap-conflict";
    }
    if (conflict === "subject") return "subject-time-conflict";
    if (conflict === "section") return "section-time-conflict";
    if (conflict === "room") return "room-time-conflict";
    if (conflict === "teacher") return "teacher-time-conflict";

    if (recordId !== null && existingRoutine) {
      const routineMoved =
        existingRoutine.classSectionId !== section.id ||
        existingRoutine.dayOfWeek !== result.data.dayOfWeek ||
        existingRoutine.startsAt !== result.data.startsAt ||
        existingRoutine.endsAt !== result.data.endsAt;
      if (existingRoutine.generationBatchId && routineMoved) {
        await tx.insert(classRoutineBlocks).values({
          publicId: randomUUID(),
          schoolId: context.schoolId,
          classSectionId: existingRoutine.classSectionId,
          blockType: "free_period",
          label: existingRoutine.sourceFreePeriodLabel ?? "Free period",
          dayOfWeek: existingRoutine.dayOfWeek,
          startsAt: existingRoutine.startsAt,
          endsAt: existingRoutine.endsAt,
        });
      }
      await tx
        .update(classRoutines)
        .set({
          classSectionId: section.id,
          classSubjectId: assignment.id,
          classRoomId: result.data.classRoomId,
          dayOfWeek: result.data.dayOfWeek,
          startsAt: result.data.startsAt,
          endsAt: result.data.endsAt,
          generationBatchId: null,
          sourceFreePeriodLabel: null,
        })
        .where(and(eq(classRoutines.id, recordId), eq(classRoutines.schoolId, context.schoolId)));
      await writeAudit(tx, context, "academic.class_routine.updated", "class_routine", existingRoutine.publicId, [
        "classSectionId",
        "classSubjectId",
        "classRoomId",
        "dayOfWeek",
        "startsAt",
        "endsAt",
      ]);
      return "updated";
    }

    await tx.insert(classRoutines).values({
      publicId,
      schoolId: context.schoolId,
      classSectionId: section.id,
      classSubjectId: assignment.id,
      classRoomId: result.data.classRoomId,
      dayOfWeek: result.data.dayOfWeek,
      startsAt: result.data.startsAt,
      endsAt: result.data.endsAt,
    });
    await writeAudit(tx, context, "academic.class_routine.created", "class_routine", publicId, [
      "classSectionId",
      "classSubjectId",
      "classRoomId",
      "dayOfWeek",
      "startsAt",
      "endsAt",
    ]);
    return "created";
  });

  if (outcome === "school-not-found") return { error: "The school record could not be verified." };
  if (outcome === "routine-not-found") return { error: "Class routine was not found in this school." };
  if (outcome === "paired-routine-immutable") {
    return { error: "This lesson is part of a double period. Undo its generated batch to change both periods together." };
  }
  if (outcome === "double-period-gap-conflict") {
    return { error: "That time would split a double period. Keep the two lesson slots together." };
  }
  if (outcome === "section-not-found") return { error: "Choose a class section belonging to your school." };
  if (outcome === "year-archived") return { error: "Archived academic years cannot have new class routines." };
  if (outcome === "subject-not-found") return { error: "Choose a subject assignment belonging to your school." };
  if (outcome === "subject-class-mismatch") return { error: "Choose a subject assigned to the selected class." };
  if (outcome === "room-not-found") return { error: "Choose a classroom belonging to your school." };
  if (outcome === "room-branch-mismatch") return { error: "Choose a classroom at the selected class branch." };
  if (outcome === "subject-time-conflict") return { error: "That subject is already scheduled for this section during this time." };
  if (outcome === "section-time-conflict") return { error: "That class section already has a lesson, break, or free period during this time." };
  if (outcome === "room-time-conflict") return { error: "That classroom is already booked during this time." };
  if (outcome === "teacher-time-conflict") return { error: "That teacher is already assigned during this time." };

  revalidatePath("/admin/academics");
  return { success: true };
}

const classRoutineBlockSchema = z
  .object({
    sectionId: idField,
    blockType: z.enum(["break", "free_period"]),
    label: z.string().trim().min(1).max(120),
    dayOfWeek: z.string().regex(/^[1-7]$/).transform(Number),
    repeatWeekdays: z.union([z.literal(""), z.literal("true")]).transform((value) => value === "true"),
    startsAt: z.string(),
    endsAt: z.string(),
  })
  .refine((value) => isValidTimeRange(value.startsAt, value.endsAt), {
    path: ["endsAt"],
  });

export async function createClassRoutineBlock(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (recordId === undefined) return { error: "Invalid timetable block." };
  const result = classRoutineBlockSchema.safeParse({
    sectionId: readFormValue(formData, "sectionId"),
    blockType: readFormValue(formData, "blockType"),
    label: readFormValue(formData, "label"),
    dayOfWeek: readFormValue(formData, "dayOfWeek"),
    repeatWeekdays: readFormValue(formData, "repeatWeekdays"),
    startsAt: readFormValue(formData, "startsAt"),
    endsAt: readFormValue(formData, "endsAt"),
  });
  if (!result.success) return { error: "Choose the class section and enter a valid block and time period." };

  const daysOfWeek = recordId === null && result.data.repeatWeekdays
    ? [1, 2, 3, 4, 5]
    : [result.data.dayOfWeek];
  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return "school-not-found";

    const [existingBlock] = recordId === null
      ? []
      : await tx
          .select({ id: classRoutineBlocks.id, publicId: classRoutineBlocks.publicId })
          .from(classRoutineBlocks)
          .where(and(
            eq(classRoutineBlocks.id, recordId),
            eq(classRoutineBlocks.schoolId, context.schoolId),
          ))
          .for("update")
          .limit(1);
    if (recordId !== null && !existingBlock) return "block-not-found";

    const [section] = await tx
      .select({
        id: classSections.id,
        yearStatus: academicYears.status,
      })
      .from(classSections)
      .innerJoin(classLevels, and(
        eq(classSections.classLevelId, classLevels.id),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .innerJoin(academicYears, and(
        eq(classSections.academicYearId, academicYears.id),
        eq(academicYears.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSections.id, result.data.sectionId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .for("update")
      .limit(1);
    if (!section) return "section-not-found";
    if (section.yearStatus === "archived") return "year-archived";

    const existingRoutines = await tx
      .select({
        classSectionId: classRoutines.classSectionId,
        classSubjectId: classRoutines.classSubjectId,
        classRoomId: classRoutines.classRoomId,
        dayOfWeek: classRoutines.dayOfWeek,
        doubleGroupId: classRoutines.doubleGroupId,
        startsAt: classRoutines.startsAt,
        endsAt: classRoutines.endsAt,
      })
      .from(classRoutines)
      .where(and(
        eq(classRoutines.schoolId, context.schoolId),
        eq(classRoutines.classSectionId, section.id),
        inArray(classRoutines.dayOfWeek, daysOfWeek),
      ));
    const existingBlocks = await tx
      .select({
        id: classRoutineBlocks.id,
        classSectionId: classRoutineBlocks.classSectionId,
        dayOfWeek: classRoutineBlocks.dayOfWeek,
        startsAt: classRoutineBlocks.startsAt,
        endsAt: classRoutineBlocks.endsAt,
      })
      .from(classRoutineBlocks)
      .where(and(
        eq(classRoutineBlocks.schoolId, context.schoolId),
        eq(classRoutineBlocks.classSectionId, section.id),
        inArray(classRoutineBlocks.dayOfWeek, daysOfWeek),
      ));
    for (const dayOfWeek of daysOfWeek) {
      const existingSlots: TimetableSlot[] = [
        ...existingRoutines
          .filter((routine) => routine.dayOfWeek === dayOfWeek)
          .map((routine) => ({
            ...routine,
            teacherIds: [],
          })),
        ...existingBlocks
          .filter((block) => block.dayOfWeek === dayOfWeek && block.id !== recordId)
          .map((block) => ({
            classSectionId: block.classSectionId,
            classSubjectId: null,
            classRoomId: null,
            teacherIds: [],
            dayOfWeek: block.dayOfWeek,
            startsAt: block.startsAt,
            endsAt: block.endsAt,
          })),
      ];
      const conflict = findTimetableConflict({
        classSectionId: section.id,
        classSubjectId: null,
        classRoomId: null,
        teacherIds: [],
        dayOfWeek,
        startsAt: result.data.startsAt,
        endsAt: result.data.endsAt,
      }, existingSlots);
      if (fallsInsideDoublePeriodGap({
        classSectionId: section.id,
        dayOfWeek,
        startsAt: result.data.startsAt,
        endsAt: result.data.endsAt,
      }, existingRoutines)) {
        return "double-period-gap-conflict";
      }
      if (conflict) return "section-time-conflict";
    }

    if (existingBlock) {
      await tx
        .update(classRoutineBlocks)
        .set({
          classSectionId: section.id,
          blockType: result.data.blockType,
          label: result.data.label,
          dayOfWeek: result.data.dayOfWeek,
          startsAt: result.data.startsAt,
          endsAt: result.data.endsAt,
        })
        .where(and(
          eq(classRoutineBlocks.id, recordId!),
          eq(classRoutineBlocks.schoolId, context.schoolId),
        ));
      await writeAudit(
        tx,
        context,
        "academic.class_routine_block.updated",
        "class_routine_block",
        existingBlock.publicId,
        ["classSectionId", "blockType", "label", "dayOfWeek", "startsAt", "endsAt"],
      );
      return "updated";
    }

    const createdBlocks = daysOfWeek.map((dayOfWeek) => ({
      publicId: randomUUID(),
      schoolId: context.schoolId,
      classSectionId: section.id,
      blockType: result.data.blockType,
      label: result.data.label,
      dayOfWeek,
      startsAt: result.data.startsAt,
      endsAt: result.data.endsAt,
    }));
    await tx.insert(classRoutineBlocks).values(createdBlocks);
    for (const block of createdBlocks) {
      await writeAudit(
        tx,
        context,
        "academic.class_routine_block.created",
        "class_routine_block",
        block.publicId,
        ["classSectionId", "blockType", "label", "dayOfWeek", "startsAt", "endsAt"],
      );
    }
    return "created";
  });

  if (outcome === "school-not-found") return { error: "The school record could not be verified." };
  if (outcome === "block-not-found") return { error: "Timetable block was not found in this school." };
  if (outcome === "section-not-found") return { error: "Choose a class section belonging to your school." };
  if (outcome === "year-archived") return { error: "Archived academic years cannot have timetable blocks." };
  if (outcome === "double-period-gap-conflict") {
    return { error: "That time would split a double period. Keep the two lesson slots together." };
  }
  if (outcome === "section-time-conflict") return { error: "That class section already has a lesson, break, or free period during this time." };

  revalidatePath("/admin/academics");
  return { success: true };
}

export async function deleteClassRoutineBlock(formData: FormData): Promise<void> {
  const context = await requireSchoolPermission(["academics.delete", "school.settings.manage"]);
  const result = z.object({ publicId: z.string().uuid() }).safeParse({
    publicId: readFormValue(formData, "publicId"),
  });
  if (!result.success) throw new Error("Invalid timetable block request.");

  await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) throw new Error("The school record could not be verified.");
    const [block] = await tx
      .select({ id: classRoutineBlocks.id, publicId: classRoutineBlocks.publicId })
      .from(classRoutineBlocks)
      .where(and(
        eq(classRoutineBlocks.publicId, result.data.publicId),
        eq(classRoutineBlocks.schoolId, context.schoolId),
      ))
      .for("update")
      .limit(1);
    if (!block) throw new Error("Timetable block was not found in this school.");
    await tx
      .delete(classRoutineBlocks)
      .where(and(
        eq(classRoutineBlocks.id, block.id),
        eq(classRoutineBlocks.schoolId, context.schoolId),
      ));
    await writeAudit(
      tx,
      context,
      "academic.class_routine_block.deleted",
      "class_routine_block",
      block.publicId,
      ["deleted"],
    );
  });

  revalidatePath("/admin/academics");
}

export async function deleteClassRoutine(formData: FormData): Promise<void> {
  const context = await requireSchoolPermission(["academics.delete", "school.settings.manage"]);
  const result = z.object({ publicId: z.string().uuid() }).safeParse({
    publicId: readFormValue(formData, "publicId"),
  });
  if (!result.success) throw new Error("Invalid class routine request.");

  await db.transaction(async (tx) => {
    const [routine] = await tx
      .select({
        id: classRoutines.id,
        publicId: classRoutines.publicId,
      doubleGroupId: classRoutines.doubleGroupId,
        classSectionId: classRoutines.classSectionId,
        dayOfWeek: classRoutines.dayOfWeek,
        startsAt: classRoutines.startsAt,
        endsAt: classRoutines.endsAt,
        generationBatchId: classRoutines.generationBatchId,
        sourceFreePeriodLabel: classRoutines.sourceFreePeriodLabel,
      })
      .from(classRoutines)
      .where(
        and(
          eq(classRoutines.publicId, result.data.publicId),
          eq(classRoutines.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!routine) throw new Error("Class routine was not found in this school.");
    if (routine.doubleGroupId !== null) {
      throw new Error("This lesson is part of a double period. Undo its generated batch to remove both periods together.");
    }
    await tx
      .delete(classRoutines)
      .where(and(eq(classRoutines.id, routine.id), eq(classRoutines.schoolId, context.schoolId)));
    if (routine.generationBatchId) {
      await tx.insert(classRoutineBlocks).values({
        publicId: randomUUID(),
        schoolId: context.schoolId,
        classSectionId: routine.classSectionId,
        blockType: "free_period",
        label: routine.sourceFreePeriodLabel ?? "Free period",
        dayOfWeek: routine.dayOfWeek,
        startsAt: routine.startsAt,
        endsAt: routine.endsAt,
      });
    }
    await writeAudit(
      tx,
      context,
      "academic.class_routine.deleted",
      "class_routine",
      routine.publicId,
      ["deleted"],
    );
  });

  revalidatePath("/admin/academics");
}

export async function deleteClassRoom(formData: FormData): Promise<void> {
  const context = await requireSchoolPermission(["academics.delete", "school.settings.manage"]);
  const result = z.object({ publicId: z.string().uuid() }).safeParse({
    publicId: readFormValue(formData, "publicId"),
  });
  if (!result.success) throw new Error("Invalid classroom request.");

  await db.transaction(async (tx) => {
    const [room] = await tx
      .select({ id: classRooms.id, publicId: classRooms.publicId })
      .from(classRooms)
      .where(
        and(
          eq(classRooms.publicId, result.data.publicId),
          eq(classRooms.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!room) throw new Error("Classroom was not found in this school.");
    const [usage] = await tx
      .select({ total: count() })
      .from(classRoutines)
      .where(
        and(
          eq(classRoutines.schoolId, context.schoolId),
          eq(classRoutines.classRoomId, room.id),
        ),
      );
    if (Number(usage.total) > 0) {
      throw new Error("Remove this classroom from its class routines before deleting it.");
    }
    await tx
      .delete(classRooms)
      .where(and(eq(classRooms.id, room.id), eq(classRooms.schoolId, context.schoolId)));
    await writeAudit(tx, context, "academic.classroom.deleted", "class_room", room.publicId, [
      "deleted",
    ]);
  });

  revalidatePath("/admin/academics");
}

const holidaySchema = z
  .object({
    academicYearId: idField,
    academicTermId: optionalIdField,
    name: requiredText(120),
    startDate: dateField,
    endDate: dateField,
  })
  .refine((value) => isValidDateRange(value.startDate, value.endDate), { path: ["endDate"] });

export async function createAcademicHoliday(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (recordId === undefined) return { error: "Invalid school holiday." };
  const result = holidaySchema.safeParse({
    academicYearId: readFormValue(formData, "academicYearId"),
    academicTermId: readFormValue(formData, "academicTermId"),
    name: readFormValue(formData, "name"),
    startDate: readFormValue(formData, "startDate"),
    endDate: readFormValue(formData, "endDate"),
  });
  if (!result.success) return { error: "Enter a holiday name and valid date range." };

  const [year] = await db
    .select({
      id: academicYears.id,
      startDate: academicYears.startDate,
      endDate: academicYears.endDate,
    })
    .from(academicYears)
    .where(
      and(
        eq(academicYears.id, result.data.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      ),
    )
    .limit(1);
  if (!year) return { error: "Choose an academic year belonging to your school." };
  if (!isDateRangeWithin(result.data.startDate, result.data.endDate, year.startDate, year.endDate)) {
    return { error: "Holiday dates must fall within the selected academic year." };
  }

  if (result.data.academicTermId !== null) {
    const [term] = await db
      .select({
        id: academicTerms.id,
        startDate: academicTerms.startDate,
        endDate: academicTerms.endDate,
      })
      .from(academicTerms)
      .where(
        and(
          eq(academicTerms.id, result.data.academicTermId),
          eq(academicTerms.academicYearId, year.id),
          eq(academicTerms.schoolId, context.schoolId),
        ),
      )
      .limit(1);
    if (!term) return { error: "Choose a term belonging to the selected academic year." };
    if (!isDateRangeWithin(result.data.startDate, result.data.endDate, term.startDate, term.endDate)) {
      return { error: "Holiday dates must fall within the selected term." };
    }
  }

  const publicId = randomUUID();
  try {
    const outcome = await db.transaction(async (tx) => {
      if (recordId !== null) {
        const [holiday] = await tx
          .select({ id: academicHolidays.id, publicId: academicHolidays.publicId })
          .from(academicHolidays)
          .where(and(eq(academicHolidays.id, recordId), eq(academicHolidays.schoolId, context.schoolId)))
          .for("update")
          .limit(1);
        if (!holiday) return "holiday-not-found";

        await tx
          .update(academicHolidays)
          .set(result.data)
          .where(and(eq(academicHolidays.id, recordId), eq(academicHolidays.schoolId, context.schoolId)));
        await writeAudit(tx, context, "academic.holiday.updated", "academic_holiday", holiday.publicId, [
          "academicYearId",
          "academicTermId",
          "name",
          "startDate",
          "endDate",
        ]);
        return "updated";
      }

      await tx.insert(academicHolidays).values({
        publicId,
        schoolId: context.schoolId,
        ...result.data,
      });
      await writeAudit(tx, context, "academic.holiday.created", "academic_holiday", publicId, [
        "academicYearId",
        "academicTermId",
        "name",
        "startDate",
        "endDate",
      ]);
      return "created";
    });
    if (outcome === "holiday-not-found") return { error: "School holiday was not found in this school." };
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "A holiday with that name and start date already exists for this year." };
    }
    throw error;
  }

  updateTag(schoolCalendarEventsCacheTag(context.schoolId));
  revalidatePath("/admin/academics");
  return { success: true };
}

const sectionAssignmentSchema = z.object({
  sectionId: idField,
  capacity: z
    .union([z.literal(""), z.string().regex(/^[1-9]\d*$/)])
    .transform((value) => (value === "" ? null : Number(value)))
    .refine(
      (value) => value === null || (Number.isSafeInteger(value) && value <= MAX_SECTION_CAPACITY),
    ),
});

export async function updateSectionAssignment(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = sectionAssignmentSchema.safeParse({
    sectionId: readFormValue(formData, "sectionId"),
    capacity: readFormValue(formData, "capacity"),
  });
  if (!result.success) return { error: "Choose a section and a valid capacity." };

  const outcome = await db.transaction(async (tx) => {
    const [section] = await tx
      .select({
        id: classSections.id,
        publicId: classSections.publicId,
        capacity: classSections.capacity,
      })
      .from(classSections)
      .where(and(eq(classSections.id, result.data.sectionId), eq(classSections.schoolId, context.schoolId)))
      .for("update")
      .limit(1);
    if (!section) return "section-not-found";

    if (result.data.capacity !== null) {
      const [enrollmentCount] = await tx
        .select({ total: count() })
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.classSectionId, section.id),
            eq(studentEnrollments.status, "enrolled"),
          ),
        );
      if (Number(enrollmentCount.total) > result.data.capacity) return "capacity-too-low";
    }

    await tx
      .update(classSections)
      .set({ capacity: result.data.capacity })
      .where(and(eq(classSections.id, section.id), eq(classSections.schoolId, context.schoolId)));
    await writeAudit(
      tx,
      context,
      "academic.section.assignment.updated",
      "class_section",
      section.publicId,
      ["capacity"],
    );
    return "updated";
  });

  if (outcome === "section-not-found") return { error: "Choose a section belonging to your school." };
  if (outcome === "capacity-too-low") {
    return { error: "Capacity cannot be lower than the number of currently enrolled students." };
  }
  revalidatePath("/admin/academics");
  return { success: true };
}

const classTeacherAssignmentSchema = z.object({
  academicYearId: idField,
  classLevelId: idField,
  teacherId: optionalIdField,
});

export async function updateClassTeacherAssignment(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = classTeacherAssignmentSchema.safeParse({
    academicYearId: readFormValue(formData, "academicYearId"),
    classLevelId: readFormValue(formData, "classLevelId"),
    teacherId: readFormValue(formData, "teacherId"),
  });
  if (!result.success) return { error: "Choose an academic year, class, and optional class teacher." };

  const outcome = await db.transaction(async (tx) => {
    const [classLevel] = await tx.select({ id: classLevels.id, publicId: classLevels.publicId, branchId: classLevels.branchId })
      .from(classLevels).where(and(
        eq(classLevels.id, result.data.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      )).for("update").limit(1);
    const [year] = await tx.select({ id: academicYears.id })
      .from(academicYears).where(and(
        eq(academicYears.id, result.data.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      )).for("update").limit(1);
    if (!classLevel || !year) return "structure-not-found";

    if (result.data.teacherId !== null) {
      const [teacher] = await tx.select({ id: teachers.id, branchId: teachers.branchId })
        .from(teachers).where(and(
          eq(teachers.id, result.data.teacherId),
          eq(teachers.schoolId, context.schoolId),
          eq(teachers.status, "active"),
        )).limit(1);
      if (!teacher) return "teacher-not-found";
      if (teacher.branchId !== classLevel.branchId) return "teacher-branch-mismatch";
    }

    const sections = await tx.select({ id: classSections.id, publicId: classSections.publicId })
      .from(classSections).where(and(
        eq(classSections.schoolId, context.schoolId),
        eq(classSections.academicYearId, year.id),
        eq(classSections.classLevelId, classLevel.id),
      ));
    if (!sections.length) return "sections-not-found";

    await tx.update(classSections).set({ classTeacherId: result.data.teacherId })
      .where(and(
        eq(classSections.schoolId, context.schoolId),
        eq(classSections.academicYearId, year.id),
        eq(classSections.classLevelId, classLevel.id),
      ));
    const exams = await tx.select({ id: examinations.id }).from(examinations).where(and(
      eq(examinations.schoolId, context.schoolId),
      eq(examinations.academicYearId, year.id),
    ));
    if (exams.length) {
      await tx.update(examClasses).set({ classTeacherId: result.data.teacherId })
        .where(and(
          eq(examClasses.schoolId, context.schoolId),
          eq(examClasses.classLevelId, classLevel.id),
          inArray(examClasses.examinationId, exams.map((exam) => exam.id)),
        ));
    }
    await writeAudit(tx, context, "academic.class_teacher.updated", "class_level", classLevel.publicId, [
      "academicYearId",
      "classTeacherId",
      "classSections",
      "examClasses",
    ]);
    return "updated";
  });

  if (outcome === "structure-not-found") return { error: "Choose a class and academic year belonging to your school." };
  if (outcome === "teacher-not-found") return { error: "Choose an active teacher belonging to your school." };
  if (outcome === "teacher-branch-mismatch") return { error: "Choose a teacher who works at the selected class branch." };
  if (outcome === "sections-not-found") return { error: "Create at least one section for this class and academic year first." };
  revalidatePath("/admin/academics");
  revalidatePath("/admin/examinations");
  revalidateTeacherProfiles();
  return {
    success: true,
    message: result.data.teacherId === null
      ? "The class-teacher appointment has been cleared for every section."
      : "The class teacher now oversees every section in this class.",
  };
}

export async function setClassLevelStatus(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const classLevelId = idField.safeParse(readFormValue(formData, "classLevelId"));
  const status = z.enum(["active", "archived"]).safeParse(readFormValue(formData, "status"));
  if (!classLevelId.success || !status.success) {
    return { error: "Choose a class and valid status." };
  }

  const outcome = await db.transaction(async (tx) => {
    const [classLevel] = await tx.select({
      id: classLevels.id,
      publicId: classLevels.publicId,
      status: classLevels.status,
    })
      .from(classLevels)
      .where(and(eq(classLevels.id, classLevelId.data), eq(classLevels.schoolId, context.schoolId)))
      .for("update")
      .limit(1);
    if (!classLevel) return "class-not-found";
    if (status.data === "archived") {
      const [activeEnrollments] = await tx.select({ total: count() })
        .from(studentEnrollments)
        .innerJoin(classSections, eq(classSections.id, studentEnrollments.classSectionId))
        .where(and(
          eq(studentEnrollments.schoolId, context.schoolId),
          eq(classSections.classLevelId, classLevel.id),
          inArray(studentEnrollments.status, ["pending", "enrolled"]),
        ));
      if (Number(activeEnrollments.total) > 0) return "class-has-students";
    }
    if (classLevel.status === status.data) return "unchanged";
    await tx.update(classLevels).set({ status: status.data })
      .where(and(eq(classLevels.id, classLevel.id), eq(classLevels.schoolId, context.schoolId)));
    await writeAudit(
      tx,
      context,
      status.data === "archived" ? "academic.class_level.archived" : "academic.class_level.restored",
      "class_level",
      classLevel.publicId,
      ["status"],
    );
    return "updated";
  });

  if (outcome === "class-not-found") return { error: "Choose a class belonging to your school." };
  if (outcome === "class-has-students") {
    return { error: "Move currently assigned students before archiving this class. Historical enrollment and fee records will be preserved." };
  }
  revalidatePath("/admin/academics");
  revalidatePath("/admin/students");
  revalidatePath("/admin/fees");
  return { success: true };
}

const subjectTeacherSchema = z.object({
  assignmentId: idField,
  teacherId: optionalIdField,
});

export async function updateSubjectTeacher(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const result = subjectTeacherSchema.safeParse({
    assignmentId: readFormValue(formData, "assignmentId"),
    teacherId: readFormValue(formData, "teacherId"),
  });
  if (!result.success) return { error: "Choose a class-subject assignment and an optional teacher." };

  const outcome = await db.transaction(async (tx) => {
    const [school] = await tx
      .select({ id: schools.id })
      .from(schools)
      .where(eq(schools.id, context.schoolId))
      .for("update")
      .limit(1);
    if (!school) return "school-not-found";

    const [assignment] = await tx
      .select({
        id: classSubjects.id,
        publicId: classSubjects.publicId,
        branchId: classLevels.branchId,
      })
      .from(classSubjects)
      .innerJoin(classLevels, eq(classSubjects.classLevelId, classLevels.id))
      .where(
        and(
          eq(classSubjects.id, result.data.assignmentId),
          eq(classSubjects.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!assignment) return "assignment-not-found";

    if (result.data.teacherId !== null) {
      const [teacher] = await tx
        .select({ id: teachers.id, branchId: teachers.branchId })
        .from(teachers)
        .where(
          and(
            eq(teachers.id, result.data.teacherId),
            eq(teachers.schoolId, context.schoolId),
            eq(teachers.status, "active"),
          ),
        )
        .limit(1);
      if (!teacher) return "teacher-not-found";
      if (teacher.branchId !== assignment.branchId) return "teacher-branch-mismatch";

      const assignmentRoutines = await tx
        .select({
          id: classRoutines.id,
          classSectionId: classRoutines.classSectionId,
          academicYearId: classSections.academicYearId,
          dayOfWeek: classRoutines.dayOfWeek,
          startsAt: classRoutines.startsAt,
          endsAt: classRoutines.endsAt,
        })
        .from(classRoutines)
        .innerJoin(classSections, and(
          eq(classSections.id, classRoutines.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .where(
          and(
            eq(classRoutines.schoolId, context.schoolId),
            eq(classRoutines.classSubjectId, assignment.id),
          ),
        );
      const teacherRoutines = await tx
        .select({
          id: classRoutines.id,
          classSectionId: classRoutines.classSectionId,
          academicYearId: classSections.academicYearId,
          dayOfWeek: classRoutines.dayOfWeek,
          startsAt: classRoutines.startsAt,
          endsAt: classRoutines.endsAt,
        })
        .from(classRoutines)
        .innerJoin(classSubjects, eq(classRoutines.classSubjectId, classSubjects.id))
        .leftJoin(classSectionSubjectTeachers, and(
          eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
          eq(classSectionSubjectTeachers.classSectionId, classRoutines.classSectionId),
          eq(classSectionSubjectTeachers.schoolId, context.schoolId),
          eq(classSectionSubjectTeachers.teacherId, teacher.id),
        ))
        .innerJoin(classSections, and(
          eq(classSections.id, classRoutines.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .where(
          and(
            eq(classRoutines.schoolId, context.schoolId),
            or(
              eq(classSubjects.teacherId, teacher.id),
              isNotNull(classSectionSubjectTeachers.id),
            ),
          ),
        );
      if (
        assignmentRoutines.some((routine) =>
          teacherRoutines.some(
            (other) =>
              other.id !== routine.id &&
              other.academicYearId === routine.academicYearId &&
              other.dayOfWeek === routine.dayOfWeek &&
              doTimeRangesOverlap(
                routine.startsAt,
                routine.endsAt,
                other.startsAt,
                other.endsAt,
              ),
          ),
        )
      ) {
        return "teacher-time-conflict";
      }
      if (assignmentRoutines.some((routine, index) =>
        assignmentRoutines.slice(index + 1).some((other) =>
          other.classSectionId !== routine.classSectionId &&
          other.academicYearId === routine.academicYearId &&
          other.dayOfWeek === routine.dayOfWeek &&
          doTimeRangesOverlap(routine.startsAt, routine.endsAt, other.startsAt, other.endsAt),
        ),
      )) {
        return "teacher-time-conflict";
      }
    }

    await tx
      .update(classSubjects)
      .set({ teacherId: result.data.teacherId })
      .where(and(eq(classSubjects.id, assignment.id), eq(classSubjects.schoolId, context.schoolId)));
    await writeAudit(
      tx,
      context,
      "academic.subject.teacher.updated",
      "class_subject",
      assignment.publicId,
      ["teacherId"],
    );
    return "updated";
  });

  if (outcome === "school-not-found") return { error: "The school record could not be verified." };
  if (outcome === "assignment-not-found") return { error: "Choose an assignment belonging to your school." };
  if (outcome === "teacher-not-found") return { error: "Choose an active teacher belonging to your school." };
  if (outcome === "teacher-branch-mismatch") return { error: "Choose a teacher who works at the selected class branch." };
  if (outcome === "teacher-time-conflict") {
    return { error: "That teacher already has a class routine during the selected period." };
  }
  revalidatePath("/admin/academics");
  revalidateTeacherProfiles();
  return {
    success: true,
    message: result.data.teacherId === null
      ? "The class-wide subject assignment has been removed."
      : "The subject is assigned to this teacher across the class.",
  };
}

const sectionSubjectTeacherSchema = z.object({
  classSubjectId: idField,
  sectionId: idField,
  teacherId: idField,
});

export async function assignSubjectTeacherToSection(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (recordId === undefined) return { error: "Invalid section subject-teacher assignment." };
  const result = sectionSubjectTeacherSchema.safeParse({
    classSubjectId: readFormValue(formData, "classSubjectId"),
    sectionId: readFormValue(formData, "sectionId"),
    teacherId: readFormValue(formData, "teacherId"),
  });
  if (!result.success) return { error: "Choose a class subject, stream, and teacher." };

  const publicId = randomUUID();
  try {
    const outcome = await db.transaction(async (tx) => {
      const [school] = await tx.select({ id: schools.id }).from(schools)
        .where(eq(schools.id, context.schoolId)).for("update").limit(1);
      if (!school) return "school-not-found";

      const [classSubject] = await tx.select({
        id: classSubjects.id,
        publicId: classSubjects.publicId,
        classLevelId: classSubjects.classLevelId,
        branchId: classLevels.branchId,
      }).from(classSubjects)
        .innerJoin(classLevels, eq(classLevels.id, classSubjects.classLevelId))
        .where(and(
          eq(classSubjects.id, result.data.classSubjectId),
          eq(classSubjects.schoolId, context.schoolId),
          eq(classLevels.schoolId, context.schoolId),
          eq(classLevels.status, "active"),
        ))
        .for("update").limit(1);
      if (!classSubject) return "class-subject-not-found";

      const [section] = await tx.select({
        id: classSections.id,
        classLevelId: classSections.classLevelId,
        academicYearId: classSections.academicYearId,
        yearStatus: academicYears.status,
      }).from(classSections)
        .innerJoin(academicYears, eq(academicYears.id, classSections.academicYearId))
        .where(and(
          eq(classSections.id, result.data.sectionId),
          eq(classSections.schoolId, context.schoolId),
          eq(academicYears.schoolId, context.schoolId),
        ))
        .for("update").limit(1);
      if (!section) return "section-not-found";
      if (section.yearStatus !== "active") return "year-not-active";

      const [teacher] = await tx.select({
        id: teachers.id,
        branchId: teachers.branchId,
      }).from(teachers)
        .where(and(
          eq(teachers.id, result.data.teacherId),
          eq(teachers.schoolId, context.schoolId),
          eq(teachers.status, "active"),
        ))
        .for("update").limit(1);
      if (!teacher) return "teacher-not-found";

      const scopeError = getSectionSubjectTeacherScopeError({
        classLevelId: classSubject.classLevelId,
        sectionClassLevelId: section.classLevelId,
        classBranchId: classSubject.branchId,
        teacherBranchId: teacher.branchId,
      });
      if (scopeError) return scopeError;

      const targetRoutines = await tx.select({
        id: classRoutines.id,
        dayOfWeek: classRoutines.dayOfWeek,
        startsAt: classRoutines.startsAt,
        endsAt: classRoutines.endsAt,
      }).from(classRoutines)
        .where(and(
          eq(classRoutines.schoolId, context.schoolId),
          eq(classRoutines.classSubjectId, classSubject.id),
          eq(classRoutines.classSectionId, section.id),
        ));
      if (targetRoutines.length) {
        const teacherRoutines = await tx.select({
          id: classRoutines.id,
          academicYearId: classSections.academicYearId,
          dayOfWeek: classRoutines.dayOfWeek,
          startsAt: classRoutines.startsAt,
          endsAt: classRoutines.endsAt,
        }).from(classRoutines)
          .innerJoin(classSubjects, eq(classSubjects.id, classRoutines.classSubjectId))
          .leftJoin(classSectionSubjectTeachers, and(
            eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
            eq(classSectionSubjectTeachers.classSectionId, classRoutines.classSectionId),
            eq(classSectionSubjectTeachers.schoolId, context.schoolId),
            eq(classSectionSubjectTeachers.teacherId, teacher.id),
          ))
          .innerJoin(classSections, and(
            eq(classSections.id, classRoutines.classSectionId),
            eq(classSections.schoolId, context.schoolId),
          ))
          .where(and(
            eq(classRoutines.schoolId, context.schoolId),
            eq(classSections.academicYearId, section.academicYearId),
            or(
              eq(classSubjects.teacherId, teacher.id),
              isNotNull(classSectionSubjectTeachers.id),
            ),
          ));
        if (targetRoutines.some((routine) => teacherRoutines.some((other) =>
          other.id !== routine.id &&
          other.dayOfWeek === routine.dayOfWeek &&
          doTimeRangesOverlap(
            routine.startsAt,
            routine.endsAt,
            other.startsAt,
            other.endsAt,
          ),
        ))) {
          return "teacher-time-conflict";
        }
      }

      const [existingAssignment] = recordId === null
        ? []
        : await tx.select({
          id: classSectionSubjectTeachers.id,
          publicId: classSectionSubjectTeachers.publicId,
          classSubjectId: classSectionSubjectTeachers.classSubjectId,
          classSectionId: classSectionSubjectTeachers.classSectionId,
          teacherId: classSectionSubjectTeachers.teacherId,
        }).from(classSectionSubjectTeachers)
          .where(and(
            eq(classSectionSubjectTeachers.id, recordId),
            eq(classSectionSubjectTeachers.schoolId, context.schoolId),
          ))
          .for("update").limit(1);
      if (recordId !== null && !existingAssignment) return "section-assignment-not-found";

      const [duplicate] = await tx.select({
        id: classSectionSubjectTeachers.id,
      }).from(classSectionSubjectTeachers)
        .where(and(
          eq(classSectionSubjectTeachers.schoolId, context.schoolId),
          eq(classSectionSubjectTeachers.classSubjectId, classSubject.id),
          eq(classSectionSubjectTeachers.classSectionId, section.id),
          eq(classSectionSubjectTeachers.teacherId, teacher.id),
        ))
        .limit(1);
      if (duplicate && duplicate.id !== recordId) return "section-assignment-exists";

      if (existingAssignment) {
        await tx.update(classSectionSubjectTeachers).set({
          classSubjectId: classSubject.id,
          classSectionId: section.id,
          teacherId: teacher.id,
        }).where(and(
          eq(classSectionSubjectTeachers.id, existingAssignment.id),
          eq(classSectionSubjectTeachers.schoolId, context.schoolId),
        ));
        await writeAudit(
          tx,
          context,
          "academic.subject.section_teacher.updated",
          "class_section_subject_teacher",
          existingAssignment.publicId,
          ["classSubjectId", "classSectionId", "teacherId"],
        );
        return "updated";
      }

      await tx.insert(classSectionSubjectTeachers).values({
        publicId,
        schoolId: context.schoolId,
        classSubjectId: classSubject.id,
        classSectionId: section.id,
        teacherId: teacher.id,
      });
      await writeAudit(
        tx,
        context,
        "academic.subject.section_teacher.assigned",
        "class_section_subject_teacher",
        publicId,
        ["classSubjectId", "classSectionId", "teacherId"],
      );
      return "created";
    });

    if (outcome === "school-not-found") return { error: "The school record could not be verified." };
    if (outcome === "class-subject-not-found") return { error: "Choose a class subject belonging to your school." };
    if (outcome === "section-not-found") return { error: "Choose a stream belonging to your school." };
    if (outcome === "year-not-active") return { error: "Choose a stream in the active academic year." };
    if (outcome === "teacher-not-found") return { error: "Choose an active teacher belonging to your school." };
    if (outcome === "section-class-mismatch") return { error: "Choose a stream in the selected class." };
    if (outcome === "teacher-branch-mismatch") return { error: "Choose a teacher who works at the selected class branch." };
    if (outcome === "section-assignment-not-found") return { error: "The section teacher assignment was not found." };
    if (outcome === "section-assignment-exists") return { error: "That teacher is already assigned to this subject and stream." };
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { error: "That teacher is already assigned to this subject and stream." };
    }
    throw error;
  }

  revalidatePath("/admin/academics");
  revalidatePath("/portal/teacher");
  revalidateTeacherProfiles();
  return { success: true, message: "The teacher is assigned to this subject and section." };
}

export async function removeSubjectTeacherFromSection(formData: FormData): Promise<void> {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const recordId = readRecordId(formData);
  if (!recordId) throw new Error("Invalid section subject-teacher removal request.");

  const removed = await db.transaction(async (tx) => {
    const [assignment] = await tx.select({
      publicId: classSectionSubjectTeachers.publicId,
    }).from(classSectionSubjectTeachers)
      .where(and(
        eq(classSectionSubjectTeachers.id, recordId),
        eq(classSectionSubjectTeachers.schoolId, context.schoolId),
      ))
      .for("update").limit(1);
    if (!assignment) return false;

    await tx.delete(classSectionSubjectTeachers).where(and(
      eq(classSectionSubjectTeachers.id, recordId),
      eq(classSectionSubjectTeachers.schoolId, context.schoolId),
    ));
    await writeAudit(
      tx,
      context,
      "academic.subject.section_teacher.removed",
      "class_section_subject_teacher",
      assignment.publicId,
      ["deleted"],
    );
    return true;
  });
  if (!removed) throw new Error("The section subject-teacher assignment was not found.");

  revalidatePath("/admin/academics");
  revalidatePath("/portal/teacher");
  revalidateTeacherProfiles();
}

const placementSchema = z.object({
  studentId: idField,
  sectionId: idField,
  eventType: z.enum(["initial_placement", "transfer_in", "in_school_transfer"]),
  eventDate: dateField,
  reason: requiredText(1000),
  externalInstitution: z.string().trim().max(255),
  billingCategory: z.enum(["day_scholar", "boarder"]),
});

export async function placeStudent(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission("students.update");
  const result = placementSchema.safeParse({
    studentId: readFormValue(formData, "studentId"),
    sectionId: readFormValue(formData, "sectionId"),
    eventType: readFormValue(formData, "eventType"),
    eventDate: readFormValue(formData, "eventDate"),
    reason: readFormValue(formData, "reason"),
    externalInstitution: readFormValue(formData, "externalInstitution"),
    billingCategory: readFormValue(formData, "billingCategory"),
  });
  if (!result.success) return { error: "Enter valid placement details and an explanation." };
  if (result.data.eventType === "transfer_in" && !result.data.externalInstitution) {
    return { error: "Enter the previous school for a transfer-in." };
  }

  const enrollmentPublicId = randomUUID();
  const eventPublicId = randomUUID();
  const outcome = await db.transaction(async (tx) => {
    const [student] = await tx
      .select({
        id: students.id,
        publicId: students.publicId,
        status: students.status,
        branchId: students.branchId,
      })
      .from(students)
      .where(and(eq(students.id, result.data.studentId), eq(students.schoolId, context.schoolId)))
      .for("update")
      .limit(1);
    if (!student) return "student-not-found";
    if (student.status !== "admitted" && student.status !== "active") return "student-not-ready";

    const [section] = await tx
      .select({
        id: classSections.id,
        academicYearId: classSections.academicYearId,
        capacity: classSections.capacity,
        yearStartDate: academicYears.startDate,
        yearEndDate: academicYears.endDate,
        yearStatus: academicYears.status,
        branchId: classLevels.branchId,
      })
      .from(classSections)
      .innerJoin(academicYears, eq(classSections.academicYearId, academicYears.id))
      .innerJoin(classLevels, eq(classSections.classLevelId, classLevels.id))
      .where(
        and(
          eq(classSections.id, result.data.sectionId),
          eq(classSections.schoolId, context.schoolId),
          eq(classLevels.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!section) return "section-not-found";
    if (student.branchId !== null && student.branchId !== section.branchId) return "branch-mismatch";
    if (section.yearStatus !== "active") return "year-not-active";
    if (!isDateRangeWithin(result.data.eventDate, result.data.eventDate, section.yearStartDate, section.yearEndDate)) {
      return "date-outside-year";
    }

    const [existingYearEnrollment] = await tx
      .select({ id: studentEnrollments.id })
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.schoolId, context.schoolId),
          eq(studentEnrollments.studentId, student.id),
          eq(studentEnrollments.academicYearId, section.academicYearId),
        ),
      )
      .for("update")
      .limit(1);
    if (existingYearEnrollment) {
      if (result.data.eventType !== "in_school_transfer") return "already-enrolled-this-year";
      const [currentYearEnrollment] = await tx
        .select({
          id: studentEnrollments.id,
          classSectionId: studentEnrollments.classSectionId,
          status: studentEnrollments.status,
        })
        .from(studentEnrollments)
        .where(and(
          eq(studentEnrollments.id, existingYearEnrollment.id),
          eq(studentEnrollments.schoolId, context.schoolId),
        ))
        .for("update")
        .limit(1);
      if (!currentYearEnrollment || currentYearEnrollment.status !== "enrolled") {
        return "existing-year-enrollment-not-current";
      }
      if (currentYearEnrollment.classSectionId === section.id) return "already-in-target-section";

      if (section.capacity !== null) {
        const [enrollmentCount] = await tx
          .select({ total: count() })
          .from(studentEnrollments)
          .where(and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.classSectionId, section.id),
            eq(studentEnrollments.status, "enrolled"),
          ));
        if (Number(enrollmentCount.total) >= section.capacity) return "section-full";
      }

      await tx.update(studentEnrollments)
        .set({ classSectionId: section.id })
        .where(and(
          eq(studentEnrollments.id, currentYearEnrollment.id),
          eq(studentEnrollments.schoolId, context.schoolId),
        ));
      if (student.status === "admitted") {
        await tx.update(students)
          .set({ status: "active" })
          .where(and(eq(students.id, student.id), eq(students.schoolId, context.schoolId)));
      }
      await tx.insert(studentAcademicEvents).values({
        publicId: eventPublicId,
        schoolId: context.schoolId,
        studentId: student.id,
        fromEnrollmentId: currentYearEnrollment.id,
        toEnrollmentId: currentYearEnrollment.id,
        fromClassSectionId: currentYearEnrollment.classSectionId,
        toClassSectionId: section.id,
        eventType: "transfer_in_school",
        eventDate: result.data.eventDate,
        reason: result.data.reason,
        createdBy: context.user.id,
      });
      await writeAudit(
        tx,
        context,
        "student.enrollment.transfer_in_school",
        "student_academic_event",
        eventPublicId,
        ["classSectionId", "eventDate", "reason"],
      );
      if (student.status === "admitted") {
        await writeAudit(
          tx,
          context,
          "student.status.admitted.to.active",
          "student",
          student.publicId,
          ["status"],
        );
      }
      return "transferred";
    }

    if (result.data.eventType === "in_school_transfer") return "current-year-enrollment-not-found";

    const [currentEnrollment] = await tx
      .select({ id: studentEnrollments.id })
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.schoolId, context.schoolId),
          eq(studentEnrollments.studentId, student.id),
          eq(studentEnrollments.status, "enrolled"),
        ),
      )
      .for("update")
      .limit(1);
    if (currentEnrollment) return "finish-current-enrollment";

    if (section.capacity !== null) {
      const [enrollmentCount] = await tx
        .select({ total: count() })
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.classSectionId, section.id),
            eq(studentEnrollments.status, "enrolled"),
          ),
        );
      if (Number(enrollmentCount.total) >= section.capacity) return "section-full";
    }

    await tx.insert(studentEnrollments).values({
      publicId: enrollmentPublicId,
      schoolId: context.schoolId,
      studentId: student.id,
      academicYearId: section.academicYearId,
      classSectionId: section.id,
      billingCategory: result.data.billingCategory,
      enrolledAt: result.data.eventDate,
    });
    const [enrollment] = await tx
      .select({ id: studentEnrollments.id })
      .from(studentEnrollments)
      .where(eq(studentEnrollments.publicId, enrollmentPublicId))
      .limit(1);
    if (!enrollment) throw new Error("The new enrollment could not be read after insertion.");

    if (student.status === "admitted" || student.branchId === null) {
      await tx
        .update(students)
        .set({
          ...(student.status === "admitted" ? { status: "active" } : {}),
          ...(student.branchId === null ? { branchId: section.branchId } : {}),
        })
        .where(and(eq(students.id, student.id), eq(students.schoolId, context.schoolId)));
    }
    await tx.insert(studentAcademicEvents).values({
      publicId: eventPublicId,
      schoolId: context.schoolId,
      studentId: student.id,
      toEnrollmentId: enrollment.id,
      toClassSectionId: section.id,
      eventType: result.data.eventType,
      eventDate: result.data.eventDate,
      reason: result.data.reason,
      externalInstitution: result.data.externalInstitution || null,
      createdBy: context.user.id,
    });
    await writeAudit(
      tx,
      context,
      `student.enrollment.${result.data.eventType}`,
      "student",
      student.publicId,
      ["academicYearId", "classSectionId", "billingCategory", "branchId", "status"],
    );
    return "created";
  }).catch((error: unknown) => {
    if (isDuplicateEntryError(error)) return "enrollment-conflict" as const;
    throw error;
  });

  const placementErrors: Record<string, string> = {
    "student-not-found": "Choose a student belonging to your school.",
    "student-not-ready": "Only admitted or active students can be placed in a class.",
    "section-not-found": "Choose a class section belonging to your school.",
    "branch-mismatch": "Choose a class section at the student's branch.",
    "year-not-active": "Students can only be placed in a section for the active academic year.",
    "date-outside-year": "The placement date must fall within the active academic year.",
    "already-enrolled-this-year": "This student already has an enrollment record for that academic year. Choose In-school transfer to move them to another class.",
    "existing-year-enrollment-not-current": "This student's record for the active year is not currently enrolled and cannot be moved.",
    "already-in-target-section": "This student is already assigned to the selected class section.",
    "current-year-enrollment-not-found": "An in-school transfer requires a current enrollment in the active academic year.",
    "finish-current-enrollment": "Complete or transfer the student's current enrollment before placing them again.",
    "section-full": "The selected class section has reached its capacity.",
    "enrollment-conflict": "The student's enrollment changed while placing them. Reload the page and review the current enrollment.",
  };
  if (outcome !== "created" && outcome !== "transferred") {
    return { error: placementErrors[outcome] ?? "The placement could not be completed." };
  }

  revalidatePath("/admin/academics");
  revalidatePath("/admin/students");
  revalidatePath("/admin/students/promote");
  revalidatePath("/admin/students/unassigned");
  revalidatePath("/admin/dashboard");
  return { success: true };
}

const enrollmentOperationSchema = z.object({
  enrollmentId: idField,
  operation: z.enum(enrollmentOperationTypes),
  targetYearId: optionalIdField,
  targetSectionId: optionalIdField,
  eventDate: dateField,
  reason: requiredText(1000),
  externalInstitution: z.string().trim().max(255),
});

export async function recordEnrollmentOperation(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission("students.update");
  const result = await processEnrollmentOperation(context, formData);
  if (result.success) {
    revalidateEnrollmentPages();
  }
  return result;
}

function revalidateEnrollmentPages() {
  revalidatePath("/admin/academics");
  revalidatePath("/admin/students");
  revalidatePath("/admin/students/promote");
  revalidatePath("/admin/dashboard");
}

async function processEnrollmentOperation(
  context: Awaited<ReturnType<typeof requireSchoolPermission>>,
  formData: FormData,
): Promise<AcademicActionState> {
  const result = enrollmentOperationSchema.safeParse({
    enrollmentId: readFormValue(formData, "enrollmentId"),
    operation: readFormValue(formData, "operation"),
    targetYearId: readFormValue(formData, "targetYearId"),
    targetSectionId: readFormValue(formData, "targetSectionId"),
    eventDate: readFormValue(formData, "eventDate"),
    reason: readFormValue(formData, "reason"),
    externalInstitution: readFormValue(formData, "externalInstitution"),
  });
  if (!result.success) return { error: "Enter valid enrollment operation details and an explanation." };
  if (result.data.operation === "transfer_out" && !result.data.externalInstitution) {
    return { error: "Enter the destination school for a transfer-out." };
  }
  if (
    result.data.operation !== "transfer_out" &&
    result.data.operation !== "graduate" &&
    (result.data.targetYearId === null || result.data.targetSectionId === null)
  ) {
    return { error: "Choose the destination academic year and class section." };
  }
  if (
    (result.data.operation === "transfer_out" || result.data.operation === "graduate") &&
    (result.data.targetYearId !== null || result.data.targetSectionId !== null)
  ) {
    return { error: "Do not select a destination year or section for this operation." };
  }

  const eventPublicId = randomUUID();
  const nextEnrollmentPublicId = randomUUID();
  let automaticInvoiceCount = 0;
  let billingWarning: string | undefined;
  const outcome = await db.transaction(async (tx) => {
    const [sourceReference] = await tx
      .select({ studentId: studentEnrollments.studentId })
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.id, result.data.enrollmentId),
          eq(studentEnrollments.schoolId, context.schoolId),
        ),
      )
      .limit(1);
    if (!sourceReference) return "enrollment-not-found";

    const [student] = await tx
      .select({ id: students.id, publicId: students.publicId, status: students.status })
      .from(students)
      .where(
        and(
          eq(students.id, sourceReference.studentId),
          eq(students.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!student) return "source-structure-invalid";
    if (!canReceiveEnrollmentOperation(student.status, result.data.operation)) {
      return "student-not-active";
    }

    const [source] = await tx
      .select({
        id: studentEnrollments.id,
        publicId: studentEnrollments.publicId,
        studentId: studentEnrollments.studentId,
        academicYearId: studentEnrollments.academicYearId,
        classSectionId: studentEnrollments.classSectionId,
        billingCategory: studentEnrollments.billingCategory,
        status: studentEnrollments.status,
      })
      .from(studentEnrollments)
      .where(
        and(
          eq(studentEnrollments.id, result.data.enrollmentId),
          eq(studentEnrollments.schoolId, context.schoolId),
        ),
      )
      .for("update")
      .limit(1);
    if (!source) return "enrollment-not-found";
    if (source.status !== "enrolled") return "enrollment-not-current";

    const [sourceYear] = await tx
      .select({
        id: academicYears.id,
        startDate: academicYears.startDate,
        endDate: academicYears.endDate,
        status: academicYears.status,
      })
      .from(academicYears)
      .where(
        and(
          eq(academicYears.id, source.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
        ),
      )
      .limit(1);
    const [sourceSection] = await tx
      .select({
        id: classSections.id,
        classLevelId: classSections.classLevelId,
        academicYearId: classSections.academicYearId,
      })
      .from(classSections)
      .where(
        and(
          eq(classSections.id, source.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ),
      )
      .limit(1);
    if (
      !sourceYear ||
      !sourceSection ||
      sourceSection.academicYearId !== source.academicYearId
    ) {
      return "source-structure-invalid";
    }
    if (sourceYear.status !== "active") return "source-year-not-active";

    let targetYear:
      | { id: number; startDate: string; status: string }
      | undefined;
    let targetSection:
      | { id: number; classLevelId: number; academicYearId: number; capacity: number | null }
      | undefined;

    if (result.data.targetYearId !== null) {
      const [year] = await tx
        .select({
          id: academicYears.id,
          startDate: academicYears.startDate,
          status: academicYears.status,
        })
        .from(academicYears)
        .where(
          and(
            eq(academicYears.id, result.data.targetYearId),
            eq(academicYears.schoolId, context.schoolId),
          ),
        )
        .for("update")
        .limit(1);
      targetYear = year;
      if (!targetYear) return "target-year-not-found";
      if (targetYear.status === "archived") return "target-year-archived";
    }

    if (result.data.targetSectionId !== null) {
      const [section] = await tx
        .select({
          id: classSections.id,
          classLevelId: classSections.classLevelId,
          academicYearId: classSections.academicYearId,
          capacity: classSections.capacity,
        })
        .from(classSections)
        .where(
          and(
            eq(classSections.id, result.data.targetSectionId),
            eq(classSections.schoolId, context.schoolId),
          ),
        )
        .for("update")
        .limit(1);
      targetSection = section;
      if (!targetSection || !targetYear) return "target-section-not-found";
      if (targetSection.academicYearId !== targetYear.id) return "target-section-year-mismatch";
    }

    if (
      !isValidEnrollmentOperation({
        operation: result.data.operation,
        sourceYearStartDate: sourceYear.startDate,
        targetYearStartDate: targetYear?.startDate,
        sourceClassLevelId: sourceSection.classLevelId,
        targetClassLevelId: targetSection?.classLevelId,
        sourceSectionId: sourceSection.id,
        targetSectionId: targetSection?.id,
      })
    ) {
      return "operation-invalid";
    }

    const isInYearTransfer = result.data.operation === "transfer_in_school";
    const isNextYearOperation =
      result.data.operation === "promote" || result.data.operation === "repeat";
    if (isNextYearOperation && result.data.eventDate < sourceYear.endDate) {
      return "operation-before-year-end";
    }
    if (
      isInYearTransfer &&
      !isDateRangeWithin(result.data.eventDate, result.data.eventDate, sourceYear.startDate, sourceYear.endDate)
    ) {
      return "operation-outside-year";
    }
    if (
      result.data.operation === "graduate" &&
      result.data.eventDate < sourceYear.endDate
    ) {
      return "operation-before-year-end";
    }
    if (
      result.data.operation === "transfer_out" &&
      !isDateRangeWithin(result.data.eventDate, result.data.eventDate, sourceYear.startDate, sourceYear.endDate)
    ) {
      return "operation-outside-year";
    }

    if (targetSection && isNextYearOperation) {
      const [otherActiveEnrollment] = await tx
        .select({ id: studentEnrollments.id })
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.studentId, source.studentId),
            eq(studentEnrollments.status, "enrolled"),
            ne(studentEnrollments.id, source.id),
          ),
        )
        .for("update")
        .limit(1);
      if (otherActiveEnrollment) return "other-current-enrollment";
    }

    if (targetSection && targetSection.capacity !== null) {
      const [enrollmentCount] = await tx
        .select({ total: count() })
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.classSectionId, targetSection.id),
            eq(studentEnrollments.status, "enrolled"),
          ),
        );
      if (Number(enrollmentCount.total) >= targetSection.capacity) return "section-full";
    }

    let nextEnrollmentId: number | null = null;
    if (isNextYearOperation && targetSection && targetYear) {
      const [existingDestination] = await tx
        .select({ id: studentEnrollments.id })
        .from(studentEnrollments)
        .where(
          and(
            eq(studentEnrollments.schoolId, context.schoolId),
            eq(studentEnrollments.studentId, source.studentId),
            eq(studentEnrollments.academicYearId, targetYear.id),
          ),
        )
        .for("update")
        .limit(1);
      if (existingDestination) return "already-enrolled-target-year";
    }

    if (isInYearTransfer && targetSection) {
      await tx
        .update(studentEnrollments)
        .set({ classSectionId: targetSection.id })
        .where(
          and(
            eq(studentEnrollments.id, source.id),
            eq(studentEnrollments.schoolId, context.schoolId),
          ),
        );
      nextEnrollmentId = source.id;
      const billing = await createEnrollmentFeeInvoices(tx, {
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        enrollmentId: source.id,
      });
      automaticInvoiceCount += billing.created;
      billingWarning ??= billing.skippedReason;
      if (student.status === "admitted") {
        await tx.update(students)
          .set({ status: "active" })
          .where(and(eq(students.id, student.id), eq(students.schoolId, context.schoolId)));
      }
    } else {
      const nextStatus =
        result.data.operation === "promote"
          ? "completed"
          : result.data.operation === "repeat"
            ? "repeated"
            : result.data.operation === "transfer_out"
              ? "transferred"
              : "graduated";
      await tx
        .update(studentEnrollments)
        .set({ status: nextStatus })
        .where(
          and(
            eq(studentEnrollments.id, source.id),
            eq(studentEnrollments.schoolId, context.schoolId),
          ),
        );
      if (isNextYearOperation && targetSection && targetYear) {
        await tx.insert(studentEnrollments).values({
          publicId: nextEnrollmentPublicId,
          schoolId: context.schoolId,
          studentId: source.studentId,
          academicYearId: targetYear.id,
          classSectionId: targetSection.id,
          billingCategory: source.billingCategory,
          enrolledAt: targetYear.startDate,
        });
        const [nextEnrollment] = await tx
          .select({ id: studentEnrollments.id })
          .from(studentEnrollments)
          .where(eq(studentEnrollments.publicId, nextEnrollmentPublicId))
          .limit(1);
        if (!nextEnrollment) throw new Error("The next enrollment could not be read after insertion.");
        nextEnrollmentId = nextEnrollment.id;
        const billing = await createEnrollmentFeeInvoices(tx, {
          schoolId: context.schoolId,
          actorUserId: context.user.id,
          enrollmentId: nextEnrollment.id,
        });
        automaticInvoiceCount += billing.created;
        billingWarning ??= billing.skippedReason;
      }
      if (result.data.operation === "transfer_out" || result.data.operation === "graduate") {
        await tx
          .update(students)
          .set({ status: "inactive" })
          .where(
            and(
              eq(students.id, student.id),
              eq(students.schoolId, context.schoolId),
            ),
          );
      }
    }
    if (isInYearTransfer && student.status === "admitted") {
      await writeAudit(
        tx,
        context,
        "student.status.admitted.to.active",
        "student",
        student.publicId,
        ["status"],
      );
    }

    await tx.insert(studentAcademicEvents).values({
      publicId: eventPublicId,
      schoolId: context.schoolId,
      studentId: source.studentId,
      fromEnrollmentId: source.id,
      toEnrollmentId: nextEnrollmentId,
      fromClassSectionId: source.classSectionId,
      toClassSectionId: targetSection?.id ?? null,
      eventType: result.data.operation,
      eventDate: result.data.eventDate,
      reason: result.data.reason,
      externalInstitution: result.data.externalInstitution || null,
      createdBy: context.user.id,
    });
    await writeAudit(
      tx,
      context,
      `student.enrollment.${result.data.operation}`,
      "student_academic_event",
      eventPublicId,
      ["eventType", "eventDate", "reason", "classSectionId"],
    );
    if (result.data.operation === "transfer_out" || result.data.operation === "graduate") {
      await writeAudit(
        tx,
        context,
        `student.status.active.to.inactive`,
        "student",
        student.publicId,
        ["status"],
      );
    }
    return "recorded";
  }).catch((error: unknown) => {
    if (isDuplicateEntryError(error)) return "enrollment-conflict" as const;
    throw error;
  });

  const operationErrors: Record<string, string> = {
    "enrollment-not-found": "Choose an enrollment belonging to your school.",
    "enrollment-not-current": "Only a current enrollment can receive an academic operation.",
    "student-not-active": "Only active students can receive this academic operation. An admitted student with a current enrollment can use an in-school transfer.",
    "source-structure-invalid": "The enrollment's academic year or section could not be verified.",
    "source-year-not-active": "The source enrollment must belong to the active academic year.",
    "target-year-not-found": "Choose a destination academic year belonging to your school.",
    "target-year-archived": "Students cannot be enrolled in an archived academic year.",
    "target-section-not-found": "Choose a destination section belonging to your school.",
    "target-section-year-mismatch": "The destination section must belong to the selected academic year.",
    "operation-invalid": "The selected operation does not match the source and destination classes.",
    "operation-before-year-end": "Promotion, repetition, and graduation must be dated on or after the academic year ends.",
    "operation-outside-year": "An in-year transfer must be dated within the active academic year.",
    "other-current-enrollment": "Resolve the student's other current enrollment before advancing them.",
    "section-full": "The destination class section has reached its capacity.",
    "already-enrolled-target-year": "The student already has an enrollment record for the destination year.",
    "enrollment-conflict": "The student's enrollment changed while recording this operation. Reload the page and review the current enrollment.",
  };
  if (outcome !== "recorded") {
    return { error: operationErrors[outcome] ?? "The academic operation could not be completed." };
  }

  await refreshOpenPerStudentSubscriptionInvoice(context.schoolId, context.user.id);
  if (automaticInvoiceCount > 0) {
    updateTag(`fees-overview-${context.schoolId}`);
    revalidatePath("/admin/fees");
    revalidatePath("/admin/fees/collection");
  }
  return {
    success: true,
    invoicesCreated: automaticInvoiceCount,
    ...(automaticInvoiceCount > 0
      ? { message: `${automaticInvoiceCount} fee invoice${automaticInvoiceCount === 1 ? " was" : "s were"} generated automatically.` }
      : billingWarning ? { message: `Enrollment updated, but automatic billing was skipped. ${billingWarning}` } : {}),
  };
}

export async function recordEnrollmentOperationsBulk(
  _previousState: AcademicActionState,
  formData: FormData,
): Promise<AcademicActionState> {
  const context = await requireSchoolPermission("students.update");
  const enrollmentIds = z.array(idField).min(1).max(500).safeParse(formData.getAll("enrollmentIds"));
  if (!enrollmentIds.success || new Set(enrollmentIds.data).size !== enrollmentIds.data.length) {
    return { error: "Select at least one student and remove any duplicate selections." };
  }

  const names = await db.select({
    enrollmentId: studentEnrollments.id,
    firstName: students.firstName,
    lastName: students.lastName,
  }).from(studentEnrollments)
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .where(and(
      eq(studentEnrollments.schoolId, context.schoolId),
      inArray(studentEnrollments.id, enrollmentIds.data),
    ));
  const studentNameByEnrollmentId = new Map(
    names.map((student) => [student.enrollmentId, `${student.firstName} ${student.lastName}`]),
  );
  const results: (AcademicActionState | undefined)[] = new Array(enrollmentIds.data.length);
  let nextIndex = 0;
  const worker = async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= enrollmentIds.data.length) return;
      const operationData = new FormData();
      for (const name of ["operation", "targetYearId", "targetSectionId", "eventDate", "reason", "externalInstitution"]) {
        const value = formData.get(name);
        if (typeof value === "string") operationData.set(name, value);
      }
      operationData.set("enrollmentId", String(enrollmentIds.data[index]));
      try {
        results[index] = await processEnrollmentOperation(context, operationData);
      } catch (error) {
        console.error("Bulk student enrollment operation failed unexpectedly.", error);
        results[index] = { error: "The operation failed unexpectedly." };
      }
    }
  };
  await Promise.all(Array.from(
    { length: Math.min(8, enrollmentIds.data.length) },
    () => worker(),
  ));

  const completed = results.filter((result) => result?.success).length;
  const invoicesCreated = results.reduce((total, result) => total + (result?.invoicesCreated ?? 0), 0);
  const billingWarnings = [...new Set(results.flatMap((result) =>
    result?.message?.includes("automatic billing was skipped") ? [result.message] : [],
  ))];
  const failed = results.flatMap((result, index) => result?.success
    ? []
    : [{
      name: studentNameByEnrollmentId.get(enrollmentIds.data[index]) ?? "Student",
      reason: result?.error ?? "The enrollment could not be found.",
    }]);
  if (!completed) {
    const firstFailures = failed.slice(0, 5).map((item) => `${item.name}: ${item.reason}`).join(" ");
    return { error: `No students were processed. ${firstFailures}` };
  }

  revalidateEnrollmentPages();
  const message = `${failed.length
    ? `Processed ${completed} of ${enrollmentIds.data.length} students. Not processed: ${failed.slice(0, 5).map((item) => `${item.name} (${item.reason})`).join("; ")}${failed.length > 5 ? `; and ${failed.length - 5} more.` : "."}`
    : `Successfully processed all ${completed} selected students.`}${invoicesCreated ? ` Generated ${invoicesCreated} fee invoice${invoicesCreated === 1 ? "" : "s"} automatically.` : ""}${billingWarnings.length ? ` Billing notice: ${billingWarnings.slice(0, 3).join(" ")}` : ""}`;
  return { success: true, message, invoicesCreated };
}
