import Link from "next/link";
import { and, asc, count, eq, gte, inArray, like, lte, or, sql, sum } from "drizzle-orm";
import { notFound } from "next/navigation";
import { formatCalendarDateLabel } from "@/lib/school-date";
import { db } from "@/db";
import {
  chartOfAccounts,
  generalLedgerEntries,
  generalLedgerLines,
  schoolBudgetLines,
  schoolBudgets,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { parseCostMinorUnits } from "@/lib/inventory-policy";
import { actualAmountMinorUnits, budgetVarianceMinorUnits, type BudgetAccountType } from "@/lib/budget-policy";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { DownloadCsv } from "@/components/download-csv";
import { PrintButton } from "@/components/print-button";
import {
  AddBudgetLineForm,
  ApproveBudgetForm,
  ArchiveBudgetForm,
  DeleteBudgetLineForm,
  DeleteDraftBudgetForm,
  UpdateBudgetLineForm,
} from "../budget-forms";

export const dynamic = "force-dynamic";

type SearchParams = {
  search?: string | string[];
  accountType?: string | string[];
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

function moneyMinor(value: string): bigint {
  const parsed = parseCostMinorUnits(value);
  if (parsed === null) throw new Error("Stored budget amount is invalid.");
  return parsed;
}

function formatMoney(minor: bigint, currency: string): string {
  return new Intl.NumberFormat("en", { style: "currency", currency })
    .format(Number(minor) / 100);
}

function accountType(value: string): BudgetAccountType {
  if (value === "income" || value === "expense") return value;
  throw new Error("A budget line is not linked to an income or expense account.");
}

export default async function BudgetDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const context = await requireSchoolPermission("accounts.manage");
  const [{ publicId }, query] = await Promise.all([params, searchParams]);
  const [budget] = await db.select({
    id: schoolBudgets.id,
    publicId: schoolBudgets.publicId,
    name: schoolBudgets.name,
    startDate: schoolBudgets.startDate,
    endDate: schoolBudgets.endDate,
    currency: schoolBudgets.currency,
    status: schoolBudgets.status,
    approvedAt: schoolBudgets.approvedAt,
    archivedAt: schoolBudgets.archivedAt,
  }).from(schoolBudgets).where(and(
    eq(schoolBudgets.schoolId, context.schoolId),
    eq(schoolBudgets.publicId, publicId),
  )).limit(1);
  if (!budget) notFound();

  const search = first(query.search)?.trim().slice(0, 120) ?? "";
  const requestedAccountType = first(query.accountType);
  const selectedAccountType = requestedAccountType === "income" || requestedAccountType === "expense"
    ? requestedAccountType
    : "all";
  const invalidAccountType = Boolean(requestedAccountType) &&
    requestedAccountType !== "all" && selectedAccountType === "all";
  const searchPattern = patternFor(search.toLocaleLowerCase());
  const pageSize = parsePageSize(query.pageSize);
  const requestedPageNumber = requestedPage(first(query.page));
  const allLines = await db.select({
    id: schoolBudgetLines.id,
    accountId: schoolBudgetLines.accountId,
    amount: schoolBudgetLines.amount,
    note: schoolBudgetLines.note,
    accountCode: chartOfAccounts.code,
    accountName: chartOfAccounts.name,
    accountType: chartOfAccounts.accountType,
  }).from(schoolBudgetLines)
    .innerJoin(chartOfAccounts, and(
      eq(chartOfAccounts.id, schoolBudgetLines.accountId),
      eq(chartOfAccounts.schoolId, context.schoolId),
    ))
    .where(and(
      eq(schoolBudgetLines.schoolId, context.schoolId),
      eq(schoolBudgetLines.budgetId, budget.id),
    ))
    .orderBy(asc(chartOfAccounts.accountType), asc(chartOfAccounts.code));

  const activeAccounts = await db.select({
    id: chartOfAccounts.id,
    code: chartOfAccounts.code,
    name: chartOfAccounts.name,
    accountType: chartOfAccounts.accountType,
  }).from(chartOfAccounts).where(and(
    eq(chartOfAccounts.schoolId, context.schoolId),
    eq(chartOfAccounts.status, "active"),
    or(eq(chartOfAccounts.accountType, "income"), eq(chartOfAccounts.accountType, "expense")),
  )).orderBy(asc(chartOfAccounts.accountType), asc(chartOfAccounts.code));

  const actualRows = allLines.length ? await db.select({
    accountId: generalLedgerLines.accountId,
    debitTotal: sum(generalLedgerLines.debitAmount),
    creditTotal: sum(generalLedgerLines.creditAmount),
  }).from(generalLedgerLines)
    .innerJoin(generalLedgerEntries, and(
      eq(generalLedgerEntries.id, generalLedgerLines.entryId),
      eq(generalLedgerEntries.schoolId, context.schoolId),
    ))
    .where(and(
      eq(generalLedgerLines.schoolId, context.schoolId),
      inArray(generalLedgerLines.accountId, [...new Set(allLines.map((line) => line.accountId))]),
      eq(generalLedgerEntries.currency, budget.currency),
      gte(generalLedgerEntries.postingDate, budget.startDate),
      lte(generalLedgerEntries.postingDate, budget.endDate),
    ))
    .groupBy(generalLedgerLines.accountId) : [];
  const actualByAccount = new Map(actualRows.map((row) => {
    const accountLine = allLines.find((line) => line.accountId === row.accountId);
    if (!accountLine) throw new Error("A ledger actual was returned for an account outside this budget.");
    const debit = moneyMinor(row.debitTotal ?? "0");
    const credit = moneyMinor(row.creditTotal ?? "0");
    return [row.accountId, actualAmountMinorUnits(accountType(accountLine.accountType), debit, credit)] as const;
  }));
  const totals = allLines.reduce((result, line) => {
    const type = accountType(line.accountType);
    const planned = moneyMinor(line.amount);
    const actual = actualByAccount.get(line.accountId) ?? BigInt(0);
    if (type === "expense") {
      result.expenseBudget += planned;
      result.expenseActual += actual;
    } else {
      result.incomeBudget += planned;
      result.incomeActual += actual;
    }
    return result;
  }, {
    expenseBudget: BigInt(0),
    expenseActual: BigInt(0),
    incomeBudget: BigInt(0),
    incomeActual: BigInt(0),
  });
  const filters = [
    eq(schoolBudgetLines.schoolId, context.schoolId),
    eq(schoolBudgetLines.budgetId, budget.id),
    ...(selectedAccountType !== "all" ? [eq(chartOfAccounts.accountType, selectedAccountType)] : []),
    ...(invalidAccountType ? [eq(chartOfAccounts.accountType, "__invalid__")] : []),
    ...(search ? [or(
      like(sql`lower(${chartOfAccounts.code})`, searchPattern),
      like(sql`lower(${chartOfAccounts.name})`, searchPattern),
      like(sql`lower(${chartOfAccounts.accountType})`, searchPattern),
      like(sql`lower(${schoolBudgetLines.note})`, searchPattern),
    )] : []),
  ];
  const condition = and(...filters);
  const [countRow] = await db.select({ total: count() })
    .from(schoolBudgetLines)
    .innerJoin(chartOfAccounts, and(
      eq(chartOfAccounts.id, schoolBudgetLines.accountId),
      eq(chartOfAccounts.schoolId, context.schoolId),
    ))
    .where(condition);
  const totalRows = countRow?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(requestedPageNumber, pageCount);
  const visibleLines = await db.select({
    id: schoolBudgetLines.id,
    accountId: schoolBudgetLines.accountId,
    amount: schoolBudgetLines.amount,
    note: schoolBudgetLines.note,
    accountCode: chartOfAccounts.code,
    accountName: chartOfAccounts.name,
    accountType: chartOfAccounts.accountType,
  }).from(schoolBudgetLines)
    .innerJoin(chartOfAccounts, and(
      eq(chartOfAccounts.id, schoolBudgetLines.accountId),
      eq(chartOfAccounts.schoolId, context.schoolId),
    ))
    .where(condition)
    .orderBy(asc(chartOfAccounts.accountType), asc(chartOfAccounts.code))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams({ pageSize: String(pageSize), page: String(nextPage) });
    if (search) params.set("search", search);
    if (selectedAccountType !== "all") params.set("accountType", selectedAccountType);
    return `/admin/accounts/budgets/${budget.publicId}?${params.toString()}`;
  };
  const csvRows = allLines.map((line) => {
    const type = accountType(line.accountType);
    const planned = moneyMinor(line.amount);
    const actual = actualByAccount.get(line.accountId) ?? BigInt(0);
    return [
      line.accountCode,
      line.accountName,
      type,
      formatMoney(planned, budget.currency),
      formatMoney(actual, budget.currency),
      formatMoney(budgetVarianceMinorUnits(type, planned, actual), budget.currency),
      line.note ?? "",
    ];
  });

  return (
    <main className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-violet-700">Finance · Accounts · Budgets</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">{budget.name}</h1>
        <p className="mt-2 text-sm text-slate-600">
          {formatCalendarDateLabel(budget.startDate)} to {formatCalendarDateLabel(budget.endDate)} · {budget.currency} · actuals from posted ledger entries
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/accounts/budgets" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
          ← All budgets
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {budget.status === "draft" && <DeleteDraftBudgetForm budgetPublicId={budget.publicId} />}
          {budget.status === "approved" && <ArchiveBudgetForm budgetPublicId={budget.publicId} />}
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${budget.status === "approved" ? "bg-emerald-50 text-emerald-700" : budget.status === "archived" ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-800"}`}>
            {budget.status}
            {budget.approvedAt ? ` · approved ${new Date(budget.approvedAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}` : ""}
            {budget.archivedAt ? ` · archived ${new Date(budget.archivedAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}` : ""}
          </span>
        </div>
      </div>

      <section aria-label="Budget summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Expense budget",
            budget: totals.expenseBudget,
            actual: totals.expenseActual,
            variance: budgetVarianceMinorUnits("expense", totals.expenseBudget, totals.expenseActual),
            actualLabel: "Spent",
            varianceLabel: "Remaining",
          },
          {
            label: "Income budget",
            budget: totals.incomeBudget,
            actual: totals.incomeActual,
            variance: budgetVarianceMinorUnits("income", totals.incomeBudget, totals.incomeActual),
            actualLabel: "Received",
            varianceLabel: "Above target",
          },
        ].map((summary) => (
          <article key={summary.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{summary.label}</p>
            <p className="mt-2 text-lg font-bold text-slate-900">{formatMoney(summary.budget, budget.currency)}</p>
            <p className="mt-2 text-sm text-slate-600">{summary.actualLabel}: <strong>{formatMoney(summary.actual, budget.currency)}</strong></p>
            <p className={`mt-1 text-sm ${summary.variance >= BigInt(0) ? "text-emerald-700" : "text-rose-700"}`}>
              {summary.varianceLabel}: <strong>{formatMoney(summary.variance, budget.currency)}</strong>
            </p>
          </article>
        ))}
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Allocated accounts</p>
          <p className="mt-2 text-lg font-bold text-slate-900">{allLines.length}</p>
          <p className="mt-1 text-sm text-slate-500">Income and expense targets</p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Approval</p>
          <p className="mt-2 text-lg font-bold capitalize text-slate-900">{budget.status}</p>
          <p className="mt-1 text-sm text-slate-500">Budget allocations are immutable after approval.</p>
        </article>
      </section>

      {budget.status === "draft" && activeAccounts.length ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Add an allocation</h2>
            <p className="mt-1 text-sm text-slate-600">Choose an income or expense account and set its total target for this period.</p>
          </div>
          <AddBudgetLineForm
            budgetPublicId={budget.publicId}
            accounts={activeAccounts.map((account) => ({
              value: String(account.id),
              label: `${account.code} · ${account.name}`,
              accountType: accountType(account.accountType),
            }))}
          />
        </section>
      ) : budget.status === "draft" ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Add an active income or expense account to the{" "}
          <Link href="/admin/accounts?section=chart" className="font-semibold underline">chart of accounts</Link>
          {" "}before adding budget allocations.
        </p>
      ) : (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
          This budget is read-only. Actuals continue to reflect posted general-ledger activity in the budget period.
        </p>
      )}

      {budget.status === "draft" && (allLines.length ? (
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Approve budget</h2>
            <p className="mt-1 text-sm text-slate-600">Approval locks allocations and prevents another approved budget overlapping the same period and currency.</p>
          </div>
          <ApproveBudgetForm budgetPublicId={budget.publicId} />
        </section>
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Add at least one account allocation before approving this budget.
        </p>
      ))}

      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-sm font-medium text-slate-700">
          Search allocations
          <input type="search" name="search" defaultValue={search} placeholder="Account code, name, or note"
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Account type
          <select name="accountType" defaultValue={selectedAccountType}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">Income and expenses</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
          </select>
        </label>
        <div className="flex items-end gap-2 print:hidden">
          <DownloadCsv
            fileName={`schoolos-budget-${budget.startDate}-to-${budget.endDate}.csv`}
            headers={["Account code", "Account", "Type", "Budget", "Actual", "Variance", "Note"]}
            rows={csvRows}
          />
          <PrintButton label="Print budget" targetId="budget-report" />
        </div>
      </SmartFilterForm>

      {invalidAccountType && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The selected account type is not valid.
        </p>
      )}

      <section id="budget-report" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <header className="print-report-heading p-5">
          <p className="print-report-kicker">Finance · Accounts</p>
          <h2>{budget.name}</h2>
          <p>{formatCalendarDateLabel(budget.startDate)} to {formatCalendarDateLabel(budget.endDate)} · {budget.currency} · {totalRows} allocations</p>
        </header>
        {visibleLines.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-[1150px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Budget</th>
                  <th className="px-4 py-3 text-right">Actual</th>
                  <th className="px-4 py-3 text-right">Variance</th>
                  <th className="px-4 py-3">Allocation details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleLines.map((line) => {
                  const type = accountType(line.accountType);
                  const planned = moneyMinor(line.amount);
                  const actual = actualByAccount.get(line.accountId) ?? BigInt(0);
                  const variance = budgetVarianceMinorUnits(type, planned, actual);
                  return (
                    <tr key={line.id} className="align-top">
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900">{line.accountCode} · {line.accountName}</span>
                        {line.note && <span className="mt-1 block text-xs text-slate-500">{line.note}</span>}
                      </td>
                      <td className="px-4 py-3 capitalize">{type}</td>
                      <td className="px-4 py-3 text-right font-medium">{formatMoney(planned, budget.currency)}</td>
                      <td className="px-4 py-3 text-right">{formatMoney(actual, budget.currency)}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${variance >= BigInt(0) ? "text-emerald-700" : "text-rose-700"}`}>
                        {formatMoney(variance, budget.currency)}
                      </td>
                      <td className="px-4 py-3">
                        {budget.status === "draft" ? (
                          <div className="space-y-3">
                            <UpdateBudgetLineForm
                              budgetPublicId={budget.publicId}
                              lineId={line.id}
                              amount={line.amount}
                              note={line.note}
                            />
                            <DeleteBudgetLineForm budgetPublicId={budget.publicId} lineId={line.id} />
                          </div>
                        ) : (
                          <span className="text-slate-500">{line.note || "—"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-7 text-center text-sm text-slate-500">No allocations match these filters.</p>
        )}
        <TablePagination ariaLabel="Budget allocations" currentPage={page} pageSize={pageSize}
          totalRows={totalRows} hrefForPage={pageHref} />
      </section>
    </main>
  );
}
