import Link from "next/link";
import { and, asc, count, desc, eq, like, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankReconciliations, schoolBankAccounts } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { formatCalendarDateLabel } from "@/lib/school-date";
import { CreateBankReconciliationForm } from "./reconciliation-forms";

export const dynamic = "force-dynamic";

type SearchParams = {
  search?: string | string[];
  status?: string | string[];
  bankAccountId?: string | string[];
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

export default async function BankReconciliationsPage({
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
  const status = requestedStatus === "draft" || requestedStatus === "completed" ? requestedStatus : "all";
  const requestedBankAccountId = first(query.bankAccountId);
  const bankAccounts = await db.select({
    id: schoolBankAccounts.id,
    accountName: schoolBankAccounts.accountName,
    bankName: schoolBankAccounts.bankName,
    currency: schoolBankAccounts.currency,
    status: schoolBankAccounts.status,
  }).from(schoolBankAccounts)
    .where(eq(schoolBankAccounts.schoolId, context.schoolId))
    .orderBy(asc(schoolBankAccounts.accountName));
  const selectedBankAccount = requestedBankAccountId && /^\d+$/.test(requestedBankAccountId)
    ? bankAccounts.find((account) => account.id === Number(requestedBankAccountId)) ?? null
    : null;
  const invalidBankAccount = Boolean(requestedBankAccountId) && !selectedBankAccount;
  const searchPattern = patternFor(search.toLocaleLowerCase());
  const filters = [
    eq(bankReconciliations.schoolId, context.schoolId),
    ...(status !== "all" ? [eq(bankReconciliations.status, status)] : []),
    ...(requestedStatus && requestedStatus !== "all" && status === "all"
      ? [eq(bankReconciliations.status, "__invalid__")]
      : []),
    ...(selectedBankAccount ? [eq(bankReconciliations.bankAccountId, selectedBankAccount.id)] : []),
    ...(invalidBankAccount ? [eq(bankReconciliations.bankAccountId, -1)] : []),
    ...(search ? [or(
      like(sql`lower(${schoolBankAccounts.accountName})`, searchPattern),
      like(sql`lower(${schoolBankAccounts.bankName})`, searchPattern),
      like(sql`lower(${bankReconciliations.statementStartDate})`, searchPattern),
      like(sql`lower(${bankReconciliations.statementEndDate})`, searchPattern),
      like(sql`lower(${bankReconciliations.status})`, searchPattern),
    )] : []),
  ];
  const condition = and(...filters);
  const [totalRow] = await db.select({ total: count() })
    .from(bankReconciliations)
    .innerJoin(schoolBankAccounts, and(
      eq(schoolBankAccounts.id, bankReconciliations.bankAccountId),
      eq(schoolBankAccounts.schoolId, context.schoolId),
    ))
    .where(condition);
  const totalRows = totalRow?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(requestedPageNumber, pageCount);
  const rows = await db.select({
    publicId: bankReconciliations.publicId,
    statementStartDate: bankReconciliations.statementStartDate,
    statementEndDate: bankReconciliations.statementEndDate,
    openingBalance: bankReconciliations.openingBalance,
    closingBalance: bankReconciliations.closingBalance,
    currency: bankReconciliations.currency,
    status: bankReconciliations.status,
    createdAt: bankReconciliations.createdAt,
    accountName: schoolBankAccounts.accountName,
    bankName: schoolBankAccounts.bankName,
  }).from(bankReconciliations)
    .innerJoin(schoolBankAccounts, and(
      eq(schoolBankAccounts.id, bankReconciliations.bankAccountId),
      eq(schoolBankAccounts.schoolId, context.schoolId),
    ))
    .where(condition)
    .orderBy(desc(bankReconciliations.statementEndDate), desc(bankReconciliations.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const activeBankAccounts = bankAccounts.filter((account) => account.status === "active");
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams({ pageSize: String(pageSize), page: String(nextPage) });
    if (search) params.set("search", search);
    if (status !== "all") params.set("status", status);
    if (selectedBankAccount) params.set("bankAccountId", String(selectedBankAccount.id));
    return `/admin/accounts/reconciliations?${params.toString()}`;
  };
  const formatMoney = (value: string, currency: string) =>
    new Intl.NumberFormat("en", { style: "currency", currency }).format(Number(value));

  return (
    <main className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-violet-700">Finance · Accounts</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Bank reconciliation</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Compare imported bank statement transactions with posted ledger entries and confirm the closing balance.
        </p>
      </header>

      <div>
        <Link href="/admin/accounts" className="inline-flex rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
          ← Accounts
        </Link>
      </div>

      {activeBankAccounts.length ? (
        <CreateBankReconciliationForm
          bankAccounts={activeBankAccounts.map((account) => ({
            value: String(account.id),
            label: `${account.accountName} · ${account.bankName} · ${account.currency}`,
          }))}
          defaultStartDate={monthStart}
          defaultEndDate={today}
        />
      ) : (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Add an active bank or cash account in Accounts before importing a statement.
        </p>
      )}

      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block text-sm font-medium text-slate-700">
          Search
          <input type="search" name="search" defaultValue={search} placeholder="Bank account or statement period"
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Bank account
          <select name="bankAccountId" defaultValue={selectedBankAccount ? String(selectedBankAccount.id) : ""}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="">All accounts</option>
            {bankAccounts.map((account) => (
              <option key={account.id} value={account.id}>{account.accountName} · {account.bankName}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Status
          <select name="status" defaultValue={status}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="completed">Completed</option>
          </select>
        </label>
      </SmartFilterForm>

      {invalidBankAccount && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The selected bank account is not available in this school.
        </p>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-semibold text-slate-900">Statement reconciliations</h2>
          <p className="mt-1 text-sm text-slate-500">{totalRows} records</p>
        </div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Statement period</th>
                  <th className="px-4 py-3">Bank account</th>
                  <th className="px-4 py-3 text-right">Closing balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Imported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.publicId}>
                    <td className="px-4 py-3">
                      <Link className="font-semibold text-violet-700 hover:underline"
                        href={`/admin/accounts/reconciliations/${row.publicId}`}>
                        {formatCalendarDateLabel(row.statementStartDate)} – {formatCalendarDateLabel(row.statementEndDate)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{row.accountName}<span className="block text-xs text-slate-500">{row.bankName}</span></td>
                    <td className="px-4 py-3 text-right font-medium">{formatMoney(row.closingBalance, row.currency)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.status === "completed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{new Date(row.createdAt).toLocaleDateString("en-GB", { dateStyle: "medium" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-7 text-center text-sm text-slate-500">No bank reconciliations match these filters.</p>
        )}
        <TablePagination ariaLabel="Bank reconciliations" currentPage={page} pageSize={pageSize}
          totalRows={totalRows} hrefForPage={pageHref} />
      </section>
    </main>
  );
}
