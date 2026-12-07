import { and, asc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  academicYears,
  classLevels,
  classSections,
  classSectionSubjectTeachers,
  classSubjects,
  schoolBranches,
  staffMembers,
  subjects,
  teachers,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import { TeacherProfileAssignments } from "./teacher-profile-assignments";

type Props = {
  params: Promise<{ teacherPublicId: string }>;
};

export default async function TeacherProfilePage({ params }: Props) {
  const context = await requireSchoolPermission(["academics.manage", "school.settings.manage"]);
  const { teacherPublicId } = await params;
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(teacherPublicId)) notFound();

  const [teacher] = await db
    .select({
      id: teachers.id,
      publicId: teachers.publicId,
      branchId: teachers.branchId,
      branchName: schoolBranches.name,
      firstName: teachers.firstName,
      lastName: teachers.lastName,
      employeeCode: teachers.employeeCode,
      email: teachers.email,
      phone: teachers.phone,
      status: teachers.status,
      jobTitle: staffMembers.jobTitle,
      department: staffMembers.department,
      qualification: staffMembers.qualification,
      experience: staffMembers.experience,
    })
    .from(teachers)
    .innerJoin(schoolBranches, and(
      eq(schoolBranches.id, teachers.branchId),
      eq(schoolBranches.schoolId, context.schoolId),
    ))
    .leftJoin(staffMembers, and(
      eq(staffMembers.id, teachers.staffMemberId),
      eq(staffMembers.schoolId, context.schoolId),
    ))
    .where(and(
      eq(teachers.publicId, teacherPublicId),
      eq(teachers.schoolId, context.schoolId),
    ))
    .limit(1);
  if (!teacher) notFound();

  const [{ years, selectedYear }, sectionRows, subjectRows, sectionSubjectRows] = await Promise.all([
    getSchoolAcademicYearSelection(context.schoolId),
    db.select({
      yearId: academicYears.id,
      yearName: academicYears.name,
      yearStatus: academicYears.status,
      classLevelId: classLevels.id,
      className: classLevels.name,
      sectionId: classSections.id,
      sectionName: classSections.name,
      classTeacherId: classSections.classTeacherId,
    }).from(classSections)
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSections.schoolId, context.schoolId),
        eq(classLevels.branchId, teacher.branchId),
        eq(classLevels.status, "active"),
        ne(academicYears.status, "archived"),
      ))
      .orderBy(asc(academicYears.startDate), asc(classLevels.name), asc(classSections.name)),
    db.select({
      id: classSubjects.id,
      classLevelId: classLevels.id,
      className: classLevels.name,
      subjectName: subjects.name,
      subjectCode: subjects.code,
      teacherId: classSubjects.teacherId,
    }).from(classSubjects)
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSubjects.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .innerJoin(subjects, and(
        eq(subjects.id, classSubjects.subjectId),
        eq(subjects.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSubjects.schoolId, context.schoolId),
        eq(classLevels.branchId, teacher.branchId),
        eq(classLevels.status, "active"),
      ))
      .orderBy(asc(classLevels.name), asc(subjects.name)),
    db.select({
      id: classSectionSubjectTeachers.id,
      classSubjectId: classSectionSubjectTeachers.classSubjectId,
      sectionId: classSectionSubjectTeachers.classSectionId,
      className: classLevels.name,
      sectionName: classSections.name,
      yearName: academicYears.name,
      subjectName: subjects.name,
      subjectCode: subjects.code,
    }).from(classSectionSubjectTeachers)
      .innerJoin(classSections, and(
        eq(classSections.id, classSectionSubjectTeachers.classSectionId),
        eq(classSections.schoolId, context.schoolId),
      ))
      .innerJoin(academicYears, and(
        eq(academicYears.id, classSections.academicYearId),
        eq(academicYears.schoolId, context.schoolId),
      ))
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSections.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .innerJoin(classSubjects, and(
        eq(classSubjects.id, classSectionSubjectTeachers.classSubjectId),
        eq(classSubjects.schoolId, context.schoolId),
      ))
      .innerJoin(subjects, and(
        eq(subjects.id, classSubjects.subjectId),
        eq(subjects.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSectionSubjectTeachers.schoolId, context.schoolId),
        eq(classSectionSubjectTeachers.teacherId, teacher.id),
        eq(classLevels.branchId, teacher.branchId),
      ))
      .orderBy(asc(academicYears.startDate), asc(classLevels.name), asc(classSections.name), asc(subjects.name)),
  ]);

  const classTargetsByYear = new Map<string, {
    yearId: number;
    yearName: string;
    classLevelId: number;
    className: string;
    sectionLabels: string[];
    assignedTeacherIds: number[];
    assignedSectionLabels: string[];
  }>();
  for (const row of sectionRows) {
    const key = `${row.yearId}:${row.classLevelId}`;
    let target = classTargetsByYear.get(key);
    if (!target) {
      target = {
        yearId: row.yearId,
        yearName: row.yearName,
        classLevelId: row.classLevelId,
        className: row.className,
        sectionLabels: [],
        assignedTeacherIds: [],
        assignedSectionLabels: [],
      };
      classTargetsByYear.set(key, target);
    }
    target.sectionLabels.push(row.sectionName);
    if (row.classTeacherId !== null && !target.assignedTeacherIds.includes(row.classTeacherId)) {
      target.assignedTeacherIds.push(row.classTeacherId);
    }
    if (row.classTeacherId === teacher.id) target.assignedSectionLabels.push(row.sectionName);
  }

  const classTeacherTargets = [...classTargetsByYear.values()];
  const currentClassTeacherAssignments = classTeacherTargets.filter(
    (target) => target.assignedSectionLabels.length > 0,
  );
  const activeSectionOptions = sectionRows
    .filter((section) => section.yearStatus === "active")
    .map((section) => ({
      id: section.sectionId,
      classLevelId: section.classLevelId,
      label: `${section.className} ${section.sectionName} · ${section.yearName}`,
    }));
  const subjectOptions = subjectRows.map((subject) => ({
    id: subject.id,
    classLevelId: subject.classLevelId,
    label: `${subject.className} · ${subject.subjectName}${subject.subjectCode ? ` (${subject.subjectCode})` : ""}`,
    teacherId: subject.teacherId,
  }));
  const yearsForAssignment = years
    .filter((year) => year.status !== "archived")
    .map((year) => ({ id: year.id, label: `${year.name} · ${year.status}` }));
  const defaultYearId = yearsForAssignment.some((year) => year.id === selectedYear?.id)
    ? selectedYear?.id ?? null
    : yearsForAssignment[0]?.id ?? null;

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <Link
        href="/admin/academics?section=teachers"
        className="inline-flex items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900"
      >
        <span aria-hidden="true">←</span> Back to teachers
      </Link>

      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Teacher profile</p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {teacher.firstName} {teacher.lastName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {teacher.jobTitle ?? "Teacher"} · {teacher.branchName}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
            teacher.status === "active"
              ? "bg-emerald-50 text-emerald-700"
              : "bg-slate-100 text-slate-600"
          }`}>
            {teacher.status}
          </span>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(17rem,0.8fr)_minmax(0,2fr)]">
        <article className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Profile details</h2>
          <dl className="mt-4 grid gap-4">
            {[
              ["Employee code", teacher.employeeCode],
              ["Department", teacher.department],
              ["Branch", teacher.branchName],
              ["Email", teacher.email],
              ["Phone", teacher.phone],
              ["Qualification", teacher.qualification],
              ["Experience", teacher.experience],
            ].map(([label, value]) => value ? (
              <div key={label} className="border-b border-slate-100 pb-3 last:border-0">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{value}</dd>
              </div>
            ) : null)}
          </dl>
        </article>

        <TeacherProfileAssignments
          teacherId={teacher.id}
          teacherIsActive={teacher.status === "active"}
          years={yearsForAssignment}
          defaultYearId={defaultYearId}
          classTeacherTargets={classTeacherTargets}
          currentClassTeacherAssignments={currentClassTeacherAssignments}
          subjects={subjectOptions}
          currentSubjectAssignments={subjectOptions
            .filter((subject) => subject.teacherId === teacher.id)
            .map((subject) => ({ id: subject.id, label: subject.label }))}
          sections={activeSectionOptions}
          sectionSubjectAssignments={sectionSubjectRows.map((assignment) => ({
            id: assignment.id,
            classSubjectId: assignment.classSubjectId,
            sectionId: assignment.sectionId,
            label: `${assignment.className} ${assignment.sectionName} · ${assignment.subjectName}${assignment.subjectCode ? ` (${assignment.subjectCode})` : ""} · ${assignment.yearName}`,
          }))}
        />
      </section>
    </main>
  );
}
