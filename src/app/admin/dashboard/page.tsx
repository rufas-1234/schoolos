import { and, asc, count, desc, eq, gte, lte } from "drizzle-orm";
import type { ReactNode } from "react";
import {
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CircleDollarSign,
  CircleHelp,
  ClipboardList,
  GraduationCap,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { db } from "@/db";
import {
  academicYears,
  auditLogs,
  schoolMemberships,
  staffMembers,
  staffApplications,
  schoolEvents,
  studentAttendance,
  studentEnrollments,
  students,
  teachers,
  user,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { schoolLogoSource } from "@/lib/school-logo";
import { WorkspaceQuickSearch } from "@/components/workspace-quick-search";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import { getSchoolCalendarEvents } from "@/lib/school-calendar";
import { AttendanceTrendChart, type AttendanceTrendPoint } from "./attendance-trend-chart";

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
    calendarEvents,
    schoolEventRows,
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
    getSchoolCalendarEvents(context.schoolId, selectedYear?.id),
    db.select({
      publicId: schoolEvents.publicId,
      title: schoolEvents.title,
      startDate: schoolEvents.startDate,
      endDate: schoolEvents.endDate,
      startTime: schoolEvents.startTime,
      endTime: schoolEvents.endTime,
      venue: schoolEvents.venue,
    }).from(schoolEvents)
      .where(and(
        eq(schoolEvents.schoolId, context.schoolId),
        eq(schoolEvents.status, "scheduled"),
        gte(schoolEvents.endDate, today),
      ))
      .orderBy(asc(schoolEvents.startDate))
      .limit(5),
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
  const upcomingEvents = calendarEvents
    .filter((event) => event.type !== "school-event" && event.endDate >= today)
    .slice(0, 5);
  const upcomingSchoolEvents = schoolEventRows;
  const canManageFees = context.grantedPermissions.includes("fees.manage");
  const canRecordPayments = context.grantedPermissions.includes("payments.record");
  const canManageSchoolEvents = ["communications.manage", "school.settings.manage", "roles.manage"]
    .some((permission) => context.grantedPermissions.includes(permission));
  const canAddStudents = context.grantedPermissions.includes("students.view") && context.grantedPermissions.includes("students.create");
  const canAddStaff = context.grantedPermissions.includes("staff.manage") || context.grantedPermissions.includes("school.settings.manage");
  const schoolLogo = schoolLogoSource(context.schoolLogoUrl);
  const schoolMonogram = context.schoolName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase() || "S";
  const quickAccess = [
    context.grantedPermissions.includes("students.view") && {
      href: "/admin/students",
      label: "Students",
      icon: <GraduationCap size={20} />,
      color: "bg-violet-50 text-violet-700",
    },
    (context.grantedPermissions.includes("academics.manage") || context.grantedPermissions.includes("school.settings.manage")) && {
      href: "/admin/academics/overview",
      label: "Academics",
      icon: <CalendarDays size={20} />,
      color: "bg-sky-50 text-sky-700",
    },
    (context.grantedPermissions.includes("examinations.create") || context.grantedPermissions.includes("results.enter") || context.grantedPermissions.includes("results.publish")) && {
      href: context.grantedPermissions.includes("results.enter") ? "/portal/teacher" : "/admin/examinations",
      label: "Exams",
      icon: <BookOpen size={20} />,
      color: "bg-amber-50 text-amber-700",
    },
    (canManageFees || canRecordPayments) && {
      href: canManageFees ? "/admin/fees" : "/admin/fees/collection",
      label: "Fees",
      icon: <CircleDollarSign size={20} />,
      color: "bg-emerald-50 text-emerald-700",
    },
  ].filter((item) => item !== false);

  return (
    <div className="space-y-5 md:space-y-8">
      <section className="md:hidden">
        <p className="text-xs font-medium text-slate-500">
          {new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" }).format(new Date())}
        </p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900">
              Hello, {context.user.name.split(" ")[0]}
            </h1>
            <p className="mt-0.5 truncate text-sm text-slate-500">{context.schoolName}</p>
          </div>
          {(canAddStudents || canAddStaff) && (
            <div className="flex shrink-0 gap-2">
              {canAddStudents && (
                <Link
                  href="/admin/students?action=add"
                  aria-label="Add student"
                  className="inline-flex size-10 items-center justify-center rounded-xl bg-violet-700 text-white shadow-sm hover:bg-violet-800"
                >
                  <GraduationCap size={19} />
                </Link>
              )}
              {canAddStaff && (
                <Link
                  href="/admin/staff?action=add"
                  aria-label="Add staff"
                  className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-violet-200 hover:bg-violet-50"
                >
                  <BriefcaseBusiness size={18} />
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="hidden flex-col justify-between gap-4 md:flex md:flex-row md:items-end">
        <div>
          <p className="text-sm font-medium text-violet-700">
            {new Intl.DateTimeFormat("en", { dateStyle: "full" }).format(new Date())}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Welcome to your workspace
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Welcome back, {context.user.name.split(" ")[0]}. Here&apos;s your school at a glance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAddStudents && <Link href="/admin/students?action=add" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-violet-800"><GraduationCap size={17}/>Add student</Link>}
          {canAddStaff && <Link href="/admin/staff?action=add" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:border-violet-200 hover:bg-violet-50"><BriefcaseBusiness size={17}/>Add staff</Link>}
          <Link
            href="/admin/settings"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Configure school
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>

      <div className="mx-auto w-full max-w-5xl">
        <WorkspaceQuickSearch instanceId="dashboard-center-search" variant="hero" />
      </div>

      {(pendingStudentCount > 0 || pendingStaffCount > 0) && (
        <section className="space-y-2" aria-label="Items needing review">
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

      {quickAccess.length > 0 && (
        <section className="md:hidden">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {quickAccess.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition active:scale-[0.98] hover:border-violet-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
              >
                <span className={`flex size-6 items-center justify-center rounded-full ${item.color}`}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-800 md:hidden">School at a glance</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
          <MetricCard
            title="School members"
            value={memberCount}
            detail="Authorized accounts"
            icon={<Users size={19} />}
            color="violet"
            href="/admin/settings"
            className="hidden sm:block"
          />
          <MetricCard
            title="Active students"
            value={studentCount}
            detail="Current student profiles"
            icon={<GraduationCap size={19} />}
            color="green"
            href="/admin/students"
          />
          <MetricCard
            title="Current enrollments"
            value={enrollmentCount}
            detail={selectedYear ? `In ${selectedYear.name}` : "No academic year available"}
            icon={<CalendarDays size={19} />}
            color="blue"
            href="/admin/academics?section=enrollment"
          />
          <MetricCard
            title="Teachers"
            value={teacherCount}
            detail="Active teaching staff"
            icon={<BriefcaseBusiness size={19} />}
            color="peach"
            href="/admin/academics?section=teachers"
          />
          <MetricCard
            title="Other staff"
            value={staffCount}
            detail="Active school employees"
            icon={<Users size={19} />}
            color="amber"
            href="/admin/staff"
          />
        </div>
      </section>

      {canViewStudentAttendance && (
        <section className="rounded-xl border border-slate-100 bg-white px-3 py-3 shadow-sm md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Today&apos;s attendance</h2>
              <p className="mt-0.5 text-xs text-slate-500">Student register summary</p>
            </div>
            <Link href="/admin/academics/attendance-reports" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700">
              Reports <ArrowUpRight size={14} />
            </Link>
          </div>
          {attendanceTrend[6].present + attendanceTrend[6].absent + attendanceTrend[6].late + attendanceTrend[6].excused > 0 ? (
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

      <div className={`hidden gap-5 md:grid ${canViewStudentAttendance ? "xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]" : ""}`}>
        {canViewStudentAttendance && (
          <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900">Attendance overview</h2>
                <p className="mt-1 text-sm text-slate-500">Daily student attendance by status · last seven days</p>
              </div>
              <Link href="/admin/academics/attendance-reports" className="text-sm font-semibold text-violet-700 hover:underline">
                View reports <ArrowUpRight size={15} className="ml-1 inline" />
              </Link>
            </div>
            <AttendanceTrendChart data={attendanceTrend} />
          </section>
        )}

        <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Upcoming schedule</h2>
              <p className="mt-1 text-sm text-slate-500">
                School dates{selectedYear ? ` · ${selectedYear.name}` : ""}.
              </p>
            </div>
            <Link href="/admin/calendar" className="text-sm font-semibold text-violet-700 hover:underline">
              Open calendar <ArrowUpRight size={15} className="ml-1 inline" />
            </Link>
          </div>
          {upcomingEvents.length ? (
            <ul className="mt-4 space-y-2">
              {upcomingEvents.map((event) => (
                <li key={event.id} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
                  <span className="flex min-w-12 flex-col items-center rounded-lg bg-white px-2 py-1.5 text-center shadow-sm">
                    <span className="text-[10px] font-bold uppercase text-violet-700">
                      {new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(`${event.startDate}T12:00:00Z`))}
                    </span>
                    <span className="text-base font-bold leading-5 text-slate-900">
                      {new Intl.DateTimeFormat("en", { day: "numeric", timeZone: "UTC" }).format(new Date(`${event.startDate}T12:00:00Z`))}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800">{event.title}</span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {event.startDate !== event.endDate ? `${event.startDate} – ${event.endDate}` : "School event"}
                    </span>
                    <span className="mt-1 inline-flex rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium capitalize text-violet-700">
                      {event.type.replaceAll("-", " ")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 text-center">
              <CalendarDays size={20} className="mb-3 text-violet-500" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">Nothing scheduled yet</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Add academic dates to populate this schedule.</p>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-slate-100 bg-white px-3 py-3 shadow-sm md:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">Coming up</h2>
            {upcomingEvents[0] ? (
              <p className="mt-1 truncate text-sm text-slate-600">{upcomingEvents[0].title}</p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">No upcoming school dates.</p>
            )}
          </div>
          {upcomingEvents[0] && (
            <span className="shrink-0 rounded-lg bg-violet-50 px-2.5 py-1.5 text-right text-xs font-semibold text-violet-700">
              {new Intl.DateTimeFormat("en", {
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              }).format(new Date(`${upcomingEvents[0].startDate}T12:00:00Z`))}
            </span>
          )}
          <Link href="/admin/calendar" className="shrink-0 text-xs font-semibold text-violet-700">
            Calendar
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Upcoming school events</h2>
            <p className="mt-1 text-sm text-slate-500">Scheduled events for {context.schoolName}.</p>
          </div>
          <Link
            href={canManageSchoolEvents ? "/admin/events" : "/admin/calendar"}
            className="text-sm font-semibold text-violet-700 hover:underline"
          >
            {canManageSchoolEvents ? "Manage events" : "Open calendar"}
            <ArrowUpRight size={15} className="ml-1 inline" />
          </Link>
        </div>
        {upcomingSchoolEvents.length ? (
          <ul className="mt-3 divide-y divide-slate-100">
            {upcomingSchoolEvents.map((event) => {
              const time = [event.startTime, event.endTime].filter(Boolean).join(" - ");
              const details = [time, event.venue].filter(Boolean).join(" · ");
              return (
                <li key={event.publicId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{event.title}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {event.startDate}{event.endDate !== event.startDate ? ` to ${event.endDate}` : ""}
                      {details ? ` · ${details}` : ""}
                    </p>
                  </div>
                  <Link href={`/admin/events/${event.publicId}`} className="shrink-0 text-sm font-semibold text-violet-700 hover:underline">
                    View event
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-500">
            No upcoming school events have been scheduled.
          </p>
        )}
      </section>

      <div className="hidden gap-5 md:grid xl:grid-cols-[1.4fr_0.9fr]">
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between">
            <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-violet-50 text-xs font-bold text-violet-800" title={context.schoolName}>
              {schoolLogo
                ? <Image src={schoolLogo} unoptimized width={36} height={36} alt={`${context.schoolName} logo`} className="h-full w-full object-contain" />
                : schoolMonogram}
            </div>
            <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
              {context.schoolName}
            </span>
          </div>
          <div className="mt-6 space-y-4">
            <SetupItem number="01" title="Academic structure" description="Manage school years, branches, classes, subjects, and timetables." href="/admin/academics/overview" />
            <SetupItem number="02" title="Student directory" description="Review admissions and manage student records." href="/admin/students" />
            <SetupItem number="03" title="Staff directory" description="Keep teaching and non-teaching staff details up to date." href="/admin/staff" />
            <SetupItem number="04" title="School profile" description="Update contact information, currency, and timezone." href="/admin/settings" />
            {(canManageFees || canRecordPayments) && (
              <SetupItem
                number="05"
                title="Fees & payments"
                description="Set up fee structures, collect payments, and review balances."
                href={canManageFees ? "/admin/fees" : "/admin/fees/collection"}
                icon={<CircleDollarSign size={19} />}
              />
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Recent activity</h2>
          <p className="mt-1 text-sm text-slate-500">Latest updates recorded for your school.</p>
          {recentActivity.length === 0 ? (
            <div className="mt-6 flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 text-center">
              <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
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
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium capitalize text-slate-800">
                      {formatActivity(item.action, item.resourceType)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.actorName} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(item.createdAt)}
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
  color,
  href,
  className,
}: {
  title: string;
  value: string | number;
  detail: string;
  icon: ReactNode;
  color: "violet" | "blue" | "green" | "peach" | "amber";
  href: string;
  className?: string;
}) {
  const styles = {
    violet: "bg-violet-50 text-violet-700",
    blue: "bg-sky-50 text-sky-700",
    green: "bg-emerald-50 text-emerald-700",
    peach: "bg-orange-50 text-orange-700",
    amber: "bg-amber-50 text-amber-700",
  }[color];

  return (
    <Link
      href={href}
      className={`block min-w-0 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:p-5 ${className ?? ""}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-1">
        <p className="min-w-0 text-xs font-medium leading-4 text-slate-500 sm:text-sm">{title}</p>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 sm:rounded-xl ${styles}`}>{icon}</span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:mt-4 sm:text-3xl">{value}</p>
      <p className="mt-1 hidden text-xs text-slate-400 sm:block">{detail}</p>
    </Link>
  );
}

function formatActivity(action: string, resourceType: string) {
  const detail = action.split(".").slice(1).join(" ").replaceAll("_", " ");
  const resource = resourceType.replaceAll("_", " ");
  return `${resource} ${detail || "updated"}`;
}

function SetupItem({
  number,
  title,
  description,
  href,
  icon,
}: {
  number: string;
  title: string;
  description: string;
  href?: string;
  icon?: ReactNode;
}) {
  const content = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-xs font-bold text-violet-700">
        {icon ?? number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-800">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span>
      </span>
      {href && <ArrowUpRight size={16} className="shrink-0 text-slate-400" />}
    </>
  );

  return href ? (
    <Link href={href} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-slate-50">
      {content}
    </Link>
  ) : (
    <div className="flex items-center gap-3 rounded-xl p-2">{content}</div>
  );
}
