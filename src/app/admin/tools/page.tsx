import Link from "next/link";
import {
  ArrowUpRight,
  FileSpreadsheet,
  FileText,
  Palette,
  Printer,
  Settings2,
} from "lucide-react";
import { requireSchoolPermission } from "@/lib/access-control";

export default async function ToolsPage() {
  const context = await requireSchoolPermission([
    "school.settings.manage",
    "students.view",
    "students.create",
    "staff.manage",
    "fees.manage",
    "payments.record",
  ]);
  const permissions = new Set(context.grantedPermissions);
  const canManagePrint = permissions.has("school.settings.manage");
  const canUseDataTools = [
    "school.settings.manage",
    "students.view",
    "students.create",
    "staff.manage",
    "fees.manage",
    "payments.record",
  ].some((permission) => permissions.has(permission));
  const cards = [
    ...(canManagePrint ? [
      {
        href: "/admin/tools/sidebar-appearance",
        title: "Sidebar Appearance",
        description: "Choose a sidebar color preset, or return to the plain white appearance.",
        icon: Palette,
      },
      {
        href: "/admin/tools/print-settings",
        title: "Print Settings",
        description: "Set paper size, orientation, margins, and whether the school logo appears in headers or footers.",
        icon: Settings2,
      },
      {
        href: "/admin/tools/print-formats",
        title: "Print Format Builder",
        description: "Create reusable layouts for general reports, fee documents, and student records.",
        icon: Printer,
      },
      {
        href: "/admin/tools/print-headings",
        title: "Print Headings",
        description: "Create school headings and subtitles for printable records.",
        icon: FileText,
      },
    ] : []),
    ...(canUseDataTools ? [{
      href: "/admin/tools/import-export",
      title: "Import / Export Data",
      description: "Import student CSV files and export school-scoped records.",
      icon: FileSpreadsheet,
    }] : []),
  ];

  return (
    <main className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-violet-700">Workspace</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Tools</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Customize the workspace sidebar, configure printing, and manage school data import and export.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href}
            className="group flex min-w-0 items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-violet-200 hover:shadow-md">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <Icon size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-slate-900">{title}</span>
              <span className="mt-1 block text-sm leading-6 text-slate-500">{description}</span>
            </span>
            <ArrowUpRight size={17} className="shrink-0 text-slate-400 transition group-hover:text-violet-700" aria-hidden="true" />
          </Link>
        ))}
      </div>
      {cards.length === 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Your account does not have permission to use these tools.
        </p>
      )}
    </main>
  );
}
