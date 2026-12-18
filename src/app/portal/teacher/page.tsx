import Link from "next/link";
import { and, asc, count, eq, gte, inArray, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import { AlertTriangle, ArrowLeft, ArrowUpRight, BookOpenCheck, CalendarDays, ClipboardCheck, GraduationCap, UsersRound } from "lucide-react";
import { db } from "@/db";
import {
  academicYears,
  classLevels,
  classRooms,
  classRoutineBlocks,
  classRoutines,
  classSections,
  classSectionSubjectTeachers,
  classSubjects,
  examClasses,
  examAttendance,
  examMarks,
  examSubjects,
  examTypes,
  examinations,
  studentElectiveSelections,
  schoolBranches,
  studentAttendance,
  studentEnrollments,
  students,
  staffMembers,
  subjects,
  teachers,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isCalendarDate } from "@/lib/academic-policy";
import { attendanceStatuses, isAttendanceStatus, isValidAttendanceDateRange } from "@/lib/attendance-policy";
import { formatCalendarDateLabel, todayInTimezone } from "@/lib/school-date";
import { getElectiveAttendanceDefault, isElectiveSelectionStatus } from "@/lib/elective-selection-policy";
import { canManageAllAttendanceSections } from "@/lib/teacher-attendance-policy";
import { canEditExamAttendance } from "@/lib/examination-policy";
import { getExamSubjectMarkEntryScope } from "@/lib/exam-subject-teacher-scope";
import {
  countTeacherMissingMarks,
  getTeacherMarkAttendanceState,
  matchesTeacherExamAssessment,
} from "@/lib/teacher-portal-policy";
import { matchesSearchWords } from "@/lib/search-policy";
import { AdminDataTable, DashboardActionPopup } from "@/components/admin-data-table";
import { AttendanceTrendChart, type AttendanceTrendPoint } from "@/app/admin/dashboard/attendance-trend-chart";
import { PrintButton } from "@/components/print-button";
import { DateInput } from "@/components/ui/date-input";
import { SearchableSelect } from "@/components/searchable-select";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { WorkspaceQuickSearch } from "@/components/workspace-quick-search";
import { TeacherPortalShell } from "./teacher-portal-shell";
import { TeacherMarksEntryPicker } from "./teacher-marks-entry-picker";
import type { TeacherMarkAssessmentOption } from "@/lib/teacher-mark-assessment-picker";
import { TeacherClassAttendance } from "./teacher-class-attendance";
import { ReviewSubjectForm, SaveExamAttendanceForm } from "@/app/admin/examinations/examination-forms";

export const dynamic = "force-dynamic";

const weekdays = new Map([
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [7, "Sunday"],
]);

const sectionTitles: Record<string, string> = {
  classes: "My Classes",
  register: "Class register & attendance",
  "attendance-reports": "Attendance reports",
  assessments: "Examination work",
  "exam-attendance": "Exam attendance",
  timetable: "My timetable",
};

export default async function TeacherPortalPage({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string | string[];
    q?: string | string[];
    status?: string | string[];
    examTitle?: string | string[];
    sectionId?: string | string[];
    classLevelId?: string | string[];
    classSectionId?: string | string[];
    attendanceDate?: string | string[];
    attendanceStart?: string | string[];
    attendanceEnd?: string | string[];
    attendanceSectionId?: string | string[];
    attendanceStatus?: string | string[];
    examSubjectId?: string | string[];
  }>;
}) {
  const context = await requireSchoolPermission("results.enter");
  const params = await searchParams;
  const sectionParam = typeof params.section === "string" ? params.section : "overview";
  const activeSection = ["overview", "classes", "register", "attendance-reports", "assessments", "exam-attendance", "timetable"].includes(sectionParam)
    ? sectionParam
    : "overview";
  const showOverview = activeSection === "overview";
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const normalizedSearch = search.toLocaleLowerCase();
  const assessmentStatusFilter = ["open", "published"].includes(typeof params.status === "string" ? params.status : "")
    ? params.status as "open" | "published"
    : "";
  const requestedExamTitle = typeof params.examTitle === "string" ? params.examTitle : "";
  const assessmentTitleFilter = /^\d+$/.test(requestedExamTitle) ? requestedExamTitle : "";
  const requestedAssessmentSectionId = typeof params.sectionId === "string" ? params.sectionId : "";
  const assessmentSectionFilter = /^\d+$/.test(requestedAssessmentSectionId) && Number.isSafeInteger(Number(requestedAssessmentSectionId))
    ? Number(requestedAssessmentSectionId)
    : null;
  const requestedClassLevelId = typeof params.classLevelId === "string" ? params.classLevelId : "";
  const assessmentClassFilter = /^\d+$/.test(requestedClassLevelId) && Number.isSafeInteger(Number(requestedClassLevelId))
    ? Number(requestedClassLevelId)
    : null;
  const requestedSectionId = typeof params.classSectionId === "string" && /^\d+$/.test(params.classSectionId)
    ? Number(params.classSectionId)
    : null;
  const requestedDate = typeof params.attendanceDate === "string" && isCalendarDate(params.attendanceDate)
    ? params.attendanceDate
    : todayInTimezone(context.schoolTimezone);
  const today = todayInTimezone(context.schoolTimezone);
  const defaultAttendanceReportStartDate = new Date(`${today}T00:00:00.000Z`);
  defaultAttendanceReportStartDate.setUTCDate(defaultAttendanceReportStartDate.getUTCDate() - 29);
  const defaultAttendanceReportStart = defaultAttendanceReportStartDate.toISOString().slice(0, 10);
  const candidateAttendanceReportStart = typeof params.attendanceStart === "string" ? params.attendanceStart : "";
  const candidateAttendanceReportEnd = typeof params.attendanceEnd === "string" ? params.attendanceEnd : "";
  const attendanceReportRangeValid = isValidAttendanceDateRange(
    candidateAttendanceReportStart,
    candidateAttendanceReportEnd,
  );
  const attendanceReportStart = attendanceReportRangeValid
    ? candidateAttendanceReportStart
    : defaultAttendanceReportStart;
  const attendanceReportEnd = attendanceReportRangeValid ? candidateAttendanceReportEnd : today;
  const hasInvalidAttendanceReportRange = Boolean(candidateAttendanceReportStart || candidateAttendanceReportEnd) &&
    !attendanceReportRangeValid;
  const requestedAttendanceReportStatus = typeof params.attendanceStatus === "string"
    ? params.attendanceStatus
    : "";
  const selectedAttendanceReportStatus = attendanceStatuses.find((status) =>
    status === requestedAttendanceReportStatus);
  const requestedExamSubjectId = typeof params.examSubjectId === "string" &&
    /^\d+$/.test(params.examSubjectId) &&
    Number.isSafeInteger(Number(params.examSubjectId))
    ? Number(params.examSubjectId)
    : null;
  const teacherRecords = await db.select({
    id: teachers.id,
    firstName: teachers.firstName,
    lastName: teachers.lastName,
  }).from(teachers)
    .innerJoin(staffMembers, and(
      eq(staffMembers.id, teachers.staffMemberId!),
      eq(staffMembers.schoolId, context.schoolId),
      eq(staffMembers.linkedUserId, context.user.id),
      eq(staffMembers.status, "active"),
    ))
    .where(and(
      eq(teachers.schoolId, context.schoolId),
      eq(teachers.status, "active"),
    ));
  const teacherIds = [...new Set(teacherRecords.map((teacher) => teacher.id))];
  const canManageAllAttendance = canManageAllAttendanceSections(context.grantedPermissions);
  const teacherName = teacherRecords.length
    ? [...new Set(teacherRecords.map((teacher) => `${teacher.firstName} ${teacher.lastName}`))].join(" · ")
    : context.user.name;
  const teacherFirstName = teacherRecords[0]?.firstName.trim().split(/\s+/)[0] ||
    context.user.name.trim().split(/\s+/)[0] ||
    "Teacher";
  const teacherNamesById = new Map(teacherRecords.map((teacher) => [
    teacher.id,
    `${teacher.firstName} ${teacher.lastName}`,
  ]));

  const [assignments, routines, assessmentRows, classTeacherSections] = teacherIds.length
    ? await Promise.all([
      showOverview || activeSection === "classes" ? db.select({
        classSectionId: classSections.id,
        className: classLevels.name,
        sectionName: classSections.name,
        yearName: academicYears.name,
        branchName: schoolBranches.name,
        subjectName: subjects.name,
        subjectCode: subjects.code,
      }).from(classSubjects)
        .innerJoin(teachers, and(
          eq(teachers.id, classSubjects.teacherId!),
          eq(teachers.schoolId, context.schoolId),
          eq(teachers.status, "active"),
        ))
        .innerJoin(staffMembers, and(
          eq(staffMembers.id, teachers.staffMemberId!),
          eq(staffMembers.schoolId, context.schoolId),
          eq(staffMembers.linkedUserId, context.user.id),
          eq(staffMembers.status, "active"),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSubjects.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
          eq(classLevels.status, "active"),
        ))
        .innerJoin(subjects, and(
          eq(subjects.id, classSubjects.subjectId),
          eq(subjects.schoolId, context.schoolId),
        ))
        .innerJoin(classSections, and(
          eq(classSections.classLevelId, classLevels.id),
          eq(classSections.schoolId, context.schoolId),
        ))
        .innerJoin(academicYears, and(
          eq(academicYears.id, classSections.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
          eq(academicYears.status, "active"),
        ))
        .innerJoin(schoolBranches, and(
          eq(schoolBranches.id, classLevels.branchId),
          eq(schoolBranches.schoolId, context.schoolId),
        ))
        .where(and(
          eq(classSubjects.schoolId, context.schoolId),
          inArray(classSubjects.teacherId, teacherIds),
        ))
        .orderBy(asc(classLevels.name), asc(classSections.name), asc(subjects.name)) : Promise.resolve([]),
      showOverview || activeSection === "timetable" ? db.select({
        classSectionId: classRoutines.classSectionId,
        dayOfWeek: classRoutines.dayOfWeek,
        startsAt: classRoutines.startsAt,
        endsAt: classRoutines.endsAt,
        className: classLevels.name,
        sectionName: classSections.name,
        subjectName: subjects.name,
        roomNumber: classRooms.roomNumber,
        classTeacherId: classSections.classTeacherId,
        subjectTeacherId: classSubjects.teacherId,
        sectionSubjectTeacherId: classSectionSubjectTeachers.teacherId,
        assignedTeacherFirstName: teachers.firstName,
        assignedTeacherLastName: teachers.lastName,
      }).from(classRoutines)
        .innerJoin(classSubjects, and(
          eq(classSubjects.id, classRoutines.classSubjectId),
          eq(classSubjects.schoolId, context.schoolId),
        ))
        .leftJoin(classSectionSubjectTeachers, and(
          eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
          eq(classSectionSubjectTeachers.classSectionId, classRoutines.classSectionId),
          eq(classSectionSubjectTeachers.schoolId, context.schoolId),
          inArray(classSectionSubjectTeachers.teacherId, teacherIds),
        ))
        .leftJoin(teachers, and(
          eq(teachers.id, classSubjects.teacherId!),
          eq(teachers.schoolId, context.schoolId),
          eq(teachers.status, "active"),
        ))
        .innerJoin(subjects, and(
          eq(subjects.id, classSubjects.subjectId),
          eq(subjects.schoolId, context.schoolId),
        ))
        .innerJoin(classSections, and(
          eq(classSections.id, classRoutines.classSectionId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
          eq(classLevels.status, "active"),
        ))
        .innerJoin(academicYears, and(
          eq(academicYears.id, classSections.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
          eq(academicYears.status, "active"),
        ))
        .leftJoin(classRooms, and(
          eq(classRooms.id, classRoutines.classRoomId!),
          eq(classRooms.schoolId, context.schoolId),
        ))
        .where(and(
          eq(classRoutines.schoolId, context.schoolId),
          or(
            inArray(classSubjects.teacherId, teacherIds),
            inArray(classSectionSubjectTeachers.teacherId, teacherIds),
            inArray(classSections.classTeacherId, teacherIds),
          ),
        ))
        .orderBy(asc(classRoutines.dayOfWeek), asc(classRoutines.startsAt)) : Promise.resolve([]),
      showOverview || activeSection === "assessments" || activeSection === "exam-attendance" ? db.selectDistinct({
        examId: examinations.id,
        examClassId: examClasses.id,
        assessmentId: examSubjects.id,
        classSubjectId: classSubjects.id,
        isCompulsory: classSubjects.isCompulsory,
        examName: examinations.name,
        examTypeId: examTypes.id,
        examTypeName: examTypes.name,
        examStatus: examinations.status,
        assessmentStatus: examSubjects.status,
        reviewNote: examSubjects.reviewNote,
        reviewedAt: examSubjects.reviewedAt,
        examDate: examSubjects.examDate,
        classLevelId: classLevels.id,
        academicYearId: examinations.academicYearId,
        className: classLevels.name,
        subjectName: subjects.name,
        yearName: academicYears.name,
      }).from(examSubjects)
        .innerJoin(classSubjects, and(
          eq(classSubjects.id, examSubjects.classSubjectId),
          eq(classSubjects.schoolId, context.schoolId),
        ))
        .innerJoin(examClasses, and(
          eq(examClasses.id, examSubjects.examClassId),
          eq(examClasses.schoolId, context.schoolId),
        ))
        .innerJoin(examinations, and(
          eq(examinations.id, examClasses.examinationId),
          eq(examinations.schoolId, context.schoolId),
          inArray(examinations.status, ["open", "published"]),
        ))
        .leftJoin(classSections, and(
          eq(classSections.classLevelId, examClasses.classLevelId),
          eq(classSections.academicYearId, examinations.academicYearId),
          eq(classSections.schoolId, context.schoolId),
        ))
        .leftJoin(classSectionSubjectTeachers, and(
          eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
          eq(classSectionSubjectTeachers.classSectionId, classSections.id),
          eq(classSectionSubjectTeachers.schoolId, context.schoolId),
          inArray(classSectionSubjectTeachers.teacherId, teacherIds),
        ))
        .leftJoin(examTypes, and(
          eq(examTypes.id, examinations.examTypeId!),
          eq(examTypes.schoolId, context.schoolId),
        ))
        .innerJoin(academicYears, and(
          eq(academicYears.id, examinations.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
          eq(academicYears.status, "active"),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, examClasses.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
          eq(classLevels.status, "active"),
        ))
        .innerJoin(subjects, and(
          eq(subjects.id, classSubjects.subjectId),
          eq(subjects.schoolId, context.schoolId),
        ))
        .where(and(
          eq(examSubjects.schoolId, context.schoolId),
          or(
            inArray(classSubjects.teacherId, teacherIds),
            inArray(classSectionSubjectTeachers.teacherId, teacherIds),
            inArray(classSections.classTeacherId, teacherIds),
            inArray(examClasses.classTeacherId, teacherIds),
          ),
        ))
        .orderBy(asc(examSubjects.examDate), asc(classLevels.name), asc(subjects.name)) : Promise.resolve([]),
      showOverview || ["classes", "register", "timetable"].includes(activeSection) ? db.select({
        id: classSections.id,
        academicYearId: classSections.academicYearId,
        classLevelId: classSections.classLevelId,
        branchId: classLevels.branchId,
        sectionName: classSections.name,
        className: classLevels.name,
        branchName: schoolBranches.name,
        yearName: academicYears.name,
      }).from(classSections)
        .innerJoin(academicYears, and(
          eq(academicYears.id, classSections.academicYearId),
          eq(academicYears.schoolId, context.schoolId),
          eq(academicYears.status, "active"),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
          eq(classLevels.status, "active"),
        ))
        .innerJoin(schoolBranches, and(
          eq(schoolBranches.id, classLevels.branchId),
          eq(schoolBranches.schoolId, context.schoolId),
        ))
        .where(and(
          eq(classSections.schoolId, context.schoolId),
          inArray(classSections.classTeacherId, teacherIds),
        ))
        .orderBy(asc(academicYears.startDate), asc(classLevels.name), asc(classSections.name)) : Promise.resolve([]),
    ])
    : [[], [], [], []];

  const attendanceSectionRows = ["register", "attendance-reports"].includes(activeSection) &&
    (canManageAllAttendance || teacherIds.length)
    ? await db.selectDistinct({
      id: classSections.id,
      academicYearId: classSections.academicYearId,
      academicYearStartDate: academicYears.startDate,
      classLevelId: classSections.classLevelId,
      branchId: classLevels.branchId,
      sectionName: classSections.name,
      className: classLevels.name,
      branchName: schoolBranches.name,
      yearName: academicYears.name,
    }).from(classSections)
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      ))
      .innerJoin(schoolBranches, and(
        eq(schoolBranches.id, classLevels.branchId),
        eq(schoolBranches.schoolId, context.schoolId),
      ))
      .leftJoin(classSubjects, and(
        eq(classSubjects.classLevelId, classLevels.id),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .leftJoin(classSectionSubjectTeachers, and(
        eq(classSectionSubjectTeachers.classSectionId, classSections.id),
        eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
        eq(classSectionSubjectTeachers.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSections.schoolId, context.schoolId),
        ...(!canManageAllAttendance ? [or(
          inArray(classSections.classTeacherId, teacherIds),
          inArray(classSubjects.teacherId, teacherIds),
          inArray(classSectionSubjectTeachers.teacherId, teacherIds),
        )] : []),
      ))
      .orderBy(asc(academicYears.startDate), asc(classLevels.name), asc(classSections.name))
    : [];

  const requestedAttendanceReportSectionId = typeof params.attendanceSectionId === "string" &&
    /^\d+$/.test(params.attendanceSectionId) &&
    Number.isSafeInteger(Number(params.attendanceSectionId))
    ? Number(params.attendanceSectionId)
    : null;
  const selectedAttendanceReportSection = attendanceSectionRows.find((section) =>
    section.id === requestedAttendanceReportSectionId);
  const attendanceReportSectionIds = selectedAttendanceReportSection
    ? [selectedAttendanceReportSection.id]
    : attendanceSectionRows.map((section) => section.id);
  const attendanceReportRecords = activeSection === "attendance-reports" && attendanceReportSectionIds.length
    ? await db.select({
      attendanceDate: studentAttendance.attendanceDate,
      studentId: studentAttendance.studentId,
      classSectionId: studentAttendance.classSectionId,
      status: studentAttendance.status,
      note: studentAttendance.note,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      sectionName: classSections.name,
      className: classLevels.name,
      yearName: academicYears.name,
    }).from(studentAttendance)
      .innerJoin(students, and(
        eq(students.id, studentAttendance.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .innerJoin(classSections, and(
        eq(classSections.id, studentAttendance.classSectionId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentAttendance.schoolId, context.schoolId),
        inArray(studentAttendance.classSectionId, attendanceReportSectionIds),
        gte(studentAttendance.attendanceDate, attendanceReportStart),
        lte(studentAttendance.attendanceDate, attendanceReportEnd),
        ...(selectedAttendanceReportStatus
          ? [eq(studentAttendance.status, selectedAttendanceReportStatus)]
          : []),
      ))
      .orderBy(
        asc(studentAttendance.attendanceDate),
        asc(classLevels.name),
        asc(classSections.name),
        asc(students.lastName),
        asc(students.firstName),
      )
    : [];
  const attendanceReportDailyTotals = new Map<string, Record<(typeof attendanceStatuses)[number], number>>();
  const attendanceReportTotals: Record<(typeof attendanceStatuses)[number], number> = {
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
  };
  for (const record of attendanceReportRecords) {
    if (!isAttendanceStatus(record.status)) continue;
    const day = attendanceReportDailyTotals.get(record.attendanceDate) ?? {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };
    day[record.status]++;
    attendanceReportTotals[record.status]++;
    attendanceReportDailyTotals.set(record.attendanceDate, day);
  }

  const timetableSectionRows = teacherIds.length && (showOverview || activeSection === "timetable")
    ? await db.selectDistinct({ classSectionId: classSections.id })
      .from(classSections)
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .leftJoin(classSubjects, and(
        eq(classSubjects.classLevelId, classLevels.id),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .leftJoin(classSectionSubjectTeachers, and(
        eq(classSectionSubjectTeachers.classSectionId, classSections.id),
        eq(classSectionSubjectTeachers.classSubjectId, classSubjects.id),
        eq(classSectionSubjectTeachers.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSections.schoolId, context.schoolId),
        or(
          inArray(classSubjects.teacherId, teacherIds),
          inArray(classSectionSubjectTeachers.teacherId, teacherIds),
          inArray(classSections.classTeacherId, teacherIds),
        ),
      ))
    : [];
  const teacherTimetableSectionIds = timetableSectionRows.map((section) => section.classSectionId);
  const timetableBlocks = teacherTimetableSectionIds.length
    ? await db.select({
      classSectionId: classRoutineBlocks.classSectionId,
      dayOfWeek: classRoutineBlocks.dayOfWeek,
      startsAt: classRoutineBlocks.startsAt,
      endsAt: classRoutineBlocks.endsAt,
      blockType: classRoutineBlocks.blockType,
      label: classRoutineBlocks.label,
      className: classLevels.name,
      sectionName: classSections.name,
    }).from(classRoutineBlocks)
      .innerJoin(classSections, and(
        eq(classSections.id, classRoutineBlocks.classSectionId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classRoutineBlocks.schoolId, context.schoolId),
        inArray(classRoutineBlocks.classSectionId, teacherTimetableSectionIds),
      ))
      .orderBy(asc(classRoutineBlocks.dayOfWeek), asc(classRoutineBlocks.startsAt))
    : [];

  const sectionAssignments = teacherIds.length && (showOverview || activeSection === "classes")
    ? await db.select({
      classSectionId: classSections.id,
      yearName: academicYears.name,
      className: classLevels.name,
      sectionName: classSections.name,
      branchName: schoolBranches.name,
      subjectName: subjects.name,
      subjectCode: subjects.code,
    }).from(classSectionSubjectTeachers)
      .innerJoin(classSubjects, and(
        eq(classSubjects.id, classSectionSubjectTeachers.classSubjectId),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(classSections, and(
        eq(classSections.id, classSectionSubjectTeachers.classSectionId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSubjects.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      ))
      .innerJoin(schoolBranches, and(
        eq(schoolBranches.id, classLevels.branchId),
        eq(schoolBranches.schoolId, context.schoolId),
      ))
      .innerJoin(subjects, and(
        eq(subjects.id, classSubjects.subjectId),
        eq(subjects.schoolId, context.schoolId),
      ))
      .innerJoin(teachers, and(
        eq(teachers.id, classSectionSubjectTeachers.teacherId),
        eq(teachers.schoolId, context.schoolId),
        eq(teachers.status, "active"),
      ))
      .innerJoin(staffMembers, and(
        eq(staffMembers.id, teachers.staffMemberId!),
        eq(staffMembers.schoolId, context.schoolId),
        eq(staffMembers.linkedUserId, context.user.id),
        eq(staffMembers.status, "active"),
      ))
      .where(and(
        eq(classSectionSubjectTeachers.schoolId, context.schoolId),
        inArray(classSectionSubjectTeachers.teacherId, teacherIds),
      ))
      .orderBy(asc(classLevels.name), asc(classSections.name), asc(subjects.name))
    : [];
  const attendanceSectionIds = [...new Set([
    ...assignments.map((assignment) => assignment.classSectionId),
    ...sectionAssignments.map((assignment) => assignment.classSectionId),
    ...classTeacherSections.map((section) => section.id),
  ])];
  const attendanceWeekStart = new Date(
    Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000,
  ).toISOString().slice(0, 10);
  const attendanceRows = showOverview && attendanceSectionIds.length
    ? await db.select({
      attendanceDate: studentAttendance.attendanceDate,
      status: studentAttendance.status,
      total: count(),
    }).from(studentAttendance)
      .where(and(
        eq(studentAttendance.schoolId, context.schoolId),
        inArray(studentAttendance.classSectionId, attendanceSectionIds),
        gte(studentAttendance.attendanceDate, attendanceWeekStart),
        lte(studentAttendance.attendanceDate, today),
      ))
      .groupBy(studentAttendance.attendanceDate, studentAttendance.status)
      .orderBy(asc(studentAttendance.attendanceDate), asc(studentAttendance.status))
    : [];
  const attendanceByDate = new Map<string, Omit<AttendanceTrendPoint, "day">>();
  for (const row of attendanceRows) {
    const totals = attendanceByDate.get(row.attendanceDate) ?? {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };
    if (row.status === "present") totals.present += Number(row.total);
    if (row.status === "absent") totals.absent += Number(row.total);
    if (row.status === "late") totals.late += Number(row.total);
    if (row.status === "excused") totals.excused += Number(row.total);
    attendanceByDate.set(row.attendanceDate, totals);
  }
  const attendanceTrend: AttendanceTrendPoint[] = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(
      Date.parse(`${today}T00:00:00Z`) - (6 - index) * 86_400_000,
    ).toISOString().slice(0, 10);
    return {
      ...(attendanceByDate.get(date) ?? {
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      }),
      day: new Intl.DateTimeFormat("en", {
        weekday: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${date}T12:00:00Z`)),
    };
  });
  const todayAttendance = attendanceTrend[attendanceTrend.length - 1];
  const allSubjectAssignments = [...assignments, ...sectionAssignments];

  const classTeacherSubjects = classTeacherSections.length && (showOverview || activeSection === "classes")
    ? await db.select({
      classSectionId: classSections.id,
      subjectName: subjects.name,
      subjectCode: subjects.code,
      teacherFirstName: teachers.firstName,
      teacherLastName: teachers.lastName,
    }).from(classSections)
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .innerJoin(classSubjects, and(
        eq(classSubjects.classLevelId, classLevels.id),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(subjects, and(
        eq(subjects.id, classSubjects.subjectId),
        eq(subjects.schoolId, context.schoolId),
      ))
      .leftJoin(teachers, and(
        eq(teachers.id, classSubjects.teacherId!),
        eq(teachers.schoolId, context.schoolId),
        eq(teachers.status, "active"),
      ))
      .where(and(
        eq(classSections.schoolId, context.schoolId),
        inArray(classSections.id, classTeacherSections.map((section) => section.id)),
      ))
      .orderBy(asc(subjects.name))
    : [];
  const classTeacherSubjectsBySection = new Map<number, typeof classTeacherSubjects>();
  for (const subject of classTeacherSubjects) {
    const subjectsForSection = classTeacherSubjectsBySection.get(subject.classSectionId) ?? [];
    subjectsForSection.push(subject);
    classTeacherSubjectsBySection.set(subject.classSectionId, subjectsForSection);
  }
  const classTeacherSectionsWithSubjects = classTeacherSections.map((section) => ({
    ...section,
    subjects: classTeacherSubjectsBySection.get(section.id) ?? [],
  }));
  const filteredClassTeacherSections = classTeacherSectionsWithSubjects.filter((section) =>
    matchesSearchWords(
      `${section.branchName} ${section.yearName} class ${section.className} section ${section.sectionName} ${section.subjects.map((subject) => `${subject.subjectName} ${subject.subjectCode} ${subject.teacherFirstName ?? ""} ${subject.teacherLastName ?? ""}`).join(" ")}`,
      normalizedSearch,
    ),
  );

  const assessmentExamClassIds = [...new Set(assessmentRows.map((assessment) => assessment.examClassId))];
  const assessmentSectionRows = assessmentExamClassIds.length
    ? await db.select({
      examClassId: examClasses.id,
      sectionId: classSections.id,
      classLevelId: classLevels.id,
      sectionName: classSections.name,
      className: classLevels.name,
    }).from(examClasses)
      .innerJoin(examinations, and(
        eq(examinations.id, examClasses.examinationId),
        eq(examinations.schoolId, context.schoolId),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, examClasses.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .innerJoin(classSections, and(
        eq(classSections.classLevelId, examClasses.classLevelId),
        eq(classSections.academicYearId, examinations.academicYearId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .where(and(
        eq(examClasses.schoolId, context.schoolId),
        inArray(examClasses.id, assessmentExamClassIds),
      ))
      .orderBy(asc(classLevels.name), asc(classSections.name))
    : [];
  const sectionsByExamClass = new Map<number, Array<{ id: number; name: string }>>();
  for (const section of assessmentSectionRows) {
    const options = sectionsByExamClass.get(section.examClassId) ?? [];
    options.push({ id: section.sectionId, name: section.sectionName });
    sectionsByExamClass.set(section.examClassId, options);
  }
  const assessmentSectionsById = new Map<number, {
    id: number;
    label: string;
    classLevelId: number;
    examIds: Set<string>;
  }>();
  for (const section of assessmentSectionRows) {
    const option = assessmentSectionsById.get(section.sectionId) ?? {
      id: section.sectionId,
      label: `${section.className} · ${section.sectionName}`,
      classLevelId: section.classLevelId,
      examIds: new Set<string>(),
    };
    for (const assessment of assessmentRows) {
      if (assessment.examClassId === section.examClassId) option.examIds.add(String(assessment.examId));
    }
    assessmentSectionsById.set(section.sectionId, option);
  }
  const assessmentsWithSections = assessmentRows.map((assessment) => {
    const sections = sectionsByExamClass.get(assessment.examClassId) ?? [];
    return {
      ...assessment,
      sectionIds: sections.map((section) => section.id),
      sectionNames: sections.map((section) => section.name),
    };
  });
  const assessmentSectionScopes = await Promise.all(assessmentsWithSections.map(async (assessment) => ({
    assessmentId: assessment.assessmentId,
    sectionIds: (await getExamSubjectMarkEntryScope(
      assessment.assessmentId,
      context.schoolId,
      context.user.id,
    ))?.sectionIds,
  })));
  const markEntryScopeByAssessmentId = new Map<number, number[] | null | undefined>(
    assessmentSectionScopes.map(({ assessmentId, sectionIds }) => [assessmentId, sectionIds] as const),
  );
  const assessments = assessmentsWithSections.map((assessment) => {
    const sectionIds = markEntryScopeByAssessmentId.get(assessment.assessmentId);
    const visibleSections = sectionIds === null
      ? sectionsByExamClass.get(assessment.examClassId) ?? []
      : sectionIds === undefined
        ? []
        : (sectionsByExamClass.get(assessment.examClassId) ?? [])
          .filter((section) => sectionIds.includes(section.id));
    return {
      ...assessment,
      sectionIds: visibleSections.map((section) => section.id),
      sectionNames: visibleSections.map((section) => section.name),
    };
  }).filter((assessment) => assessment.sectionIds.length > 0);
  const visibleAssessmentSectionIds = new Set(assessments.flatMap((assessment) => assessment.sectionIds));
  const assessmentSections = [...assessmentSectionsById.values()]
    .filter((section) => visibleAssessmentSectionIds.has(section.id))
    .map((section) => ({
      ...section,
      examIds: assessments
        .filter((assessment) => assessment.sectionIds.includes(section.id))
        .map((assessment) => String(assessment.examId)),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const selectedAttendanceAssessment = activeSection === "exam-attendance" && requestedExamSubjectId !== null
    ? assessments.find((assessment) => assessment.assessmentId === requestedExamSubjectId)
    : undefined;
  const selectedAttendanceSectionIds = selectedAttendanceAssessment
    ? markEntryScopeByAssessmentId.get(selectedAttendanceAssessment.assessmentId)
    : undefined;
  const selectedAttendanceScope = selectedAttendanceSectionIds === undefined
    ? undefined
    : { sectionIds: selectedAttendanceSectionIds };
  const selectedAttendanceEditable = Boolean(
    selectedAttendanceAssessment &&
    selectedAttendanceScope &&
    canEditExamAttendance({
      examStatus: selectedAttendanceAssessment.examStatus,
      assessmentStatus: selectedAttendanceAssessment.assessmentStatus,
      isSuperAdmin: false,
    }),
  );
  const selectedAttendanceRows = selectedAttendanceAssessment && selectedAttendanceScope && selectedAttendanceEditable
    ? await db.select({
      enrollmentId: studentEnrollments.id,
      sectionId: classSections.id,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      sectionName: classSections.name,
      status: examAttendance.status,
      note: examAttendance.note,
      selectionStatus: studentElectiveSelections.status,
    }).from(studentEnrollments)
      .innerJoin(classSections, and(
        eq(classSections.id, studentEnrollments.classSectionId),
        eq(classSections.schoolId, context.schoolId),
        eq(classSections.classLevelId, selectedAttendanceAssessment.classLevelId),
        eq(classSections.academicYearId, selectedAttendanceAssessment.academicYearId),
      ))
      .innerJoin(students, and(
        eq(students.id, studentEnrollments.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .leftJoin(examAttendance, and(
        eq(examAttendance.examSubjectId, selectedAttendanceAssessment.assessmentId),
        eq(examAttendance.enrollmentId, studentEnrollments.id),
        eq(examAttendance.schoolId, context.schoolId),
      ))
      .leftJoin(studentElectiveSelections, and(
        eq(studentElectiveSelections.studentEnrollmentId, studentEnrollments.id),
        eq(studentElectiveSelections.classSubjectId, selectedAttendanceAssessment.classSubjectId),
        eq(studentElectiveSelections.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentEnrollments.schoolId, context.schoolId),
        eq(studentEnrollments.academicYearId, selectedAttendanceAssessment.academicYearId),
        eq(studentEnrollments.status, "enrolled"),
        ne(students.status, "disabled"),
        ...(selectedAttendanceScope.sectionIds
          ? [inArray(classSections.id, selectedAttendanceScope.sectionIds)]
          : []),
      ))
      .orderBy(asc(classSections.name), asc(students.lastName), asc(students.firstName))
    : [];
  const selectedAttendanceStudents = selectedAttendanceRows.map((student) => {
    if (student.selectionStatus !== null && !isElectiveSelectionStatus(student.selectionStatus)) {
      throw new Error(`Unknown elective selection status: ${student.selectionStatus}`);
    }
    const selectionStatus = selectedAttendanceAssessment?.isCompulsory
      ? "not_required" as const
      : student.selectionStatus ?? "pending";
    return {
      enrollmentId: student.enrollmentId,
      sectionId: student.sectionId,
      name: `${student.firstName} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      sectionName: student.sectionName,
      selectionStatus,
      status: selectionStatus === "not_required"
        ? student.status
        : getElectiveAttendanceDefault(student.selectionStatus, student.status),
      note: student.note,
    };
  });
  const draftMarkAssessments = showOverview ? assessments.filter((assessment) =>
    assessment.examStatus === "open" && assessment.assessmentStatus === "draft",
  ) : [];
  const markEntryScopeConditions = draftMarkAssessments.flatMap((assessment) => {
    const sectionIds = markEntryScopeByAssessmentId.get(assessment.assessmentId);
    if (sectionIds === undefined) return [];
    return [and(
      eq(examSubjects.id, assessment.assessmentId),
      sectionIds === null ? undefined : inArray(classSections.id, sectionIds),
    )];
  });
  const markEntryAttendanceRows = markEntryScopeConditions.length
    ? await db.select({
      examSubjectId: examSubjects.id,
      sectionId: classSections.id,
      enrollmentId: studentEnrollments.id,
      marks: examMarks.marks,
      attendanceStatus: examAttendance.status,
      attendanceNote: examAttendance.note,
      isCompulsory: classSubjects.isCompulsory,
      electiveSelectionStatus: studentElectiveSelections.status,
    }).from(examSubjects)
      .innerJoin(examClasses, and(
        eq(examClasses.id, examSubjects.examClassId),
        eq(examClasses.schoolId, context.schoolId),
      ))
      .innerJoin(classSubjects, and(
        eq(classSubjects.id, examSubjects.classSubjectId),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(examinations, and(
        eq(examinations.id, examClasses.examinationId),
        eq(examinations.schoolId, context.schoolId),
      ))
      .innerJoin(classSections, and(
        eq(classSections.classLevelId, examClasses.classLevelId),
        eq(classSections.academicYearId, examinations.academicYearId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .innerJoin(studentEnrollments, and(
        eq(studentEnrollments.classSectionId, classSections.id),
        eq(studentEnrollments.schoolId, context.schoolId),
        eq(studentEnrollments.academicYearId, examinations.academicYearId),
        eq(studentEnrollments.status, "enrolled"),
      ))
      .innerJoin(students, and(
        eq(students.id, studentEnrollments.studentId),
        eq(students.schoolId, context.schoolId),
        ne(students.status, "disabled"),
      ))
      .leftJoin(studentElectiveSelections, and(
        eq(studentElectiveSelections.studentEnrollmentId, studentEnrollments.id),
        eq(studentElectiveSelections.classSubjectId, classSubjects.id),
        eq(studentElectiveSelections.schoolId, context.schoolId),
      ))
      .leftJoin(examMarks, and(
        eq(examMarks.examSubjectId, examSubjects.id),
        eq(examMarks.enrollmentId, studentEnrollments.id),
        eq(examMarks.schoolId, context.schoolId),
      ))
      .leftJoin(examAttendance, and(
        eq(examAttendance.examSubjectId, examSubjects.id),
        eq(examAttendance.enrollmentId, studentEnrollments.id),
        eq(examAttendance.schoolId, context.schoolId),
      ))
      .where(and(
        eq(examSubjects.schoolId, context.schoolId),
        eq(examSubjects.status, "draft"),
        eq(examinations.status, "open"),
        or(...markEntryScopeConditions),
      ))
    : [];
  const readyMarkAssessments = draftMarkAssessments.map((assessment) => {
    const sectionIds = markEntryScopeByAssessmentId.get(assessment.assessmentId);
    return {
      ...assessment,
      ...getTeacherMarkAttendanceState(assessment.assessmentId, sectionIds, markEntryAttendanceRows),
      missingMarkCount: countTeacherMissingMarks(assessment.assessmentId, sectionIds, markEntryAttendanceRows),
    };
  });
  const returnedAssessmentAlerts = assessments.filter((assessment) =>
    assessment.examStatus === "open" &&
    assessment.assessmentStatus === "draft" &&
    assessment.reviewedAt !== null &&
    Boolean(assessment.reviewNote?.trim()),
  );
  const missingMarkAlerts = readyMarkAssessments.filter((assessment) =>
    assessment.hasRoster && assessment.missingMarkCount > 0,
  );
  const submittedAssessmentAlerts = assessments.filter((assessment) =>
    assessment.examStatus === "open" && assessment.assessmentStatus === "submitted",
  );
  const publishedAssessmentAlerts = assessments.filter((assessment) =>
    assessment.examStatus === "published" || assessment.assessmentStatus === "published",
  );

  const classTeacherExamRows = teacherIds.length && (showOverview || activeSection === "assessments")
    ? await db.selectDistinct({
      examClassId: examClasses.id,
      classTeacherId: examClasses.classTeacherId,
      examId: examinations.id,
      examName: examinations.name,
      examStatus: examinations.status,
      startDate: examinations.startDate,
      yearName: academicYears.name,
      className: classLevels.name,
    }).from(examClasses)
      .innerJoin(examinations, and(
        eq(examinations.id, examClasses.examinationId),
        eq(examinations.schoolId, context.schoolId),
        inArray(examinations.status, ["open", "published"]),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, examinations.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
        eq(academicYears.status, "active"),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, examClasses.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      ))
      .leftJoin(classSections, and(
        eq(classSections.classLevelId, examClasses.classLevelId),
        eq(classSections.academicYearId, examinations.academicYearId),
        eq(classSections.schoolId, context.schoolId),
        inArray(classSections.classTeacherId, teacherIds),
      ))
      .where(and(
        eq(examClasses.schoolId, context.schoolId),
        or(
          inArray(examClasses.classTeacherId, teacherIds),
          isNotNull(classSections.id),
        ),
      ))
      .orderBy(
        asc(examinations.name),
        asc(examinations.startDate),
        asc(classLevels.name),
        asc(examClasses.id),
      )
    : [];
  const classTeacherExamClassIds = classTeacherExamRows.map((row) => row.examClassId);
  const classTeacherSubjectStatuses = classTeacherExamClassIds.length
    ? await db.select({
      examClassId: examSubjects.examClassId,
      examSubjectId: examSubjects.id,
      subjectName: subjects.name,
      status: examSubjects.status,
    }).from(examSubjects)
      .innerJoin(classSubjects, and(
        eq(classSubjects.id, examSubjects.classSubjectId),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(subjects, and(
        eq(subjects.id, classSubjects.subjectId),
        eq(subjects.schoolId, context.schoolId),
      ))
      .where(and(
        eq(examSubjects.schoolId, context.schoolId),
        inArray(examSubjects.examClassId, classTeacherExamClassIds),
      ))
    : [];
  const classTeacherProgress = new Map<number, { total: number; submitted: number; approved: number; published: number }>();
  for (const subject of classTeacherSubjectStatuses) {
    const progress = classTeacherProgress.get(subject.examClassId) ?? { total: 0, submitted: 0, approved: 0, published: 0 };
    progress.total += 1;
    if (subject.status === "submitted") progress.submitted += 1;
    if (subject.status === "approved") progress.approved += 1;
    if (subject.status === "published") progress.published += 1;
    classTeacherProgress.set(subject.examClassId, progress);
  }

  const uniqueAssignments = [...new Map(allSubjectAssignments.map((assignment) => [
    `${assignment.yearName}:${assignment.className}:${assignment.sectionName}:${assignment.subjectName}`,
    assignment,
  ])).values()];
  const myClassMap = new Map<number, {
    id: number;
    yearName: string;
    className: string;
    sectionName: string;
    branchName: string;
    roles: Set<string>;
    subjects: Set<string>;
  }>();
  const addMyClass = (entry: {
    classSectionId: number;
    yearName: string;
    className: string;
    sectionName: string;
    branchName: string;
  }, role: string, subjectName?: string) => {
    const current = myClassMap.get(entry.classSectionId) ?? {
      id: entry.classSectionId,
      yearName: entry.yearName,
      className: entry.className,
      sectionName: entry.sectionName,
      branchName: entry.branchName,
      roles: new Set<string>(),
      subjects: new Set<string>(),
    };
    current.roles.add(role);
    if (subjectName) current.subjects.add(subjectName);
    myClassMap.set(entry.classSectionId, current);
  };
  for (const section of classTeacherSectionsWithSubjects) {
    const classEntry = { ...section, classSectionId: section.id };
    addMyClass(classEntry, "Class teacher");
    for (const subject of section.subjects) {
      addMyClass(classEntry, "Class teacher", subject.subjectName);
    }
  }
  for (const assignment of uniqueAssignments) addMyClass(assignment, "Subject teacher", assignment.subjectName);
  const myClasses = [...myClassMap.values()]
    .map((item) => ({ ...item, roles: [...item.roles], subjects: [...item.subjects] }))
    .sort((a, b) => a.className.localeCompare(b.className) || a.sectionName.localeCompare(b.sectionName));
  const filteredMyClasses = myClasses.filter((item) =>
    matchesSearchWords(
      `${item.branchName} ${item.yearName} class ${item.className} section ${item.sectionName} ${item.roles.join(" ")} ${item.subjects.join(" ")}`,
      normalizedSearch,
    ),
  );
  const myClassStudentCounts = myClasses.length
    ? await db.select({ classSectionId: studentEnrollments.classSectionId, total: count() })
      .from(studentEnrollments)
      .innerJoin(students, and(
        eq(students.id, studentEnrollments.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentEnrollments.schoolId, context.schoolId),
        eq(studentEnrollments.status, "enrolled"),
        ne(students.status, "disabled"),
        inArray(studentEnrollments.classSectionId, myClasses.map((item) => item.id)),
      ))
      .groupBy(studentEnrollments.classSectionId)
    : [];
  const myClassCountsBySection = new Map(myClassStudentCounts.map((row) => [row.classSectionId, Number(row.total)]));
  const selectedMyClass = activeSection === "classes"
    ? myClasses.find((item) => item.id === requestedSectionId)
    : undefined;
  const myClassRoster = selectedMyClass
    ? await db.select({
      id: students.id,
      firstName: students.firstName,
      lastName: students.lastName,
      admissionNumber: students.admissionNumber,
      rollNumber: studentEnrollments.rollNumber,
    }).from(studentEnrollments)
      .innerJoin(students, and(
        eq(students.id, studentEnrollments.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentEnrollments.schoolId, context.schoolId),
        eq(studentEnrollments.classSectionId, selectedMyClass.id),
        eq(studentEnrollments.status, "enrolled"),
        ne(students.status, "disabled"),
      ))
      .orderBy(asc(studentEnrollments.rollNumber), asc(students.lastName), asc(students.firstName))
    : [];
  const hasTeacherProfile = teacherRecords.length > 0;
  const selectedClassSection = activeSection === "register"
    ? attendanceSectionRows.find((section) => section.id === requestedSectionId)
    : undefined;
  const roster = selectedClassSection
    ? await db.select({
      id: students.id,
      enrollmentId: studentEnrollments.id,
      firstName: students.firstName,
      lastName: students.lastName,
      branchId: students.branchId,
      admissionNumber: students.admissionNumber,
      rollNumber: studentEnrollments.rollNumber,
      attendanceStatus: studentAttendance.status,
      attendanceNote: studentAttendance.note,
    }).from(studentEnrollments)
      .innerJoin(students, and(
        eq(students.id, studentEnrollments.studentId),
        eq(students.schoolId, context.schoolId),
      ))
      .leftJoin(studentAttendance, and(
        eq(studentAttendance.enrollmentId, studentEnrollments.id),
        eq(studentAttendance.classSectionId, selectedClassSection.id),
        eq(studentAttendance.attendanceDate, requestedDate),
        eq(studentAttendance.schoolId, context.schoolId),
      ))
      .where(and(
        eq(studentEnrollments.schoolId, context.schoolId),
        eq(studentEnrollments.classSectionId, selectedClassSection.id),
        eq(studentEnrollments.academicYearId, selectedClassSection.academicYearId),
        eq(studentEnrollments.status, "enrolled"),
        ne(students.status, "disabled"),
      ))
      .orderBy(asc(students.lastName), asc(students.firstName))
    : [];
  const publishedReportExamClasses = selectedClassSection
    ? await db.select({
      examClassId: examClasses.id,
      examId: examinations.id,
      examName: examinations.name,
      branchId: examinations.branchId,
    }).from(examClasses)
      .innerJoin(examinations, and(
        eq(examinations.id, examClasses.examinationId),
        eq(examinations.schoolId, context.schoolId),
        eq(examinations.academicYearId, selectedClassSection.academicYearId),
        eq(examinations.status, "published"),
        or(isNull(examinations.branchId), eq(examinations.branchId, selectedClassSection.branchId)),
      ))
      .where(and(
        eq(examClasses.schoolId, context.schoolId),
        eq(examClasses.classLevelId, selectedClassSection.classLevelId),
      ))
      .orderBy(asc(examinations.startDate), asc(examinations.name))
    : [];
  const publishedSubjects = publishedReportExamClasses.length
    ? await db.select({
      id: examSubjects.id,
      examClassId: examSubjects.examClassId,
    }).from(examSubjects)
      .where(and(
        eq(examSubjects.schoolId, context.schoolId),
        eq(examSubjects.status, "published"),
        inArray(examSubjects.examClassId, publishedReportExamClasses.map((examClass) => examClass.examClassId)),
      ))
    : [];
  const publishedMarks = publishedSubjects.length && roster.length
    ? await db.select({
      enrollmentId: examMarks.enrollmentId,
      examSubjectId: examMarks.examSubjectId,
      marks: examMarks.marks,
    }).from(examMarks)
      .where(and(
        eq(examMarks.schoolId, context.schoolId),
        inArray(examMarks.examSubjectId, publishedSubjects.map((subject) => subject.id)),
        inArray(examMarks.enrollmentId, roster.map((student) => student.enrollmentId)),
      ))
    : [];
  const subjectIdsByExamClass = new Map<number, number[]>();
  for (const subject of publishedSubjects) {
    const ids = subjectIdsByExamClass.get(subject.examClassId) ?? [];
    ids.push(subject.id);
    subjectIdsByExamClass.set(subject.examClassId, ids);
  }
  const completeMarkKeys = new Set(
    publishedMarks.filter((mark) => mark.marks !== null).map((mark) => `${mark.enrollmentId}:${mark.examSubjectId}`),
  );
  const publishedReportsByEnrollment = new Map<number, { examId: number; examName: string }[]>();
  for (const examClass of publishedReportExamClasses) {
    const subjectIds = subjectIdsByExamClass.get(examClass.examClassId) ?? [];
    if (!subjectIds.length) continue;
    for (const student of roster) {
      if (examClass.branchId !== null && examClass.branchId !== student.branchId) continue;
      if (!subjectIds.every((subjectId) => completeMarkKeys.has(`${student.enrollmentId}:${subjectId}`))) continue;
      const reports = publishedReportsByEnrollment.get(student.enrollmentId) ?? [];
      reports.push({ examId: examClass.examId, examName: examClass.examName });
      publishedReportsByEnrollment.set(student.enrollmentId, reports);
    }
  }
  const historyStartDate = new Date(`${requestedDate}T00:00:00.000Z`);
  historyStartDate.setUTCDate(historyStartDate.getUTCDate() - 29);
  const historyStart = historyStartDate.toISOString().slice(0, 10);
  const historyRows = roster.length && selectedClassSection
    ? await db.select({
      studentId: studentAttendance.studentId,
      status: studentAttendance.status,
    }).from(studentAttendance)
      .where(and(
        eq(studentAttendance.schoolId, context.schoolId),
        eq(studentAttendance.classSectionId, selectedClassSection.id),
        inArray(studentAttendance.studentId, roster.map((student) => student.id)),
        gte(studentAttendance.attendanceDate, historyStart),
        lte(studentAttendance.attendanceDate, requestedDate),
      ))
    : [];
  const recentAbsences = new Map<number, number>();
  for (const row of historyRows) {
    if (row.status === "absent") recentAbsences.set(row.studentId, (recentAbsences.get(row.studentId) ?? 0) + 1);
  }
  const attendanceRoster = roster.map((student) => ({
    id: student.id,
    enrollmentId: student.enrollmentId,
    firstName: student.firstName,
    lastName: student.lastName,
    admissionNumber: student.admissionNumber,
    rollNumber: student.rollNumber,
    status: student.attendanceStatus && isAttendanceStatus(student.attendanceStatus) ? student.attendanceStatus : null,
    note: student.attendanceNote,
    absencesInLast30Days: recentAbsences.get(student.id) ?? 0,
    publishedReports: publishedReportsByEnrollment.get(student.enrollmentId) ?? [],
  }));
  const attendanceSections = attendanceSectionRows.map((section) => ({
    id: section.id,
    label: `${section.branchName} · ${section.yearName} · ${section.className} · ${section.sectionName}`,
  }));
  const selectedAttendanceSectionId = selectedClassSection ? String(selectedClassSection.id) : "";
  const filteredAssignments = uniqueAssignments.filter((assignment) =>
    matchesSearchWords(
      `${assignment.branchName} ${assignment.yearName} class ${assignment.className} section ${assignment.sectionName} ${assignment.subjectName} ${assignment.subjectCode}`,
      normalizedSearch,
    ),
  );
  const assessmentClassesById = new Map<number, { id: number; label: string; examIds: string[] }>();
  for (const assessment of assessments) {
    const option = assessmentClassesById.get(assessment.classLevelId) ?? {
      id: assessment.classLevelId,
      label: assessment.className,
      examIds: [],
    };
    if (!option.examIds.includes(String(assessment.examId))) option.examIds.push(String(assessment.examId));
    assessmentClassesById.set(assessment.classLevelId, option);
  }
  const assessmentClasses = [...assessmentClassesById.values()]
    .sort((a, b) => a.label.localeCompare(b.label));
  const filteredAssessments = assessments.filter((assessment) =>
    matchesTeacherExamAssessment(assessment, {
      status: assessmentStatusFilter,
      examTitleId: assessmentTitleFilter,
      sectionId: assessmentSectionFilter,
      classLevelId: assessmentClassFilter,
      search: normalizedSearch,
    }),
  ).sort((a, b) =>
    a.examName.localeCompare(b.examName) ||
    a.examDate.localeCompare(b.examDate) ||
    a.className.localeCompare(b.className) ||
    a.subjectName.localeCompare(b.subjectName),
  );
  const assessmentTitles = [...new Map(
    assessments
      .map((assessment) => [assessment.examId, assessment.examName]),
  )].sort((a, b) => a[1].localeCompare(b[1]));
  const attendanceAssessments = filteredAssessments.filter((assessment) =>
    assessment.examStatus === "open" &&
    (assessment.assessmentStatus === "draft" || assessment.assessmentStatus === "submitted"),
  );
  const attendanceListParams = new URLSearchParams({ section: "exam-attendance" });
  if (search) attendanceListParams.set("q", search);
  if (assessmentTitleFilter) attendanceListParams.set("examTitle", assessmentTitleFilter);
  if (assessmentSectionFilter !== null) attendanceListParams.set("sectionId", String(assessmentSectionFilter));
  if (assessmentClassFilter !== null) attendanceListParams.set("classLevelId", String(assessmentClassFilter));
  const attendanceListHref = `/portal/teacher?${attendanceListParams.toString()}`;
  const attendanceDetailHref = (assessmentId: number) => {
    const query = new URLSearchParams(attendanceListParams);
    query.set("examSubjectId", String(assessmentId));
    return `/portal/teacher?${query.toString()}`;
  };
  const routinesWithRoles = routines.map((routine) => {
    const isSubjectTeacher =
      (routine.subjectTeacherId !== null && teacherIds.includes(routine.subjectTeacherId)) ||
      (routine.sectionSubjectTeacherId !== null && teacherIds.includes(routine.sectionSubjectTeacherId));
    const isClassTeacher = routine.classTeacherId !== null && teacherIds.includes(routine.classTeacherId);
    return {
      ...routine,
      assignedTeacherName: routine.sectionSubjectTeacherId !== null
        ? teacherNamesById.get(routine.sectionSubjectTeacherId) ?? "Not assigned"
        : routine.assignedTeacherFirstName
          ? `${routine.assignedTeacherFirstName} ${routine.assignedTeacherLastName}`
          : "Not assigned",
      teacherRole: isSubjectTeacher && isClassTeacher
        ? "Subject and class teacher"
        : isSubjectTeacher ? "Subject teacher" : "Class teacher",
    };
  });
  const todayWeekday = new Date(`${today}T12:00:00Z`).getUTCDay() || 7;
  const todaysLessons = routinesWithRoles
    .filter((routine) => routine.dayOfWeek === todayWeekday)
    .sort((first, second) => first.startsAt.localeCompare(second.startsAt));
  const filteredTimetableEntries = [
    ...routinesWithRoles.map((routine) => ({ ...routine, entryType: "lesson" as const })),
    ...timetableBlocks.map((block) => ({ ...block, entryType: "block" as const })),
  ].filter((entry) =>
    matchesSearchWords(
      `${weekdays.get(entry.dayOfWeek) ?? "Other"} ${entry.startsAt} ${entry.endsAt} class ${entry.className} section ${entry.sectionName} ${
      entry.entryType === "lesson"
        ? `${entry.subjectName} ${entry.roomNumber ?? ""} ${entry.assignedTeacherName} ${entry.teacherRole}`
        : `${entry.blockType} ${entry.label}`
      }`,
      normalizedSearch,
    ),
  ).sort((first, second) =>
    first.dayOfWeek - second.dayOfWeek || first.startsAt.localeCompare(second.startsAt),
  );
  const grantedPermissions = new Set(context.grantedPermissions);
  const capabilities = [
    ...(grantedPermissions.has("results.enter")
      ? [classTeacherSections.length
        ? "Enter and submit marks for assigned subjects and all subjects in your appointed class sections"
        : "Enter and submit marks for assigned subjects"]
      : []),
    ...(classTeacherSections.length ? ["View appointed class registers and record daily attendance"] : []),
    ...(classTeacherSections.length ? ["View complete published report cards for appointed classes"] : []),
    ...(grantedPermissions.has("results.enter") && classTeacherSections.length ? ["Approve results for appointed classes"] : []),
    ...(grantedPermissions.has("students.view") ? ["View student records (subject to assignment scope)"] : []),
    ...(grantedPermissions.has("students.update") ? ["Update student records and attendance (subject to school authorization)"] : []),
    ...(grantedPermissions.has("academics.manage") ? ["Manage academic setup"] : []),
    ...(grantedPermissions.has("examinations.create") ? ["Configure examinations"] : []),
    ...(grantedPermissions.has("results.approve") ? ["Approve submitted assessments across classes"] : []),
    ...(grantedPermissions.has("results.publish") ? ["Publish approved examination results"] : []),
    ...(grantedPermissions.has("fees.balance.view") ? ["View student fee balances"] : []),
  ];
  const restrictions = [
    ...(!grantedPermissions.has("academics.delete") ? ["Cannot delete academic records"] : []),
    ...(!grantedPermissions.has("students.delete") ? ["Cannot delete student records"] : []),
    ...(!grantedPermissions.has("fees.manage") && !grantedPermissions.has("payments.record") ? ["No finance-management access"] : []),
  ];

  return (
    <TeacherPortalShell
      schoolName={context.schoolName}
      schoolMotto={context.schoolMotto}
      schoolLogoUrl={context.schoolLogoUrl}
      schoolAddress={context.schoolAddress}
      schoolPhone={context.schoolPhone}
      schoolEmail={context.schoolEmail}
      teacherName={teacherName}
      schoolChoices={context.schoolChoices}
      currentSchoolPublicId={context.schoolPublicId}
      permissions={context.grantedPermissions}
      linkedStaffMember={teacherRecords.length > 0}
    >
      <main id="teacher-portal-print" className="w-full space-y-4 px-3 py-3 sm:space-y-5 sm:px-4 sm:py-5 lg:space-y-6 lg:px-6 lg:py-6">
        {showOverview ? (
          <>
            <header className="grid gap-5 border-b border-slate-200 pb-5 sm:gap-6 sm:pb-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)] lg:items-center">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">Teacher workspace</p>
                <h1 className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                  Welcome back, {teacherFirstName}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
                  <span className="font-medium text-slate-700">{context.schoolName}</span>
                  <span aria-hidden="true" className="text-slate-300">/</span>
                  <span>{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</span>
                </p>
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                  Your teaching day at a glance. Pick up a lesson, attendance register, or assessment from here.
                </p>
              </div>
              <div className="min-w-0 print:hidden">
                <WorkspaceQuickSearch scope="teaching" instanceId="teacher-dashboard-search" variant="hero" />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">Search classes, subjects, exams, and pages</p>
                  <PrintButton targetId="teacher-portal-print" label="Print dashboard" />
                </div>
              </div>
            </header>
          </>
        ) : (
          <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-5">
            <div>
              <p className="text-sm font-medium text-slate-600">Teacher workspace</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {sectionTitles[activeSection]}
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-slate-500">
                Your assigned classes and subjects only.
              </p>
            </div>
            <div className="self-start sm:self-auto">
              <PrintButton targetId="teacher-portal-print" />
            </div>
          </header>
        )}

        {!hasTeacherProfile ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
            <h2 className="font-semibold text-slate-900">Teacher profile not linked</h2>
            <p className="mt-1">
              Ask an admin to link your login to an active teacher profile.
            </p>
          </section>
        ) : (
          <>
            {activeSection === "overview" && (
              <>
                <section aria-labelledby="teacher-today-heading" className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.85fr)]">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-700">Your day</p>
                        <h2 id="teacher-today-heading" className="mt-1 text-lg font-bold text-slate-950">Today&apos;s teaching schedule</h2>
                        <p className="mt-1 text-sm text-slate-500">Your assigned lessons, in timetable order.</p>
                      </div>
                      <span className="rounded-xl bg-violet-50 px-3 py-2 text-sm font-bold tabular-nums text-violet-800">{todaysLessons.length} lessons</span>
                    </div>
                    {todaysLessons.length ? (
                      <ol className="mt-4 divide-y divide-slate-100">
                        {todaysLessons.slice(0, 4).map((lesson) => (
                          <li key={`${lesson.classSectionId}-${lesson.startsAt}-${lesson.subjectName}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                            <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-slate-500">{lesson.startsAt.slice(0, 5)}</span>
                            <span className="h-9 w-1 shrink-0 rounded-full bg-violet-500" aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-900">{lesson.subjectName}</span>
                              <span className="block truncate text-xs text-slate-500">{lesson.className} / {lesson.sectionName}{lesson.roomNumber ? ` / Room ${lesson.roomNumber}` : ""}</span>
                            </span>
                            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 sm:inline-flex">{lesson.endsAt.slice(0, 5)}</span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">No lessons are scheduled for today.</p>
                    )}
                    <Link href="/portal/teacher?section=timetable" className="mt-4 inline-flex text-sm font-semibold text-violet-700 hover:text-violet-900">Open full timetable <span className="ml-1" aria-hidden="true">-&gt;</span></Link>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-700">Quick actions</p>
                    <h2 className="mt-1 text-lg font-bold text-slate-950">What would you like to do?</h2>
                    <p className="mt-1 text-sm text-slate-600">Choose an action for your assigned classes and assessments.</p>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                      {classTeacherSectionsWithSubjects.length > 0 && (
                        <DashboardActionPopup
                          label="Take attendance"
                          title="Choose a class for attendance"
                          className="group flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50"
                          trigger={<><ClipboardCheck size={17} className="shrink-0 text-violet-700" /><span className="min-w-0 flex-1 truncate">Take attendance</span><ArrowUpRight size={15} className="shrink-0 text-violet-400 transition group-hover:text-violet-700" /></>}
                        >
                          <div className="space-y-3">
                            <p className="text-sm text-slate-600">Choose one of your appointed classes to open its register.</p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {classTeacherSectionsWithSubjects.map((section) => (
                                <Link
                                  key={section.id}
                                  href={`/portal/teacher?section=register&classSectionId=${section.id}`}
                                  className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-sm transition hover:border-violet-200 hover:bg-violet-50"
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate font-semibold text-slate-900">{section.className} / {section.sectionName}</span>
                                    <span className="block truncate text-xs text-slate-500">{section.branchName} / {section.yearName}</span>
                                  </span>
                                  <ArrowUpRight size={15} className="shrink-0 text-slate-400 transition group-hover:text-violet-700" aria-hidden="true" />
                                </Link>
                              ))}
                            </div>
                          </div>
                        </DashboardActionPopup>
                      )}
                      <DashboardActionPopup
                        label="Enter exam marks"
                        title="Choose an assessment for marks entry"
                        className="group flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:bg-violet-50"
                        trigger={<><BookOpenCheck size={17} className="shrink-0 text-violet-700" /><span className="min-w-0 flex-1 truncate">Enter exam marks</span><ArrowUpRight size={15} className="shrink-0 text-violet-400 transition group-hover:text-violet-700" /></>}
                      >
                        <div>
                          <p className="mb-4 text-sm text-slate-600">Filter your open assessments by exam, class, or section, then choose the marks sheet.</p>
                          <TeacherMarksEntryPicker
                            assessments={readyMarkAssessments.map((assessment): TeacherMarkAssessmentOption => ({
                              assessmentId: assessment.assessmentId,
                              examId: assessment.examId,
                              examName: assessment.examName,
                              examDate: assessment.examDate,
                              classLevelId: assessment.classLevelId,
                              className: assessment.className,
                              sections: assessment.sectionIds.flatMap((id, index) => {
                                const scopeIds = markEntryScopeByAssessmentId.get(assessment.assessmentId);
                                if (
                                  scopeIds === undefined ||
                                  (scopeIds !== null && !scopeIds.includes(id))
                                ) return [];
                                const name = assessment.sectionNames[index];
                                return name ? [{ id, name }] : [];
                              }),
                              subjectName: assessment.subjectName,
                              hasRoster: assessment.hasRoster,
                              attendanceComplete: assessment.attendanceComplete,
                            }))}
                          />
                        </div>
                      </DashboardActionPopup>
                    </div>
                  </div>
                </section>

                {(returnedAssessmentAlerts.length > 0 ||
                  missingMarkAlerts.length > 0 ||
                  submittedAssessmentAlerts.length > 0 ||
                  publishedAssessmentAlerts.length > 0) && (
                  <section aria-label="Exam workflow alerts" className="grid gap-3 sm:grid-cols-2">
                    {returnedAssessmentAlerts.length > 0 && (
                      <TeacherWorkflowAlert
                        title="Returned assessments"
                        items={returnedAssessmentAlerts.map((assessment) => ({
                          label: `${assessment.examName} · ${assessment.subjectName}`,
                          detail: assessment.reviewNote ?? "Review requested",
                          href: `/portal/teacher?section=assessments&examTitle=${assessment.examId}&q=${encodeURIComponent(assessment.subjectName)}`,
                        }))}
                        tone="rose"
                      />
                    )}
                    {missingMarkAlerts.length > 0 && (
                      <TeacherWorkflowAlert
                        title="Marks still needed"
                        items={missingMarkAlerts.map((assessment) => ({
                          label: `${assessment.examName} · ${assessment.subjectName}`,
                          detail: `${assessment.missingMarkCount} marks missing`,
                          href: `/portal/teacher?section=assessments&examTitle=${assessment.examId}&q=${encodeURIComponent(assessment.subjectName)}`,
                        }))}
                        tone="amber"
                      />
                    )}
                    {submittedAssessmentAlerts.length > 0 && (
                      <TeacherWorkflowAlert
                        title="Submitted for approval"
                        items={submittedAssessmentAlerts.map((assessment) => ({
                          label: `${assessment.examName} · ${assessment.subjectName}`,
                          detail: "Waiting for reviewer approval",
                          href: `/portal/teacher?section=assessments&examTitle=${assessment.examId}&q=${encodeURIComponent(assessment.subjectName)}`,
                        }))}
                        tone="blue"
                      />
                    )}
                    {publishedAssessmentAlerts.length > 0 && (
                      <TeacherWorkflowAlert
                        title="Results published"
                        items={publishedAssessmentAlerts.map((assessment) => ({
                          label: `${assessment.examName} · ${assessment.subjectName}`,
                          detail: "Results are ready to view",
                          href: `/portal/teacher?section=assessments&examTitle=${assessment.examId}&q=${encodeURIComponent(assessment.subjectName)}`,
                        }))}
                        tone="emerald"
                      />
                    )}
                  </section>
                )}

                <section aria-label="Teaching summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                  <SummaryCard icon={BookOpenCheck} label="Subject assignments" value={uniqueAssignments.length} />
                  <SummaryCard icon={GraduationCap} label="Appointed classes" value={classTeacherSections.length} />
                  <SummaryCard icon={CalendarDays} label="Scheduled lessons" value={routines.length} />
                  <SummaryCard icon={ClipboardCheck} label="Active exam assessments" value={assessments.length} />
                </section>

                <section aria-label="Portal sections" className="print:hidden">
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                    <QuickLink href="/portal/teacher?section=classes" label="My Classes" detail={`${uniqueAssignments.length} subject assignments / ${classTeacherSections.length} appointed classes`} icon={UsersRound} />
                    <QuickLink href="/portal/teacher?section=register" label="Class register" detail={`${classTeacherSections.length} appointed classes`} icon={ClipboardCheck} />
                    <QuickLink href="/portal/teacher?section=attendance-reports" label="Attendance reports" detail="Print a daily or date-range report" icon={CalendarDays} />
                    <QuickLink href="/portal/teacher?section=assessments" label="Examination work" detail={`${assessments.length} subject assessments · ${classTeacherExamRows.length} class exams`} icon={BookOpenCheck} />
                    <QuickLink href="/portal/teacher?section=timetable" label="My timetable" detail={`${routines.length} scheduled lessons`} icon={CalendarDays} />
                  </div>
                </section>

                <section aria-label="Attendance tracking" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
                  <div className="mb-2 flex flex-wrap items-start justify-between gap-2 sm:mb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 sm:text-base">Attendance tracking</h2>
                      <p className="mt-1 text-xs text-slate-500 sm:text-sm">Daily register totals for your assigned classes · last seven days</p>
                    </div>
                    <Link
                      href="/portal/teacher?section=register"
                      className="shrink-0 text-xs font-semibold text-slate-700 hover:underline sm:text-sm"
                    >
                      Open register
                    </Link>
                  </div>
                  <div aria-label="Today's attendance totals" className="mb-3 grid grid-cols-4 divide-x divide-slate-200 rounded-xl border border-slate-200 py-2">
                    {([
                      ["Present", todayAttendance.present],
                      ["Absent", todayAttendance.absent],
                      ["Late", todayAttendance.late],
                      ["Excused", todayAttendance.excused],
                    ] as const).map(([label, total]) => (
                      <div key={label} className="min-w-0 px-1 text-center">
                        <p className="text-base font-bold tabular-nums text-slate-900 sm:text-lg">{total}</p>
                        <p className="truncate text-[10px] text-slate-500 sm:text-xs">{label}</p>
                      </div>
                    ))}
                  </div>
                  <AttendanceTrendChart data={attendanceTrend} className="h-56 sm:h-64" />
                </section>

                <section className="hidden gap-4 lg:grid lg:grid-cols-2">
                  <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                    <h2 className="font-semibold text-slate-950">Your responsibilities</h2>
                    <ul className="mt-3 space-y-2 text-sm text-slate-700">
                      {capabilities.map((capability) => (
                        <li key={capability} className="flex gap-2">
                          <span className="font-bold text-emerald-700" aria-hidden="true">✓</span>{capability}
                        </li>
                      ))}
                      {!classTeacherSections.length && (
                        <li className="text-slate-500">You are not currently appointed as a class teacher.</li>
                      )}
                    </ul>
                  </article>
                  <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                    <h2 className="font-semibold text-slate-950">Permission boundaries</h2>
                    <p className="mt-1 text-sm text-slate-500">Actions are checked against your role and active assignments.</p>
                    <ul className="mt-3 space-y-2 text-sm text-slate-700">
                      {restrictions.map((restriction) => (
                        <li key={restriction} className="flex gap-2">
                          <span className="font-bold text-slate-400" aria-hidden="true">•</span>{restriction}
                        </li>
                      ))}
                      <li>Marks and student results are limited to assigned subjects or appointed classes.</li>
                    </ul>
                  </article>
                </section>

                <details className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:hidden">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                    Your teaching scope and access
                  </summary>
                  <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Your responsibilities</h2>
                      <ul className="mt-2 space-y-2 text-sm text-slate-600">
                        {capabilities.map((capability) => <li key={capability}>{capability}</li>)}
                        {!classTeacherSections.length && <li>You are not currently appointed as a class teacher.</li>}
                      </ul>
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Permission boundaries</h2>
                      <ul className="mt-2 space-y-2 text-sm text-slate-600">
                        {restrictions.map((restriction) => <li key={restriction}>{restriction}</li>)}
                        <li>Marks and student results are limited to assigned subjects or appointed classes.</li>
                      </ul>
                    </div>
                  </div>
                </details>
              </>
            )}

            {activeSection === "classes" && (
              <section id="classes" className="space-y-4">
                <SectionHeading title="My Classes" description="Open an assigned class to see its current students and manage class work, attendance, and assessments." />
                {selectedMyClass ? (
                  <>
                    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
                      <div className="min-w-0">
                        <Link href="/portal/teacher?section=classes" className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-violet-900">
                          <ArrowLeft size={15} aria-hidden="true" /> All classes
                        </Link>
                        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{selectedMyClass.branchName}  /  {selectedMyClass.yearName}</p>
                        <h2 className="mt-1 text-xl font-bold text-slate-950">{selectedMyClass.className}  /  {selectedMyClass.sectionName}</h2>
                        <p className="mt-1 text-sm text-slate-600">
                          {selectedMyClass.roles.join(" and ")}{selectedMyClass.subjects.length ? `  /  ${selectedMyClass.subjects.join(", ")}` : ""}
                          {`  /  ${myClassRoster.length} enrolled students`}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selectedMyClass.roles.includes("Class teacher") && (
                          <Link href={`/portal/teacher?section=register&classSectionId=${selectedMyClass.id}`} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800">
                            <ClipboardCheck size={16} aria-hidden="true" /> Take attendance
                          </Link>
                        )}
                        <Link href={`/portal/teacher?section=assessments&q=${encodeURIComponent(selectedMyClass.className)}`} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                          <BookOpenCheck size={16} aria-hidden="true" /> Assessments
                        </Link>
                      </div>
                    </div>
                    <AdminDataTable
                      title="Enrolled students"
                      mobileCardView
                      compactMobileCards
                      columns={[
                        { key: "student", label: "Student" },
                        { key: "admissionNumber", label: "Admission number" },
                        { key: "rollNumber", label: "Roll number" },
                      ]}
                      rows={myClassRoster.map((student) => ({
                        id: student.id,
                        values: {
                          student: `${student.firstName} ${student.lastName}`,
                          admissionNumber: student.admissionNumber ?? "N/A",
                          rollNumber: student.rollNumber ?? "N/A",
                        },
                        searchableText: [student.firstName, student.lastName, student.admissionNumber, student.rollNumber].filter(Boolean).join(" "),
                      }))}
                      emptyMessage="There are no enrolled students in this class section yet."
                    />
                  </>
                ) : (
                  <>
                <SectionFilter section="classes" search={search} />
                {filteredClassTeacherSections.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Classes you lead</h3>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredClassTeacherSections.map((section) => (
                        <article key={section.id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md">
                          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-600 via-violet-400 to-slate-300" aria-hidden="true" />
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            {section.branchName} · {section.yearName}
                          </p>
                          <h4 className="mt-2 text-xl font-bold tracking-tight text-slate-950">
                            {section.className} · {section.sectionName}
                          </h4>
                          {section.subjects.length ? (
                            <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                              {section.subjects.map((subject) => (
                                <li key={`${section.id}-${subject.subjectName}`} className="text-sm text-slate-700">
                                  <span className="font-medium">{subject.subjectName}</span>
                                  {subject.subjectCode && <span className="ml-1 text-xs text-slate-500">({subject.subjectCode})</span>}
                                  <span className="block text-xs text-slate-500">
                                    Subject teacher: {subject.teacherFirstName
                                      ? `${subject.teacherFirstName} ${subject.teacherLastName}`
                                      : "Not assigned"}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : <p className="mt-3 text-sm text-slate-500">No subjects are configured for this class yet.</p>}
                          <p className="mt-3 text-sm text-slate-600">
                            <UsersRound size={15} className="mr-1 inline-block" aria-hidden="true" />
                            {myClassCountsBySection.get(section.id) ?? 0} enrolled students
                          </p>
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                            <Link href={`/portal/teacher?section=classes&classSectionId=${section.id}${search ? `&q=${encodeURIComponent(search)}` : ""}`} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800">
                              <UsersRound size={16} aria-hidden="true" /> Manage class
                            </Link>
                            <Link href={`/portal/teacher?section=register&classSectionId=${section.id}`} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                              <ClipboardCheck size={16} aria-hidden="true" /> Attendance
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
                {filteredAssignments.length > 0 && (
                  <section className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your subject assignments</h3>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredAssignments.map((assignment) => (
                        <article
                          key={`${assignment.yearName}-${assignment.className}-${assignment.sectionName}-${assignment.subjectName}`}
                          className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md"
                        >
                          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-300 via-violet-400 to-violet-600" aria-hidden="true" />
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            {assignment.branchName} · {assignment.yearName}
                          </p>
                          <h4 className="mt-2 text-xl font-bold tracking-tight text-slate-950">
                            {assignment.className} · {assignment.sectionName}
                          </h4>
                          <p className="mt-1 text-sm text-slate-600">{assignment.subjectName}</p>
                          <p className="mt-2 text-xs text-slate-400">{assignment.subjectCode}</p>
                          <p className="mt-3 text-sm text-slate-600">
                            <UsersRound size={15} className="mr-1 inline-block" aria-hidden="true" />
                            {myClassCountsBySection.get(assignment.classSectionId) ?? 0} enrolled students
                          </p>
                          <div className="mt-4 border-t border-slate-100 pt-4">
                            <Link href={`/portal/teacher?section=classes&classSectionId=${assignment.classSectionId}${search ? `&q=${encodeURIComponent(search)}` : ""}`} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800">
                              <UsersRound size={16} aria-hidden="true" /> Manage class and students
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
                {!filteredClassTeacherSections.length && !filteredAssignments.length && (
                  <EmptyState>{search ? "No assignments match your search." : "There are no subject assignments or class-teacher appointments in an active academic year yet."}</EmptyState>
                )}
                  </>
                )}
              </section>
            )}

            {activeSection === "register" && <section id="register" className="space-y-4">
              <SectionHeading title="Class register and attendance" description="Record attendance for your assigned classes." />
              <TeacherClassAttendance
                key={`${selectedAttendanceSectionId}:${requestedDate}`}
                sections={attendanceSections}
                selectedSectionId={selectedAttendanceSectionId}
                attendanceDate={requestedDate}
                students={attendanceRoster}
              />
            </section>}

            {activeSection === "attendance-reports" && <section id="attendance-reports" className="space-y-4">
              <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <SectionHeading
                  title="Attendance reports"
                  description="Review saved attendance marks for your assigned classes by date or date range."
                />
                <PrintButton targetId="teacher-attendance-print-report" label="Print report" />
              </header>
              <SmartFilterForm method="get" className="print:hidden flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <input type="hidden" name="section" value="attendance-reports" />
                <SearchableSelect
                  label="Class section"
                  name="attendanceSectionId"
                  options={[
                    { value: "", label: "All assigned classes" },
                    ...attendanceSections.map((section) => ({ value: String(section.id), label: section.label })),
                  ]}
                  defaultValue={selectedAttendanceReportSection ? String(selectedAttendanceReportSection.id) : ""}
                  placeholder="Search assigned classes..."
                  disabled={!attendanceSections.length}
                />
                <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                  From <DateInput
                    name="attendanceStart"
                    defaultValue={attendanceReportStart}
                    max={today}
                    required
                    className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                  />
                </label>
                <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                  To <DateInput
                    name="attendanceEnd"
                    defaultValue={attendanceReportEnd}
                    max={today}
                    required
                    className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                  />
                </label>
                <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                  Status
                  <select
                    name="attendanceStatus"
                    defaultValue={selectedAttendanceReportStatus ?? ""}
                    className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                  >
                    <option value="">All statuses</option>
                    {attendanceStatuses.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </label>
                <button className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
                  View report
                </button>
                {hasInvalidAttendanceReportRange && (
                  <p role="status" className="basis-full text-sm text-amber-700">
                    Choose a valid date range of up to 366 days. Showing the most recent 30 days instead.
                  </p>
                )}
              </SmartFilterForm>
              {!attendanceSections.length ? (
                <EmptyState>No active class sections are assigned to your teacher profile.</EmptyState>
              ) : (
                <section id="teacher-attendance-print-report" className="print-report-content space-y-5">
                  <header className="print-report-heading">
                    <p className="print-report-kicker">Teacher workspace · Attendance</p>
                    <h2>Student attendance by day</h2>
                    <p>
                      {formatCalendarDateLabel(attendanceReportStart)} through {formatCalendarDateLabel(attendanceReportEnd)}
                      {" · "}{selectedAttendanceReportSection
                        ? `${selectedAttendanceReportSection.branchName} · ${selectedAttendanceReportSection.yearName} · ${selectedAttendanceReportSection.className} · ${selectedAttendanceReportSection.sectionName}`
                        : "All assigned classes"}
                      {selectedAttendanceReportStatus ? ` · ${selectedAttendanceReportStatus}` : ""}
                    </p>
                  </header>

                  <section aria-label="Attendance totals" className="print:hidden grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {attendanceStatuses.map((status) => (
                      <SummaryCard key={status} icon={ClipboardCheck} label={status} value={attendanceReportTotals[status]} />
                    ))}
                    <SummaryCard icon={CalendarDays} label="Recorded marks" value={attendanceReportRecords.length} />
                  </section>

                  <section className="print-report-panel overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-4">
                      <h2 className="font-semibold text-slate-900">Daily attendance summary</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="print-report-table w-full min-w-[38rem] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-5 py-3 font-semibold">Attendance date</th>
                            {attendanceStatuses.map((status) => (
                              <th key={status} className="px-4 py-3 font-semibold capitalize">{status}</th>
                            ))}
                            <th className="px-4 py-3 font-semibold">Total marks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {[...attendanceReportDailyTotals.entries()].map(([date, totals]) => (
                            <tr key={date}>
                              <td className="px-5 py-3 font-medium text-slate-800">{formatCalendarDateLabel(date)}</td>
                              {attendanceStatuses.map((status) => (
                                <td key={status} className="px-4 py-3 text-slate-600">{totals[status]}</td>
                              ))}
                              <td className="px-4 py-3 font-medium text-slate-800">
                                {Object.values(totals).reduce((sum, total) => sum + total, 0)}
                              </td>
                            </tr>
                          ))}
                          {!attendanceReportDailyTotals.size && (
                            <tr>
                              <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                                No attendance marks were recorded for these filters.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="print-report-panel overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-100 px-5 py-4">
                      <h2 className="font-semibold text-slate-900">Attendance details</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="print-report-table w-full min-w-[52rem] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Date</th>
                            <th className="px-4 py-3 font-semibold">Student</th>
                            <th className="px-4 py-3 font-semibold">Admission number</th>
                            <th className="px-4 py-3 font-semibold">Class section</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                            <th className="px-4 py-3 font-semibold">Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {attendanceReportRecords.map((record) => (
                            <tr key={`${record.attendanceDate}:${record.studentId}:${record.classSectionId}`}>
                              <td className="px-4 py-3 text-slate-700">{formatCalendarDateLabel(record.attendanceDate)}</td>
                              <td className="px-4 py-3 font-medium text-slate-900">{record.firstName} {record.lastName}</td>
                              <td className="px-4 py-3 text-slate-700">{record.admissionNumber}</td>
                              <td className="px-4 py-3 text-slate-700">{record.yearName} · {record.className} · {record.sectionName}</td>
                              <td className="px-4 py-3 capitalize text-slate-700">{record.status}</td>
                              <td className="px-4 py-3 text-slate-700">{record.note || "—"}</td>
                            </tr>
                          ))}
                          {!attendanceReportRecords.length && (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                                No attendance details are available for this date range.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </section>
              )}
            </section>}

            {activeSection === "assessments" && <section id="assessments" className="space-y-4">
              <SectionHeading title="Examination work" description="Review assessments for your subjects and progress for classes you lead." />
              <SectionFilter
                section="assessments"
                search={search}
                status={assessmentStatusFilter}
                showStatus
                examTitle={assessmentTitleFilter}
                examTitles={assessmentTitles}
                sectionId={assessmentSectionFilter === null ? "" : String(assessmentSectionFilter)}
                sections={assessmentSections}
                classLevelId={assessmentClassFilter === null ? "" : String(assessmentClassFilter)}
                classes={assessmentClasses}
              />
              {filteredAssessments.length ? (
                <>
                  <div className="grid gap-3 sm:hidden print:hidden">
                    {filteredAssessments.map((assessment) => (
                      <article key={assessment.assessmentId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="break-words font-bold text-slate-950">{assessment.examName}</h3>
                            <p className="mt-1 text-xs text-slate-500">{assessment.yearName} · {assessment.examDate}</p>
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                            {assessment.examStatus === "published" ? "Published" : assessment.assessmentStatus.replaceAll("_", " ")}
                          </span>
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                          <InfoItem label="Class" value={assessment.className} />
                          <InfoItem label="Section" value={assessment.sectionNames.join(", ") || "Not assigned"} />
                          <InfoItem label="Subject" value={assessment.subjectName} />
                          <InfoItem label="Type" value={assessment.examTypeName ?? "Not set"} />
                        </dl>
                        <Link
                          href={`/admin/examinations/${assessment.examId}/subjects/${assessment.assessmentId}`}
                          className="mt-4 inline-flex min-h-10 items-center gap-1 font-semibold text-violet-700 hover:text-violet-900"
                        >
                          {assessment.examStatus === "published" ? "View results" : "Open marks"} <BookOpenCheck size={15} aria-hidden="true" />
                        </Link>
                      </article>
                    ))}
                  </div>
                  <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:block print:block">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[46rem] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Examination</th>
                          <th className="px-4 py-3 font-semibold">Exam type</th>
                          <th className="px-4 py-3 font-semibold">Section</th>
                          <th className="px-4 py-3 font-semibold">Class</th>
                          <th className="px-4 py-3 font-semibold">Subject</th>
                          <th className="px-4 py-3 font-semibold">Assessment date</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 font-semibold">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAssessments.map((assessment) => (
                          <tr key={assessment.assessmentId}>
                            <td className="px-4 py-3 font-medium text-slate-900">
                              {assessment.examName}<span className="mt-1 block text-xs font-normal text-slate-500">{assessment.yearName}</span>
                            </td>
                            <td className="px-4 py-3 text-slate-700">{assessment.examTypeName ?? "Not set"}</td>
                            <td className="px-4 py-3 text-slate-700">{assessment.sectionNames.join(", ") || "Not assigned"}</td>
                            <td className="px-4 py-3 text-slate-700">{assessment.className}</td>
                            <td className="px-4 py-3 text-slate-700">{assessment.subjectName}</td>
                            <td className="px-4 py-3 text-slate-700">{assessment.examDate}</td>
                            <td className="px-4 py-3 text-slate-700">
                              {assessment.examStatus === "published" ? "Published" : assessment.assessmentStatus.replaceAll("_", " ")}
                            </td>
                            <td className="px-4 py-3">
                              <Link
                                href={`/admin/examinations/${assessment.examId}/subjects/${assessment.assessmentId}`}
                                className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:text-violet-900"
                              >
                                {assessment.examStatus === "published" ? "View results" : "Open marks"} <BookOpenCheck size={15} aria-hidden="true" />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </div>
                </>
              ) : (
                <EmptyState>{search || assessmentStatusFilter || assessmentTitleFilter ? "No subject assessments match these filters." : classTeacherExamRows.length ? "No subject assessments are assigned directly to you. Class examination progress is listed below." : "No open or published assessments are assigned to you for the active academic year."}</EmptyState>
              )}
              {classTeacherExamRows.length > 0 && (
                <section className="space-y-3 rounded-2xl border border-violet-100 bg-violet-50/60 p-4 sm:p-5">
                  <SectionHeading title="Class examination progress" description="See open submissions and published assessments for your appointed classes. Publishing requires Results publish permission." />
                  <div className="grid gap-3 lg:grid-cols-2">
                    {classTeacherExamRows.map((examClass) => {
                      const progress = classTeacherProgress.get(examClass.examClassId) ?? { total: 0, submitted: 0, approved: 0, published: 0 };
                      const published = progress.total > 0 && progress.published === progress.total;
                      const submittedSubjects = classTeacherSubjectStatuses.filter((subject) =>
                        subject.examClassId === examClass.examClassId && subject.status === "submitted",
                      );
                      return (
                        <article key={examClass.examClassId} className="rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{examClass.yearName} · {examClass.className}</p>
                          <h3 className="mt-1 font-bold text-slate-950">{examClass.examName}</h3>
                          <p className="mt-1 text-sm text-slate-600">
                            {published ? "Published N/A marks are locked." : `${progress.submitted} subjects await review · ${progress.approved} of ${progress.total} approved.`}
                          </p>
                          {!published && submittedSubjects.length > 0 && (
                            <div className="mt-3 space-y-3">
                              {submittedSubjects.map((subject) => (
                                <div key={subject.examSubjectId} className="rounded-lg border border-slate-200 p-3">
                                  <p className="text-sm font-semibold text-slate-900">{subject.subjectName}</p>
                                  <ReviewSubjectForm
                                    examSubjectId={subject.examSubjectId}
                                    examName={examClass.examName}
                                    className={examClass.className}
                                    subjectName={subject.subjectName}
                                  />
                                </div>
                              ))}
                            </div>
                          )}
                          <Link href={`/admin/examinations/${examClass.examId}`} className="mt-3 inline-block text-sm font-semibold text-violet-700">Review class assessment details →</Link>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </section>}

            {activeSection === "exam-attendance" && (
              <section id="exam-attendance" className="space-y-4">
                <SectionHeading
                  title="Exam attendance"
                  description="Record or correct attendance for your assigned exam subjects while the examination is open."
                />
                <SectionFilter
                  section="exam-attendance"
                  search={search}
                  examTitle={assessmentTitleFilter}
                  examTitles={assessmentTitles}
                  sectionId={assessmentSectionFilter === null ? "" : String(assessmentSectionFilter)}
                  sections={assessmentSections}
                  classLevelId={assessmentClassFilter === null ? "" : String(assessmentClassFilter)}
                  classes={assessmentClasses}
                />
                {attendanceAssessments.length ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {attendanceAssessments.map((assessment) => (
                      <article key={assessment.assessmentId} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <p className="text-xs font-medium text-slate-500">{assessment.yearName} · {assessment.examDate}</p>
                        <h3 className="mt-1 font-bold text-slate-950">{assessment.examName}</h3>
                        <p className="mt-2 text-sm text-slate-700">{assessment.className} · {assessment.sectionNames.join(", ") || "Assigned sections"}</p>
                        <p className="mt-1 text-sm text-slate-600">{assessment.subjectName}</p>
                        <p className="mt-2 text-xs capitalize text-slate-500">{assessment.assessmentStatus.replaceAll("_", " ")}</p>
                        <Link
                          href={attendanceDetailHref(assessment.assessmentId)}
                          className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50"
                        >
                          {assessment.assessmentStatus === "submitted" ? "Correct attendance" : "Mark / update attendance"}
                        </Link>
                      </article>
                    ))}
                  </div>
                ) : (
                  <EmptyState>
                    {search || assessmentTitleFilter || assessmentSectionFilter !== null || assessmentClassFilter !== null
                      ? "No open exam attendance sittings match these filters."
                      : "No draft or submitted exam sittings are currently open for your assigned subjects."}
                  </EmptyState>
                )}
                {selectedAttendanceAssessment && (
                  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{selectedAttendanceAssessment.examDate} · {selectedAttendanceAssessment.className}</p>
                        <h2 className="mt-1 text-lg font-bold text-slate-950">{selectedAttendanceAssessment.examName} · {selectedAttendanceAssessment.subjectName}</h2>
                      </div>
                      <Link href={attendanceListHref} className="text-sm font-semibold text-violet-700 hover:text-violet-900">
                        Back to exam attendance
                      </Link>
                    </div>
                    {selectedAttendanceEditable ? (
                      [...new Map(selectedAttendanceStudents.map((student) => [
                        student.sectionId,
                        student.sectionName ?? "Section",
                      ])).entries()].map(([sectionId, sectionName]) => (
                        <section key={sectionId} className="rounded-xl border border-slate-200 bg-white p-4">
                          <SaveExamAttendanceForm
                            examSubjectId={selectedAttendanceAssessment.assessmentId}
                            sectionId={sectionId}
                            sectionLabel={`Section ${sectionName}`}
                            students={selectedAttendanceStudents.filter((student) => student.sectionId === sectionId)}
                            editable
                            submittedAssessment={selectedAttendanceAssessment.assessmentStatus === "submitted"}
                          />
                        </section>
                      ))
                    ) : (
                      <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                        Attendance is not editable here. Approved or published results require a system superadmin, and this sitting must still be assigned to you.
                      </p>
                    )}
                  </section>
                )}
              </section>
            )}

            {activeSection === "timetable" && <section id="timetable" className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <SectionHeading
                  title="My weekly timetable"
                  description="Your personal timetable updates from the published school schedule, including assigned lessons and section breaks. Print it any time."
                />
                {filteredTimetableEntries.length > 0 && <PrintButton targetId="teacher-timetable-print" label="Print timetable" pageOrientation="landscape" orientationSelector />}
              </div>
              <SectionFilter section="timetable" search={search} />
              {filteredTimetableEntries.length ? (
                <div id="teacher-timetable-print" className="timetable-print-panel print-report-content overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="grid gap-3 p-3 sm:hidden print:hidden">
                    {filteredTimetableEntries.map((entry, index) => (
                      <article key={`${entry.entryType}-${entry.dayOfWeek}-${entry.startsAt}-${entry.className}-${entry.sectionName}-${index}`} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-bold text-slate-950">
                            {entry.entryType === "lesson"
                              ? entry.subjectName
                              : `${entry.blockType === "break" ? "Break" : "Free period"} · ${entry.label}`}
                          </h3>
                          <span className="shrink-0 text-xs font-semibold text-violet-700">{weekdays.get(entry.dayOfWeek) ?? "Other"}</span>
                        </div>
                        <p className="mt-2 text-sm text-slate-700">{entry.startsAt}–{entry.endsAt}</p>
                        <p className="mt-1 text-sm text-slate-600">{entry.className} · {entry.sectionName}</p>
                        {entry.entryType === "lesson" ? (
                          <>
                            <p className="mt-1 text-xs text-slate-500">{entry.teacherRole} · Subject teacher: {entry.assignedTeacherName}</p>
                            <p className="mt-1 text-xs text-slate-500">Room {entry.roomNumber ?? "not assigned"}</p>
                          </>
                        ) : <p className="mt-1 text-xs text-slate-500">Section schedule block</p>}
                      </article>
                    ))}
                  </div>
                  <div className="hidden sm:block print:block">
                  <div className="overflow-x-auto">
                    <table className="print-report-table w-full min-w-[40rem] border-collapse text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Day</th>
                          <th className="px-4 py-3 font-semibold">Time</th>
                          <th className="px-4 py-3 font-semibold">Class section</th>
                          <th className="px-4 py-3 font-semibold">Type</th>
                          <th className="px-4 py-3 font-semibold">Activity</th>
                          <th className="px-4 py-3 font-semibold">Assignment / teacher</th>
                          <th className="px-4 py-3 font-semibold">Room</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTimetableEntries.map((entry, index) => (
                          <tr key={`${entry.entryType}-${entry.dayOfWeek}-${entry.startsAt}-${entry.className}-${entry.sectionName}-${index}`}>
                            <td className="px-4 py-3 font-medium text-slate-900">{weekdays.get(entry.dayOfWeek) ?? "Other"}</td>
                            <td className="px-4 py-3 text-slate-700">{entry.startsAt}–{entry.endsAt}</td>
                            <td className="px-4 py-3 text-slate-700">{entry.className} · {entry.sectionName}</td>
                            <td className="px-4 py-3 text-slate-700">
                              {entry.entryType === "lesson" ? "Lesson" : entry.blockType === "break" ? "Break" : "Free period"}
                            </td>
                            <td className="px-4 py-3 text-slate-700">{entry.entryType === "lesson" ? entry.subjectName : entry.label}</td>
                            <td className="px-4 py-3 text-slate-700">
                              {entry.entryType === "lesson" ? `${entry.teacherRole} · ${entry.assignedTeacherName}` : "N/A"}
                            </td>
                            <td className="px-4 py-3 text-slate-700">{entry.entryType === "lesson" ? entry.roomNumber ?? "N/A" : "N/A"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </div>
                </div>
              ) : (
                <EmptyState>{search ? "No timetable entries match your search." : "No timetable periods have been scheduled for your active-year subject assignments or appointed classes. Ask the school administrator to add the class routine."}</EmptyState>
              )}
            </section>}
          </>
        )}
      </main>
    </TeacherPortalShell>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof UsersRound;
  label: string;
  value: number;
}) {
  return (
    <article className="group flex min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-violet-200 hover:shadow-md sm:gap-4 sm:p-5">
      <span className="shrink-0 rounded-xl bg-violet-50 p-2.5 text-violet-800 sm:p-3">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight tabular-nums text-slate-950 sm:text-2xl">{value}</span>
        <span className="mt-0.5 block text-xs leading-4 text-slate-500 sm:text-sm">{label}</span>
      </span>
    </article>
  );
}

function TeacherWorkflowAlert({
  title,
  items,
  tone,
}: {
  title: string;
  items: Array<{ label: string; detail: string; href: string }>;
  tone: "rose" | "amber" | "blue" | "emerald";
}) {
  const styles = {
    rose: "border-rose-200 bg-rose-50 text-rose-950",
    amber: "border-amber-200 bg-amber-50 text-amber-950",
    blue: "border-blue-200 bg-blue-50 text-blue-950",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-950",
  }[tone];
  return (
    <article className={`rounded-xl border p-3 ${styles}`}>
      <h2 className="flex items-center gap-2 text-sm font-bold">
        <AlertTriangle size={16} aria-hidden="true" />
        {title} <span className="text-xs font-semibold">({items.length})</span>
      </h2>
      <ul className="mt-2 space-y-2">
        {items.slice(0, 3).map((item, index) => (
          <li key={`${item.label}-${index}`} className="min-w-0">
            <Link href={item.href} className="block truncate text-xs font-semibold underline-offset-2 hover:underline">
              {item.label}
            </Link>
            <p className="truncate text-xs opacity-80">{item.detail}</p>
          </li>
        ))}
        {items.length > 3 && (
          <li className="text-xs font-medium">And {items.length - 3} more</li>
        )}
      </ul>
    </article>
  );
}

function SectionHeading({ title, description }: { title: string; description: string }) {
  return (
    <header>
      <h2 className="text-xl font-bold text-slate-950">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </header>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{value}</dd>
    </div>
  );
}

function EmptyState({ children }: { children: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
      {children}
    </p>
  );
}

function SectionFilter({
  section,
  search,
  status = "",
  showStatus = false,
  examTitle = "",
  examTitles = [],
  sectionId = "",
  sections = [],
  classLevelId = "",
  classes = [],
}: {
  section: string;
  search: string;
  status?: string;
  showStatus?: boolean;
  examTitle?: string;
  examTitles?: [number, string][];
  sectionId?: string;
  sections?: { id: number; label: string; classLevelId?: number; examIds?: string[] }[];
  classLevelId?: string;
  classes?: { id: number; label: string; examIds?: string[] }[];
}) {
  const showAssessmentFilters = showStatus && examTitles.length > 0;
  return (
    <SmartFilterForm method="get" action="/portal/teacher" className={`print:hidden grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:items-end ${showAssessmentFilters ? "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" : "sm:grid-cols-[minmax(0,1fr)_auto_auto]"}`}>
      <input type="hidden" name="section" value={section} />
      <label className="block space-y-1.5 text-sm font-medium text-slate-700">
        Search
        <input
          type="search"
          name="q"
          defaultValue={search}
          placeholder="Type to find a record..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-violet-400 focus:bg-white"
        />
      </label>
      {examTitles.length > 0 && (
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          Exam title
          <select
            name="examTitle"
            defaultValue={examTitle}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900"
          >
            <option value="">All exam titles</option>
            {examTitles.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
      {showStatus && (
        <label className="block space-y-1.5 text-sm font-medium text-slate-700">
          Examination status
          <select
            name="status"
            defaultValue={status}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="published">Published</option>
          </select>
        </label>
      )}
      {showAssessmentFilters && (
        <>
          <SearchableSelect
            label="Section"
            name="sectionId"
            defaultValue={sectionId}
            options={[
              { value: "", label: "All sections" },
              ...sections.map((item) => ({
                value: String(item.id),
                label: item.label,
                parentValues: {
                  ...(item.classLevelId === undefined ? {} : { classLevelId: String(item.classLevelId) }),
                  ...(item.examIds === undefined ? {} : { examTitle: item.examIds }),
                },
              })),
            ]}
            dependsOn={["examTitle", "classLevelId"]}
            placeholder="Search sections..."
            inputClassName="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900"
          />
          <SearchableSelect
            label="Class"
            name="classLevelId"
            defaultValue={classLevelId}
            options={[
              { value: "", label: "All classes" },
              ...classes.map((item) => ({
                value: String(item.id),
                label: item.label,
                parentValues: item.examIds ? { examTitle: item.examIds } : undefined,
              })),
            ]}
            dependsOn={["examTitle"]}
            placeholder="Search classes..."
            inputClassName="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-900"
          />
        </>
      )}
      <div className="flex gap-2">
        <button type="submit" className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800">
          Search
        </button>
        {(search || status || examTitle || sectionId || classLevelId) && (
          <Link href={`/portal/teacher?section=${section}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Clear
          </Link>
        )}
      </div>
    </SmartFilterForm>
  );
}

function QuickLink({
  href,
  label,
  detail,
  icon: Icon,
}: {
  href: string;
  label: string;
  detail: string;
  icon: typeof UsersRound;
}) {
  return (
    <Link href={href} className="group flex min-h-28 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md sm:p-5">
      <span className="inline-flex shrink-0 rounded-2xl bg-violet-50 p-3 text-violet-800 transition group-hover:bg-violet-100">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-950">{label}</span>
        <span className="mt-1 block text-sm text-slate-500">{detail}</span>
      </span>
      <ArrowUpRight size={18} className="shrink-0 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" aria-hidden="true" />
    </Link>
  );
}
