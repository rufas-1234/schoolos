import Link from "next/link";
import { and, asc, count, desc, eq, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { schoolBudgets, schoolCurrencies, schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { formatCalendarDateLabel } from "@/lib/school-date";
import { CreateBudgetForm } from "./budget-forms";

export const dynamic = "force-dynamic";

type SearchParams = {
  search?: string | string[];
  status?: string | string[];
  currency?: string | string[];
  page?: string | string[];
  pageSize?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function requestedPage(value: string | undefined): number {
  const parsed = value && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(parsed) ? Math.max(1, parsed) : 1;
}

function patternFor(value: string): string {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const context = await requireSchoolPermission("accounts.manage");
  const query = await searchParams;
  const search = first(query.search)?.trim().slice(0, 120) ?? "";
  const pageSize = parsePageSize(query.pageSize);
  const requestedPageNumber = requestedPage(first(query.page));
  const requestedStatus = first(query.status);
  const status = requestedStatus === "draft" || requestedStatus === "approved" || requestedStatus === "archived"
    ? requestedStatus
    : "all";
  const requestedCurrency = first(query.currency);
  const [schoolRows, configuredCurrencies] = await Promise.all([
    db.select({ currency: schools.currency }).from(schools).where(eq(schools.id, context.schoolId)).limit(1),
    db.select({
      code: schoolCurrencies.code,
      name: schoolCurrencies.name,
    }).from(schoolCurrencies).where(eq(schoolCurrencies.schoolId, context.schoolId))
      .orderBy(asc(schoolCurrencies.code)),
  ]);
  const defaultCurrency = schoolRows[0]?.currency ?? "USD";
  const currencies = [
    ...configuredCurrencies.map((currency) => ({ code: currency.code, label: `${currency.code} · ${currency.name}` })),
    ...(!configuredCurrencies.some((currency) => currency.code === defaultCurrency)
      ? [{ code: defaultCurrency, label: defaultCurrency }]
      : []),
  ];
  const selectedCurrency = requestedCurrency && currencies.some((currency) => currency.code === requestedCurrency)
    ? requestedCurrency
    : "all";
  const invalidCurrency = Boolean(requestedCurrency) && selectedCurrency === "all";
  const searchPattern = patternFor(search.toLocaleLowerCase());
  const filters = [
    eq(schoolBudgets.schoolId, context.schoolId),
    ...(status !== "all" ? [eq(schoolBudgets.status, status)] : []),
    ...(requestedStatus && requestedStatus !== "all" && status === "all"
      ? [eq(schoolBudgets.status, "__invalid__")]
      : []),
    ...(selectedCurrency !== "all" ? [eq(schoolBudgets.currency, selectedCurrency)] : []),
    ...(invalidCurrency ? [eq(schoolBudgets.currency, "__invalid__")] : []),
    ...(search ? [or(
      like(sql`lower(${schoolBudgets.name})`, searchPattern),
      like(sql`lower(${schoolBudgets.startDate})`, searchPattern),
      like(sql`lower(${schoolBudgets.endDate})`, searchPattern),
      like(sql`lower(${schoolBudgets.currency})`, searchPattern),
      like(sql`lower(${schoolBudgets.status})`, searchPattern),
    )] : []),
  ];
  const condition = and(...filters);
  const [countRow] = await db.select({ total: count() }).from(schoolBudgets).where(condition);
  const totalRows = countRow?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(requestedPageNumber, pageCount);
  const rows = await db.select({
    publicId: schoolBudgets.publicId,
    name: schoolBudgets.name,
    startDate: schoolBudgets.startDate,
    endDate: schoolBudgets.endDate,
    currency: schoolBudgets.currency,
    status: schoolBudgets.status,
    createdAt: schoolBudgets.createdAt,
  }).from(schoolBudgets)
    .where(condition)
    .orderBy(desc(schoolBudgets.startDate), desc(schoolBudgets.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const thisYear = new Date().toISOString().slice(0, 4);
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams({ pageSize: String(pageSize), page: String(nextPage) });
    if (search) params.set("search", search);
    if (status !== "all") params.set("status", status);
    if (selectedCurrency !== "all") params.set("currency", selectedCurrency);
    return `/admin/accounts/budgets?${params.toString()}`;
  };

  return (
    <main className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-violet-700">Finance · Accounts</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Budgets</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Set income and expense targets by account, approve a period budget, and compare allocations with posted ledger actuals.
        </p>
      </header>

      <Link href="/admin/accounts" className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
        ← Accounts
      </Link>

      <CreateBudgetForm
        currencies={currencies}
        defaultCurrency={defaultCurrency}
        year={thisYear}
      />

      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm font-medium text-slate-700">
          Search
          <input type="search" name="search" defaultValue={search} placeholder="Budget name, period, or status"
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Status
          <select name="status" defaultValue={status}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="approved">Approved</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Currency
          <select name="currency" defaultValue={selectedCurrency}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">All currencies</option>
            {currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.label}</option>)}
          </select>
        </label>
      </SmartFilterForm>

      {(invalidCurrency || (requestedStatus && requestedStatus !== "all" && status === "all")) && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          One or more selected filters are not valid for this school.
        </p>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-semibold text-slate-900">Budget register</h2>
          <p className="mt-1 text-sm text-slate-500">{totalRows} records</p>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Currency</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((budget) => (
                  <tr key={budget.publicId}>
                    <td className="px-4 py-3">
                      <Link href={`/admin/accounts/budgets/${budget.publicId}`}
                        className="font-semibold text-violet-700 hover:underline">
                        {budget.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{formatCalendarDateLabel(budget.startDate)} – {formatCalendarDateLabel(budget.endDate)}</td>
                    <td className="px-4 py-3">{budget.currency}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${budget.status === "approved" ? "bg-emerald-50 text-emerald-700" : budget.status === "archived" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`}>
                        {budget.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{new Date(budget.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-7 text-center text-sm text-slate-500">No budgets match these filters.</p>
        )}
        <TablePagination ariaLabel="Budgets" currentPage={page} pageSize={pageSize}
          totalRows={totalRows} hrefForPage={pageHref} />
      </section>
    </main>
  );
}
