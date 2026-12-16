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
import { ExamSectionPicker } from "../../../exam-section-picker";

export const dynamic = "force-dynamic";

export default async function ExamAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string; examSubjectId: string }>;
  searchParams: Promise<{ sectionId?: string | string[] }>;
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
  const query = await searchParams;
  const rawSectionId = Array.isArray(query.sectionId) ? query.sectionId[0] : query.sectionId;
  const requestedSectionId = rawSectionId && /^\d+$/.test(rawSectionId) &&
    Number.isSafeInteger(Number(rawSectionId)) ? Number(rawSectionId) : null;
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
  const sections = await db.select({
    id: classSections.id,
    name: classSections.name,
  }).from(classSections)
    .where(and(
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, record.classLevelId),
      eq(classSections.academicYearId, record.academicYearId),
      ...(rosterSectionIds ? [inArray(classSections.id, rosterSectionIds)] : []),
    ))
    .orderBy(asc(classSections.name));
  const selectedSection = sections.find((section) => section.id === requestedSectionId);
  const sectionsToShow = selectedSection ? [selectedSection] : sections;
  const sectionIdsToShow = sectionsToShow.map((section) => section.id);
  const roster = sectionIdsToShow.length ? await db.select({
    enrollmentId: studentEnrollments.id,
    sectionId: classSections.id,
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
      inArray(classSections.id, sectionIdsToShow),
    ))
    .orderBy(asc(classSections.name), asc(students.lastName), asc(students.firstName)) : [];
  const rosterStudentsBySectionId = new Map(sectionsToShow.map((section) => [
    section.id,
    roster.filter((student) => student.sectionId === section.id).map((student) => {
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
      sectionId: student.sectionId,
      name: `${student.name} ${student.lastName}`,
      admissionNumber: student.admissionNumber,
      sectionName: student.sectionName,
      selectionStatus,
      status: selectionStatus === "not_required"
        ? student.status
        : getElectiveAttendanceDefault(selectionStatus, student.status),
      note: student.note,
    };
    }),
  ]));
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <Link href="/admin/examinations?section=attendance" className="text-sm font-semibold text-violet-700">← Exam Attendance</Link>
        <p className="mt-4 text-sm font-semibold text-violet-700">{context.schoolName} · {record.examDate}</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">{record.examName}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {record.className} · {record.subjectName}
        </p>
        {selectedSection && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link
              href={`/admin/examinations/${record.examId}/attendance/${record.id}`}
              className="inline-flex min-h-10 items-center rounded-lg border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-800"
            >
              Show separate forms for all sections
            </Link>
            <ExamSectionPicker
              baseHref={`/admin/examinations/${record.examId}/attendance/${record.id}`}
              sections={sections}
              selectedSectionId={selectedSection.id}
            />
          </div>
        )}
      </header>
      {sectionsToShow.map((section) => {
        const sectionStudents = rosterStudentsBySectionId.get(section.id) ?? [];
        const pendingSelections = sectionStudents.filter((student) =>
          student.selectionStatus === "pending",
        ).length;
        return (
          <section key={section.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-600">
              {record.className} · Section {section.name} · {record.subjectName} · {sectionStudents.length} enrolled students
            </p>
            {pendingSelections > 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {pendingSelections} student elective {pendingSelections === 1 ? "choice is" : "choices are"} pending. Confirm them under Academics → Optional subjects before saving attendance.
              </p>
            )}
            <SaveExamAttendanceForm
              examSubjectId={record.id}
              sectionId={section.id}
              sectionLabel={`Section ${section.name}`}
              students={sectionStudents}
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
        );
      })}
      {!sectionsToShow.length && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          No sections are available for this exam class and academic year.
        </p>
      )}
    </main>
  );
}
