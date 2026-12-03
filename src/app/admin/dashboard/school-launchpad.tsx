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
  accent: "violet" | "sky" | "emerald" | "amber" | "indigo" | "rose";
};

const categoryLabels: Record<Category, string> = {
  school: "School",
  people: "People",
  finance: "Finance",
};

const accents: Record<Workspace["accent"], { icon: string; glow: string }> = {
  violet: {
    icon: "bg-violet-100 text-violet-700 group-hover:bg-violet-600 group-hover:text-white",
    glow: "from-violet-100/70",
  },
  sky: {
    icon: "bg-sky-100 text-sky-700 group-hover:bg-sky-600 group-hover:text-white",
    glow: "from-sky-100/70",
  },
  emerald: {
    icon: "bg-emerald-100 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white",
    glow: "from-emerald-100/70",
  },
  amber: {
    icon: "bg-amber-100 text-amber-700 group-hover:bg-amber-500 group-hover:text-white",
    glow: "from-amber-100/70",
  },
  indigo: {
    icon: "bg-indigo-100 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white",
    glow: "from-indigo-100/70",
  },
  rose: {
    icon: "bg-rose-100 text-rose-700 group-hover:bg-rose-600 group-hover:text-white",
    glow: "from-rose-100/70",
  },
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
      description: "Years, classes, subjects, and timetables.",
      href: "/admin/academics/overview",
      category: "school",
      icon: CalendarDays,
      accent: "violet",
    },
    {
      id: "students",
      title: "Student directory",
      description: "Admissions, profiles, and enrollment.",
      href: "/admin/students",
      category: "people",
      icon: GraduationCap,
      accent: "sky",
    },
    {
      id: "staff",
      title: "Staff directory",
      description: "Teaching and non-teaching staff.",
      href: "/admin/staff",
      category: "people",
      icon: BriefcaseBusiness,
      accent: "emerald",
    },
    {
      id: "profile",
      title: "School profile",
      description: "Contact details, currency, and timezone.",
      href: "/admin/settings",
      category: "school",
      icon: Settings2,
      accent: "indigo",
    },
    ...(canManageFees || canRecordPayments
      ? [{
          id: "fees",
          title: "Fees & payments",
          description: "Fee structures, collections, and balances.",
          href: canManageFees ? "/admin/fees" : "/admin/fees/collection",
          category: "finance" as const,
          icon: CircleDollarSign,
          accent: "amber" as const,
        }]
      : []),
    ...(canViewExams
      ? [{
          id: "exams",
          title: "Examinations",
          description: "Manage exams, marks, and results.",
          href: examsHref,
          category: "school" as const,
          icon: BookOpen,
          accent: "rose" as const,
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
  const wideGridColumns = workspaces.length >= 6
    ? "2xl:grid-cols-6"
    : workspaces.length === 5
      ? "2xl:grid-cols-5"
      : "2xl:grid-cols-4";

  return (
    <section
      aria-labelledby="school-launchpad-title"
      className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-sm"
    >
      <div className="relative overflow-hidden bg-gradient-to-br from-violet-950 via-indigo-950 to-slate-950 px-5 py-5 text-white sm:px-7 sm:py-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-28 size-72 rounded-full bg-violet-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 right-1/3 size-64 rounded-full bg-sky-400/10 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-white p-1.5 shadow-lg shadow-black/10 sm:size-16">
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
                <span className="text-lg font-bold tracking-wide text-violet-900">
                  {schoolMonogram}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-200">
                Your school workspace
              </p>
              <h2
                id="school-launchpad-title"
                className="truncate text-lg font-bold tracking-tight sm:text-2xl"
              >
                {schoolName}
              </h2>
              <p className="mt-1 text-xs text-indigo-100/75 sm:text-sm">
                Everything your school needs, one click away.
              </p>
            </div>
          </div>
          <Link
            href="/admin/settings"
            className="group inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 text-sm font-semibold text-white backdrop-blur transition hover:border-white/40 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            School settings
            <ArrowUpRight
              size={16}
              className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Where would you like to go?
            </h3>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Choose a workspace to get started.
            </p>
          </div>
          <div
            aria-label="Filter workspaces"
            className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1"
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
                  className={`min-h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 ${
                    isActive
                      ? "bg-white text-violet-800 shadow-sm"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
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
        <div className={`mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 ${wideGridColumns}`}>
          {visibleWorkspaces.map((workspace) => {
            const Icon = workspace.icon;
            const accent = accents[workspace.accent];
            return (
              <Link
                key={workspace.id}
                href={workspace.href}
                className="group relative flex min-h-40 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 transition duration-200 hover:-translate-y-1 hover:border-violet-200 hover:shadow-lg hover:shadow-violet-950/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:min-h-44 sm:p-5"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent.glow} to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100`}
                />
                <span className="relative flex items-start justify-between gap-3">
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl transition duration-200 group-hover:scale-105 ${accent.icon}`}
                  >
                    <Icon size={20} strokeWidth={1.8} />
                  </span>
                  <span className="mt-1 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-violet-700">
                    <ArrowRight size={17} />
                  </span>
                </span>
                <span className="relative mt-4 block text-sm font-bold text-slate-900">
                  {workspace.title}
                </span>
                <span className="relative mt-1.5 block text-xs leading-5 text-slate-500">
                  {workspace.description}
                </span>
                <span className="relative mt-auto pt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                  {categoryLabels[workspace.category]}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
