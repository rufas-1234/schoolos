import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  classLevels,
  classSections,
  classSubjects,
  examAttendance,
  examClasses,
  examSubjects,
  examinations,
  studentElectiveSelections,
  studentEnrollments,
  students,
  subjects,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { canEditExamAttendance, canViewExamSubject } from "@/lib/examination-policy";
import { getExamSubjectMarkEntryScope } from "@/lib/exam-subject-teacher-scope";
import { getElectiveAttendanceDefault, isElectiveSelectionStatus } from "@/lib/elective-selection-policy";
import { isSchoolAdministrator, isSystemSuperAdmin } from "@/lib/platform-admin-policy";
import { SaveExamAttendanceForm } from "../../../examination-forms";

export const dynamic = "force-dynamic";

export default async function ExamAttendancePage({
  params,
}: {
  params: Promise<{ examId: string; examSubjectId: string }>;
}) {
  const context = await requireSchoolPermission(
    ["examinations.create", "results.enter", "results.publish"],
    { allowSystemSuperAdmin: true, allowSchoolAdministrator: true },
  );
  const isSuperAdmin = isSystemSuperAdmin(context.user.email, context.roleNames);
  const isSchoolAdmin = isSchoolAdministrator(context.roleNames);
  const { examId: rawExamId, examSubjectId: rawSubjectId } = await params;
  if (!/^\d+$/.test(rawExamId) || !/^\d+$/.test(rawSubjectId)) notFound();
  const examId = Number(rawExamId);
  const examSubjectId = Number(rawSubjectId);
  const [record] = await db.select({
    id: examSubjects.id,
    examId: examinations.id,
    examName: examinations.name,
    examStatus: examinations.status,
    subjectStatus: examSubjects.status,
    isCompulsory: classSubjects.isCompulsory,
    classSubjectId: classSubjects.id,
    subjectName: subjects.name,
    className: classLevels.name,
    classLevelId: classLevels.id,
    academicYearId: examinations.academicYearId,
    examDate: examSubjects.examDate,
  }).from(examSubjects)
    .innerJoin(examClasses, and(
      eq(examClasses.id, examSubjects.examClassId),
      eq(examClasses.schoolId, context.schoolId),
    ))
    .innerJoin(examinations, and(
      eq(examinations.id, examClasses.examinationId),
      eq(examinations.schoolId, context.schoolId),
    ))
    .innerJoin(classLevels, and(
      eq(classLevels.id, examClasses.classLevelId),
      eq(classLevels.schoolId, context.schoolId),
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
      eq(examSubjects.id, examSubjectId),
      eq(examSubjects.schoolId, context.schoolId),
      eq(examinations.id, examId),
    ))
    .limit(1);
  if (!record) notFound();
  const canManage = isSchoolAdmin || isSuperAdmin || context.grantedPermissions.includes("examinations.create") ||
    context.grantedPermissions.includes("results.publish");
  const markEntryScope = context.grantedPermissions.includes("results.enter")
    ? await getExamSubjectMarkEntryScope(
      record.id,
      context.schoolId,
      context.user.id,
    )
    : undefined;
  const assignedMarkEntryScope = Boolean(markEntryScope);
  if (!isSchoolAdmin && !isSuperAdmin && !canViewExamSubject(context.grantedPermissions, assignedMarkEntryScope)) notFound();
  const rosterSectionIds = canManage ? null : markEntryScope?.sectionIds ?? null;
  const roster = await db.select({
    enrollmentId: studentEnrollments.id,
    name: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    sectionName: classSections.name,
    status: examAttendance.status,
    note: examAttendance.note,
    electiveSelectionStatus: studentElectiveSelections.status,
  }).from(studentEnrollments)
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, record.classLevelId),
      eq(classSections.academicYearId, record.academicYearId),
    ))
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .leftJoin(examAttendance, and(
      eq(examAttendance.examSubjectId, record.id),
      eq(examAttendance.enrollmentId, studentEnrollments.id),
      eq(examAttendance.schoolId, context.schoolId),
    ))
    .leftJoin(studentElectiveSelections, and(
      eq(studentElectiveSelections.studentEnrollmentId, studentEnrollments.id),
      eq(studentElectiveSelections.classSubjectId, record.classSubjectId),
      eq(studentElectiveSelections.schoolId, context.schoolId),
    ))
    .where(and(
      eq(studentEnrollments.schoolId, context.schoolId),
      eq(studentEnrollments.academicYearId, record.academicYearId),
      eq(studentEnrollments.status, "enrolled"),
      ne(students.status, "disabled"),
      ...(rosterSectionIds ? [inArray(classSections.id, rosterSectionIds)] : []),
    ))
    .orderBy(asc(classSections.name), asc(students.lastName), asc(students.firstName));
  const rosterStudents = roster.map((student) => {
    if (
      student.electiveSelectionStatus !== null &&
      !isElectiveSelectionStatus(student.electiveSelectionStatus)
    ) {
      throw new Error(`Unknown elective selection status: ${student.electiveSelectionStatus}`);
    }
    const selectionStatus = record.isCompulsory
      ? "not_required" as const
      : student.electiveSelectionStatus ?? "pending";
    return {
      enrollmentId: student.enrollmentId,
      name: `${student.name} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      sectionName: student.sectionName,
      selectionStatus,
      status: selectionStatus === "not_required"
        ? student.status
        : getElectiveAttendanceDefault(selectionStatus, student.status),
      note: student.note,
    };
  });
  const pendingSelections = rosterStudents.filter((student) =>
    student.selectionStatus === "pending",
  ).length;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <Link href="/admin/examinations?section=attendance" className="text-sm font-semibold text-violet-700">← Exam Attendance</Link>
        <p className="mt-4 text-sm font-semibold text-violet-700">{context.schoolName} · {record.examDate}</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">{record.examName}</h1>
        <p className="mt-2 text-sm text-slate-600">{record.className} · {record.subjectName} · {rosterStudents.length} enrolled students</p>
        {pendingSelections > 0 && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {pendingSelections} student elective {pendingSelections === 1 ? "choice is" : "choices are"} pending. Confirm them under Academics → Optional subjects before saving attendance.
          </p>
        )}
      </header>
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <SaveExamAttendanceForm
          examSubjectId={record.id}
          students={rosterStudents}
          continueToMarksHref={`/admin/examinations/${record.examId}/subjects/${record.id}`}
          editable={canEditExamAttendance({
            examStatus: record.examStatus,
            assessmentStatus: record.subjectStatus,
            isSuperAdmin,
          }) && (isSuperAdmin || canManage || assignedMarkEntryScope)}
          approvedAssessment={record.subjectStatus === "approved"}
          submittedAssessment={record.subjectStatus === "submitted"}
        />
      </section>
    </main>
  );
}
