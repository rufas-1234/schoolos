import Link from "next/link";
import { ArrowRight, BadgeDollarSign, Building2, CircleCheck, KeyRound, Layers3, Palette, Settings2, ShieldCheck } from "lucide-react";
import { requirePlatformAdmin } from "@/lib/platform-access";

export const dynamic = "force-dynamic";

const configurationAreas = [
  {
    title: "School workspaces",
    description: "Review school records, edit workspace details, archive old workspaces, and restore or permanently delete items from Deleted.",
    href: "/platform/schools",
    action: "Manage workspaces",
    icon: Building2,
    tone: "bg-violet-50 text-violet-700",
  },
  {
    title: "Onboarding and approvals",
    description: "Review new school applications and approve or reject access to the platform.",
    href: "/platform/schools?status=pending#workspace-list",
    action: "Review applications",
    icon: CircleCheck,
    tone: "bg-emerald-50 text-emerald-700",
  },
  {
    title: "SchoolOS branding",
    description: "Upload the product logo shown across SchoolOS. School workspaces keep their own separate logos.",
    href: "/platform/branding",
    action: "Manage logo",
    icon: Palette,
    tone: "bg-fuchsia-50 text-fuchsia-700",
  },
  {
    title: "Plans and modules",
    description: "Configure subscription plan names, pricing, limits, currencies, and included modules.",
    href: "/platform/plans",
    action: "Configure plans",
    icon: Layers3,
    tone: "bg-sky-50 text-sky-700",
  },
  {
    title: "Subscriptions and billing",
    description: "Assign plans to approved schools, issue invoices, and record confirmed payments.",
    href: "/platform/subscriptions",
    action: "Manage billing",
    icon: BadgeDollarSign,
    tone: "bg-amber-50 text-amber-700",
  },
  {
    title: "Account access",
    description: "Find a member login, update recovery credentials, and issue account setup links.",
    href: "/platform/accounts",
    action: "Manage accounts",
    icon: KeyRound,
    tone: "bg-rose-50 text-rose-700",
  },
];

export default async function PlatformConfigurePage() {
  await requirePlatformAdmin();

  return <main className="min-h-[calc(100vh-76px)] bg-slate-50 px-4 py-7 text-slate-900 sm:px-7">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Settings2 size={23}/></span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-violet-700">SchoolOS platform</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Configure school platforms</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Manage workspace onboarding, approvals, subscription plans, billing, and member access from one place. Each card opens the live platform controls for that area.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {configurationAreas.map(({ title, description, href, action, icon: Icon, tone }) => <Link key={title} href={href} className="group flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-violet-300 sm:p-6">
          <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}><Icon size={20}/></span>
          <h2 className="mt-5 text-lg font-bold text-slate-900">{title}</h2>
          <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{description}</p>
          <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-violet-700">{action}<ArrowRight size={16} className="transition-transform group-hover:translate-x-1"/></span>
        </Link>)}
      </div>

      <aside className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600 shadow-sm">
        <ShieldCheck size={19} className="mt-0.5 shrink-0 text-violet-700"/>
        <p>Configuration actions are permission-restricted to platform administrators. Changes to a school’s workspace, plan, or access are managed from the linked pages and recorded by those controls.</p>
      </aside>
    </div>
  </main>;
}
