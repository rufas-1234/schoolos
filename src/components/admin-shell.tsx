"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  BookMarked,
  Award,
  BusFront,
  ClipboardCheck,
  BedDouble,
  BriefcaseBusiness,
  Calculator,
  CalendarDays,
  CircleHelp,
  CircleDollarSign,
  Trophy,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  KeyRound,
  LogOut,
  Menu,
  MoreHorizontal,
  MessageSquareText,
  PackageOpen,
  Search,
  School,
  Settings,
  Users,
  UserRoundCog,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { setSelectedAcademicYear } from "@/app/admin/academic-year-actions";
import { academicSections } from "@/lib/academic-sections";
import { studentSections } from "@/lib/student-sections";
import { cn } from "@/lib/utils";
import { WorkspaceQuickSearch } from "@/components/workspace-quick-search";
import { ThemeToggle } from "@/components/theme-toggle";
import { schoolLogoSource } from "@/lib/school-logo";
import { selectSchool } from "@/app/select-school/actions";
import { TeacherPortalShell } from "@/app/portal/teacher/teacher-portal-shell";

type NavigationChild = {
  id: string;
  label: string;
  href?: string;
  matchPath?: string;
  matchQuery?: { key: string; value: string | null };
  permission?: string;
  permissionAlternatives?: readonly string[];
};

type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: string;
  permissionAlternatives?: readonly string[];
  children?: readonly NavigationChild[];
};

const navigation: NavigationItem[] = [
  { href: "/admin/dashboard", label: "Overview", icon: LayoutDashboard, permission: "dashboard.view" },
  { href: "/admin/calendar", label: "Calendar", icon: CalendarDays, permission: "dashboard.view", permissionAlternatives: ["academics.manage", "school.settings.manage", "examinations.create", "results.enter", "results.publish", "communications.manage", "roles.manage"] },
  { href: "/admin/events", label: "Events", icon: CalendarDays, permission: "communications.manage", permissionAlternatives: ["school.settings.manage", "roles.manage"] },
  {
    href: "/admin/academics/overview",
    label: "Academics",
    icon: CalendarDays,
    permission: "academics.manage",
    permissionAlternatives: ["school.settings.manage"],
    children: [
      {
        id: "overview",
        label: "Academic Overview",
        href: "/admin/academics/overview",
        matchPath: "/admin/academics/overview",
      },
      ...academicSections.map((section) => ({
        id: section.id,
        label: section.label,
        href: `/admin/academics?section=${section.id}`,
        matchQuery: { key: "section", value: section.id },
      })),
    ],
  },
  {
    href: "/admin/students",
    label: "Student Info",
    icon: Users,
    permission: "students.view",
    permissionAlternatives: ["students.update"],
    children: [
      ...studentSections,
      {
        id: "attendance-reports",
        label: "Student attendance reports",
        href: "/admin/academics/attendance-reports",
        matchPath: "/admin/academics/attendance-reports",
        permission: "students.view",
        permissionAlternatives: ["students.update", "academics.manage", "school.settings.manage"],
      },
    ],
  },
  {
    href: "/admin/examinations",
    label: "Examinations",
    icon: BookOpen,
    permission: "examinations.create",
    permissionAlternatives: ["results.enter", "results.publish"],
    children: [
      {
        id: "overview",
        label: "Exams Overview",
        href: "/admin/examinations/overview",
        matchPath: "/admin/examinations/overview",
        permission: "examinations.create",
        permissionAlternatives: ["results.publish"],
      },
      { id: "types", label: "Exam Type", href: "/admin/examinations?section=types", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "types" } },
      { id: "setup", label: "Exam Setup", href: "/admin/examinations?section=setup", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "setup" } },
      { id: "schedule", label: "Exam Schedule", href: "/admin/examinations?section=schedule", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "schedule" } },
      { id: "attendance", label: "Exam Attendance", href: "/admin/examinations?section=attendance", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "attendance" } },
      { id: "report-signatures", label: "Report Signatures", href: "/admin/examinations/signatures", permission: "examinations.create", permissionAlternatives: ["results.publish", "results.enter"] },
      { id: "marks-register", label: "Marks Register", href: "/admin/examinations?section=marks", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "marks" } },
      { id: "marks-grade", label: "Marks Grade", href: "/admin/examinations?section=grades", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "grades" } },
      { id: "send-marks-sms", label: "Send Marks By SMS", href: "/admin/examinations?section=sms", permission: "examinations.create", permissionAlternatives: ["results.enter", "results.publish"], matchQuery: { key: "section", value: "sms" } },
      { id: "exam-reports", label: "Exams Reports", href: "/admin/examinations/report-center/exam-routine" },
      { id: "exam-analytics", label: "Exam Analytics", href: "/admin/exam-analytics", matchPath: "/admin/exam-analytics", permission: "examinations.create", permissionAlternatives: ["results.publish"] },
    ],
  },
  {
    href: "/admin/students/behavior",
    label: "Behavior",
    icon: ClipboardCheck,
    permission: "students.view",
    permissionAlternatives: ["students.update"],
    children: [
      { id: "behavior-overview", label: "Behavior overview", href: "/admin/students/behavior", matchPath: "/admin/students/behavior", matchQuery: { key: "view", value: null }, permission: "students.update" },
      { id: "behavior-incidents", label: "Student incident reports", href: "/admin/students/behavior?view=incidents", matchPath: "/admin/students/behavior", matchQuery: { key: "view", value: "incidents" }, permission: "students.update" },
      { id: "behavior-ranks", label: "Behavior reports & rankings", href: "/admin/students/behavior/reports", matchPath: "/admin/students/behavior/reports" },
      { id: "behavior-categories", label: "Incident types & actions", href: "/admin/students/behavior/settings", matchPath: "/admin/students/behavior/settings", permission: "students.update" },
    ],
  },
  {
    href: "/admin/hr",
    label: "Human resources",
    icon: BriefcaseBusiness,
    permission: "school.settings.manage",
    permissionAlternatives: ["staff.manage", "roles.manage"],
    children: [
      { id: "overview", label: "HR overview", href: "/admin/hr", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "departments", label: "Departments & designations", href: "/admin/hr/departments", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "staff", label: "Staff directory", href: "/admin/staff", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "staff-applications", label: "Staff applications", href: "/admin/staff/applications", matchPath: "/admin/staff/applications", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "attendance", label: "Staff attendance records", href: "/admin/hr/attendance", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "leave", label: "Leave overview", href: "/admin/hr/leave", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "payroll", label: "Payroll records", href: "/admin/hr/payroll", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "reports", label: "Staff attendance reports", href: "/admin/hr/reports", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
      { id: "settings", label: "HR settings", href: "/admin/hr/settings", permission: "school.settings.manage", permissionAlternatives: ["staff.manage"] },
    ],
  },
  {
    href: "/admin/finance",
    label: "Finance overview",
    icon: ChartNoAxesCombined,
    permission: "fees.manage",
    permissionAlternatives: ["payments.record", "accounts.manage"],
  },
  {
    href: "/admin/accounts?section=profit",
    label: "Accounts",
    icon: Calculator,
    permission: "accounts.manage",
    children: [
      { id: "accounts-profit", label: "Profit & Loss", href: "/admin/accounts?section=profit", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "profit" } },
      { id: "accounts-income", label: "Income", href: "/admin/accounts?section=income", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "income" } },
      { id: "accounts-expenses", label: "Expenses", href: "/admin/accounts?section=expenses", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "expenses" } },
      { id: "accounts-chart", label: "Chart of accounts", href: "/admin/accounts?section=chart", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "chart" } },
      { id: "accounts-bank", label: "Bank accounts", href: "/admin/accounts?section=bank", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "bank" } },
      { id: "accounts-transfers", label: "Fund transfers", href: "/admin/accounts?section=transfers", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "transfers" } },
      { id: "accounts-payroll", label: "Staff payroll", href: "/admin/accounts?section=payroll", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "payroll" } },
      { id: "accounts-reports", label: "Reports", href: "/admin/accounts?section=reports", matchPath: "/admin/accounts", matchQuery: { key: "section", value: "reports" } },
    ],
  },
  {
    href: "/admin/fees/overview",
    label: "Fees",
    icon: CircleDollarSign,
    permission: "fees.manage",
    permissionAlternatives: ["payments.record"],
    children: [
      { id: "fees-overview", label: "Fees overview", href: "/admin/fees/overview", matchPath: "/admin/fees/overview" },
      { id: "fee-setup", label: "Fee setup", href: "/admin/fees", matchQuery: { key: "section", value: null }, permission: "fees.manage" },
      { id: "fee-discounts", label: "Scholarships & discounts", href: "/admin/fees?section=discounts", matchPath: "/admin/fees", matchQuery: { key: "section", value: "discounts" }, permission: "fees.manage" },
      { id: "fee-structure-create", label: "Set up fee structure", href: "/admin/fees?section=structure", matchPath: "/admin/fees", matchQuery: { key: "section", value: "structure" }, permission: "fees.manage" },
      { id: "fee-invoices", label: "Generate student invoices", href: "/admin/fees?section=invoices", matchPath: "/admin/fees", matchQuery: { key: "section", value: "invoices" }, permission: "fees.manage" },
      {
        id: "fee-collection",
        label: "Fee collection",
        href: "/admin/fees/collection",
        permission: "payments.record",
        permissionAlternatives: ["fees.manage"],
      },
      {
        id: "fee-carry-forward",
        label: "Carry-forward fees",
        href: "/admin/fees/collection/carry-forward",
        permission: "payments.record",
        permissionAlternatives: ["fees.manage"],
      },
      {
        id: "fee-reports",
        label: "Fee reports",
        href: "/admin/fees/reports",
        permission: "payments.record",
        permissionAlternatives: ["fees.manage"],
      },
    ],
  },
  {
    href: "/admin/library",
    label: "Library",
    icon: BookMarked,
    permission: "library.manage",
    children: [
      { id: "add-book", label: "Add Book", href: "/admin/library?section=add-book", matchQuery: { key: "section", value: "add-book" } },
      { id: "books", label: "Book List", href: "/admin/library?section=books", matchQuery: { key: "section", value: "books" } },
      { id: "categories", label: "Book Categories", href: "/admin/library?section=categories", matchQuery: { key: "section", value: "categories" } },
      { id: "members", label: "Add Member", href: "/admin/library?section=members", matchQuery: { key: "section", value: "members" } },
      { id: "issue", label: "Issue / Return Book", href: "/admin/library?section=issue", matchQuery: { key: "section", value: "issue" } },
      { id: "issued", label: "All Issued Books", href: "/admin/library?section=issued", matchQuery: { key: "section", value: "issued" } },
      { id: "reports", label: "Library Reports", href: "/admin/library/reports" },
      { id: "subjects", label: "Subject", href: "/admin/library?section=subjects", matchQuery: { key: "section", value: "subjects" } },
    ],
  },
  {
    href: "/admin/dormitories",
    label: "Dormitories",
    icon: BedDouble,
    permission: "dormitories.manage",
    children: [
      { id: "dormitories", label: "Dormitories", href: "/admin/dormitories?section=dormitories", matchQuery: { key: "section", value: "dormitories" } },
      { id: "rooms", label: "Rooms & beds", href: "/admin/dormitories?section=rooms", matchQuery: { key: "section", value: "rooms" } },
      { id: "residents", label: "Room assignments", href: "/admin/dormitories?section=residents", matchQuery: { key: "section", value: "residents" } },
      { id: "reports", label: "Reports", href: "/admin/dormitories/reports", matchPath: "/admin/dormitories/reports" },
    ],
  },
  {
    href: "/admin/transport",
    label: "Transport",
    icon: BusFront,
    permission: "transport.manage",
    permissionAlternatives: ["school.settings.manage"],
    children: [
      { id: "transport-overview", label: "Transport overview", href: "/admin/transport", matchQuery: { key: "section", value: null } },
      { id: "transport-routes", label: "Routes", href: "/admin/transport?section=routes", matchPath: "/admin/transport", matchQuery: { key: "section", value: "routes" } },
      { id: "transport-points", label: "Pickup points", href: "/admin/transport?section=points", matchPath: "/admin/transport", matchQuery: { key: "section", value: "points" } },
      { id: "transport-drivers", label: "Drivers", href: "/admin/transport?section=drivers", matchPath: "/admin/transport", matchQuery: { key: "section", value: "drivers" } },
      { id: "transport-fees", label: "Fee master", href: "/admin/transport?section=fees", matchPath: "/admin/transport", matchQuery: { key: "section", value: "fees" } },
      { id: "transport-assignments", label: "Student assignments", href: "/admin/transport?section=assignments", matchPath: "/admin/transport", matchQuery: { key: "section", value: "assignments" } },
      { id: "transport-reports", label: "Reports & printouts", href: "/admin/transport?section=reports", matchPath: "/admin/transport", matchQuery: { key: "section", value: "reports" } },
    ],
  },
  {
    href: "/admin/clubs",
    label: "Clubs",
    icon: Trophy,
    permission: "clubs.manage",
    children: [
      { id: "clubs-overview", label: "Clubs overview", href: "/admin/clubs", matchQuery: { key: "section", value: null } },
      { id: "clubs-register", label: "Club register", href: "/admin/clubs?section=clubs", matchPath: "/admin/clubs", matchQuery: { key: "section", value: "clubs" } },
      { id: "clubs-members", label: "Student memberships", href: "/admin/clubs?section=members", matchPath: "/admin/clubs", matchQuery: { key: "section", value: "members" } },
      { id: "clubs-leadership", label: "Club leadership", href: "/admin/clubs?section=leadership", matchPath: "/admin/clubs", matchQuery: { key: "section", value: "leadership" } },
      { id: "clubs-reports", label: "Reports", href: "/admin/clubs?section=reports", matchPath: "/admin/clubs", matchQuery: { key: "section", value: "reports" } },
    ],
  },
  {
    href: "/admin/inventory",
    label: "Inventory",
    icon: PackageOpen,
    permission: "inventory.manage",
    children: [
      { id: "stock-register", label: "Items", href: "/admin/inventory?view=register", matchPath: "/admin/inventory", matchQuery: { key: "view", value: "register" } },
      { id: "stock-movements", label: "Stock movements", href: "/admin/inventory?view=movements", matchPath: "/admin/inventory", matchQuery: { key: "view", value: "movements" } },
      { id: "inventory-setup", label: "Setup", href: "/admin/inventory?view=setup", matchPath: "/admin/inventory", matchQuery: { key: "view", value: "setup" } },
      { id: "inventory-reports", label: "Reports", href: "/admin/inventory/reports", matchPath: "/admin/inventory/reports" },
    ],
  },
  {
    href: "/admin/users/overview",
    label: "Users",
    icon: UserRoundCog,
    permission: "roles.manage",
    children: [
      { id: "users-overview", label: "Users overview", href: "/admin/users/overview", matchPath: "/admin/users/overview" },
      { id: "user-list", label: "User list", href: "/admin/users" },
      { id: "create-role", label: "Create role", href: "/admin/users/roles?section=create-role", matchPath: "/admin/users/roles", matchQuery: { key: "section", value: "create-role" } },
      { id: "school-roles", label: "School roles", href: "/admin/users/roles?section=school-roles", matchPath: "/admin/users/roles", matchQuery: { key: "section", value: "school-roles" } },
      { id: "caretaker-roles", label: "Caretaker roles & accounts", href: "/admin/users/roles?section=caretaker-roles", matchPath: "/admin/users/roles", matchQuery: { key: "section", value: "caretaker-roles" } },
      { id: "create-account", label: "Create account", href: "/admin/users/roles?section=create-account", matchPath: "/admin/users/roles", matchQuery: { key: "section", value: "create-account" } },
      { id: "individual-access", label: "Individual access", href: "/admin/users/roles?section=individual-access", matchPath: "/admin/users/roles", matchQuery: { key: "section", value: "individual-access" } },
    ],
  },
  {
    href: "/admin/certificates",
    label: "Certificates",
    icon: Award,
    permission: "students.view",
    permissionAlternatives: ["staff.manage", "academics.manage", "school.settings.manage"],
    children: [
      { id: "certificate-overview", label: "Certificates overview", href: "/admin/certificates" },
      { id: "certificate-student-ids", label: "Student IDs", href: "/admin/students/ids", permission: "students.view" },
      { id: "certificate-staff", label: "Staff certificates", href: "/admin/certificates/staff", permission: "staff.manage", permissionAlternatives: ["school.settings.manage"] },
      { id: "certificate-students", label: "Student certificates", href: "/admin/academics/certificates", permission: "academics.manage", permissionAlternatives: ["school.settings.manage"] },
    ],
  },
  {
    href: "/admin/communications",
    label: "Letters & notices",
    icon: MessageSquareText,
    permission: "communications.manage",
    permissionAlternatives: ["school.settings.manage", "roles.manage"],
  },
  {
    href: "/admin/tools",
    label: "Tools",
    icon: Wrench,
    permission: "school.settings.manage",
    permissionAlternatives: ["students.view", "students.create", "staff.manage", "fees.manage", "payments.record"],
    children: [
      { id: "tools-overview", label: "Tools overview", href: "/admin/tools", matchPath: "/admin/tools" },
      {
        id: "print-settings",
        label: "Print Settings",
        href: "/admin/tools/print-settings",
        permission: "school.settings.manage",
      },
      {
        id: "print-formats",
        label: "Print Format Builder",
        href: "/admin/tools/print-formats",
        permission: "school.settings.manage",
      },
      {
        id: "print-headings",
        label: "Print Headings",
        href: "/admin/tools/print-headings",
        permission: "school.settings.manage",
      },
      {
        id: "import-export",
        label: "Import / Export Data",
        href: "/admin/tools/import-export",
        permission: "students.view",
        permissionAlternatives: ["students.create", "staff.manage", "fees.manage", "payments.record", "school.settings.manage"],
      },
    ],
  },
  {
    href: "/admin/system/settings",
    label: "System",
    icon: Settings,
    permission: "school.settings.manage",
    children: [
      { id: "user-logs", label: "User Logs", href: "/admin/system/user-logs" },
      { id: "system-settings", label: "System Settings", href: "/admin/system/settings" },
    ],
  },
  {
    href: "/admin/settings",
    label: "School profile",
    icon: School,
    permission: "school.settings.manage",
  },
];

const navigationGroups = [
  { label: "Home", labels: ["Overview"] },
  { label: "Teaching & learning", labels: ["Calendar", "Academics", "Student Info", "Examinations"] },
  { label: "People", labels: ["Human resources", "Users", "Certificates", "My leave", "Behavior"] },
  { label: "School operations", labels: ["Finance overview", "Accounts", "Fees", "Inventory", "Library", "Dormitories", "Transport", "Clubs", "Events", "Letters & notices"] },
  { label: "Configuration", labels: ["System", "School profile", "Tools"] },
];

function isNavigationChildActive(
  child: NavigationChild,
  pathname: string,
  searchParams: URLSearchParams,
) {
  if (!child.href) return false;
  const childPath = child.matchPath ?? child.href.split("?")[0];
  return (
    (childPath === pathname && (!child.matchQuery || searchParams.get(child.matchQuery.key) === child.matchQuery.value)) ||
    (child.id === "accounts-profit" && pathname === "/admin/accounts" && searchParams.get("section") === null) ||
    (child.id === "stock-register" && pathname === "/admin/inventory" && searchParams.get("view") === null) ||
    (child.id === "fee-structure-create" && pathname === "/admin/fees" && searchParams.get("section") === "structures")
  );
}

function findNavigationModuleForRoute(
  items: NavigationItem[],
  pathname: string,
  searchParams: URLSearchParams,
) {
  const ranked = items.flatMap((item) => {
    if (!item.children?.length) return [];
    const activeChild = item.children.find((child) => isNavigationChildActive(child, pathname, searchParams));
    if (activeChild) {
      const childPath = activeChild.matchPath ?? activeChild.href?.split("?")[0] ?? "";
      return [{ item, score: 10_000 + childPath.length }];
    }
    const itemPath = item.href.split("?")[0];
    if (pathname === itemPath) return [{ item, score: 1_000 + itemPath.length }];
    if (pathname.startsWith(`${itemPath}/`)) return [{ item, score: 100 + itemPath.length }];
    if (item.href === "/admin/users/overview" && pathname.startsWith("/admin/users")) return [{ item, score: 500 }];
    if (item.href === "/admin/examinations" && pathname === "/admin/exam-analytics") return [{ item, score: 500 }];
    if (item.label === "Inventory" && pathname.startsWith("/admin/inventory")) return [{ item, score: 500 }];
    if (item.label === "Accounts" && pathname.startsWith("/admin/accounts")) return [{ item, score: 500 }];
    if (item.href === "/admin/fees/overview" && pathname.startsWith("/admin/fees")) return [{ item, score: 500 }];
    if (item.href === "/admin/certificates" && (pathname.startsWith("/admin/certificates") || pathname === "/admin/students/ids" || pathname === "/admin/academics/certificates")) return [{ item, score: 500 }];
    if (item.href === "/admin/hr" && pathname === "/admin/settings/roles") return [{ item, score: 500 }];
    if (item.label === "System" && pathname.startsWith("/admin/system")) return [{ item, score: 500 }];
    return [];
  });
  return ranked.sort((a, b) => b.score - a.score)[0]?.item ?? null;
}

export function AdminShell({
  children,
  schoolName,
  schoolLogoUrl,
  schoolEmail,
  schoolPhone,
  schoolAddress,
  userName,
  roleNames,
  permissions,
  activeSchoolPublicId,
  schoolChoices,
  multiSchoolEnabled,
  workspaceIsPractice,
  isPlatformAdmin,
  linkedStaffMember,
  academicYears,
  selectedAcademicYearId,
}: {
  children: ReactNode;
  schoolName: string;
  schoolLogoUrl: string | null;
  schoolEmail: string | null;
  schoolPhone: string | null;
  schoolAddress: string | null;
  userName: string;
  roleNames: string[];
  permissions: string[];
  activeSchoolPublicId: string;
  schoolChoices: { schoolPublicId: string; schoolName: string; isPracticeWorkspace: boolean }[];
  multiSchoolEnabled: boolean;
  workspaceIsPractice: boolean;
  isPlatformAdmin: boolean;
  linkedStaffMember: boolean;
  academicYears: { id: number; name: string }[];
  selectedAcademicYearId: number | null;
}) {
  const [open, setOpen] = useState(false);
  const [desktopSidebarExpanded, setDesktopSidebarExpanded] = useState(true);
  const [desktopRightSidebarExpanded, setDesktopRightSidebarExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [rightSidebarQuery, setRightSidebarQuery] = useState("");
  const [leftSidebarQuery, setLeftSidebarQuery] = useState("");
  const leftSidebarSearchRef = useRef<HTMLInputElement>(null);
  const mobileNavigationRef = useRef<HTMLDivElement>(null);
  const navigationTriggerRef = useRef<HTMLButtonElement>(null);
  const closeNavigationRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeQuery = searchParams.toString();
  const routeKey = `${pathname}${routeQuery ? `?${routeQuery}` : ""}`;
  const [navigationView, setNavigationView] = useState<{ moduleHref: string | null; routeKey: string } | null>(null);
  const router = useRouter();
  const expandDesktopSidebar = () => {
    window.localStorage.setItem("schoolos-admin-sidebar", "expanded");
    setDesktopSidebarExpanded(true);
  };
  useEffect(() => {
    function focusSidebarSearch(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (window.matchMedia("(max-width: 1023px)").matches && !open) {
          setOpen(true);
          window.setTimeout(() => leftSidebarSearchRef.current?.focus(), 50);
        } else if (!desktopSidebarExpanded) {
          expandDesktopSidebar();
          window.setTimeout(() => leftSidebarSearchRef.current?.focus(), 50);
        } else {
          leftSidebarSearchRef.current?.focus();
        }
      }
    }
    document.addEventListener("keydown", focusSidebarSearch);
    return () => document.removeEventListener("keydown", focusSidebarSearch);
  }, [desktopSidebarExpanded, open]);
  const hasSuperAdminRole = roleNames.some((roleName) =>
    ["superadmin", "superadministrator", "systemadmin", "systemadministrator"]
      .includes(roleName.toLocaleLowerCase().replace(/[^a-z]/g, "")),
  );
  const visibleNavigation = navigation
    .filter((item) =>
      permissions.includes(item.permission) ||
      (item.permissionAlternatives?.some((permission) => permissions.includes(permission)) ?? false) ||
      (hasSuperAdminRole && item.href === "/admin/communications")
    );
  if (linkedStaffMember) {
    visibleNavigation.push({
      href: "/portal/staff/leave",
      label: "My leave",
      icon: CalendarDays,
      permission: "staff.linked",
    });
  }
  const rightSidebarItems = visibleNavigation.map((item) => ({
      ...item,
      children: item.children?.filter((child) =>
        (!child.permission || permissions.includes(child.permission)) ||
        (child.permissionAlternatives?.some((permission) => permissions.includes(permission)) ?? false),
      ),
    }));
  const routeModule = findNavigationModuleForRoute(rightSidebarItems, pathname, searchParams);
  const visibleModuleHref = navigationView?.routeKey === routeKey
    ? navigationView.moduleHref
    : routeModule?.href ?? null;
  const focusedModule = rightSidebarItems.find((item) => item.href === visibleModuleHref && item.children?.length) ?? null;
  const focusedModuleHref = focusedModule?.href;
  const showAllModules = () => {
    setLeftSidebarQuery("");
    setNavigationView({ moduleHref: null, routeKey });
  };
  const openModule = (moduleHref: string) => {
    setLeftSidebarQuery("");
    setNavigationView({ moduleHref, routeKey });
  };
  const visibleRightSidebarItems = focusedModule ? [focusedModule] : rightSidebarItems;
  const focusedModuleSections = focusedModule
    ? [
        ...(focusedModule.children?.some((section) => section.href === focusedModule.href)
          ? []
          : [{ id: `${focusedModule.label}-home`, label: focusedModule.label === "Student Info" ? "Student register" : `${focusedModule.label} overview`, href: focusedModule.href }]),
        ...(focusedModule.children ?? []),
      ]
    : [];
  const visibleFocusedModuleSections = focusedModuleSections.filter((section) =>
    !leftSidebarQuery.trim() || section.label.toLocaleLowerCase().includes(leftSidebarQuery.trim().toLocaleLowerCase()),
  );
  useEffect(() => {
    if (focusedModuleHref && !desktopSidebarExpanded) {
      window.localStorage.setItem("schoolos-admin-sidebar", "expanded");
      setDesktopSidebarExpanded(true);
    }
  }, [desktopSidebarExpanded, focusedModuleHref]);
  const mobilePrimaryNavigation = visibleNavigation.slice(0, 4);
  const mobileMoreNavigation = rightSidebarItems.slice(4);
  const mobileMoreActive = mobileMoreNavigation.some((item) => {
    const itemPath = item.href.split("?")[0];
    return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
  });
  const roleLabel = roleNames.length === 1 ? roleNames[0] : "Multiple roles";
  const isTeacherPortalUser = roleNames.some((roleName) =>
    roleName.trim().toLocaleLowerCase() === "teacher",
  );
  const homeHref = isTeacherPortalUser && permissions.includes("results.enter")
    ? "/portal/teacher"
    : permissions.includes("dashboard.view")
    ? "/admin/dashboard"
    : permissions.includes("roles.manage")
        ? "/admin/users/overview"
      : permissions.includes("school.settings.manage")
        ? "/admin/settings"
      : permissions.includes("results.enter")
        ? "/portal/teacher"
      : permissions.includes("examinations.create") || permissions.includes("results.publish")
        ? "/admin/examinations"
      : permissions.includes("staff.manage")
        ? "/admin/hr"
      : permissions.includes("inventory.manage")
        ? "/admin/inventory"
      : permissions.includes("accounts.manage") || permissions.includes("fees.manage") || permissions.includes("payments.record")
        ? "/admin/finance"
      : permissions.includes("dormitories.manage")
        ? "/portal/dormitories"
      : permissions.includes("library.manage")
        ? "/portal/library"
      : permissions.includes("students.view")
        ? "/admin/students"
        : "/unauthorized";
  const schoolMonogram =
    schoolName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0])
      .join("")
      .toLocaleUpperCase() || "S";
  const schoolLogo = schoolLogoSource(schoolLogoUrl);
  const activeSection = academicSections.find(
    (section) => section.id === searchParams.get("section"),
  );
  const activeStudentSection = studentSections.find((section) => {
    if (!("href" in section) || !section.href) return false;
    const sectionPath = ("matchPath" in section ? section.matchPath : undefined)
      ?? section.href.split("?")[0];
    if (sectionPath !== pathname) return false;
    return !("matchQuery" in section) || !section.matchQuery ||
      searchParams.get(section.matchQuery.key) === section.matchQuery.value;
  });
  const activeHrSection = navigation
    .find((item) => item.href === "/admin/hr")
    ?.children?.find((section) =>
      (section.matchPath ?? section.href?.split("?")[0]) === pathname,
    );
  const activeUserSection = navigation
    .find((item) => item.href === "/admin/users")
    ?.children?.find((section) => {
      const sectionPath = section.matchPath ?? section.href?.split("?")[0];
      return sectionPath === pathname &&
        (!section.matchQuery ||
          searchParams.get(section.matchQuery.key) === section.matchQuery.value);
    });
  const activeInventorySection = navigation
    .find((item) => item.label === "Inventory")
    ?.children?.find((section) => {
      const sectionPath = section.matchPath ?? section.href?.split("?")[0];
      const queryMatches = !section.matchQuery ||
        searchParams.get(section.matchQuery.key) === section.matchQuery.value ||
        (section.id === "stock-register" && searchParams.get("view") === null);
      return sectionPath === pathname && queryMatches;
    });
  const activeFeesSection = navigation
    .find((item) => item.label === "Fees")
    ?.children?.find((section) => {
      const sectionPath = section.matchPath ?? section.href?.split("?")[0];
      return sectionPath === pathname &&
        ((section.id === "fee-structure-create" && searchParams.get("section") === "structures") ||
          !section.matchQuery ||
          searchParams.get(section.matchQuery.key) === section.matchQuery.value);
    });
  const activeLibrarySection = navigation
    .find((item) => item.label === "Library")
    ?.children?.find((section) => section.matchQuery && searchParams.get(section.matchQuery.key) === section.matchQuery.value);
  const activeDormitorySection = navigation
    .find((item) => item.href === "/admin/dormitories")
    ?.children?.find((section) => section.matchQuery && searchParams.get(section.matchQuery.key) === section.matchQuery.value);
  const pageLabel = pathname.startsWith("/admin/academics")
    ? pathname.startsWith("/admin/academics/attendance-reports")
      ? "Student attendance reports"
      : pathname.startsWith("/admin/academics/certificates")
        ? "Certificates"
      : pathname === "/admin/academics/overview"
        ? "Academic Overview"
      : activeSection?.label ?? "Academics"
    : pathname.startsWith("/admin/system")
      ? pathname.endsWith("/user-logs") ? "User Logs" : "System Settings"
    : pathname.startsWith("/admin/students")
      ? activeStudentSection?.label ?? "Student Info"
      : pathname.startsWith("/admin/staff")
        ? pathname.startsWith("/admin/staff/applications") ? "Staff applications" : "Staff directory"
      : pathname.startsWith("/admin/hr")
        ? activeHrSection?.label ?? "Human resources"
        : pathname.startsWith("/admin/users") || pathname === "/admin/settings/roles"
          ? activeUserSection?.label ?? "Users"
        : pathname.startsWith("/admin/accounts")
          ? "Accounts"
        : pathname.startsWith("/admin/inventory")
          ? activeInventorySection?.label ?? "Inventory"
        : pathname.startsWith("/admin/fees")
          ? activeFeesSection?.label ?? "Fees"
        : pathname.startsWith("/admin/library")
          ? activeLibrarySection?.label ?? "Library"
        : pathname === "/portal/finance"
          ? "Finance overview"
        : pathname.startsWith("/admin/dormitories")
          ? activeDormitorySection?.label ?? "Dormitories"
        : pathname === "/admin/account-security"
          ? "Account & profile"
        : pathname === "/admin/exam-analytics"
          ? "Exam Analytics"
        : pathname === "/admin/examinations/overview"
          ? "Exams Overview"
      : visibleNavigation.find(
        (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
      )?.label ?? "Workspace";

  useEffect(() => {
    const savedPreference = window.localStorage.getItem("schoolos-admin-sidebar");
    if (savedPreference === "collapsed") setDesktopSidebarExpanded(false);
    else if (savedPreference === "expanded") setDesktopSidebarExpanded(true);
  }, []);

  useEffect(() => {
    document
      .querySelectorAll<HTMLAnchorElement>(".admin-sidebar-nav a[aria-current='page']")
      .forEach((link) => link.scrollIntoView({ block: "nearest" }));
  }, [open, pathname, routeQuery]);

  useEffect(() => {
    if (!open) return;

    const navigationTrigger = navigationTriggerRef.current;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeNavigationRef.current?.focus();

    function handleNavigationKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }

      if (event.key !== "Tab") return;
      const focusableElements = mobileNavigationRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]):not([data-drawer-backdrop])",
      );
      if (!focusableElements?.length) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleNavigationKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.removeEventListener("keydown", handleNavigationKeyDown);
      navigationTrigger?.focus();
    };
  }, [open]);

  async function signOut() {
    setSignOutError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setSignOutError(result.error.message ?? "Sign out failed. Please try again.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setSignOutError("Sign out failed. Please try again.");
    }
  }

  const sidebar = (compact = false, desktop = false) => (
    <aside className={cn(
      "admin-shell-sidebar print:hidden flex h-full flex-col overflow-hidden border-r border-slate-200 bg-white py-5 transition-[padding] duration-200 motion-reduce:transition-none",
      compact ? "w-[68px] items-center px-2" : "w-[260px] px-4",
    )}>
      <Link href={homeHref} aria-label={compact ? `${schoolName} home` : undefined} title={compact ? schoolName : undefined} className={cn("mb-5 flex items-center gap-3 px-1", compact && "justify-center")}>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f38020] text-white shadow-sm">
          {schoolLogo
            ? <Image src={schoolLogo} unoptimized width={40} height={40} alt="" className="h-full w-full rounded-xl bg-white object-contain" />
            : <GraduationCap size={24} />}
        </span>
        <span className={cn("min-w-0", compact && "hidden")}>
          <span className="block truncate text-sm font-semibold text-slate-900">{schoolName}</span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {workspaceIsPractice ? "Practice workspace" : "School workspace"}
          </span>
        </span>
      </Link>

      {desktop && (
        <button
          type="button"
          title={desktopSidebarExpanded ? "Collapse left sidebar" : "Expand left sidebar"}
          aria-label={desktopSidebarExpanded ? "Collapse left sidebar" : "Expand left sidebar"}
          aria-controls="admin-left-sidebar"
          aria-expanded={desktopSidebarExpanded}
          onClick={() => {
            const nextExpanded = !desktopSidebarExpanded;
            if (!nextExpanded && focusedModule) showAllModules();
            window.localStorage.setItem("schoolos-admin-sidebar", nextExpanded ? "expanded" : "collapsed");
            setDesktopSidebarExpanded(nextExpanded);
          }}
          className={cn(
            "mb-3 flex h-9 items-center rounded-md text-slate-500 transition hover:bg-slate-100",
            compact ? "w-9 justify-center" : "w-full justify-between px-3",
          )}
        >
          {!compact && (
            <span className="text-sm font-medium">
              {desktopSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            </span>
          )}
          {desktopSidebarExpanded ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
        </button>
      )}

      {focusedModule && (
        <div className={cn("mb-3", compact ? "w-full" : "") }>
          <button
            type="button"
            title="Back to all modules"
            aria-label="Back to all modules"
            onClick={showAllModules}
            className={cn("flex h-9 items-center gap-2 rounded-md text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950", compact ? "w-9 justify-center" : "w-full px-2")}
          >
            <ChevronLeft size={17} aria-hidden="true" />
            {!compact && <span>All modules</span>}
          </button>
          {!compact && <div className="mt-2 flex items-center gap-2.5 px-2 py-2">
            <focusedModule.icon size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
            <span className="truncate text-sm font-semibold text-slate-900">{focusedModule.label}</span>
          </div>}
        </div>
      )}

      {compact ? (
        <button
          type="button"
          title="Search navigation"
          aria-label="Expand navigation and search"
          onClick={() => {
            expandDesktopSidebar();
            window.setTimeout(() => leftSidebarSearchRef.current?.focus(), 40);
          }}
          className="mb-3 flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
        >
          <Search aria-hidden="true" size={17} />
        </button>
      ) : <label className="relative mb-3 block">
        <span className="sr-only">Quick search navigation</span>
        <Search aria-hidden="true" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          ref={leftSidebarSearchRef}
          type="search"
          value={leftSidebarQuery}
          onChange={(event) => setLeftSidebarQuery(event.target.value)}
          placeholder={focusedModule ? `Search ${focusedModule.label.toLocaleLowerCase()}...` : "Quick search..."}
          className="cloudflare-search-input h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-14 text-[13px] text-slate-800 outline-none placeholder:text-slate-500 focus:border-slate-400 focus:ring-2 focus:ring-slate-100"
        />
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">Ctrl K</kbd>
      </label>}

      <nav aria-label={focusedModule ? `${focusedModule.label} navigation` : "Main navigation"} className="admin-sidebar-nav min-h-0 w-full flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
        {focusedModule ? (() => {
          return visibleFocusedModuleSections.length ? <div className="space-y-0.5">
            {visibleFocusedModuleSections.map((section) => {
              if (!section.href) return <span key={section.id} aria-disabled="true" className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-slate-400">{section.label}<span className="text-[10px] font-semibold uppercase tracking-wide">Soon</span></span>;
              const sectionActive = section.id.endsWith("-home")
                ? pathname === section.href.split("?")[0] && !searchParams.toString()
                : isNavigationChildActive(section, pathname, searchParams);
              return <Link
                key={section.id}
                href={section.href}
                onClick={() => document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((dialog) => dialog.close())}
                aria-current={sectionActive ? "page" : undefined}
                className={cn("flex items-center justify-between rounded-md px-3 py-2 text-sm transition", sectionActive ? "bg-blue-50 font-medium text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950")}
              >
                <span className="truncate">{section.label}</span>
                {sectionActive && <span className="ml-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />}
              </Link>;
            })}
          </div> : <p className="px-3 py-2 text-sm text-slate-500">No matching pages in this module.</p>;
        })() : navigationGroups.map((group) => {
          const query = leftSidebarQuery.trim().toLocaleLowerCase();
          const groupItems = rightSidebarItems.filter((item) => group.labels.includes(item.label))
            .filter((item) => !query || item.label.toLocaleLowerCase().includes(query) ||
              item.children?.some((child) => child.label.toLocaleLowerCase().includes(query)));
          if (!groupItems.length) return null;
          return <div key={group.label}>
            {!compact && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{group.label}</p>}
            <div className="space-y-0.5">
              {groupItems.map((item) => {
                const { href, label, icon: Icon } = item;
                const active = routeModule?.href === href || pathname === href.split("?")[0];
                if (item.children?.length) return <button
                  key={href}
                  type="button"
                  title={compact ? label : undefined}
                  aria-label={`Open ${label} module`}
                  onClick={() => { openModule(href); if (compact) expandDesktopSidebar(); }}
                  className={cn("flex w-full items-center gap-3 rounded-lg py-2 text-left text-sm font-medium transition", compact ? "justify-center px-0" : "px-3", active ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-100 hover:text-slate-950")}
                >
                  <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                  {!compact && label}
                  {!compact && <ChevronRight size={16} className="ml-auto text-slate-400" aria-hidden="true" />}
                </button>;
                return <Link
                  key={href}
                  href={href}
                  title={compact ? label : undefined}
                  className={cn("flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition", compact ? "justify-center px-0" : "px-3", active ? "bg-violet-50 text-violet-800" : "text-slate-700 hover:bg-slate-100 hover:text-slate-950")}
                >
                  <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                  {!compact && label}
                  {active && !compact && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-violet-600" />}
                </Link>;
              })}
            </div>
          </div>;
        })}
      </nav>

      <Link
        href="/guide"
        title={compact ? "User guide" : undefined}
        className={cn("mt-3 flex items-center gap-3 rounded-lg py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950", compact ? "justify-center px-0" : "px-3")}
      >
        <CircleHelp size={18} strokeWidth={1.8} />
        {!compact && "User guide"}
      </Link>

      <div className="mt-auto flex justify-center border-t border-slate-200 pt-4">
        <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs font-bold text-slate-700" title={schoolName}>
          {schoolLogo
            ? <Image src={schoolLogo} unoptimized width={36} height={36} alt={`${schoolName} logo`} className="h-full w-full object-contain" />
            : schoolMonogram}
        </span>
      </div>
    </aside>
  );

  if (isTeacherPortalUser) {
    return (
      <TeacherPortalShell
        schoolName={schoolName}
        schoolLogoUrl={schoolLogoUrl}
        schoolAddress={schoolAddress}
        schoolPhone={schoolPhone}
        schoolEmail={schoolEmail}
        teacherName={userName}
        schoolChoices={schoolChoices}
        currentSchoolPublicId={activeSchoolPublicId}
        permissions={permissions}
        linkedStaffMember={linkedStaffMember}
        homeHref={homeHref}
      >
        <>
          <AdminPrintHeader
            schoolName={schoolName}
            schoolAddress={schoolAddress}
            schoolPhone={schoolPhone}
            schoolEmail={schoolEmail}
            schoolLogo={schoolLogo}
            schoolMonogram={schoolMonogram}
          />
          {children}
          <AdminPrintFooter
            schoolName={schoolName}
            schoolAddress={schoolAddress}
            schoolPhone={schoolPhone}
            schoolEmail={schoolEmail}
            schoolLogo={schoolLogo}
            schoolMonogram={schoolMonogram}
          />
        </>
      </TeacherPortalShell>
    );
  }

  type AdminPrintIdentityProps = {
    schoolName: string;
    schoolAddress: string | null;
    schoolPhone: string | null;
    schoolEmail: string | null;
    schoolLogo: string | null;
    schoolMonogram: string;
  };

  function AdminPrintHeader({
    schoolName,
    schoolAddress,
    schoolPhone,
    schoolEmail,
    schoolLogo,
    schoolMonogram,
  }: AdminPrintIdentityProps) {
    return (
      <header className="admin-print-header" aria-label={`${schoolName} letterhead`}>
        <div className="admin-print-crest" aria-hidden="true">
          {schoolLogo
            ? <Image src={schoolLogo} unoptimized width={40} height={40} alt="" className="h-full w-full rounded-full bg-white object-contain" />
            : <span>{schoolMonogram}</span>}
        </div>
        <div className="admin-print-identity">
          <p className="admin-print-eyebrow">Official school record</p>
          <h1>{schoolName}</h1>
          <div className="admin-print-contact">
            {schoolAddress && <div>{schoolAddress}</div>}
            {[schoolPhone, schoolEmail].filter(Boolean).join("  •  ") && (
              <div>{[schoolPhone, schoolEmail].filter(Boolean).join("  •  ")}</div>
            )}
          </div>
        </div>
        <div className="admin-print-seal" aria-hidden="true">SCHOOL</div>
      </header>
    );
  }

  function AdminPrintFooter({
    schoolName,
    schoolAddress,
    schoolPhone,
    schoolEmail,
    schoolLogo,
    schoolMonogram,
  }: AdminPrintIdentityProps) {
    return (
      <footer className="admin-print-footer">
        <span className="admin-print-footer-crest" aria-hidden="true">
          {schoolLogo
            ? <Image src={schoolLogo} unoptimized width={24} height={24} alt="" className="h-full w-full object-contain" />
            : schoolMonogram}
        </span>
        <span className="admin-print-footer-contact">
          <strong>{schoolName}</strong>
          <span>{[schoolAddress, schoolPhone, schoolEmail].filter(Boolean).join("  •  ") || "School contact details not configured"}</span>
        </span>
        <span className="admin-print-footer-note">Official school record<br />Handle confidentially</span>
      </footer>
    );
  }

  return (
    <div className="school-ui-shell admin-shell-root min-h-dvh bg-[#f6f7f9]">
      <AdminPrintHeader
        schoolName={schoolName}
        schoolAddress={schoolAddress}
        schoolPhone={schoolPhone}
        schoolEmail={schoolEmail}
        schoolLogo={schoolLogo}
        schoolMonogram={schoolMonogram}
      />
      <div
        id="admin-left-sidebar"
        className={cn(
          "print:hidden fixed inset-y-0 left-0 z-30 hidden overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block",
          desktopSidebarExpanded ? "w-[260px]" : "w-[68px]",
        )}
      >
        {sidebar(!desktopSidebarExpanded, true)}
      </div>
      {open && (
        <div
          ref={mobileNavigationRef}
          role="dialog"
          aria-modal="true"
          aria-label="Main navigation"
          className="print:hidden fixed inset-0 z-40 lg:hidden"
        >
          <button
            aria-label="Close navigation"
            data-drawer-backdrop
            className="absolute inset-0 bg-slate-950/30"
            onClick={() => setOpen(false)}
          />
          <div className="relative h-dvh w-[min(280px,86vw)]">{sidebar()}</div>
          <button
            ref={closeNavigationRef}
            className="admin-mobile-navigation-close print:hidden fixed z-50 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-600 shadow-lg lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
      )}

      <div className={cn(
        "admin-shell-content transition-[padding] duration-200 ease-out motion-reduce:transition-none",
        desktopSidebarExpanded ? "lg:pl-[260px]" : "lg:pl-[68px]",
        desktopRightSidebarExpanded ? "2xl:pr-[260px]" : "2xl:pr-[68px]",
      )}>
        <header className="admin-shell-topbar print:hidden sticky top-0 z-20 flex h-auto min-h-16 flex-wrap items-center justify-between gap-y-2 border-b border-slate-200 bg-white px-3 py-2 text-slate-900 sm:px-5 md:h-[76px] md:flex-nowrap md:gap-y-0 md:py-0 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={navigationTriggerRef}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
              <BookOpen size={16} />
              <span>Administration</span>
              <span>/</span>
              <span className="font-medium text-slate-900">{pageLabel}</span>
            </div>
            <span className="text-sm font-semibold text-slate-900 sm:hidden">SchoolOS</span>
          </div>

          <WorkspaceQuickSearch compactOnMobile />

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {permissions.some((permission) => [
              "academics.manage",
              "school.settings.manage",
              "students.view",
              "students.update",
              "examinations.create",
              "results.enter",
              "results.publish",
              "fees.manage",
              "payments.record",
              "accounts.manage",
            ].includes(permission)) && (
              <form action={setSelectedAcademicYear} className="relative min-w-0">
                <label htmlFor="admin-academic-year" className="sr-only">Academic year</label>
                <select
                  key={selectedAcademicYearId ?? "no-year"}
                  id="admin-academic-year"
                  name="academicYearId"
                  aria-label="Academic year for year-based records"
                  title="Academic year for year-based records"
                  defaultValue={selectedAcademicYearId === null ? "" : String(selectedAcademicYearId)}
                  disabled={academicYears.length === 0}
                  onChange={(event) => event.currentTarget.form?.requestSubmit()}
                  className="h-9 w-32 max-w-[34vw] appearance-none rounded-lg border border-slate-200 bg-white px-2 pr-7 text-xs font-medium text-slate-700 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100 disabled:text-slate-400 sm:w-40 sm:max-w-none sm:px-3 sm:text-sm"
                >
                  {academicYears.map((year) => (
                    <option key={year.id} value={year.id}>{year.name}</option>
                  ))}
                  {academicYears.length === 0 && <option value="">No academic years</option>}
                </select>
                <CalendarDays
                  aria-hidden="true"
                  size={14}
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </form>
            )}
            <div className="mx-1 hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="relative">
              <button
                className="flex items-center gap-2 rounded-xl p-1.5 pr-2 hover:bg-white/50"
                onClick={() => setMenuOpen((value) => !value)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-semibold text-white">
                  {userName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-36 text-left sm:block">
                  <span className="block truncate text-sm font-medium text-slate-900">{userName}</span>
                  <span className="block truncate text-xs text-slate-500">{roleLabel}</span>
                </span>
                <ChevronDown size={16} className="hidden text-slate-500 sm:block" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 z-30 w-64 rounded-xl border border-slate-100 bg-white p-1.5 shadow-xl">
                  {multiSchoolEnabled && schoolChoices.length > 1 && (
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">School workspace</p>
                      {schoolChoices.map((choice) => (
                        <form action={selectSchool} key={choice.schoolPublicId}>
                          <input type="hidden" name="schoolPublicId" value={choice.schoolPublicId} />
                          <button
                            type="submit"
                            className={cn(
                              "w-full truncate rounded-lg px-2.5 py-2 text-left text-sm",
                              choice.schoolPublicId === activeSchoolPublicId
                                ? "bg-violet-50 font-semibold text-violet-800"
                                : "text-slate-600 hover:bg-slate-50",
                            )}
                          >
                            {choice.schoolName}
                            {choice.schoolPublicId === activeSchoolPublicId && <span className="float-right">Current</span>}
                          </button>
                        </form>
                      ))}
                    </div>
                  )}
                  {isPlatformAdmin && multiSchoolEnabled && (
                    <Link
                      href="/platform/schools"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                    >
                      <School size={16} />
                      Platform schools
                    </Link>
                  )}
                  {permissions.includes("school.settings.manage") && (
                    <>
                      <Link
                        href="/admin/settings"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        <Settings size={16} />
                        School profile
                      </Link>
                      <Link
                        href="/subscription"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        <CircleDollarSign size={16} />
                        Subscription &amp; billing
                      </Link>
                    </>
                  )}
                  <Link
                    href="/admin/account-security"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  >
                    <KeyRound size={16} />
                    Account &amp; profile
                  </Link>
                  <button
                    onClick={signOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        {signOutError && (
          <p role="alert" className="print:hidden border-b border-rose-100 bg-rose-50 px-5 py-2 text-sm text-rose-700 md:px-8">
            {signOutError}
          </p>
        )}
        {workspaceIsPractice && (
          <div className="print:hidden flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 sm:px-6 md:px-8">
            <p><strong>Practice workspace:</strong> changes here are isolated from your live school.</p>
            {permissions.includes("school.settings.manage") && (
              <Link href="/admin/settings" className="font-semibold underline underline-offset-2">
                Reset or finish practice
              </Link>
            )}
          </div>
        )}
        <main className="admin-shell-main mx-auto max-w-[1500px] px-3 py-5 sm:px-5 sm:py-7 lg:px-8 lg:py-9">{children}</main>
      </div>
      <nav aria-label="Mobile primary navigation" className="admin-mobile-bottom-navigation print:hidden fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[35] flex items-stretch justify-around rounded-2xl border px-2 py-1.5 backdrop-blur-2xl lg:hidden">
        {mobilePrimaryNavigation.map((item) => {
          const itemPath = item.href.split("?")[0];
          const active = pathname === itemPath || pathname.startsWith(`${itemPath}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold leading-tight",
                active ? "text-violet-800" : "text-slate-500 hover:text-slate-900",
              )}
            >
              <Icon size={21} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
        <div className="relative flex min-w-0 flex-1">
          {mobileMoreOpen && (
            <div className="admin-mobile-more-panel absolute bottom-[calc(100%+0.65rem)] right-1 max-h-[min(70dvh,34rem)] w-[min(23rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border p-3">
              <div className="sticky top-0 flex items-center justify-between border-b border-slate-100 bg-white pb-2">
                <p className="text-sm font-semibold text-slate-900">{focusedModule ? focusedModule.label : "More modules"}</p>
                <button type="button" onClick={() => setMobileMoreOpen(false)} aria-label="Close more pages" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={17} /></button>
              </div>
              <div className="space-y-3 pt-2">
                {focusedModule ? <>
                  <button type="button" onClick={showAllModules} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"><ChevronLeft size={16}/>All modules</button>
                  <div className="grid gap-0.5">
                    {visibleFocusedModuleSections.map((section) => section.href
                      ? <Link key={section.id} href={section.href} onClick={() => setMobileMoreOpen(false)} aria-current={(section.id.endsWith("-home") ? pathname === section.href.split("?")[0] && !searchParams.toString() : isNavigationChildActive(section, pathname, searchParams)) ? "page" : undefined} className={cn("rounded-md px-3 py-2 text-sm", (section.id.endsWith("-home") ? pathname === section.href.split("?")[0] && !searchParams.toString() : isNavigationChildActive(section, pathname, searchParams)) ? "bg-violet-50 font-semibold text-violet-800" : "text-slate-600 hover:bg-slate-50")}>{section.label}</Link>
                      : <span key={section.id} aria-disabled="true" className="px-3 py-2 text-sm text-slate-400">{section.label} · Soon</span>)}
                  </div>
                </> : mobileMoreNavigation.map((item) => {
                  const itemPath = item.href.split("?")[0];
                  const active = pathname === itemPath || pathname.startsWith(`${itemPath}/`);
                  const Icon = item.icon;
                  return (
                    <section key={item.label}>
                      {item.children?.length
                        ? <button type="button" onClick={() => openModule(item.href)} className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold", active ? "bg-violet-50 text-violet-800" : "text-slate-800 hover:bg-slate-50")}><Icon size={17} aria-hidden="true" />{item.label}<ChevronRight size={16} className="ml-auto"/></button>
                        : <Link href={item.href} onClick={() => setMobileMoreOpen(false)} className={cn("flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold", active ? "bg-violet-50 text-violet-800" : "text-slate-800 hover:bg-slate-50")}><Icon size={17} aria-hidden="true" />{item.label}</Link>}
                    </section>
                  );
                })}
                {!focusedModule && <Link href="/guide" onClick={() => setMobileMoreOpen(false)} className="block rounded-lg px-2 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">User guide</Link>}
              </div>
            </div>
          )}
          <button
            type="button"
            aria-label="More navigation options"
            aria-expanded={mobileMoreOpen}
            onClick={() => setMobileMoreOpen((value) => !value)}
            className={cn("flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold leading-tight", mobileMoreOpen || mobileMoreActive ? "text-violet-800" : "text-slate-500 hover:text-slate-900")}
          >
            <MoreHorizontal size={21} aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
      <div
        id="admin-workspace-sidebar"
        className={cn(
          "print:hidden fixed inset-y-0 right-0 z-10 hidden overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none 2xl:block",
          desktopRightSidebarExpanded ? "w-[260px]" : "w-[68px]",
        )}
      >
      {desktopRightSidebarExpanded ? <aside className="admin-shell-right-sidebar print:hidden flex h-full w-[260px] flex-col border-l border-slate-200 bg-white px-4 pb-5 pt-[calc(76px+1.25rem)]">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{focusedModule ? `${focusedModule.label} pages` : "Workspace pages"}</h2>
            <p className="mt-1 text-xs text-slate-500">{focusedModule ? "Pages in this module" : "Search all available sections"}</p>
          </div>
          <button
            type="button"
            title="Collapse right sidebar"
            aria-label="Collapse right sidebar"
            aria-controls="admin-workspace-sidebar"
            aria-expanded={desktopRightSidebarExpanded}
            onClick={() => setDesktopRightSidebarExpanded(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <label className="relative mb-4 block">
          <span className="sr-only">Search quick links</span>
          <Search aria-hidden="true" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={rightSidebarQuery}
            onChange={(event) => setRightSidebarQuery(event.target.value)}
            placeholder="Search pages..."
          className="cloudflare-search-input h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-[13px] text-slate-800 outline-none placeholder:text-slate-500 focus:border-slate-400 focus:ring-2 focus:ring-slate-100"
          />
        </label>
        <nav aria-label="Workspace page links" className="admin-sidebar-nav min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-1">
          {navigationGroups.map((group) => {
            const query = rightSidebarQuery.trim().toLocaleLowerCase();
            const items = visibleRightSidebarItems
              .filter((item) => group.labels.includes(item.label))
              .map((item) => {
                const parentMatches = !query || item.label.toLocaleLowerCase().includes(query);
                const children = (item.children ?? []).filter((child) =>
                  child.href && (!query || parentMatches || child.label.toLocaleLowerCase().includes(query)),
                );
                return { item, children, matches: parentMatches || children.length > 0 };
              })
              .filter((entry) => entry.matches);
            if (items.length === 0) return null;
            return (
              <section key={group.label}>
                <h3 className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  {group.label}
                </h3>
                <div className="space-y-1">
                  {items.map(({ item, children }) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label}>
                        <Link href={item.href} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950">
                          <Icon size={15} />
                          <span className="truncate">{item.label}</span>
                        </Link>
                        {children.length > 0 && (
                          <div className="ml-4 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2">
                            {children.map((child) => (
                              <Link
                                key={child.id}
                                href={child.href!}
                                onClick={() => document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((dialog) => dialog.close())}
                                className="block rounded-md px-2 py-1 text-xs text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"
                              >
                                {child.label}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {visibleRightSidebarItems.every((item) => {
            const query = rightSidebarQuery.trim().toLocaleLowerCase();
            return !item.label.toLocaleLowerCase().includes(query) &&
              !(item.children ?? []).some((child) => child.label.toLocaleLowerCase().includes(query));
          }) && (
            <p className="px-2 py-3 text-xs text-slate-500">No matching links.</p>
          )}
        </nav>
      </aside> : <aside className="admin-shell-right-sidebar print:hidden flex h-full w-[68px] flex-col items-center border-l border-slate-200 bg-white pt-[calc(76px+1.25rem)]">
        <button
          type="button"
          title="Expand right sidebar"
          aria-label="Expand right sidebar"
          aria-controls="admin-workspace-sidebar"
          aria-expanded={desktopRightSidebarExpanded}
          onClick={() => setDesktopRightSidebarExpanded(true)}
          className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
        >
          <ChevronLeft size={18} />
        </button>
      </aside>}
      </div>
      <AdminPrintFooter
        schoolName={schoolName}
        schoolAddress={schoolAddress}
        schoolPhone={schoolPhone}
        schoolEmail={schoolEmail}
        schoolLogo={schoolLogo}
        schoolMonogram={schoolMonogram}
      />
    </div>
  );
}
