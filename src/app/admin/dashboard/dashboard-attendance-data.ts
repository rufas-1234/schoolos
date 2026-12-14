import "server-only";

import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db";
import {
  academicYears,
  classLevels,
  classSections,
  classSectionSubjectTeachers,
  classSubjects,
  schoolBranches,
  staffMembers,
  studentAttendance,
  studentEnrollments,
  students,
  teachers,
} from "@/db/schema";
import { isAttendanceStatus, type AttendanceStatus } from "@/lib/attendance-policy";

export type DashboardAttendanceSection = {
  id: number;
  label: string;
};

export type DashboardAttendanceStudent = {
  studentId: number;
  enrollmentId: number;
  firstName: string;
  lastName: string;
  admissionNumber: string | null;
  rollNumber: string | null;
  status: AttendanceStatus | null;
  note: string | null;
};

export async function getDashboardAttendanceTeacherIds(schoolId: number, userId: string) {
  const records = await db.select({ id: teachers.id })
    .from(teachers)
    .innerJoin(staffMembers, and(
      eq(staffMembers.id, teachers.staffMemberId!),
      eq(staffMembers.schoolId, schoolId),
      eq(staffMembers.linkedUserId, userId),
      eq(staffMembers.status, "active"),
    ))
    .where(and(
      eq(teachers.schoolId, schoolId),
      eq(teachers.status, "active"),
    ));
  return records.map((record) => record.id);
}

export async function getDashboardAttendanceSections({
  schoolId,
  academicYearId,
  canManageAll,
  teacherIds,
}: {
  schoolId: number;
  academicYearId: number;
  canManageAll: boolean;
  teacherIds: number[];
}): Promise<DashboardAttendanceSection[]> {
  if (!canManageAll && !teacherIds.length) return [];

  const records = await db.selectDistinct({
    id: classSections.id,
    sectionName: classSections.name,
    className: classLevels.name,
    branchName: schoolBranches.name,
    yearName: academicYears.name,
  }).from(classSections)
    .innerJoin(academicYears, and(
      eq(academicYears.id, classSections.academicYearId),
      eq(academicYears.schoolId, schoolId),
      eq(academicYears.status, "active"),
    ))
    .innerJoin(classLevels, and(
      eq(classLevels.id, classSections.classLevelId),
      eq(classLevels.schoolId, schoolId),
      eq(classLevels.status, "active"),
    ))
    .innerJoin(schoolBranches, and(
      eq(schoolBranches.id, classLevels.branchId),
      eq(schoolBranches.schoolId, schoolId),
    ))
    .leftJoin(classSubjects, and(
      eq(classSubjects.classLevelId, classLevels.id),
      eq(classSubjects.schoolId, schoolId),
    ))
    .leftJoin(classSectionSubjectTeachers, and(
      eq(classSectionSubjectTeachers.classSectionId, classSections.id),
      eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
      eq(classSectionSubjectTeachers.schoolId, schoolId),
    ))
    .where(and(
      eq(classSections.schoolId, schoolId),
      eq(classSections.academicYearId, academicYearId),
      ...(canManageAll ? [] : [or(
        inArray(classSections.classTeacherId, teacherIds),
        inArray(classSubjects.teacherId, teacherIds),
        inArray(classSectionSubjectTeachers.teacherId, teacherIds),
      )!]),
    ))
    .orderBy(asc(classLevels.name), asc(classSections.name));

  return records.map((section) => ({
    id: section.id,
    label: `${section.branchName} · ${section.yearName} · ${section.className} · ${section.sectionName}`,
  }));
}

export async function getDashboardAttendanceRoster(
  schoolId: number,
  academicYearId: number,
  classSectionId: number,
  attendanceDate: string,
): Promise<DashboardAttendanceStudent[]> {
  const records = await db.select({
    studentId: students.id,
    enrollmentId: studentEnrollments.id,
    firstName: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    rollNumber: studentEnrollments.rollNumber,
    status: studentAttendance.status,
    note: studentAttendance.note,
  }).from(studentEnrollments)
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, schoolId),
    ))
    .leftJoin(studentAttendance, and(
      eq(studentAttendance.enrollmentId, studentEnrollments.id),
      eq(studentAttendance.classSectionId, classSectionId),
      eq(studentAttendance.attendanceDate, attendanceDate),
      eq(studentAttendance.schoolId, schoolId),
    ))
    .where(and(
      eq(studentEnrollments.schoolId, schoolId),
      eq(studentEnrollments.classSectionId, classSectionId),
      eq(studentEnrollments.academicYearId, academicYearId),
      eq(studentEnrollments.status, "enrolled"),
      ne(students.status, "disabled"),
    ))
    .orderBy(asc(students.lastName), asc(students.firstName));

  return records.map((record) => ({
    ...record,
    status: typeof record.status === "string" && isAttendanceStatus(record.status)
      ? record.status
      : null,
  }));
}
