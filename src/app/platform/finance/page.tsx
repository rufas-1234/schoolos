import { and, asc, desc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { ArrowUpRight, Building2, CreditCard, Layers3, Wallet } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { db } from "@/db";
import { schools, schoolSubscriptions, subscriptionInvoices, subscriptionPlans } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/platform-access";
import { PlatformAutoFilters } from "../platform-auto-filters";

export const dynamic = "force-dynamic";

type SearchParams = { search?: string | string[]; period?: string | string[] };
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? "" : value ?? "";
const dateLabel = (date: Date | null) => date ? new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date) : "—";
const moduleLabel = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function Metric({ label, value, detail, icon: Icon }: { label: string; value: string | number; detail: string; icon: typeof Wallet }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-4"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><Icon size={19}/></span></div></article>;
}

export default async function PlatformFinancePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const search = first(params.search).trim().slice(0, 100).toLocaleLowerCase();
  const period = ["month", "year", "all"].includes(first(params.period)) ? first(params.period) : "year";
  const now = new Date();
  const periodStart = period === "month" ? new Date(now.getFullYear(), now.getMonth(), 1) : period === "year" ? new Date(now.getFullYear(), 0, 1) : null;

  const [invoices, schoolRows, subscriptions] = await Promise.all([
    db.select({ id: subscriptionInvoices.id, schoolId: schools.id, school: schools.name, invoice: subscriptionInvoices.invoiceNumber, amount: subscriptionInvoices.amount, currency: subscriptionInvoices.currency, status: subscriptionInvoices.status, paidAt: subscriptionInvoices.paidAt, dueAt: subscriptionInvoices.dueAt, createdAt: subscriptionInvoices.createdAt, periodStart: subscriptionInvoices.periodStart, periodEnd: subscriptionInvoices.periodEnd, paymentMethod: subscriptionInvoices.paymentMethod, paymentReference: subscriptionInvoices.paymentReference })
      .from(subscriptionInvoices).innerJoin(schools, eq(schools.id, subscriptionInvoices.schoolId))
      .where(eq(schools.isPracticeWorkspace, false)).orderBy(desc(subscriptionInvoices.paidAt), desc(subscriptionInvoices.createdAt)),
    db.select({ id: schools.id, name: schools.name, status: schools.status, archivedAt: schools.archivedAt, deletedAt: schools.deletedAt, practice: schools.isPracticeWorkspace })
      .from(schools).where(and(eq(schools.isPracticeWorkspace, false), isNull(schools.deletedAt))).orderBy(asc(schools.name)),
    db.select({ schoolId: schools.id, school: schools.name, schoolStatus: schools.status, plan: subscriptionPlans.name, currency: subscriptionPlans.currency, interval: subscriptionPlans.billingInterval, status: schoolSubscriptions.status, modules: subscriptionPlans.includedModules })
      .from(schoolSubscriptions).innerJoin(schools, eq(schools.id, schoolSubscriptions.schoolId)).innerJoin(subscriptionPlans, eq(subscriptionPlans.id, schoolSubscriptions.planId))
      .where(and(eq(schools.isPracticeWorkspace, false), isNull(schools.deletedAt))),
  ]);

  const includedSchools = schoolRows.filter((school) => school.status === "active" && !school.archivedAt && !school.deletedAt);
  const activeSubscriptions = subscriptions.filter((item) => item.schoolStatus === "active" && ["active", "trialing", "pending_payment"].includes(item.status));
  const modulesBySchool = new Map<number, Set<string>>();
  for (const subscription of activeSubscriptions) {
    const modules = modulesBySchool.get(subscription.schoolId) ?? new Set<string>();
    for (const module of subscription.modules ?? []) modules.add(module);
    modulesBySchool.set(subscription.schoolId, modules);
  }
  const allEnabledModules = new Set([...modulesBySchool.values()].flatMap((modules) => [...modules]));
  const visibleInvoices = invoices.filter((invoice) => {
    const inPeriod = !periodStart || (invoice.status === "paid" ? Boolean(invoice.paidAt && invoice.paidAt >= periodStart) : invoice.createdAt >= periodStart);
    const matchesSearch = !search || `${invoice.school} ${invoice.invoice} ${invoice.currency} ${invoice.status} ${invoice.paymentReference ?? ""} ${invoice.paymentMethod ?? ""}`.toLocaleLowerCase().includes(search);
    return inPeriod && matchesSearch;
  });
  const paidInvoices = visibleInvoices.filter((invoice) => invoice.status === "paid");
  const outstandingInvoices = visibleInvoices.filter((invoice) => invoice.status === "open");
  const totals = (items: typeof visibleInvoices) => {
    const result = new Map<string, number>();
    for (const item of items) result.set(item.currency, (result.get(item.currency) ?? 0) + Number(item.amount));
    return [...result.entries()].sort(([left], [right]) => left.localeCompare(right));
  };
  const currencyLabel = (entries: Array<[string, number]>) => entries.length ? entries.map(([currency, amount]) => `${currency} ${amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(" · ") : "—";
  const collectedTotals = totals(paidInvoices);
  const outstandingTotals = totals(outstandingInvoices);
  const schoolRevenue = new Map<string, { school: string; currency: string; amount: number; invoices: number }>();
  for (const invoice of paidInvoices) {
    const key = `${invoice.schoolId}:${invoice.currency}`;
    const current = schoolRevenue.get(key) ?? { school: invoice.school, currency: invoice.currency, amount: 0, invoices: 0 };
    current.amount += Number(invoice.amount);
    current.invoices += 1;
    schoolRevenue.set(key, current);
  }
  const revenueRows = [...schoolRevenue.values()].sort((a, b) => b.amount - a.amount);
  const subscriptionsBySchool = new Map(activeSubscriptions.map((item) => [item.schoolId, item]));
  const periodLabel = period === "all" ? "All time" : period === "month" ? now.toLocaleDateString("en", { month: "long", year: "numeric" }) : String(now.getFullYear());

  return <main className="min-h-[calc(100vh-76px)] bg-slate-50 px-4 py-7 text-slate-900 dark:bg-slate-50 dark:text-slate-900 sm:px-7"><div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-widest text-violet-700">SchoolOS platform</p><h1 className="mt-2 text-3xl font-bold tracking-tight">School finance</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Track confirmed subscription revenue, outstanding invoices, and the school systems and modules currently supported.</p></div><div className="flex flex-wrap items-center gap-2"><Link href="/platform/subscriptions" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Manage billing <ArrowUpRight size={16}/></Link><PrintButton targetId="platform-finance-report" label="Print finance report" pageOrientation="landscape"/></div></header>
    <PlatformAutoFilters action="/platform/finance#finance-report" search={first(params.search).trim()} searchPlaceholder="Search school, invoice, or payment reference" selects={[{ name: "period", label: "Revenue period", value: period, options: [{ value: "month", label: "This month" }, { value: "year", label: "This year" }, { value: "all", label: "All time" }] }]} suggestions={[...new Set(invoices.flatMap((invoice) => [invoice.school, invoice.invoice, invoice.paymentReference ?? ""]).filter(Boolean))]}/>
    <section aria-label="Platform finance summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label={`Collected · ${periodLabel}`} value={currencyLabel(collectedTotals)} detail={`${paidInvoices.length} confirmed payment${paidInvoices.length === 1 ? "" : "s"}`} icon={Wallet}/>
      <Metric label="Outstanding invoices" value={currencyLabel(outstandingTotals)} detail={`${outstandingInvoices.length} open invoice${outstandingInvoices.length === 1 ? "" : "s"} in this report`} icon={CreditCard}/>
      <Metric label="Active school systems" value={includedSchools.length} detail={`${activeSubscriptions.length} current subscriptions, including trials`} icon={Building2}/>
      <Metric label="Enabled modules" value={allEnabledModules.size} detail={`${modulesBySchool.size} schools with a current subscription`} icon={Layers3}/>
    </section>
    <section id="finance-report" className="space-y-6">
      <div id="finance-report-heading" className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">SchoolOS platform · finance</p><h2 className="mt-2 text-xl font-bold">Subscription revenue report</h2><p className="mt-1 text-sm text-slate-600">Period: {periodLabel} · Generated {dateLabel(now)}</p><p className="mt-2 text-xs text-slate-500">Revenue includes only invoices confirmed as paid. Currency totals are kept separate.</p></div>
      <div className="grid gap-6 xl:grid-cols-2">
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-200 p-5"><h2 className="text-lg font-bold">Collected revenue by currency</h2><p className="mt-1 text-sm text-slate-500">Confirmed payments received in {periodLabel.toLocaleLowerCase()}.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Currency</th><th className="px-5 py-3 text-right">Collected</th><th className="px-5 py-3 text-right">Payments</th></tr></thead><tbody className="divide-y divide-slate-100">{collectedTotals.map(([currency, amount]) => <tr key={currency}><td className="px-5 py-3 font-semibold">{currency}</td><td className="px-5 py-3 text-right tabular-nums">{amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td className="px-5 py-3 text-right">{paidInvoices.filter((invoice) => invoice.currency === currency).length}</td></tr>)}{!collectedTotals.length && <tr><td colSpan={3} className="px-5 py-8 text-center text-slate-500">No confirmed payments for this period.</td></tr>}</tbody></table></div></article>
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-200 p-5"><h2 className="text-lg font-bold">School systems and modules</h2><p className="mt-1 text-sm text-slate-500">Current plan coverage for approved, active schools.</p></div><div className="max-h-[360px] overflow-auto"><table className="w-full min-w-[500px] text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">School</th><th className="px-5 py-3">Plan</th><th className="px-5 py-3">Subscription</th><th className="px-5 py-3">Modules</th></tr></thead><tbody className="divide-y divide-slate-100">{includedSchools.map((school) => { const subscription = subscriptionsBySchool.get(school.id); const modules = modulesBySchool.get(school.id) ?? new Set<string>(); return <tr key={school.id}><td className="px-5 py-3 font-semibold">{school.name}</td><td className="px-5 py-3">{subscription?.plan ?? "No plan"}</td><td className="px-5 py-3 capitalize">{subscription?.status.replaceAll("_", " ") ?? "Unassigned"}</td><td className="px-5 py-3">{modules.size ? `${modules.size} · ${[...modules].map(moduleLabel).join(", ")}` : "No enabled modules"}</td></tr>; })}{!includedSchools.length && <tr><td colSpan={4} className="px-5 py-8 text-center text-slate-500">No active school workspaces.</td></tr>}</tbody></table></div></article>
      </div>
      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-200 p-5"><h2 className="text-lg font-bold">Revenue by school</h2><p className="mt-1 text-sm text-slate-500">Paid invoice totals within the selected period, grouped by school and currency.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">School</th><th className="px-5 py-3">Currency</th><th className="px-5 py-3 text-right">Payments</th><th className="px-5 py-3 text-right">Collected</th></tr></thead><tbody className="divide-y divide-slate-100">{revenueRows.map((row) => <tr key={`${row.school}:${row.currency}`}><td className="px-5 py-3 font-semibold">{row.school}</td><td className="px-5 py-3">{row.currency}</td><td className="px-5 py-3 text-right">{row.invoices}</td><td className="px-5 py-3 text-right tabular-nums">{row.amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td></tr>)}{!revenueRows.length && <tr><td colSpan={4} className="px-5 py-8 text-center text-slate-500">No school revenue matches this report.</td></tr>}</tbody></table></div></article>
      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-200 p-5"><h2 className="text-lg font-bold">Invoice report</h2><p className="mt-1 text-sm text-slate-500">{visibleInvoices.length} matching invoices · paid and open balances are clearly identified.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">School</th><th className="px-5 py-3">Invoice</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Payment reference</th><th className="px-5 py-3">Date</th><th className="px-5 py-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleInvoices.map((invoice) => <tr key={invoice.id}><td className="px-5 py-3 font-semibold">{invoice.school}</td><td className="px-5 py-3">{invoice.invoice}</td><td className="px-5 py-3 capitalize">{invoice.status}</td><td className="px-5 py-3">{invoice.paymentReference ?? "—"}</td><td className="px-5 py-3">{invoice.status === "paid" ? dateLabel(invoice.paidAt) : `Due ${dateLabel(invoice.dueAt)}`}</td><td className="px-5 py-3 text-right tabular-nums">{invoice.currency} {Number(invoice.amount).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td></tr>)}{!visibleInvoices.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">No invoices match these filters.</td></tr>}</tbody></table></div></article>
      <footer className="platform-finance-print-footer hidden" aria-label="SchoolOS report footer"><span><strong>SchoolOS Platform</strong><br/>Confidential finance report · System generated</span><span className="platform-finance-print-footer-note">Generated {dateLabel(now)}<br/>Paid totals use confirmed invoices; currencies are not converted.</span></footer>
    </section>
    <p className="text-xs text-slate-500">Invoice management and payment confirmation are handled in <Link href="/platform/subscriptions" className="font-semibold text-violet-700 hover:underline">Subscriptions &amp; billing</Link>.</p>
  </div></main>;
}
