import { DateInput } from "@/components/ui/date-input";
import { and, asc, count, desc, eq, gte, like, lte, or, sum, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  chartOfAccounts,
  generalLedgerEntries,
  generalLedgerLines,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { parseCostMinorUnits } from "@/lib/inventory-policy";
import { DownloadCsv } from "@/components/download-csv";
import { PrintButton } from "@/components/print-button";
import { TablePagination } from "@/components/table-pagination";
import { parsePageSize } from "@/components/pagination-utils";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { formatCalendarDateLabel } from "@/lib/school-date";

export const dynamic = "force-dynamic";

type SearchParams = {
  from?: string | string[];
  to?: string | string[];
  accountId?: string | string[];
  source?: string | string[];
  search?: string | string[];
  page?: string | string[];
  pageSize?: string | string[];
};

const sourceOptions = [
  { value: "account_transaction", label: "Income and expenses" },
  { value: "fee_payment", label: "Fee receipts" },
  { value: "fee_payment_reversal", label: "Fee receipt reversals" },
  { value: "fee_advance_received", label: "Student fee advances" },
  { value: "fund_transfer", label: "Fund transfers" },
  { value: "bank_account_opening_balance", label: "Bank opening balances" },
] as const;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function validDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function requestedPage(value: string | undefined): number {
  const parsed = value && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(parsed) ? Math.max(1, parsed) : 1;
}

function amount(value: string, currency: string): string {
  const minor = parseCostMinorUnits(value);
  if (minor === null) throw new Error("Stored general ledger amount is invalid.");
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(Number(minor) / 100);
}

function sourceLabel(sourceType: string): string {
  return sourceOptions.find((option) => option.value === sourceType)?.label ?? sourceType;
}

function sourceHref(row: {
  sourceType: string;
  sourcePublicId: string;
  reversalOfPublicId: string | null;
}) {
  if (row.sourceType === "fee_payment") return `/admin/fees/receipt/${row.sourcePublicId}`;
  if (row.sourceType === "fee_payment_reversal") {
    return `/admin/fees/receipt/${row.reversalOfPublicId ?? row.sourcePublicId}`;
  }
  if (row.sourceType === "fee_advance_received") {
    return `/admin/fees/collection/carry-forward/receipt/${row.sourcePublicId}`;
  }
  if (row.sourceType === "fund_transfer") return "/admin/accounts?section=transfers";
  if (row.sourceType === "bank_account_opening_balance") return "/admin/accounts?section=bank";
  return "/admin/accounts?section=reports";
}

export default async function GeneralLedgerPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const context = await requireSchoolPermission("accounts.manage");
  const query = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const requestedFrom = first(query.from);
  const requestedTo = first(query.to);
  const defaultFrom = `${today.slice(0, 4)}-01-01`;
  const fromCandidate = validDate(requestedFrom) ? requestedFrom : defaultFrom;
  const toCandidate = validDate(requestedTo) ? requestedTo : today;
  const from = toCandidate >= fromCandidate ? fromCandidate : defaultFrom;
  const to = toCandidate >= fromCandidate ? toCandidate : today;
  const pageSize = parsePageSize(query.pageSize);
  const requestedPageNumber = requestedPage(first(query.page));
  const search = first(query.search)?.trim().slice(0, 120) ?? "";
  const searchTerm = search.toLocaleLowerCase();
  const requestedSource = first(query.source);
  const matchingSource = sourceOptions.find((option) => option.value === requestedSource);
  const invalidSource = Boolean(requestedSource && requestedSource !== "all" && !matchingSource);
  const source = matchingSource?.value ?? "all";
  const requestedAccountId = first(query.accountId);

  const accounts = await db.select({
    id: chartOfAccounts.id,
    code: chartOfAccounts.code,
    name: chartOfAccounts.name,
    accountType: chartOfAccounts.accountType,
  }).from(chartOfAccounts)
    .where(eq(chartOfAccounts.schoolId, context.schoolId))
    .orderBy(asc(chartOfAccounts.accountType), asc(chartOfAccounts.code));
  const parsedAccountId = requestedAccountId && /^\d+$/.test(requestedAccountId)
    ? Number(requestedAccountId)
    : null;
  const selectedAccount = parsedAccountId !== null && Number.isSafeInteger(parsedAccountId)
    ? accounts.find((account) => account.id === parsedAccountId) ?? null
    : null;
  const invalidAccount = Boolean(requestedAccountId) && !selectedAccount;
  const filters = [
    eq(generalLedgerEntries.schoolId, context.schoolId),
    gte(generalLedgerEntries.postingDate, from),
    lte(generalLedgerEntries.postingDate, to),
    ...(source !== "all" ? [eq(generalLedgerEntries.sourceType, source)] : []),
    ...(invalidSource ? [eq(generalLedgerEntries.sourceType, "__invalid__")] : []),
    ...(selectedAccount ? [eq(generalLedgerLines.accountId, selectedAccount.id)] : []),
    ...(invalidAccount ? [eq(generalLedgerLines.accountId, -1)] : []),
    ...(search ? [orSearch(searchTerm)] : []),
  ];
  const condition = and(...filters);
  const buildLinesQuery = () => db.select({
    id: generalLedgerLines.id,
    postingDate: generalLedgerEntries.postingDate,
    entryNumber: generalLedgerEntries.entryNumber,
    sourceType: generalLedgerEntries.sourceType,
    sourcePublicId: generalLedgerEntries.sourcePublicId,
    reversalOfPublicId: generalLedgerEntries.reversalOfPublicId,
    headerDescription: generalLedgerEntries.description,
    currency: generalLedgerEntries.currency,
    accountCode: chartOfAccounts.code,
    accountName: chartOfAccounts.name,
    lineDescription: generalLedgerLines.description,
    debitAmount: generalLedgerLines.debitAmount,
    creditAmount: generalLedgerLines.creditAmount,
  }).from(generalLedgerLines)
    .innerJoin(generalLedgerEntries, and(
      eq(generalLedgerEntries.id, generalLedgerLines.entryId),
      eq(generalLedgerEntries.schoolId, generalLedgerLines.schoolId),
    ))
    .innerJoin(chartOfAccounts, and(
      eq(chartOfAccounts.id, generalLedgerLines.accountId),
      eq(chartOfAccounts.schoolId, generalLedgerLines.schoolId),
    ));
  const [{ totalRows }, totals] = await Promise.all([
    db.select({ totalRows: count() }).from(generalLedgerLines)
      .innerJoin(generalLedgerEntries, and(
        eq(generalLedgerEntries.id, generalLedgerLines.entryId),
        eq(generalLedgerEntries.schoolId, generalLedgerLines.schoolId),
      ))
      .innerJoin(chartOfAccounts, and(
        eq(chartOfAccounts.id, generalLedgerLines.accountId),
        eq(chartOfAccounts.schoolId, generalLedgerLines.schoolId),
      ))
      .where(condition)
      .then((rows) => rows[0] ?? { totalRows: 0 }),
    db.select({
      currency: generalLedgerEntries.currency,
      debitTotal: sum(generalLedgerLines.debitAmount),
      creditTotal: sum(generalLedgerLines.creditAmount),
    }).from(generalLedgerLines)
      .innerJoin(generalLedgerEntries, and(
        eq(generalLedgerEntries.id, generalLedgerLines.entryId),
        eq(generalLedgerEntries.schoolId, generalLedgerLines.schoolId),
      ))
      .innerJoin(chartOfAccounts, and(
        eq(chartOfAccounts.id, generalLedgerLines.accountId),
        eq(chartOfAccounts.schoolId, generalLedgerLines.schoolId),
      ))
      .where(condition)
      .groupBy(generalLedgerEntries.currency),
  ]);
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(requestedPageNumber, pageCount);
  const visibleLines = await buildLinesQuery().where(condition)
    .orderBy(desc(generalLedgerEntries.postingDate), desc(generalLedgerEntries.id), asc(generalLedgerLines.lineNumber))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams({ from, to, pageSize: String(pageSize), page: String(nextPage) });
    if (selectedAccount) params.set("accountId", String(selectedAccount.id));
    if (source !== "all") params.set("source", source);
    if (search) params.set("search", search);
    return `/admin/accounts/ledger?${params.toString()}`;
  };
  const csvRows = visibleLines.map((row) => [
    row.postingDate,
    row.entryNumber,
    sourceLabel(row.sourceType),
    row.accountCode,
    row.accountName,
    row.lineDescription || row.headerDescription,
    amount(row.debitAmount, row.currency),
    amount(row.creditAmount, row.currency),
    row.currency,
    row.sourcePublicId,
  ]);

  return (
    <main className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-violet-700">Finance · Accounts</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">General ledger</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Review posted debit and credit lines by date, account, and source. Entries are created when finance activity is recorded or approved and are not edited in place.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <a href="/admin/accounts" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
          ← Accounts
        </a>
        <div className="flex gap-2">
          <DownloadCsv
            fileName={`schoolos-general-ledger-${from}-to-${to}.csv`}
            headers={["Posting date", "Entry number", "Source", "Account code", "Account name", "Description", "Debit", "Credit", "Currency", "Source record"]}
            rows={csvRows}
          />
          <PrintButton label="Print general ledger" targetId="general-ledger-print" />
        </div>
      </div>

      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 print:hidden">
        <label className="block text-sm font-medium text-slate-700">
          From
          <DateInput name="from" defaultValue={from} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          To
          <DateInput name="to" defaultValue={to} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Account
          <select name="accountId" defaultValue={selectedAccount ? String(selectedAccount.id) : ""} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="">All accounts</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>{account.code} · {account.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Source
          <select name="source" defaultValue={source} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">All sources</option>
            {sourceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Search
          <input type="search" name="search" defaultValue={search} placeholder="Entry, description, or source ID" className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
      </SmartFilterForm>

      {invalidAccount && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">The selected account is not available in this school.</p>}
      {invalidSource && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">The selected ledger source is not recognized.</p>}

      <section id="general-ledger-print" className="space-y-4">
        <header className="print-report-heading">
          <p className="print-report-kicker">Finance · Accounts</p>
          <h2>General ledger</h2>
          <p>{formatCalendarDateLabel(from)} through {formatCalendarDateLabel(to)}{selectedAccount ? ` · ${selectedAccount.code} · ${selectedAccount.name}` : ""} · {totalRows} lines</p>
        </header>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {totals.map((total) => (
            <div key={total.currency} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{total.currency} · Period totals</p>
              <p className="mt-2 text-sm text-slate-700">Debits <strong>{amount(total.debitTotal ?? "0", total.currency)}</strong></p>
              <p className="text-sm text-slate-700">Credits <strong>{amount(total.creditTotal ?? "0", total.currency)}</strong></p>
            </div>
          ))}
          {!totals.length && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">No posted ledger activity matches these filters.</p>}
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-[1050px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Date / entry</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3 text-right">Debit</th>
                <th className="px-4 py-3 text-right">Credit</th>
                <th className="px-4 py-3">Currency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLines.map((row) => (
                <tr key={row.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-medium text-slate-900">{formatCalendarDateLabel(row.postingDate)}</span>
                    <span className="block text-xs text-slate-500">{row.entryNumber}</span>
                  </td>
                  <td className="px-4 py-3">
                    <a
                      href={sourceHref(row)}
                      target={["fee_payment", "fee_payment_reversal", "fee_advance_received"].includes(row.sourceType) ? "_blank" : undefined}
                      rel={["fee_payment", "fee_payment_reversal", "fee_advance_received"].includes(row.sourceType) ? "noopener noreferrer" : undefined}
                      className="font-semibold text-violet-700 hover:underline"
                    >
                      {sourceLabel(row.sourceType)}
                    </a>
                    <span className="block max-w-44 truncate text-xs text-slate-500" title={row.sourcePublicId}>{row.sourcePublicId}</span>
                  </td>
                  <td className="px-4 py-3"><span className="font-semibold">{row.accountCode}</span><span className="block">{row.accountName}</span></td>
                  <td className="max-w-72 px-4 py-3">{row.lineDescription || row.headerDescription}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{amount(row.debitAmount, row.currency)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{amount(row.creditAmount, row.currency)}</td>
                  <td className="px-4 py-3">{row.currency}</td>
                </tr>
              ))}
              {!visibleLines.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No general ledger lines match these filters.</td></tr>}
            </tbody>
          </table>
          <TablePagination
            ariaLabel="General ledger lines"
            currentPage={page}
            pageSize={pageSize}
            totalRows={totalRows}
            hrefForPage={pageHref}
          />
        </div>
      </section>
    </main>
  );
}

function orSearch(searchTerm: string) {
  const term = `%${searchTerm}%`;
  return or(
    like(sql`lower(${generalLedgerEntries.entryNumber})`, term),
    like(generalLedgerEntries.sourceType, term),
    like(sql`lower(${generalLedgerEntries.description})`, term),
    like(sql`lower(${generalLedgerEntries.sourcePublicId})`, term),
    like(sql`lower(${chartOfAccounts.code})`, term),
    like(sql`lower(${chartOfAccounts.name})`, term),
  );
}
