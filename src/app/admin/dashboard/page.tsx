import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import type { ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  CircleDollarSign,
  GraduationCap,
  Megaphone,
  Settings2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { db } from "@/db";
import { DashboardActionPopup } from "@/components/admin-data-table";
import { isSchoolAdministrator, isSystemSuperAdmin } from "@/lib/platform-admin-policy";
import {
  AddStaffActionForm,
  AddStudentActionForm,
  CreateEventActionForm,
  CreateNoticeActionForm,
  EnterMarksActionForm,
  RecordPaymentActionForm,
  SchoolSettingsActionForm,
  TakeAttendanceActionForm,
} from "./dashboard-action-forms";
import {
  academicYears,
  auditLogs,
  schoolMemberships,
  staffMembers,
  staffApplications,
  studentAttendance,
  studentEnrollments,
  students,
  teachers,
  user,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolLogoSource } from "@/lib/school-logo";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import { AttendanceTrendChart, type AttendanceTrendPoint } from "./attendance-trend-chart";
import { SchoolLaunchpad } from "./school-launchpad";
import { getExamWorkflowQueueRows } from "../examinations/exam-workflow-queue";

export default async function DashboardPage() {
  const context = await requireSchoolPermission("dashboard.view");
  const { selectedYear } = await getSchoolAcademicYearSelection(context.schoolId);
  const today = new Date().toISOString().slice(0, 10);
  const attendanceWeekStart = new Date(
    Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000,
  ).toISOString().slice(0, 10);
  const canViewStudentAttendance = [
    "academics.manage",
    "school.settings.manage",
    "students.view",
    "students.update",
  ].some((permission) => context.grantedPermissions.includes(permission));
  const [
    membersResult,
    studentsResult,
    pendingStudentsResult,
    enrollmentResult,
    teachersResult,
    staffResult,
    pendingStaffResult,
    recentActivity,
    attendanceRows,
  ] = await Promise.all([
    db
      .select({ value: count() })
      .from(schoolMemberships)
      .where(eq(schoolMemberships.schoolId, context.schoolId)),
    db
      .select({ value: count() })
      .from(students)
      .where(and(eq(students.schoolId, context.schoolId), eq(students.status, "active"))),
    db
      .select({ value: count() })
      .from(students)
      .where(and(eq(students.schoolId, context.schoolId), eq(students.status, "pending"))),
    selectedYear
      ? db
        .select({ value: count() })
        .from(studentEnrollments)
        .innerJoin(academicYears, and(
          eq(studentEnrollments.academicYearId, academicYears.id),
          eq(academicYears.schoolId, context.schoolId),
        ))
        .where(and(
          eq(studentEnrollments.schoolId, context.schoolId),
          eq(studentEnrollments.academicYearId, selectedYear.id),
          eq(studentEnrollments.status, "enrolled"),
        ))
      : Promise.resolve([{ value: 0 }]),
    db
      .select({ value: count() })
      .from(teachers)
      .where(and(eq(teachers.schoolId, context.schoolId), eq(teachers.status, "active"))),
    db
      .select({ value: count() })
      .from(staffMembers)
      .where(and(eq(staffMembers.schoolId, context.schoolId), eq(staffMembers.status, "active"))),
    context.grantedPermissions.includes("staff.manage") || context.grantedPermissions.includes("school.settings.manage")
      ? db.select({ value: count() }).from(staffApplications).where(and(
        eq(staffApplications.schoolId, context.schoolId),
        eq(staffApplications.status, "pending"),
      ))
      : Promise.resolve([{ value: 0 }]),
    db
      .select({
        action: auditLogs.action,
        resourceType: auditLogs.resourceType,
        actorName: user.name,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .innerJoin(user, eq(auditLogs.actorUserId, user.id))
      .where(eq(auditLogs.schoolId, context.schoolId))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(6),
    canViewStudentAttendance
      ? db
        .select({
          attendanceDate: studentAttendance.attendanceDate,
          status: studentAttendance.status,
          total: count(),
        })
        .from(studentAttendance)
        .where(and(
          eq(studentAttendance.schoolId, context.schoolId),
          gte(studentAttendance.attendanceDate, attendanceWeekStart),
          lte(studentAttendance.attendanceDate, today),
        ))
        .groupBy(studentAttendance.attendanceDate, studentAttendance.status)
        .orderBy(asc(studentAttendance.attendanceDate), asc(studentAttendance.status))
      : Promise.resolve([]),
  ]);
  const memberCount = Number(membersResult[0]?.value ?? 0);
  const studentCount = Number(studentsResult[0]?.value ?? 0);
  const pendingStudentCount = Number(pendingStudentsResult[0]?.value ?? 0);
  const enrollmentCount = Number(enrollmentResult[0]?.value ?? 0);
  const teacherCount = Number(teachersResult[0]?.value ?? 0);
  const staffCount = Number(staffResult[0]?.value ?? 0);
  const pendingStaffCount = Number(pendingStaffResult[0]?.value ?? 0);
  const attendanceByDate = new Map<
    string,
    Omit<AttendanceTrendPoint, "day">
  >();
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
  const canManageFees = context.grantedPermissions.includes("fees.manage");
  const canRecordPayments = context.grantedPermissions.includes("payments.record");
  const canManageAcademicAttendance = [
    "academics.manage",
    "school.settings.manage",
  ].some((permission) => context.grantedPermissions.includes(permission));
  const canTakeAttendance =
    canManageAcademicAttendance ||
    context.grantedPermissions.includes("results.enter");
  const canEnterExamMarks = isSystemSuperAdmin(context.user.email, context.roleNames) ||
    isSchoolAdministrator(context.roleNames) || [
    "results.enter",
    "results.publish",
  ].some((permission) => context.grantedPermissions.includes(permission));
  const canRecordFees = canManageFees || canRecordPayments;
  const canManageSchoolSettings = context.grantedPermissions.includes("school.settings.manage");
  const canAddStudents = context.grantedPermissions.includes("students.view") && context.grantedPermissions.includes("students.create");
  const canAddStaff = context.grantedPermissions.includes("staff.manage") || context.grantedPermissions.includes("school.settings.manage");
  const canManageCommunications = [
    "communications.manage",
    "school.settings.manage",
    "roles.manage",
  ].some((permission) => context.grantedPermissions.includes(permission));
  const schoolLogo = schoolLogoSource(context.schoolLogoUrl);
  const schoolMonogram = context.schoolName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase() || "S";
  const canViewExams = [
    "examinations.create",
    "results.enter",
    "results.publish",
  ].some((permission) => context.grantedPermissions.includes(permission));
  const examsHref = context.grantedPermissions.includes("results.enter")
    ? "/portal/teacher"
    : "/admin/examinations";
  const canReviewExamSubmissions = [
    "results.approve",
    "results.enter",
  ].some((permission) => context.grantedPermissions.includes(permission));
  const submittedExamRows = canReviewExamSubmissions
    ? await getExamWorkflowQueueRows(context)
    : [];
  const pendingExamCount = submittedExamRows.filter((row) => row.subjectStatus === "submitted").length;
  const todayAttendanceTotal =
    attendanceTrend[6].present +
    attendanceTrend[6].absent +
    attendanceTrend[6].late +
    attendanceTrend[6].excused;

  return (
    <div className="space-y-5 md:space-y-8">
      <section className="grid min-w-0 gap-3 2xl:grid-cols-[minmax(0,1.1fr)_minmax(31rem,0.9fr)] 2xl:items-end 2xl:gap-5">
        <div className="min-w-0">
          <div className="md:hidden">
            <p className="text-xs font-medium text-slate-500">
              {new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date())}
            </p>
            <div className="mt-1 min-w-0">
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900">
                Hello, {context.user.name.split(" ")[0]}
              </h1>
              <p className="mt-0.5 truncate text-sm text-slate-500">{context.schoolName}</p>
            </div>
          </div>
          <div className="hidden md:block">
            <p className="text-sm font-medium text-blue-700">
              {new Intl.DateTimeFormat("en-GB", { dateStyle: "full" }).format(new Date())}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Welcome to your workspace
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Welcome back, {context.user.name.split(" ")[0]}. Here&apos;s your school at a glance.
            </p>
          </div>
        </div>

        {(canTakeAttendance || canEnterExamMarks || canManageCommunications || canRecordFees) && (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 2xl:grid-cols-2">
            {canTakeAttendance && (
              <DashboardActionPopup
                label="Take attendance"
                title="Take attendance"
                className="inline-flex min-h-11 min-w-0 w-full items-center justify-start gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 sm:min-h-12 sm:text-sm"
                trigger={<><ClipboardList size={16} className="shrink-0" /><span className="truncate">Take attendance</span></>}
              >
                <TakeAttendanceActionForm />
              </DashboardActionPopup>
            )}
            {canEnterExamMarks && (
              <DashboardActionPopup
                label="Enter exam marks"
                title="Enter exam marks"
                className="inline-flex min-h-11 min-w-0 w-full items-center justify-start gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 sm:min-h-12 sm:text-sm"
                trigger={<><BookOpen size={16} className="shrink-0" /><span className="truncate">Enter exam marks</span></>}
              >
                <EnterMarksActionForm />
              </DashboardActionPopup>
            )}
            {canManageCommunications && (
              <DashboardActionPopup
                label="Create event"
                title="Create a school event"
                className="inline-flex min-h-11 min-w-0 w-full items-center justify-start gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 sm:min-h-12 sm:text-sm"
                trigger={<><CalendarDays size={16} className="shrink-0" /><span className="truncate">Create event</span></>}
              >
                <CreateEventActionForm />
              </DashboardActionPopup>
            )}
            {canRecordFees && (
              <DashboardActionPopup
                label="Record payment"
                title="Record a fee payment"
                className="inline-flex min-h-11 min-w-0 w-full items-center justify-start gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 sm:min-h-12 sm:text-sm"
                trigger={<><CircleDollarSign size={16} className="shrink-0" /><span className="truncate">Record payment</span></>}
              >
                <RecordPaymentActionForm />
              </DashboardActionPopup>
            )}
          </div>
        )}
      </section>

      {(pendingStudentCount > 0 || pendingStaffCount > 0 || pendingExamCount > 0) && (
        <section className="space-y-2" aria-label="Items needing review">
          {pendingExamCount > 0 && (
            <Link
              href="/admin/examinations/approval"
              className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm transition hover:bg-violet-100/70 sm:rounded-2xl sm:p-4"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <ClipboardList size={17} className="shrink-0 text-violet-700" />
                <span className="truncate font-semibold text-violet-950">
                  {pendingExamCount} exam subject{pendingExamCount === 1 ? "" : "s"} awaiting approval
                </span>
              </span>
              <ArrowUpRight size={16} className="shrink-0 text-violet-800" />
            </Link>
          )}
          {pendingStudentCount > 0 && (
            <Link
              href="/admin/students"
              className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm transition hover:bg-amber-100/70 sm:rounded-2xl sm:p-4"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <ClipboardList size={17} className="shrink-0 text-amber-700" />
                <span className="truncate font-semibold text-amber-950">
                  {pendingStudentCount} admission{pendingStudentCount === 1 ? "" : "s"} to review
                </span>
              </span>
              <ArrowUpRight size={16} className="shrink-0 text-amber-800" />
            </Link>
          )}
          {pendingStaffCount > 0 && (
            <Link
              href="/admin/staff/applications"
              className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-sm transition hover:bg-sky-100/70 sm:rounded-2xl sm:p-4"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <BriefcaseBusiness size={17} className="shrink-0 text-sky-700" />
                <span className="truncate font-semibold text-sky-950">
                  {pendingStaffCount} staff registration{pendingStaffCount === 1 ? "" : "s"} to approve
                </span>
              </span>
              <ArrowUpRight size={16} className="shrink-0 text-sky-800" />
            </Link>
          )}
        </section>
      )}

      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1.2fr)_minmax(28rem,0.9fr)] 2xl:gap-5">
        <section aria-labelledby="dashboard-metrics-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 2xl:p-6">
          <h2 id="dashboard-metrics-title" className="text-lg font-semibold text-slate-900">School at a glance</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:mt-5 2xl:gap-4">
            <MetricCard
              title="School members"
              value={memberCount}
              detail="Authorized accounts"
              icon={<Users size={19} />}
              href="/admin/settings"
              className="hidden sm:block"
            />
            <MetricCard
              title="Active students"
              value={studentCount}
              detail="Student profiles"
              icon={<GraduationCap size={19} />}
              href="/admin/students"
            />
            <MetricCard
              title="Enrollments"
              value={enrollmentCount}
              detail={selectedYear ? `In ${selectedYear.name}` : "No active year"}
              icon={<CalendarDays size={19} />}
              href="/admin/academics?section=enrollment"
            />
            <MetricCard
              title="Teachers"
              value={teacherCount}
              detail="Teaching staff"
              icon={<BriefcaseBusiness size={19} />}
              href="/admin/academics/teachers"
            />
            <MetricCard
              title="Other staff"
              value={staffCount}
              detail="School employees"
              icon={<Users size={19} />}
              href="/admin/staff"
            />
            {canViewStudentAttendance && (
              <MetricCard
                title="Attendance today"
                value={todayAttendanceTotal}
                detail="Students marked today"
                icon={<ClipboardList size={19} />}
                href="/admin/academics/attendance-reports"
              />
            )}
          </div>
        </section>

        <section aria-labelledby="dashboard-quick-access-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 2xl:p-6">
          <h2 id="dashboard-quick-access-title" className="text-lg font-semibold text-slate-900">Quick access</h2>
          <p className="mt-1 text-sm text-slate-500">Fast links to common tasks.</p>
          <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4 2xl:mt-5 2xl:grid-cols-2 2xl:gap-3">
            {canManageCommunications && (
              <DashboardActionPopup
                label="Create a notice"
                title="Create a school notice"
                className="group flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                trigger={<><Megaphone size={17} className="shrink-0 text-blue-700" /><span className="min-w-0 flex-1 truncate">Create a notice</span><ArrowUpRight size={15} className="shrink-0 text-blue-400 transition group-hover:text-blue-700" /></>}
              >
                <CreateNoticeActionForm />
              </DashboardActionPopup>
            )}
            {canAddStudents && (
              <DashboardActionPopup
                label="Add student"
                title="Add a student"
                className="group flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                trigger={<><GraduationCap size={18} className="shrink-0 text-blue-700" /><span className="min-w-0 flex-1 truncate">Add student</span><ArrowUpRight size={15} className="shrink-0 text-blue-400 transition group-hover:text-blue-700" /></>}
              >
                <AddStudentActionForm />
              </DashboardActionPopup>
            )}
            {canAddStaff && (
              <DashboardActionPopup
                label="Add staff"
                title="Add a staff member"
                className="group flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                trigger={<><BriefcaseBusiness size={17} className="shrink-0 text-blue-700" /><span className="min-w-0 flex-1 truncate">Add staff</span><ArrowUpRight size={15} className="shrink-0 text-blue-400 transition group-hover:text-blue-700" /></>}
              >
                <AddStaffActionForm />
              </DashboardActionPopup>
            )}
            {canManageSchoolSettings && (
              <DashboardActionPopup
                label="School settings"
                title="School settings"
                className="group flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50"
                trigger={<><Settings2 size={17} className="shrink-0 text-blue-700" /><span className="min-w-0 flex-1 truncate">School settings</span><ArrowUpRight size={15} className="shrink-0 text-blue-400 transition group-hover:text-blue-700" /></>}
              >
                <SchoolSettingsActionForm />
              </DashboardActionPopup>
            )}
          </div>
        </section>
      </div>

      {canViewStudentAttendance && (
        <section className="rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Today&apos;s attendance</h2>
              <p className="mt-0.5 text-xs text-slate-500">Student register summary</p>
            </div>
            <Link href="/admin/academics/attendance-reports" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-700">
              Reports <ArrowUpRight size={14} />
            </Link>
          </div>
          {todayAttendanceTotal > 0 ? (
            <div className="mt-3 grid grid-cols-4 divide-x divide-slate-100">
              {([
                ["Present", attendanceTrend[6].present, "text-emerald-700"],
                ["Absent", attendanceTrend[6].absent, "text-rose-700"],
                ["Late", attendanceTrend[6].late, "text-amber-700"],
                ["Excused", attendanceTrend[6].excused, "text-slate-600"],
              ] as const).map(([label, total, color]) => (
                <div key={label} className="min-w-0 px-1 text-center first:pl-0 last:pr-0">
                  <p className={`text-lg font-bold tabular-nums ${color}`}>{total}</p>
                  <p className="truncate text-[10px] text-slate-500">{label}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              No attendance has been recorded today.
            </p>
          )}
        </section>
      )}

      {canViewStudentAttendance && (
        <section className="hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:block sm:p-6">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Attendance overview</h2>
              <p className="mt-1 text-sm text-slate-500">Daily student attendance by status · last seven days</p>
            </div>
            <Link href="/admin/academics/attendance-reports" className="text-sm font-semibold text-blue-700 hover:underline">
              View reports <ArrowUpRight size={15} className="ml-1 inline" />
            </Link>
          </div>
          <AttendanceTrendChart data={attendanceTrend} />
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.85fr)]">
        <SchoolLaunchpad
          schoolName={context.schoolName}
          schoolLogo={schoolLogo}
          schoolMonogram={schoolMonogram}
          canManageFees={canManageFees}
          canRecordPayments={canRecordPayments}
          canViewExams={canViewExams}
          examsHref={examsHref}
        />
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Recent activity</h2>
          <p className="mt-1 text-sm text-slate-500">Latest updates recorded for your school.</p>
          {recentActivity.length === 0 ? (
            <div className="mt-6 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 text-center">
              <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <CircleHelp size={18} />
              </span>
              <p className="text-sm font-medium text-slate-700">No activity yet</p>
              <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
                Updates will appear here when administrators manage school records.
              </p>
            </div>
          ) : (
            <ol className="mt-5 divide-y divide-slate-100">
              {recentActivity.map((item, index) => (
                <li key={`${item.createdAt.toISOString()}-${index}`} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium capitalize text-slate-800">
                      {formatActivity(item.action, item.resourceType)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.actorName} · {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(item.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  detail,
  icon,
  href,
  className,
}: {
  title: string;
  value: string | number;
  detail: string;
  icon: ReactNode;
  href: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group flex min-h-32 min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:min-h-40 sm:p-4 xl:min-h-32 xl:p-4 2xl:min-h-40 2xl:p-5 ${className ?? ""}`}
    >
      <div className="flex min-w-0 items-center justify-between gap-1">
        <p className="min-w-0 truncate text-[10px] font-bold leading-4 text-blue-700 transition group-hover:text-blue-800 group-hover:underline sm:text-xs">{title}</p>
        <span aria-hidden="true" className="shrink-0 text-blue-300 transition group-hover:translate-x-0.5 group-hover:text-blue-700">
          <ArrowRight size={17} />
        </span>
      </div>
      <div className="mt-2 flex min-w-0 items-center justify-between gap-1">
        <p className="min-w-0 text-2xl font-bold tracking-tight text-slate-900 sm:mt-2 sm:text-3xl xl:text-2xl 2xl:text-4xl">{value}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 sm:h-9 sm:w-9 xl:h-8 xl:w-8 2xl:h-10 2xl:w-10 2xl:rounded-xl">{icon}</span>
      </div>
      <p className="mt-1 hidden text-xs uppercase text-slate-400 sm:block">{detail}</p>
    </Link>
  );
}

function formatActivity(action: string, resourceType: string) {
  const detail = action.split(".").slice(1).join(" ").replaceAll("_", " ");
  const resource = resourceType.replaceAll("_", " ");
  return `${resource} ${detail || "updated"}`;
}
