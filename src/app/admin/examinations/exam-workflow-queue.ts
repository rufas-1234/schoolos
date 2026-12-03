import { and, asc, eq, inArray, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  classLevels,
  classSections,
  classSubjects,
  examClasses,
  examSubjects,
  examinations,
  staffMembers,
  subjects,
  teachers,
} from "@/db/schema";

export type ExamWorkflowQueueRow = {
  examClassId: number;
  examId: number;
  examName: string;
  examStartDate: string;
  yearName: string;
  classLevelId: number;
  className: string;
  examSubjectId: number;
  subjectName: string;
  subjectStatus: string;
};

export type ExamWorkflowQueueClassGroup = Omit<
  ExamWorkflowQueueRow,
  "examSubjectId" | "subjectName" | "subjectStatus"
> & {
  subjects: Array<{ id: number; name: string; status: string }>;
};

export function groupExamWorkflowQueueRows(rows: ExamWorkflowQueueRow[]): ExamWorkflowQueueClassGroup[] {
  const classGroups = new Map<number, ExamWorkflowQueueClassGroup>();
  for (const row of rows) {
    const group = classGroups.get(row.examClassId) ?? {
      examClassId: row.examClassId,
      examId: row.examId,
      examName: row.examName,
      examStartDate: row.examStartDate,
      yearName: row.yearName,
      classLevelId: row.classLevelId,
      className: row.className,
      subjects: [],
    };
    group.subjects.push({
      id: row.examSubjectId,
      name: row.subjectName,
      status: row.subjectStatus,
    });
    classGroups.set(row.examClassId, group);
  }
  return [...classGroups.values()];
}

export async function getExamWorkflowQueueRows(context: {
  schoolId: number;
  user: { id: string };
  grantedPermissions: readonly string[];
}): Promise<ExamWorkflowQueueRow[]> {
  const canReviewAllClasses = context.grantedPermissions.includes("results.approve") ||
    context.grantedPermissions.includes("results.publish");
  const teacherIds = canReviewAllClasses
    ? []
    : (await db.select({ id: teachers.id }).from(teachers)
      .innerJoin(staffMembers, and(
        eq(staffMembers.id, teachers.staffMemberId!),
        eq(staffMembers.schoolId, context.schoolId),
        eq(staffMembers.linkedUserId, context.user.id),
        eq(staffMembers.status, "active"),
      ))
      .where(and(
        eq(teachers.schoolId, context.schoolId),
        eq(teachers.status, "active"),
      ))).map((teacher) => teacher.id);

  if (!canReviewAllClasses && teacherIds.length === 0) return [];

  return db.selectDistinct({
    examClassId: examClasses.id,
    examId: examinations.id,
    examName: examinations.name,
    examStartDate: examinations.startDate,
    yearName: academicYears.name,
    classLevelId: examClasses.classLevelId,
    className: classLevels.name,
    examSubjectId: examSubjects.id,
    subjectName: subjects.name,
    subjectStatus: examSubjects.status,
  }).from(examClasses)
    .innerJoin(examinations, and(
      eq(examinations.id, examClasses.examinationId),
      eq(examinations.schoolId, context.schoolId),
      eq(examinations.status, "open"),
    ))
    .innerJoin(academicYears, and(
      eq(academicYears.id, examinations.academicYearId),
      eq(academicYears.schoolId, context.schoolId),
    ))
    .innerJoin(classLevels, and(
      eq(classLevels.id, examClasses.classLevelId),
      eq(classLevels.schoolId, context.schoolId),
    ))
    .leftJoin(classSections, and(
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, examClasses.classLevelId),
      eq(classSections.academicYearId, examinations.academicYearId),
      inArray(classSections.classTeacherId, teacherIds),
    ))
    .innerJoin(examSubjects, and(
      eq(examSubjects.examClassId, examClasses.id),
      eq(examSubjects.schoolId, context.schoolId),
    ))
    .innerJoin(classSubjects, and(
      eq(classSubjects.id, examSubjects.classSubjectId),
      eq(classSubjects.schoolId, context.schoolId),
    ))
    .innerJoin(subjects, and(
      eq(subjects.id, classSubjects.subjectId),
      eq(subjects.schoolId, context.schoolId),
    ))
    .where(and(
      eq(examClasses.schoolId, context.schoolId),
      canReviewAllClasses
        ? undefined
        : or(
          inArray(examClasses.classTeacherId, teacherIds),
          isNotNull(classSections.id),
        ),
    ))
    .orderBy(
      asc(examinations.startDate),
      asc(examinations.name),
      asc(classLevels.name),
      asc(subjects.name),
    );
}
