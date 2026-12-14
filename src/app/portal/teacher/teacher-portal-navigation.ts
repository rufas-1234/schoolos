import {
  Award,
  BedDouble,
  BookMarked,
  BookOpenCheck,
  BriefcaseBusiness,
  BusFront,
  Calculator,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  PackageOpen,
  PartyPopper,
  School,
  Settings,
  UsersRound,
  Wrench,
} from "lucide-react";
import type { PortalNavigationItem } from "@/components/portal-shell";

export function getTeacherPortalHomeHref(
  permissions: readonly string[],
  isTeacherPortalUser = true,
): string {
  const hasPermission = (...keys: string[]) => keys.some((key) => permissions.includes(key));
  if (isTeacherPortalUser && hasPermission("results.enter")) return "/portal/teacher";
  if (hasPermission("dashboard.view")) return "/admin/dashboard";
  if (hasPermission("results.approve")) return "/admin/examinations/approval";
  if (hasPermission("roles.manage")) return "/admin/users/overview";
  if (hasPermission("school.settings.manage")) return "/admin/settings";
  if (hasPermission("results.enter")) return "/portal/teacher";
  if (hasPermission("examinations.create", "results.publish")) return "/admin/examinations";
  if (hasPermission("staff.manage")) return "/admin/hr";
  if (hasPermission("inventory.manage")) return "/admin/inventory";
  if (hasPermission("accounts.manage", "fees.manage", "payments.record")) return "/admin/finance";
  if (hasPermission("dormitories.manage")) return "/portal/dormitories";
  if (hasPermission("library.manage")) return "/portal/library";
  if (hasPermission("students.view")) return "/admin/students";
  return "/unauthorized";
}

export function buildTeacherPortalNavigation(
  permissions: readonly string[],
  homeHref: string,
  linkedStaffMember: boolean,
): PortalNavigationItem[] {
  const hasPermission = (...keys: string[]) => keys.some((key) => permissions.includes(key));

  return [
    { href: "/portal/communications", label: "School notices", icon: Megaphone },
    { href: homeHref, label: "Dashboard", icon: LayoutDashboard },
    ...(hasPermission(
      "dashboard.view",
      "academics.manage",
      "school.settings.manage",
      "examinations.create",
      "results.enter",
      "results.approve",
      "results.publish",
      "communications.manage",
      "roles.manage",
    )
      ? [{ href: "/admin/calendar", label: "Calendar", icon: CalendarDays }]
      : []),
    ...(hasPermission("communications.manage", "school.settings.manage", "roles.manage")
      ? [{ href: "/admin/events", label: "Events", icon: PartyPopper }]
      : []),
    ...(hasPermission("results.enter")
      ? [
        { href: "/portal/teacher?section=classes", label: "My Classes", icon: UsersRound },
        { href: "/portal/teacher?section=register", label: "Class register & attendance", icon: ClipboardList },
        { href: "/portal/teacher?section=attendance-reports", label: "Attendance reports", icon: ClipboardCheck },
        { href: "/portal/teacher?section=timetable", label: "My timetable", icon: CalendarDays },
      ]
      : []),
    ...(hasPermission("academics.manage", "school.settings.manage")
      ? [{ href: "/admin/academics/overview", label: "Academics", icon: GraduationCap }]
      : []),
    ...(hasPermission("students.view", "students.update")
      ? [{ href: "/admin/students", label: "Students", icon: GraduationCap }]
      : []),
    ...(hasPermission("students.view", "students.update")
      ? [{ href: "/admin/students/behavior", label: "Behavior", icon: ClipboardCheck }]
      : []),
    ...(hasPermission("examinations.create", "results.enter", "results.approve", "results.publish")
      ? [{
        href: hasPermission("results.enter")
          ? "/portal/teacher?section=assessments"
          : hasPermission("results.approve")
            ? "/admin/examinations/approval"
            : "/admin/examinations/overview",
        label: "Examinations",
        icon: BookOpenCheck,
        children: [
          ...(hasPermission("examinations.create")
            ? [{ href: "/admin/examinations?section=setup", label: "Exam setup" }]
            : []),
          ...(hasPermission("results.enter")
            ? [{ href: "/portal/teacher?section=exam-attendance", label: "Exam attendance" }]
            : []),
          ...(hasPermission("results.enter", "results.approve")
            ? [{ href: "/admin/examinations/approval", label: "Exam approvals" }]
            : []),
          ...(hasPermission("results.publish")
            ? [{ href: "/admin/examinations/publication", label: "Exam publication" }]
            : []),
        ],
      }]
      : []),
    ...(hasPermission("school.settings.manage", "staff.manage", "roles.manage")
      ? [{ href: "/admin/hr", label: "Human resources", icon: BriefcaseBusiness }]
      : []),
    ...(hasPermission("library.manage")
      ? [{ href: "/admin/library", label: "Library", icon: BookMarked }]
      : []),
    ...(hasPermission("fees.manage", "payments.record", "accounts.manage")
      ? [{ href: "/admin/finance", label: "Finance", icon: ChartNoAxesCombined }]
      : []),
    ...(hasPermission("accounts.manage")
      ? [{ href: "/admin/accounts?section=profit", label: "Accounts", icon: Calculator }]
      : []),
    ...(hasPermission("fees.manage", "payments.record")
      ? [{ href: "/admin/fees/overview", label: "Fees", icon: ChartNoAxesCombined }]
      : []),
    ...(hasPermission("staff.manage")
      ? [{ href: "/admin/staff", label: "Staff", icon: BriefcaseBusiness }]
      : []),
    ...(hasPermission("students.view", "staff.manage", "academics.manage", "school.settings.manage")
      ? [{ href: "/admin/certificates", label: "Certificates", icon: Award }]
      : []),
    ...(hasPermission("communications.manage", "school.settings.manage", "roles.manage")
      ? [{ href: "/admin/communications", label: "Letters & notices", icon: Megaphone }]
      : []),
    ...(hasPermission(
      "school.settings.manage",
      "students.view",
      "students.create",
      "staff.manage",
      "fees.manage",
      "payments.record",
    )
      ? [{ href: "/admin/tools", label: "Tools", icon: Wrench }]
      : []),
    ...(hasPermission("roles.manage")
      ? [{ href: "/admin/users/overview", label: "Users", icon: Settings }]
      : []),
    ...(hasPermission("school.settings.manage")
      ? [
        { href: "/admin/system/settings", label: "System", icon: Settings },
        { href: "/admin/settings", label: "School profile", icon: School },
      ]
      : []),
    ...(hasPermission("clubs.manage")
      ? [{ href: "/admin/clubs", label: "Clubs", icon: UsersRound }]
      : []),
    ...(hasPermission("dormitories.manage")
      ? [{ href: "/admin/dormitories", label: "Dormitories", icon: BedDouble }]
      : []),
    ...(hasPermission("transport.manage")
      ? [{ href: "/admin/transport", label: "Transport", icon: BusFront }]
      : []),
    ...(hasPermission("inventory.manage")
      ? [{ href: "/admin/inventory", label: "Inventory", icon: PackageOpen }]
      : []),
    ...(linkedStaffMember
      ? [{ href: "/portal/staff/leave", label: "My leave", icon: CalendarDays }]
      : []),
  ];
}

export function buildTeacherPortalMobileNavigation(
  permissions: readonly string[],
  homeHref: string,
): PortalNavigationItem[] {
  const hasPermission = (...keys: string[]) => keys.some((key) => permissions.includes(key));
  const canEnterResults = hasPermission("results.enter");
  const canManageAcademics = hasPermission("academics.manage", "school.settings.manage");
  const canViewStudents = hasPermission("students.view", "students.update");
  const canAccessExams = hasPermission("examinations.create", "results.enter", "results.approve", "results.publish");

  return [
    { href: homeHref, label: "Overview", icon: LayoutDashboard },
    ...(canManageAcademics || canEnterResults
      ? [{
        href: canManageAcademics ? "/admin/academics/overview" : "/portal/teacher?section=classes",
        label: "Academics",
        icon: CalendarDays,
      }]
      : []),
    ...(canViewStudents
      ? [{ href: "/admin/students", label: "Students", icon: GraduationCap }]
      : []),
    ...(canAccessExams
      ? [{
        href: canEnterResults
          ? "/portal/teacher?section=assessments"
          : hasPermission("results.approve")
            ? "/admin/examinations/approval"
            : "/admin/examinations",
        label: "Exams",
        icon: BookOpenCheck,
      }]
      : []),
  ];
}
