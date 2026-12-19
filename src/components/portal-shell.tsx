"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Search,
  UsersRound,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { setSelectedAcademicYear } from "@/app/admin/academic-year-actions";
import { selectSchool } from "@/app/select-school/actions";
import { WorkspaceQuickSearch } from "@/components/workspace-quick-search";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SchoolOSAttribution } from "@/components/schoolos-logo";
import { SystemFooter } from "@/components/system-footer";
import { schoolLogoSource } from "@/lib/school-logo";
import { cn } from "@/lib/utils";
import { useMobileNavigationCollapse } from "@/lib/use-mobile-navigation-collapse";

export type PortalNavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon | "calendar" | "dashboard" | "key" | "megaphone" | "users";
  children?: Array<{ href: string; label: string }>;
};

const portalNavigationIcons = {
  calendar: CalendarDays,
  dashboard: LayoutDashboard,
  key: KeyRound,
  megaphone: Megaphone,
  users: UsersRound,
} satisfies Record<Exclude<PortalNavigationItem["icon"], LucideIcon>, LucideIcon>;

export function PortalShell({
  children,
  schoolName,
  schoolMotto,
  schoolLogoUrl,
  schoolAddress,
  schoolPhone,
  schoolEmail,
  userName,
  portalLabel,
  navigation,
  mobileNavigation,
  systemWorkspace = false,
  searchScope,
  academicYears,
  selectedAcademicYearId,
  schoolChoices,
  currentSchoolPublicId,
}: {
  children: ReactNode;
  schoolName: string;
  schoolMotto?: string | null;
  schoolLogoUrl: string | null;
  schoolAddress?: string | null;
  schoolPhone?: string | null;
  schoolEmail?: string | null;
  userName: string;
  portalLabel: string;
  navigation: PortalNavigationItem[];
  mobileNavigation?: PortalNavigationItem[];
  systemWorkspace?: boolean;
  searchScope?: "teaching" | "student";
  academicYears?: { id: number; name: string }[];
  selectedAcademicYearId?: number | null;
  schoolChoices?: { schoolPublicId: string; schoolName: string; isPracticeWorkspace: boolean }[];
  currentSchoolPublicId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileNavigationCollapsed, setMobileNavigationCollapsed] = useMobileNavigationCollapse();
  const [signOutError, setSignOutError] = useState("");
  const [activeAnchor, setActiveAnchor] = useState("");
  const [primarySidebarExpanded, setPrimarySidebarExpanded] = useState(true);
  const [secondarySidebarExpanded, setSecondarySidebarExpanded] = useState(false);
  const anySidebarExpanded = primarySidebarExpanded || secondarySidebarExpanded;
  const [secondarySearch, setSecondarySearch] = useState("");
  const [expandedNavigationGroups, setExpandedNavigationGroups] = useState<Record<string, boolean>>({});
  const logo = schoolLogoSource(schoolLogoUrl);
  const schoolMonogram = schoolName.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "S";

  const activeNavigationItem = navigation
    .filter((item) => isNavigationActive(item.href) || item.children?.some((child) => isNavigationActive(child.href)))
    .sort((left, right) => right.href.split("?")[0].length - left.href.split("?")[0].length)[0];
  const filteredSecondaryNavigation = navigation.filter((item) =>
    item.label.toLocaleLowerCase().includes(secondarySearch.trim().toLocaleLowerCase()) ||
    item.children?.some((child) => child.label.toLocaleLowerCase().includes(secondarySearch.trim().toLocaleLowerCase())),
  );

  async function signOut() {
    setSignOutError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setSignOutError("Sign out failed. Please try again.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setSignOutError("Sign out failed. Please try again.");
    }
  }

  function navHref(href: string) {
    return href.startsWith("#") ? `${pathname}${href}` : href;
  }

  const dashboardHref = navHref(
    navigation.find((item) => ["dashboard", "overview"].includes(item.label.toLocaleLowerCase()))?.href
      ?? navigation[0]?.href
      ?? "/",
  );

  function isNavigationActive(href: string) {
    const [targetPath, targetQuery] = href.split("?");
    const targetSection = new URLSearchParams(targetQuery ?? "").get("section");
    return (pathname === targetPath || pathname.startsWith(`${targetPath}/`)) &&
      (searchParams.get("section") ?? "overview") === (targetSection ?? "overview");
  }

  function renderNavigation(mobile = false, compact = false) {
    return <>
      {navigation.map((item) => {
        const { href, label, icon, children = [] } = item;
        const Icon = typeof icon === "string" ? portalNavigationIcons[icon] : icon;
        const target = navHref(href);
        const active = href.startsWith("#")
          ? activeAnchor === href
          : isNavigationActive(href) || children.some((child) => isNavigationActive(child.href));
        const expanded = expandedNavigationGroups[href] ?? active;
        return (
          <div key={href}>
            <div className="flex items-center gap-1">
              <Link
                href={target}
                onClick={() => {
                  setActiveAnchor(href.startsWith("#") ? href : "");
                  if (mobile) setMobileMenuOpen(false);
                  if (compact && children.length) setPrimarySidebarExpanded(true);
                }}
                aria-current={active && isNavigationActive(href) ? "page" : undefined}
                title={compact ? label : undefined}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-3 py-2.5 text-sm font-medium transition",
                  systemWorkspace ? "rounded-lg" : "rounded-xl",
                  compact ? "justify-center px-0" : "px-3",
                  active
                    ? systemWorkspace ? "bg-slate-100 text-slate-950" : "bg-white text-violet-800 shadow-sm"
                    : systemWorkspace ? "text-slate-700 hover:bg-slate-50 hover:text-slate-950" : "text-slate-700 hover:bg-white/80 hover:text-slate-950",
                )}
              >
                <Icon size={18} aria-hidden="true" />
                {!compact && label}
              </Link>
              {children.length > 0 && !compact && (
                <button
                  type="button"
                  aria-label={`${expanded ? "Collapse" : "Expand"} ${label} pages`}
                  aria-expanded={expanded}
                  onClick={() => setExpandedNavigationGroups((groups) => ({
                    ...groups,
                    [href]: !(groups[href] ?? active),
                  }))}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <ChevronDown size={16} className={cn("transition-transform", expanded && "rotate-180")} aria-hidden="true" />
                </button>
              )}
            </div>
            {children.length > 0 && expanded && !compact && (
              <div className="ml-5 space-y-0.5 border-l border-slate-200 pl-3">
                {children.map((child) => {
                  const childActive = isNavigationActive(child.href);
                  return (
                    <Link
                      key={child.href}
                      href={navHref(child.href)}
                      onClick={() => {
                        setActiveAnchor("");
                        if (mobile) setMobileMenuOpen(false);
                      }}
                      aria-current={childActive ? "page" : undefined}
                      className={cn(
                        "block rounded-md px-3 py-2 text-sm transition",
                        childActive
                          ? systemWorkspace ? "bg-slate-100 font-semibold text-slate-950" : "bg-white font-semibold text-violet-800"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-950",
                      )}
                    >
                      {child.label}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {!navigation.some((item) => item.href === "/account/security") && <Link
        href="/account/security"
        onClick={() => {
          setActiveAnchor("");
          if (mobile) setMobileMenuOpen(false);
        }}
        aria-current={pathname === "/account/security" ? "page" : undefined}
        title={compact ? "Account & profile" : undefined}
        className={cn(
          "flex items-center gap-3 py-2.5 text-sm font-medium transition",
          systemWorkspace ? "rounded-lg" : "rounded-xl",
          compact ? "justify-center px-0" : "px-3",
          pathname === "/account/security"
            ? systemWorkspace ? "bg-slate-100 text-slate-950" : "bg-white text-violet-800 shadow-sm"
            : systemWorkspace ? "text-slate-700 hover:bg-slate-50 hover:text-slate-950" : "text-slate-700 hover:bg-white/80 hover:text-slate-950",
        )}
      >
        <KeyRound size={18} aria-hidden="true" />
        {!compact && <>Account &amp; profile</>}
      </Link>}
      <Link
        href="/guide"
        onClick={() => {
          setActiveAnchor("");
          if (mobile) setMobileMenuOpen(false);
        }}
        aria-current={pathname === "/guide" ? "page" : undefined}
        title={compact ? "User guide" : undefined}
        className={cn(
          "flex items-center gap-3 py-2.5 text-sm font-medium transition",
          systemWorkspace ? "rounded-lg" : "rounded-xl",
          compact ? "justify-center px-0" : "px-3",
          pathname === "/guide"
            ? systemWorkspace ? "bg-slate-100 text-slate-950" : "bg-white text-violet-800 shadow-sm"
            : systemWorkspace ? "text-slate-700 hover:bg-slate-50 hover:text-slate-950" : "text-slate-700 hover:bg-white/80 hover:text-slate-950",
        )}
      >
        <CircleHelp size={18} aria-hidden="true" />
        {!compact && "User guide"}
      </Link>
    </>;
  }

  return (
    <div className={cn(
      "portal-shell-root min-h-dvh text-slate-900",
      systemWorkspace ? "teacher-workspace-shell bg-white" : "bg-slate-50 md:grid md:grid-cols-[260px_minmax(0,1fr)]",
    )}>
      <aside className={cn(
        "portal-primary-sidebar hidden h-dvh flex-col border-r border-slate-200 py-6",
        systemWorkspace
          ? cn(
            "print:hidden fixed inset-y-0 left-0 z-30 overflow-hidden bg-white transition-[width,padding] duration-200 motion-reduce:transition-none lg:flex",
            primarySidebarExpanded ? "w-[260px] px-4" : "w-[68px] items-center px-2",
          )
          : "bg-slate-100 px-5 md:sticky md:top-0 md:flex",
      )}>
        <Link
          href={dashboardHref}
          onClick={() => setMobileMenuOpen(false)}
          title={!primarySidebarExpanded && systemWorkspace ? schoolName : undefined}
          className={cn(
            "flex items-center gap-3 px-1",
            systemWorkspace ? "mb-5" : "mb-9",
            systemWorkspace && !primarySidebarExpanded && "justify-center",
          )}
        >
          <span className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden bg-white",
            systemWorkspace ? "rounded-xl" : "rounded-2xl",
            systemWorkspace ? "border border-slate-200 text-slate-900" : "text-violet-800 shadow-sm",
          )}>
            {logo
              ? <Image src={logo} unoptimized width={44} height={44} alt={`${schoolName} logo`} className="h-full w-full object-contain" />
              : <GraduationCap size={24} aria-hidden="true" />}
          </span>
          <span className={cn("min-w-0", systemWorkspace && !primarySidebarExpanded && "hidden")}>
            <span className="block truncate text-sm font-bold text-slate-950">{schoolName}</span>
            <span className="mt-0.5 block text-xs text-slate-600">{portalLabel}</span>
          </span>
        </Link>
        {systemWorkspace && (
          <button
            type="button"
            aria-label={anySidebarExpanded ? "Collapse sidebars" : "Expand sidebars"}
            aria-controls="portal-primary-navigation portal-secondary-sidebar"
            aria-expanded={anySidebarExpanded}
            onClick={() => {
              const next = !anySidebarExpanded;
              setPrimarySidebarExpanded(next);
              setSecondarySidebarExpanded(next);
            }}
            className="mb-3 flex h-9 w-9 items-center justify-center rounded-md text-slate-600 transition hover:bg-slate-100"
          >
            {anySidebarExpanded ? <ChevronLeft size={17} aria-hidden="true" /> : <ChevronRight size={17} aria-hidden="true" />}
          </button>
        )}
        {(!systemWorkspace || primarySidebarExpanded) && (
          <p className="mb-3 px-3 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            Workspace
          </p>
        )}
        <nav
          id="portal-primary-navigation"
          aria-label={`${portalLabel} navigation`}
          className={cn("min-h-0 flex-1 space-y-1 overflow-y-auto", systemWorkspace ? "w-full" : "")}
        >
          {renderNavigation(false, systemWorkspace && !primarySidebarExpanded)}
        </nav>
        <div className={cn(
          "mt-5 border-t border-slate-200 pt-4",
          systemWorkspace && !primarySidebarExpanded && "flex flex-col items-center",
        )}>
          {(!systemWorkspace || primarySidebarExpanded) && <p className="truncate px-3 text-sm font-semibold text-slate-900">{userName}</p>}
          <button
            type="button"
            onClick={signOut}
            title={systemWorkspace && !primarySidebarExpanded ? "Sign out" : undefined}
            className={cn(
              "mt-3 inline-flex w-full items-center gap-3 rounded-lg py-2.5 text-sm font-medium text-slate-700 transition",
              systemWorkspace ? "hover:bg-slate-50" : "hover:bg-white/80",
              systemWorkspace && !primarySidebarExpanded && "w-9 justify-center px-0",
              (!systemWorkspace || primarySidebarExpanded) && "px-3",
            )}
          >
            <LogOut size={18} aria-hidden="true" />
            {(!systemWorkspace || primarySidebarExpanded) && "Sign out"}
          </button>
          <SchoolOSAttribution
            compact={systemWorkspace && !primarySidebarExpanded}
            className={cn(
              "mt-4 border-t border-slate-200 px-3 pt-3",
              systemWorkspace && !primarySidebarExpanded && "justify-center px-0",
            )}
          />
        </div>
      </aside>

      <div className={cn(
        "portal-shell-content flex min-h-dvh min-w-0 flex-col",
        systemWorkspace && cn(
          primarySidebarExpanded ? "lg:pl-[260px]" : "lg:pl-[68px]",
          secondarySidebarExpanded ? "2xl:pr-[260px]" : "2xl:pr-0",
          "pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0 print:pl-0 print:pr-0 print:pb-0",
        ),
      )}>
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-950 print:hidden">
          <div className={cn(
            "flex min-h-[4.5rem] items-center justify-between gap-3",
            systemWorkspace ? "px-3 sm:px-4 lg:px-6" : "px-4 sm:px-6 lg:px-8",
          )}>
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((open) => !open)}
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50",
                  systemWorkspace ? "lg:hidden" : "md:hidden",
                )}
              >
                {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
              </button>
              <Link
                href={dashboardHref}
                onClick={() => setMobileMenuOpen(false)}
                aria-label={`${schoolName} dashboard`}
                title={schoolName}
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white",
                  systemWorkspace ? "text-slate-900 lg:hidden" : "text-violet-800 md:hidden",
                )}
              >
                {logo
                  ? <Image src={logo} unoptimized width={36} height={36} alt="" className="h-full w-full object-contain" />
                  : <GraduationCap size={20} aria-hidden="true" />}
              </Link>
              <div className="min-w-0">
                <p className={cn("truncate text-sm font-semibold", systemWorkspace ? "text-slate-900" : "text-violet-800")}>{portalLabel}</p>
                <p className="hidden truncate text-xs text-slate-500 sm:block">{schoolName}</p>
              </div>
            </div>
            {searchScope && (
              <div className="hidden min-w-0 max-w-xl flex-1 sm:block">
                <WorkspaceQuickSearch scope={searchScope} instanceId="portal-search-desktop" />
              </div>
            )}
            <div className="flex items-center gap-3">
              {schoolChoices && schoolChoices.length > 1 && currentSchoolPublicId && (
                <form action={selectSchool} className="relative">
                  <label htmlFor="portal-school-workspace" className="sr-only">School workspace</label>
                  <select
                    id="portal-school-workspace"
                    name="schoolPublicId"
                    aria-label="School workspace"
                    title="Switch school workspace"
                    defaultValue={currentSchoolPublicId}
                    onChange={(event) => event.currentTarget.form?.requestSubmit()}
                    className={cn(
                      "h-9 max-w-[34vw] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 outline-none sm:max-w-52 sm:px-3 sm:text-sm",
                      systemWorkspace ? "focus:border-slate-500" : "focus:border-violet-400",
                    )}
                  >
                    {schoolChoices.map((choice) => (
                      <option key={choice.schoolPublicId} value={choice.schoolPublicId}>
                        {choice.isPracticeWorkspace ? `Practice · ${choice.schoolName}` : choice.schoolName}
                      </option>
                    ))}
                  </select>
                </form>
              )}
              {academicYears && (
                <form action={setSelectedAcademicYear} className="relative min-w-0">
                  <label htmlFor="portal-academic-year" className="sr-only">Academic year</label>
                  <select
                    key={selectedAcademicYearId ?? "no-year"}
                    id="portal-academic-year"
                    name="academicYearId"
                    aria-label="Academic year for year-based records"
                    title="Academic year for year-based records"
                    defaultValue={selectedAcademicYearId == null ? "" : String(selectedAcademicYearId)}
                    disabled={academicYears.length === 0}
                    onChange={(event) => event.currentTarget.form?.requestSubmit()}
                    className={cn(
                      "h-9 w-32 max-w-[34vw] appearance-none rounded-lg border border-slate-200 bg-white px-2 pr-7 text-xs font-medium text-slate-700 outline-none transition disabled:text-slate-400 sm:w-40 sm:max-w-none sm:px-3 sm:text-sm",
                      systemWorkspace ? "focus:border-slate-500 focus:ring-2 focus:ring-slate-100" : "focus:border-violet-400 focus:ring-2 focus:ring-violet-100",
                    )}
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
              <NotificationBell scope="school" />
              <ThemeToggle />
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="User profile"
                    title="User profile"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                  >
                    <UserRound size={18} aria-hidden="true" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-64 border border-slate-200 bg-white p-3 text-slate-900 shadow-xl">
                  <p className="truncate text-sm font-semibold">{userName}</p>
                  <Link href="/account/security" className="mt-2 flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-50">
                    <KeyRound size={16} aria-hidden="true" />
                    Account &amp; profile
                  </Link>
                  <button
                    type="button"
                    onClick={signOut}
                    className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut size={16} aria-hidden="true" />
                    Sign out
                  </button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          {searchScope && (
            <div className="px-4 pb-3 sm:hidden">
              <WorkspaceQuickSearch scope={searchScope} instanceId="portal-search-mobile" />
            </div>
          )}
          {mobileMenuOpen && systemWorkspace && (
            <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={`${portalLabel} navigation`}>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="absolute inset-0 bg-slate-950/30"
              />
              <aside className="relative flex h-dvh w-[min(300px,86vw)] flex-col border-r border-slate-200 bg-white px-4 py-5 shadow-xl">
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Link href={dashboardHref} onClick={() => setMobileMenuOpen(false)} aria-label={`${schoolName} dashboard`} className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900">
                      {logo
                        ? <Image src={logo} unoptimized width={40} height={40} alt="" className="h-full w-full object-contain" />
                        : <GraduationCap size={22} aria-hidden="true" />}
                    </Link>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-950">{schoolName}</span>
                      <span className="block text-xs text-slate-500">{portalLabel}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close navigation"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <X size={18} />
                  </button>
                </div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Workspace</p>
                <nav aria-label={`${portalLabel} navigation`} className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                  {renderNavigation(true)}
                </nav>
                <div className="border-t border-slate-200 pt-3">
                  <p className="truncate px-3 text-sm font-semibold text-slate-900">{userName}</p>
                  <button
                    type="button"
                    onClick={signOut}
                    className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <LogOut size={18} aria-hidden="true" />
                    Sign out
                  </button>
                  <SchoolOSAttribution className="mt-3 border-t border-slate-200 px-3 pt-3" />
                </div>
              </aside>
            </div>
          )}
          {mobileMenuOpen && !systemWorkspace && (
            <div className={cn(
              "max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4",
              "md:hidden",
            )}>
              <nav aria-label={`${portalLabel} navigation`} className="space-y-1">
                {renderNavigation(true)}
              </nav>
              <button
                type="button"
                onClick={signOut}
                className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut size={18} aria-hidden="true" />
                Sign out
              </button>
              <SchoolOSAttribution className="mt-3 border-t border-slate-200 px-3 pt-3" />
            </div>
          )}
          {signOutError && <p role="alert" className="px-6 pb-3 text-sm text-rose-700">{signOutError}</p>}
        </header>
        <div className="admin-print-header" aria-label={`${schoolName} letterhead`}>
          <div className="admin-print-crest" aria-hidden="true">
            {logo
              ? <Image src={logo} unoptimized width={40} height={40} alt="" className="h-full w-full rounded-full bg-white object-contain" />
              : <span>{schoolMonogram}</span>}
          </div>
          <div className="admin-print-identity">
            <p className="admin-print-eyebrow">Official school record</p>
            <h1>{schoolName}</h1>
            {schoolMotto && <p className="admin-print-motto">{schoolMotto}</p>}
            <div className="admin-print-contact">
              {schoolAddress && <div>{schoolAddress}</div>}
              {[schoolPhone, schoolEmail].filter(Boolean).join("  •  ") && (
                <div>{[schoolPhone, schoolEmail].filter(Boolean).join("  •  ")}</div>
              )}
            </div>
          </div>
        </div>
        {children}
        <SystemFooter />
      </div>
      {systemWorkspace && (
        <aside
          id="portal-secondary-sidebar"
          className={cn(
            "portal-secondary-sidebar print:hidden fixed inset-y-0 right-0 z-20 hidden overflow-hidden border-l border-slate-200 bg-white transition-[width] duration-200 motion-reduce:transition-none 2xl:block",
            secondarySidebarExpanded ? "w-[260px]" : "w-0",
          )}
        >
          {secondarySidebarExpanded ? (
            <div className="flex h-full flex-col px-4 pb-5 pt-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-slate-900">
                    {activeNavigationItem ? `${activeNavigationItem.label} pages` : "Workspace pages"}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">Your available portal sections</p>
                </div>
              </div>
              <label className="relative mb-4 block">
                <span className="sr-only">Search workspace pages</span>
                <Search aria-hidden="true" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={secondarySearch}
                  onChange={(event) => setSecondarySearch(event.target.value)}
                  placeholder="Search pages..."
                  className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-[13px] text-slate-800 outline-none placeholder:text-slate-500 focus:border-slate-500 focus:ring-2 focus:ring-slate-100"
                />
              </label>
              <nav aria-label="Workspace pages" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
                {filteredSecondaryNavigation.map(({ href, label, icon, children = [] }) => {
                  const Icon = typeof icon === "string" ? portalNavigationIcons[icon] : icon;
                  const active = isNavigationActive(href) || children.some((child) => isNavigationActive(child.href));
                  return (
                    <div key={href}>
                      <Link
                        href={navHref(href)}
                        onClick={() => setActiveAnchor("")}
                        aria-current={active && isNavigationActive(href) ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2 rounded-md px-2 py-2 text-sm transition",
                          active ? "bg-slate-100 font-semibold text-slate-950" : "text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        <Icon size={16} aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </Link>
                      {children.length > 0 && (
                        <div className="ml-5 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2">
                          {children.map((child) => {
                            const childActive = isNavigationActive(child.href);
                            return (
                              <Link
                                key={child.href}
                                href={navHref(child.href)}
                                onClick={() => setActiveAnchor("")}
                                aria-current={childActive ? "page" : undefined}
                                className={cn(
                                  "block rounded-md px-2 py-1.5 text-xs transition",
                                  childActive ? "bg-slate-100 font-semibold text-slate-950" : "text-slate-600 hover:bg-slate-50",
                                )}
                              >
                                {child.label}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!filteredSecondaryNavigation.length && <p className="px-2 py-3 text-xs text-slate-500">No matching pages.</p>}
              </nav>
            </div>
          ) : null}
        </aside>
      )}
      {systemWorkspace && mobileNavigation && (
        <nav
          aria-label="Teacher quick navigation"
          className={cn(
            "teacher-mobile-bottom-navigation print:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[35] flex items-stretch justify-around rounded-2xl border border-slate-200 bg-white px-2 py-1.5 shadow-lg transition-[left,right,width] duration-300 ease-out motion-reduce:transition-none lg:hidden",
            mobileNavigationCollapsed ? "left-3 right-auto w-16" : "inset-x-3",
          )}
        >
          {mobileNavigation.map(({ href, label, icon }, index) => {
            if (mobileNavigationCollapsed && index > 0) return null;
            const Icon = typeof icon === "string" ? portalNavigationIcons[icon] : icon;
            const active = isNavigationActive(href) ||
              label === "Exams" && navigation.some((item) =>
                item.label === "Examinations" && item.children?.some((child) => isNavigationActive(child.href)),
              );
            if (mobileNavigationCollapsed) {
              return (
                <button
                  key={label}
                  type="button"
                  aria-label="Show mobile navigation"
                  aria-expanded={false}
                  title="Show mobile navigation"
                  onClick={() => setMobileNavigationCollapsed(false)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-white/70 hover:text-slate-900"
                >
                  <Icon size={22} aria-hidden="true" />
                </button>
              );
            }
            return (
              <Link
                key={label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold leading-tight",
                  active ? "text-slate-950" : "text-slate-500 hover:text-slate-900",
                )}
              >
                <Icon size={21} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                <span className="max-w-full truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
