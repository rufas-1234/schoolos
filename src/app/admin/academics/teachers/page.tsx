import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import {
  AdminDataTable,
  type AdminTableFilter,
} from "@/components/admin-data-table";
import { db } from "@/db";
import {
  classLevels,
  classSections,
  classSectionSubjectTeachers,
  classSubjects,
  schoolBranches,
  staffMembers,
  teachers,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import { TeacherRowActions } from "./teacher-row-actions";

export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string | string[] }>;
}) {
  const [context, params] = await Promise.all([
    requireSchoolPermission(["academics.manage", "school.settings.manage"]),
    searchParams,
  ]);
  const academicYearSelection = await getSchoolAcademicYearSelection(context.schoolId);
  const selectedYear = academicYearSelection.selectedYear;
  const [teacherRows, classTeacherRows, classSubjectRows, sectionSubjectRows] = await Promise.all([
    db.select({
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
      hasLinkedAccount: staffMembers.linkedUserId,
    }).from(teachers)
      .innerJoin(schoolBranches, and(
        eq(schoolBranches.id, teachers.branchId),
        eq(schoolBranches.schoolId, context.schoolId),
      ))
      .leftJoin(staffMembers, and(
        eq(staffMembers.id, teachers.staffMemberId),
        eq(staffMembers.schoolId, context.schoolId),
      ))
      .where(eq(teachers.schoolId, context.schoolId))
      .orderBy(asc(schoolBranches.name), asc(teachers.lastName), asc(teachers.firstName)),
    selectedYear
      ? db.select({
        teacherId: classSections.classTeacherId,
        className: classLevels.name,
      }).from(classSections)
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
        ))
        .where(and(
          eq(classSections.schoolId, context.schoolId),
          eq(classSections.academicYearId, selectedYear.id),
          eq(classLevels.status, "active"),
        ))
      : Promise.resolve([]),
    db.select({
      teacherId: classSubjects.teacherId,
      className: classLevels.name,
    }).from(classSubjects)
      .innerJoin(classLevels, and(
        eq(classLevels.id, classSubjects.classLevelId),
        eq(classLevels.schoolId, context.schoolId),
      ))
      .where(and(
        eq(classSubjects.schoolId, context.schoolId),
        eq(classLevels.status, "active"),
      )),
    selectedYear
      ? db.select({
        teacherId: classSectionSubjectTeachers.teacherId,
        className: classLevels.name,
      }).from(classSectionSubjectTeachers)
        .innerJoin(classSections, and(
          eq(classSections.id, classSectionSubjectTeachers.classSectionId),
          eq(classSections.schoolId, context.schoolId),
          eq(classSections.academicYearId, selectedYear.id),
        ))
        .innerJoin(classLevels, and(
          eq(classLevels.id, classSections.classLevelId),
          eq(classLevels.schoolId, context.schoolId),
        ))
        .where(and(
          eq(classSectionSubjectTeachers.schoolId, context.schoolId),
          eq(classLevels.status, "active"),
        ))
      : Promise.resolve([]),
  ]);

  const classesByTeacher = new Map<number, Set<string>>();
  const addClass = (teacherId: number | null, className: string) => {
    if (teacherId === null) return;
    const classes = classesByTeacher.get(teacherId) ?? new Set<string>();
    classes.add(className);
    classesByTeacher.set(teacherId, classes);
  };
  for (const row of classTeacherRows) addClass(row.teacherId, row.className);
  for (const row of classSubjectRows) addClass(row.teacherId, row.className);
  for (const row of sectionSubjectRows) addClass(row.teacherId, row.className);

  const branches = [...new Map(teacherRows.map((teacher) => [
    teacher.branchId,
    { value: String(teacher.branchId), label: teacher.branchName },
  ])).values()];
  const filters: AdminTableFilter[] = [{
    key: "branchId",
    label: "branch",
    options: branches,
  }];
  const initialQuery = typeof params.search === "string" ? params.search.slice(0, 120) : "";
  const canManageStaffCredentials =
    context.grantedPermissions.includes("staff.manage") ||
    context.grantedPermissions.includes("school.settings.manage");

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-medium text-violet-700">Academics</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Teachers</h1>
        <p className="max-w-3xl text-sm text-slate-600">
          {selectedYear
            ? `Class names include class-wide subject assignments and class-teacher or section-specific assignments for ${selectedYear.name}.`
            : "Class names include class-wide subject assignments. Create an academic year to see class-teacher and section-specific assignments."}
        </p>
      </header>

      <AdminDataTable
        title="Teachers"
        columns={[
          { key: "branch", label: "Branch" },
          { key: "name", label: "Name" },
          { key: "classes", label: "Class" },
          { key: "status", label: "Status" },
        ]}
        rows={teacherRows.map((teacher) => {
          const classes = [...(classesByTeacher.get(teacher.id) ?? [])].sort((a, b) => a.localeCompare(b));
          const name = `${teacher.firstName} ${teacher.lastName}`;
          return {
            id: teacher.id,
            values: {
              branch: teacher.branchName,
              name,
              classes: classes.join(", ") || "—",
              status: teacher.status,
              branchId: String(teacher.branchId),
            },
            searchableText: [
              name,
              teacher.employeeCode ?? "",
              teacher.email ?? "",
              teacher.phone ?? "",
              teacher.branchName,
              ...classes,
            ].join(" "),
            actions: (
              <TeacherRowActions
                teacherPublicId={teacher.publicId}
                teacherName={name}
                branchName={teacher.branchName}
                classNames={classes}
                employeeCode={teacher.employeeCode}
                email={teacher.email}
                phone={teacher.phone}
                status={teacher.status}
                hasLinkedAccount={Boolean(teacher.hasLinkedAccount)}
                canManageStaffCredentials={canManageStaffCredentials}
              />
            ),
          };
        })}
        filters={filters}
        initialQuery={initialQuery}
        hideDefaultView
        mobileCardView
        toolbarActions={
          <Link
            href="/admin/staff"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BriefcaseBusiness size={16} aria-hidden="true" />
            Manage staff
          </Link>
        }
        emptyMessage="No teacher profiles are linked yet. Add a staff member in Human Resources and set their staff role to Teacher."
      />
    </div>
  );
}
