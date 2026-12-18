import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  classSubjects,
  classSections,
  classLevels,
  examClasses,
  examAttendance,
  examComponentMarks,
  examComponents,
  examGradeBands,
  examGradingScales,
  examMarks,
  examReportSignatures,
  examSubjects,
  examinations,
  schools,
  studentEnrollments,
  studentElectiveSelections,
  students,
  subjects,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { canEnterExamMarks, canReviewExamSubject, canViewExamSubject, formatGradeLabel, type GradeBand } from "@/lib/examination-policy";
import { getExamSubjectMarkEntryScope } from "@/lib/exam-subject-teacher-scope";
import { isSchoolAdministrator, isSystemSuperAdmin } from "@/lib/platform-admin-policy";
import { resolveSubjectPerformanceRemark } from "@/lib/exam-report-remarks";
import { getExamTeacherSignatures } from "@/lib/exam-report-signatures";
import { schoolLogoSource } from "@/lib/school-logo";
import { PrintButton } from "@/components/print-button";
import { ReportSignatureStrip } from "@/app/admin/examinations/signatures/report-signature-strip";
import { GradeScaleGuide } from "@/app/admin/examinations/grade-scale-guide";
import { ExamSectionPicker } from "../../../exam-section-picker";
import { getExamWorkflowQueueRows } from "../../../exam-workflow-queue";
import {
  ReopenApprovedSubjectForm,
  ReviewSubjectForm,
  SaveMarksForm,
  SubmitSubjectForm,
} from "../../../examination-forms";

export const dynamic = "force-dynamic";

function examAttendanceLabel(status: string | null): string {
  if (status === "x") return "X · Absent";
  if (status === "y") return "Y · Nullified (malpractice)";
  return status ?? "Not recorded";
}

export default async function SubjectMarksPage({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string; examSubjectId: string }>;
  searchParams: Promise<{ sectionId?: string | string[] }>;
}) {
  const context = await requireSchoolPermission([
    "examinations.create",
    "results.enter",
    "results.publish",
    "results.approve",
  ], { allowSystemSuperAdmin: true, allowSchoolAdministrator: true });
  const { examId: rawExamId, examSubjectId: rawSubjectId } = await params;
  if (!/^\d+$/.test(rawExamId) || !/^\d+$/.test(rawSubjectId)) notFound();
  const examId = Number(rawExamId);
  const subjectId = Number(rawSubjectId);
  const query = await searchParams;
  const rawSectionId = Array.isArray(query.sectionId) ? query.sectionId[0] : query.sectionId;
  const requestedSectionId = rawSectionId && /^\d+$/.test(rawSectionId) &&
    Number.isSafeInteger(Number(rawSectionId)) ? Number(rawSectionId) : null;
  const [subject] = await db.select({
    id: examSubjects.id,
    publicId: examSubjects.publicId,
    examClassId: examClasses.id,
    className: classLevels.name,
    subjectName: subjects.name,
    subjectCode: subjects.code,
    examName: examinations.name,
    examDate: examSubjects.examDate,
    maxMarks: examSubjects.maxMarks,
    weight: examSubjects.weight,
    isCompulsory: classSubjects.isCompulsory,
    classSubjectId: classSubjects.id,
    teacherId: classSubjects.teacherId,
    status: examSubjects.status,
    examStatus: examinations.status,
    examPublicId: examinations.publicId,
    yearId: examinations.academicYearId,
    reviewNote: examSubjects.reviewNote,
    branchId: examinations.branchId,
    examSystem: examinations.examSystem,
    scaleId: examGradingScales.id,
    scaleName: examGradingScales.name,
    classLevelId: examClasses.classLevelId,
    schoolName: schools.name,
    schoolLogoUrl: schools.logoUrl,
    schoolAddress: schools.address,
    schoolPhone: schools.phone,
    schoolEmail: schools.email,
  }).from(examSubjects)
    .innerJoin(examClasses, and(eq(examClasses.id, examSubjects.examClassId), eq(examClasses.schoolId, context.schoolId)))
    .innerJoin(examinations, and(eq(examinations.id, examClasses.examinationId), eq(examinations.schoolId, context.schoolId)))
    .innerJoin(classLevels, and(eq(classLevels.id, examClasses.classLevelId), eq(classLevels.schoolId, context.schoolId)))
    .innerJoin(classSubjects, and(eq(classSubjects.id, examSubjects.classSubjectId), eq(classSubjects.schoolId, context.schoolId)))
    .innerJoin(subjects, and(eq(subjects.id, classSubjects.subjectId), eq(subjects.schoolId, context.schoolId)))
    .innerJoin(examGradingScales, and(eq(examGradingScales.id, examinations.gradingScaleId), eq(examGradingScales.schoolId, context.schoolId)))
    .innerJoin(schools, eq(schools.id, context.schoolId))
    .where(and(
      eq(examSubjects.id, subjectId),
      eq(examSubjects.schoolId, context.schoolId),
      eq(examClasses.examinationId, examId),
    ))
    .limit(1);
  if (!subject) notFound();
  const canConfigure = context.grantedPermissions.includes("examinations.create");
  const canReviewAllSections = context.grantedPermissions.includes("results.publish") ||
    context.grantedPermissions.includes("results.approve");
  const isSuperAdmin = isSystemSuperAdmin(context.user.email, context.roleNames);
  const isSchoolAdmin = isSchoolAdministrator(context.roleNames);
  const markEntryScope = context.grantedPermissions.includes("results.enter")
    ? await getExamSubjectMarkEntryScope(subject.id, context.schoolId, context.user.id)
    : undefined;
  const assignedTeacher = markEntryScope?.isSubjectTeacher ?? false;
  if (!isSuperAdmin && !isSchoolAdmin && !canViewExamSubject(context.grantedPermissions, Boolean(markEntryScope))) notFound();
  const reviewQueueRows = subject.status === "submitted"
    ? await getExamWorkflowQueueRows(context)
    : [];
  const canReviewThisSubject = canReviewExamSubject(
    context.grantedPermissions,
    reviewQueueRows.some((row) => row.examSubjectId === subject.id && row.subjectStatus === "submitted"),
  );
  const rosterSectionIds = !canConfigure && !canReviewAllSections && !canReviewThisSubject && markEntryScope
    ? markEntryScope.sectionIds
    : null;
  const sections = await db.select({
    id: classSections.id,
    name: classSections.name,
  }).from(classSections)
    .where(and(
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, subject.classLevelId),
      eq(classSections.academicYearId, subject.yearId),
      ...(rosterSectionIds ? [inArray(classSections.id, rosterSectionIds)] : []),
    ))
    .orderBy(asc(classSections.name));
  const selectedSection = sections.find((section) => section.id === requestedSectionId);
  const sectionsToShow = selectedSection ? [selectedSection] : sections;
  const sectionIdsToShow = sectionsToShow.map((section) => section.id);
  const roster = await db.select({
    markId: examMarks.id,
    enrollmentId: studentEnrollments.id,
    studentId: students.id,
    studentPublicId: students.publicId,
    firstName: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    marks: examMarks.marks,
    teacherRemark: examMarks.teacherRemark,
    attendanceStatus: examAttendance.status,
    sectionName: classSections.name,
    sectionId: classSections.id,
    classTeacherId: classSections.classTeacherId,
  }).from(examMarks)
    .innerJoin(studentEnrollments, and(
      eq(studentEnrollments.id, examMarks.enrollmentId),
      eq(studentEnrollments.schoolId, context.schoolId),
    ))
    .leftJoin(examAttendance, and(
      eq(examAttendance.examSubjectId, examMarks.examSubjectId),
      eq(examAttendance.enrollmentId, studentEnrollments.id),
      eq(examAttendance.schoolId, context.schoolId),
    ))
    .innerJoin(students, and(eq(students.id, studentEnrollments.studentId), eq(students.schoolId, context.schoolId)))
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, subject.classLevelId),
      eq(classSections.academicYearId, subject.yearId),
    ))
    .leftJoin(studentElectiveSelections, and(
      eq(studentElectiveSelections.studentEnrollmentId, studentEnrollments.id),
      eq(studentElectiveSelections.classSubjectId, subject.classSubjectId),
      eq(studentElectiveSelections.schoolId, context.schoolId),
    ))
    .where(and(
      eq(examMarks.examSubjectId, subject.id),
      eq(examMarks.schoolId, context.schoolId),
      ...(!subject.isCompulsory ? [eq(studentElectiveSelections.status, "selected")] : []),
      inArray(classSections.id, sectionIdsToShow),
    ))
    .orderBy(asc(classSections.name), asc(students.lastName), asc(students.firstName));
  const expectedRoster = await db.select({
    enrollmentId: studentEnrollments.id,
    sectionId: classSections.id,
    markId: examMarks.id,
    firstName: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    marks: examMarks.marks,
    teacherRemark: examMarks.teacherRemark,
    attendanceStatus: examAttendance.status,
    sectionName: classSections.name,
  }).from(studentEnrollments)
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, subject.classLevelId),
      eq(classSections.academicYearId, subject.yearId),
    ))
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .leftJoin(studentElectiveSelections, and(
      eq(studentElectiveSelections.studentEnrollmentId, studentEnrollments.id),
      eq(studentElectiveSelections.classSubjectId, subject.classSubjectId),
      eq(studentElectiveSelections.schoolId, context.schoolId),
    ))
    .leftJoin(examMarks, and(
      eq(examMarks.enrollmentId, studentEnrollments.id),
      eq(examMarks.examSubjectId, subject.id),
      eq(examMarks.schoolId, context.schoolId),
    ))
    .leftJoin(examAttendance, and(
      eq(examAttendance.enrollmentId, studentEnrollments.id),
      eq(examAttendance.examSubjectId, subject.id),
      eq(examAttendance.schoolId, context.schoolId),
    ))
    .where(and(
      eq(studentEnrollments.schoolId, context.schoolId),
      eq(studentEnrollments.academicYearId, subject.yearId),
      eq(studentEnrollments.status, "enrolled"),
      ne(students.status, "disabled"),
      ...(!subject.isCompulsory ? [eq(studentElectiveSelections.status, "selected")] : []),
      inArray(classSections.id, sectionIdsToShow),
    ))
    .orderBy(asc(classSections.name), asc(students.lastName), asc(students.firstName));
  const specialStatusRows = await db.select({
    name: students.firstName,
    lastName: students.lastName,
    admissionNumber: students.admissionNumber,
    status: examAttendance.status,
    note: examAttendance.note,
  }).from(examAttendance)
    .innerJoin(studentEnrollments, and(
      eq(studentEnrollments.id, examAttendance.enrollmentId),
      eq(studentEnrollments.schoolId, context.schoolId),
    ))
    .innerJoin(classSections, and(
      eq(classSections.id, studentEnrollments.classSectionId),
      eq(classSections.schoolId, context.schoolId),
      eq(classSections.classLevelId, subject.classLevelId),
      eq(classSections.academicYearId, subject.yearId),
    ))
    .innerJoin(students, and(
      eq(students.id, studentEnrollments.studentId),
      eq(students.schoolId, context.schoolId),
    ))
    .where(and(
      eq(examAttendance.examSubjectId, subject.id),
      eq(examAttendance.schoolId, context.schoolId),
      inArray(examAttendance.status, ["not_applicable", "x", "y"]),
      inArray(classSections.id, sectionIdsToShow),
    ))
    .orderBy(asc(students.lastName), asc(students.firstName));
  const componentDefinitions = await db.select({
    id: examComponents.id,
    title: examComponents.title,
    maxMarks: examComponents.maxMarks,
    sortOrder: examComponents.sortOrder,
  }).from(examComponents)
    .where(and(
      eq(examComponents.schoolId, context.schoolId),
      eq(examComponents.examSubjectId, subject.id),
    ))
    .orderBy(asc(examComponents.sortOrder));
  const componentRows = roster.length
    ? await db.select({
      markId: examComponentMarks.examMarkId,
      componentId: examComponents.id,
      title: examComponents.title,
      maxMarks: examComponents.maxMarks,
      marks: examComponentMarks.marks,
      sortOrder: examComponents.sortOrder,
    }).from(examComponentMarks)
      .innerJoin(examComponents, and(
        eq(examComponents.id, examComponentMarks.examComponentId),
        eq(examComponents.schoolId, context.schoolId),
      ))
      .where(and(
        eq(examComponentMarks.schoolId, context.schoolId),
        inArray(examComponentMarks.examMarkId, roster.map((row) => row.markId)),
      ))
      .orderBy(asc(examComponents.sortOrder))
    : [];
  const componentsByMark = new Map<number, typeof componentRows>();
  for (const component of componentRows) {
    const current = componentsByMark.get(component.markId) ?? [];
    current.push(component);
    componentsByMark.set(component.markId, current);
  }
  const missingMarkRecordCount = expectedRoster.filter((row) => row.markId === null).length;
  const missingTotalCount = expectedRoster.filter((row) =>
    row.markId !== null &&
    row.attendanceStatus !== "x" &&
    row.attendanceStatus !== "y" &&
    row.marks === null,
  ).length;
  const missingComponentStudentCount = expectedRoster.filter((row) =>
    row.markId !== null &&
    row.attendanceStatus !== "x" &&
    row.attendanceStatus !== "y" &&
    componentDefinitions.some((component) =>
      !componentRows.some((entry) =>
        entry.markId === row.markId &&
        entry.componentId === component.id &&
        entry.marks !== null,
      ),
    ),
  ).length;
  const missingAttendanceCount = expectedRoster.filter((row) => row.attendanceStatus === null).length;
  const absentCount = expectedRoster.filter((row) => row.attendanceStatus === "x").length;
  const malpracticeCount = expectedRoster.filter((row) => row.attendanceStatus === "y").length;
  const gradeBandRows = await db.select({
    minPercent: examGradeBands.minPercent,
    maxPercent: examGradeBands.maxPercent,
    grade: examGradeBands.grade,
    description: examGradeBands.description,
    performanceRemark: examGradeBands.performanceRemark,
  }).from(examGradeBands).where(eq(examGradeBands.gradingScaleId, subject.scaleId))
    .orderBy(asc(examGradeBands.sortOrder));
  const gradeBands: GradeBand[] = gradeBandRows.map((band) => ({
    minPercent: Number(band.minPercent),
    maxPercent: Number(band.maxPercent),
    grade: band.grade,
    description: band.description,
    performanceRemark: band.performanceRemark,
  }));
  const canEnterMarks = isSuperAdmin || isSchoolAdmin || canEnterExamMarks(context.grantedPermissions, Boolean(markEntryScope));
  const attendanceComplete = expectedRoster.length > 0 && expectedRoster.every((row) => row.attendanceStatus !== null);
  const canEditDraftMarks = subject.examStatus === "open" && subject.status === "draft" && canEnterMarks;
  const attendanceCompleteBySection = new Map(sectionsToShow.map((section) => {
    const sectionRoster = expectedRoster.filter((row) => row.sectionId === section.id);
    return [
      section.id,
      sectionRoster.length > 0 && sectionRoster.every((row) => row.attendanceStatus !== null),
    ] as const;
  }));
  const sectionName = sectionsToShow.map((section) => section.name).join(", ");
  const studentRows = roster.map((row) => ({
    markId: row.markId,
    enrollmentId: row.enrollmentId,
    sectionId: row.sectionId,
    name: `${row.firstName} ${row.lastName}`,
    admissionNumber: row.admissionNumber,
    sectionName: row.sectionName,
    marks: row.marks,
    teacherRemark: row.teacherRemark,
    attendanceStatus: row.attendanceStatus,
    components: (componentsByMark.get(row.markId) ?? []).map((component) => ({
      id: component.componentId,
      title: component.title,
      maxMarks: component.maxMarks,
      marks: component.marks,
    })),
  }));
  const signatureRows = await db.select({
    role: examReportSignatures.role,
    updatedAt: examReportSignatures.updatedAt,
  })
    .from(examReportSignatures)
    .where(and(
      eq(examReportSignatures.schoolId, context.schoolId),
      eq(examReportSignatures.role, "headteacher"),
    ));
  const teacherSignatures = await getExamTeacherSignatures(context.schoolId, [
    ...roster.map((row) => ({ teacherId: row.classTeacherId, role: "Class teacher" as const })),
    { teacherId: subject.teacherId, role: "Subject teacher" },
  ]);
  const schoolLogo = schoolLogoSource(subject.schoolLogoUrl);
  return (
    <main className="exam-report-document mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href={`/admin/examinations/${examId}`} className="text-sm font-semibold text-violet-700">← {subject.examName}</Link>
          <p className="mt-4 text-sm font-semibold text-violet-700">{context.schoolName} · {subject.scaleName}</p>
          <h1 className="mt-1 text-3xl font-bold text-slate-950">{subject.subjectName} marks</h1>
          <p className="mt-2 text-sm text-slate-600">{subject.className} · Section{sectionsToShow.length === 1 ? "" : "s"} {sectionName || "unavailable"} · {subject.subjectCode} · {subject.isCompulsory ? "Compulsory" : "Optional"} · {subject.examSystem === "multi" ? "Multi Exam" : "Single Exam"} · Exam date {subject.examDate} · Maximum {subject.maxMarks} · Weight {subject.weight} · {subject.status}</p>
          {selectedSection && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Link
                href={`/admin/examinations/${examId}/subjects/${subject.id}`}
                className="inline-flex min-h-10 items-center rounded-lg border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-800"
              >
                Show separate forms for all sections
              </Link>
              <ExamSectionPicker
                baseHref={`/admin/examinations/${examId}/subjects/${subject.id}`}
                sections={sections}
                selectedSectionId={selectedSection.id}
              />
            </div>
          )}
        </div>
        <PrintButton label="Print marks-only sheet" targetId="exam-marks-only-sheet" pageOrientation="landscape" orientationSelector pageSize="A4" />
      </header>

      {subject.status === "submitted" && canReviewThisSubject && (
        <section className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
          <h2 className="text-lg font-bold text-violet-950">Review this submitted assessment</h2>
          <p className="mt-1 text-sm text-violet-900">
            Inspect the full roster, marks, and attendance below. Approve only when the results are correct; return it with a note if the teacher needs to make corrections.
          </p>
          <ReviewSubjectForm
            examSubjectId={subject.id}
            examName={subject.examName}
            className={subject.className}
            subjectName={subject.subjectName}
          />
        </section>
      )}

      {subject.status === "draft" && subject.reviewNote && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" role="status">
          <h2 className="font-bold">Reviewer note</h2>
          <p className="mt-1 whitespace-pre-wrap">{subject.reviewNote}</p>
        </section>
      )}

      {subject.examStatus === "open" && subject.status === "approved" && isSuperAdmin && (
        <ReopenApprovedSubjectForm
          examSubjectId={subject.id}
          examName={subject.examName}
          className={subject.className}
          subjectName={subject.subjectName}
        />
      )}

      <section id="exam-marks-only-sheet" className="hidden print:block print-report-content space-y-4 rounded-2xl border border-slate-200 bg-white p-6 print:rounded-none print:border-0 print:p-0">
        <header className="print-report-heading flex items-center gap-4">
          {schoolLogo && <Image src={schoolLogo} unoptimized width={56} height={56} alt={`${subject.schoolName} logo`} className="exam-report-school-logo h-14 w-14 object-contain" />}
          <div className="min-w-0 flex-1">
            <p className="exam-report-school-name text-xs font-semibold uppercase tracking-wide">{subject.schoolName}</p>
            <p className="exam-report-school-contact mt-0.5 text-xs">
              {[subject.schoolAddress, subject.schoolPhone, subject.schoolEmail].filter(Boolean).join(" · ")}
            </p>
            <h2 className="mt-1 text-xl font-bold">{subject.examName} — {subject.className} · {subject.subjectName}</h2>
            <p className="mt-1 text-sm">{subject.examDate} · Maximum {subject.maxMarks}</p>
          </div>
        </header>
        <div className="overflow-x-auto">
          <table className="print-report-table w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr>
                <th className="p-2">Section</th>
                <th className="p-2">Student</th>
                <th className="p-2">Admission no.</th>
                <th className="p-2">Attendance</th>
                {componentDefinitions.map((component) => (
                  <th key={component.id} className="p-2">{component.title} / {component.maxMarks}</th>
                ))}
                <th className="p-2">Total / {subject.maxMarks}</th>
              </tr>
            </thead>
            <tbody>{expectedRoster.map((row) => (
              <tr key={row.enrollmentId}>
                <td className="p-2">{row.sectionName}</td>
                <td className="p-2">{row.firstName} {row.lastName}</td>
                <td className="p-2">{row.admissionNumber ?? "—"}</td>
                <td className="p-2">{examAttendanceLabel(row.attendanceStatus)}</td>
                {componentDefinitions.map((definition) => {
                  const component = row.markId === null
                    ? undefined
                    : componentsByMark.get(row.markId)?.find((item) => item.componentId === definition.id);
                  return (
                    <td key={definition.id} className="p-2">
                      {row.attendanceStatus === "x" || row.attendanceStatus === "y"
                        ? "—"
                        : component?.marks ?? "Not entered"}
                    </td>
                  );
                })}
                <td className="p-2">
                  {row.attendanceStatus === "x" || row.attendanceStatus === "y"
                    ? "—"
                    : row.marks ?? "Missing"}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <ReportSignatureStrip signatures={signatureRows} teacherSignatures={teacherSignatures} />
      </section>

      <section id="exam-mark-list" className="print-report-content space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="print-report-heading">
          <h2 className="text-xl font-bold">{subject.className} · {subject.subjectName} — marks roster</h2>
          <p className="text-sm text-slate-600">{expectedRoster.length} enrolled students · {subject.examSystem === "multi" ? "component marks are summed" : "single component"} · max {subject.maxMarks} marks · assessment weight {subject.weight}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" aria-label="Marks and attendance checks">
          <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-medium text-slate-600">Expected students</p><p className="mt-1 text-xl font-bold tabular-nums">{expectedRoster.length}</p></div>
          <div className={`rounded-xl p-3 ${missingMarkRecordCount + missingTotalCount ? "bg-rose-50 text-rose-900" : "bg-emerald-50 text-emerald-900"}`}><p className="text-xs font-medium">Missing mark records or totals</p><p className="mt-1 text-xl font-bold tabular-nums">{missingMarkRecordCount + missingTotalCount}</p></div>
          <div className={`rounded-xl p-3 ${missingComponentStudentCount ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}><p className="text-xs font-medium">Students with incomplete components</p><p className="mt-1 text-xl font-bold tabular-nums">{missingComponentStudentCount}</p></div>
          <div className={`rounded-xl p-3 ${missingAttendanceCount ? "bg-rose-50 text-rose-900" : "bg-emerald-50 text-emerald-900"}`}><p className="text-xs font-medium">Attendance not recorded</p><p className="mt-1 text-xl font-bold tabular-nums">{missingAttendanceCount}</p></div>
          <div className="rounded-xl bg-amber-50 p-3 text-amber-950"><p className="text-xs font-medium">Absent (X)</p><p className="mt-1 text-xl font-bold tabular-nums">{absentCount}</p></div>
          <div className="rounded-xl bg-rose-50 p-3 text-rose-950"><p className="text-xs font-medium">Malpractice (Y)</p><p className="mt-1 text-xl font-bold tabular-nums">{malpracticeCount}</p></div>
        </div>
        {canEditDraftMarks && expectedRoster.length > 0 && !attendanceComplete && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            Attendance is still needed for:{" "}
            {sectionsToShow.filter((section) => !attendanceCompleteBySection.get(section.id)).map((section, index) => (
              <span key={section.id}>
                {index > 0 ? ", " : ""}
                <Link
                  href={`/admin/examinations/${examId}/attendance/${subject.id}?sectionId=${section.id}`}
                  className="font-semibold underline"
                >
                  Section {section.name}
                </Link>
              </span>
            ))}
          </div>
        )}
        {canEditDraftMarks && sectionsToShow.map((section) => {
          const sectionStudents = studentRows.filter((student) => student.sectionId === section.id);
          return (
            <section key={section.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <SaveMarksForm
                examSubjectId={subject.id}
                sectionId={section.id}
                sectionLabel={`Section ${section.name}`}
                maxMarks={subject.maxMarks}
                students={sectionStudents}
                gradeBands={gradeBands}
                editable
                attendanceComplete={attendanceCompleteBySection.get(section.id) ?? false}
                attendanceHref={`/admin/examinations/${examId}/attendance/${subject.id}`}
                teacherWorkflow={assignedTeacher && markEntryScope?.sectionIds === null}
                sectionScopedWorkflow={Boolean(markEntryScope && markEntryScope.sectionIds !== null)}
                approvalDetails={{
                  examName: subject.examName,
                  className: subject.className,
                  subjectName: subject.subjectName,
                }}
              />
            </section>
          );
        })}
        {(!canEditDraftMarks || !attendanceComplete) && sectionsToShow.map((section) => {
          const sectionRoster = expectedRoster.filter((row) => row.sectionId === section.id);
          if (!sectionRoster.length) return null;
          return (
            <section key={section.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="font-semibold text-slate-900">Section {section.name} · marks status</h3>
              <div className="overflow-x-auto">
                <table className="print-report-table w-full min-w-[700px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Student</th><th className="p-3">Admission no.</th><th className="p-3">Attendance</th>{componentDefinitions.map((component) => <th key={component.id} className="p-3">{component.title} / {component.maxMarks}</th>)}<th className="p-3">Total / {subject.maxMarks}</th><th className="p-3">Grade</th><th className="p-3">Teacher remark</th></tr></thead>
                  <tbody>{sectionRoster.map((row) => {
                    const hasScoredResult = row.attendanceStatus !== "x" &&
                      row.attendanceStatus !== "y" &&
                      row.marks !== null;
                    const percentage = !hasScoredResult ? null : Number(row.marks) / Number(subject.maxMarks) * 100;
                    const grade = percentage === null ? null : gradeBands.find((band) => percentage >= band.minPercent && (percentage < band.maxPercent || band.maxPercent === 100));
                    return <tr key={row.enrollmentId} className="border-t">
                      <td className="p-3">{row.firstName} {row.lastName}</td>
                      <td className="p-3">{row.admissionNumber ?? "—"}</td>
                      <td className="p-3">{examAttendanceLabel(row.attendanceStatus)}</td>
                      {componentDefinitions.map((definition) => {
                        const component = row.markId === null
                          ? undefined
                          : componentsByMark.get(row.markId)?.find((item) => item.componentId === definition.id);
                        return <td key={definition.id} className="p-3">
                          {row.attendanceStatus === "x" || row.attendanceStatus === "y"
                            ? "—"
                            : component?.marks ?? "Not entered"}
                        </td>;
                      })}
                      <td className="p-3">
                        {row.attendanceStatus === "x" || row.attendanceStatus === "y"
                          ? "—"
                          : row.marks ?? "Missing"}
                      </td>
                      <td className="p-3">{grade ? formatGradeLabel(grade.grade) : "—"}</td>
                      <td className="p-3">{resolveSubjectPerformanceRemark(row.teacherRemark, grade) ?? "—"}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
            </section>
          );
        })}
        {expectedRoster.length === 0 && <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">No eligible enrolled students were found for this class and subject.</p>}
      </section>
      <GradeScaleGuide bands={gradeBands} />

      {specialStatusRows.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="font-bold text-amber-950">Absent or nullified results</h2>
          <p className="mt-1 text-sm text-amber-900">X = absent; Y = nullified for exam malpractice. Neither receives a mark or grade.</p>
          <ul className="mt-3 space-y-2 text-sm text-amber-950">
            {specialStatusRows.map((row) => (
              <li key={`${row.status}-${row.name}-${row.lastName}-${row.admissionNumber}`} className="rounded-lg border border-amber-200 bg-white p-3">
                <span className="font-semibold">{row.name} {row.lastName}</span> · {row.admissionNumber ?? "No admission number"} · {row.status === "not_applicable" ? "Not taking optional subject" : examAttendanceLabel(row.status)}
                {row.note && <span className="block text-xs text-slate-600">Note: {row.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {subject.examStatus === "open" && subject.status === "draft" && canEnterMarks && roster.length > 0 && !assignedTeacher && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">Submit for approval</h2>
          <p className="mt-1 text-sm text-slate-600">Submit complete marks for review. Attendance is separate. Edit only if returned; published results stay locked.</p>
          <SubmitSubjectForm
            examSubjectId={subject.id}
            examName={subject.examName}
            className={subject.className}
            subjectName={subject.subjectName}
          />
        </section>
      )}

    </main>
  );
}
