"use client";

import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  CircleDollarSign,
  GraduationCap,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

type Category = "school" | "people" | "finance";
type Filter = Category | "all";

type Workspace = {
  id: string;
  title: string;
  description: string;
  href: string;
  category: Category;
  icon: LucideIcon;
};

const categoryLabels: Record<Category, string> = {
  school: "School",
  people: "People",
  finance: "Finance",
};

export function SchoolLaunchpad({
  schoolName,
  schoolLogo,
  schoolMonogram,
  canManageFees,
  canRecordPayments,
  canViewExams,
  examsHref,
}: {
  schoolName: string;
  schoolLogo: string | null;
  schoolMonogram: string;
  canManageFees: boolean;
  canRecordPayments: boolean;
  canViewExams: boolean;
  examsHref: string;
}) {
  const [activeFilter, setActiveFilter] = useState<Filter>("all");
  const workspaces: Workspace[] = [
    {
      id: "academics",
      title: "Academic structure",
      description: "Manage years, classes, subjects, timetables.",
      href: "/admin/academics/overview",
      category: "school",
      icon: CalendarDays,
    },
    {
      id: "students",
      title: "Student directory",
      description: "Manage student admissions, profiles, and enrollment.",
      href: "/admin/students",
      category: "people",
      icon: GraduationCap,
    },
    {
      id: "staff",
      title: "Staff directory",
      description: "Manage teaching and non-teaching staff.",
      href: "/admin/staff",
      category: "people",
      icon: BriefcaseBusiness,
    },
    {
      id: "profile",
      title: "School profile",
      description: "Update school contact and regional settings.",
      href: "/admin/settings",
      category: "school",
      icon: Settings2,
    },
    ...(canManageFees || canRecordPayments
      ? [{
          id: "fees",
          title: "Fees & payments",
          description: "Manage fee structures, collections, and balances.",
          href: canManageFees ? "/admin/fees" : "/admin/fees/collection",
          category: "finance" as const,
          icon: CircleDollarSign,
        }]
      : []),
    ...(canViewExams
      ? [{
          id: "exams",
          title: "Examinations",
          description: "Manage examinations, marks, and results.",
          href: examsHref,
          category: "school" as const,
          icon: BookOpen,
        }]
      : []),
  ];
  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "All workspaces" },
    { id: "school", label: "School" },
    { id: "people", label: "People" },
    ...(canManageFees || canRecordPayments
      ? [{ id: "finance" as const, label: "Finance" }]
      : []),
  ];
  const visibleWorkspaces = activeFilter === "all"
    ? workspaces
    : workspaces.filter((workspace) => workspace.category === activeFilter);
  return (
    <section
      aria-labelledby="school-launchpad-title"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 sm:size-14">
              {schoolLogo ? (
                <Image
                  src={schoolLogo}
                  unoptimized
                  width={64}
                  height={64}
                  alt={`${schoolName} logo`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-lg font-bold tracking-wide text-slate-800">
                  {schoolMonogram}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Your school workspace
              </p>
              <h2
                id="school-launchpad-title"
                className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg"
              >
                {schoolName}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                School tools, organized in one place.
              </p>
            </div>
          </div>
          <Link
            href="/admin/settings"
            className="group inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:text-sm"
          >
            School settings
            <ArrowUpRight
              size={16}
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Workspaces
            </h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Choose a section to get started.
            </p>
          </div>
          <div
            aria-label="Filter workspaces"
            className="flex max-w-full gap-3 overflow-x-auto"
            role="group"
          >
            {filters.map((filter) => {
              const isActive = activeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveFilter(filter.id)}
                  className={`min-h-9 shrink-0 border-b-2 px-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 ${
                    isActive
                      ? "border-blue-700 text-blue-700"
                      : "border-transparent text-slate-500 hover:border-blue-300 hover:text-blue-700"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        <p aria-live="polite" className="sr-only">
          Showing {visibleWorkspaces.length} {visibleWorkspaces.length === 1 ? "workspace" : "workspaces"}
          {activeFilter !== "all" ? ` in ${categoryLabels[activeFilter]}` : ""}.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {visibleWorkspaces.map((workspace) => {
            const Icon = workspace.icon;
            return (
              <Link
                key={workspace.id}
                href={workspace.href}
                className="group flex min-h-28 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition duration-200 hover:border-blue-300 hover:bg-blue-50/30 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:min-h-32 sm:p-4"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center text-blue-700 transition group-hover:text-blue-800">
                  <Icon size={19} strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold text-blue-700 group-hover:text-blue-800 group-hover:underline">
                      {workspace.title}
                    </span>
                    <span className="shrink-0 text-blue-300 transition group-hover:translate-x-0.5 group-hover:text-blue-700">
                      <ArrowRight size={17} />
                    </span>
                  </span>
                  <span className="mt-1.5 block text-xs leading-5 text-slate-500">
                    {workspace.description}
                  </span>
                  <span className="mt-2 block text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                    {categoryLabels[workspace.category]}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
