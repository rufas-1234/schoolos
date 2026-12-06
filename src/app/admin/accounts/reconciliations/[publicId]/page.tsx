import { and, asc, count, desc, eq, isNull, like, lte, notExists, or, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import {
  bankReconciliationItems,
  bankReconciliations,
  generalLedgerEntries,
  generalLedgerLines,
  schoolBankAccounts,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { formatCalendarDateLabel } from "@/lib/school-date";
import { parsePageSize } from "@/components/pagination-utils";
import { SmartFilterForm } from "@/components/smart-filter-form";
import { TablePagination } from "@/components/table-pagination";
import {
  evaluateBankReconciliation,
  formatSignedMoneyMinorUnits,
  parseSignedMoneyMinorUnits,
} from "@/lib/bank-reconciliation-policy";
import {
  CompleteBankReconciliationForm,
  DeleteDraftBankReconciliationForm,
  MatchStatementItemForm,
  UnmatchStatementItemForm,
} from "../reconciliation-forms";

export const dynamic = "force-dynamic";

type SearchParams = {
  search?: string | string[];
  matchStatus?: string | string[];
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

function formatMoney(minor: bigint, currency: string): string {
  return new Intl.NumberFormat("en", { style: "currency", currency })
    .format(Number(minor) / 100);
}

export default async function BankReconciliationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ publicId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const context = await requireSchoolPermission("accounts.manage");
  const [{ publicId }, query] = await Promise.all([params, searchParams]);
  const [reconciliation] = await db.select({
    id: bankReconciliations.id,
    publicId: bankReconciliations.publicId,
    bankAccountId: bankReconciliations.bankAccountId,
    statementStartDate: bankReconciliations.statementStartDate,
    statementEndDate: bankReconciliations.statementEndDate,
    openingBalance: bankReconciliations.openingBalance,
    closingBalance: bankReconciliations.closingBalance,
    currency: bankReconciliations.currency,
    status: bankReconciliations.status,
    completedAt: bankReconciliations.completedAt,
    accountName: schoolBankAccounts.accountName,
    bankName: schoolBankAccounts.bankName,
  }).from(bankReconciliations)
    .innerJoin(schoolBankAccounts, and(
      eq(schoolBankAccounts.id, bankReconciliations.bankAccountId),
      eq(schoolBankAccounts.schoolId, context.schoolId),
    ))
    .where(and(
      eq(bankReconciliations.schoolId, context.schoolId),
      eq(bankReconciliations.publicId, publicId),
    )).limit(1);
  if (!reconciliation) notFound();

  const search = first(query.search)?.trim().slice(0, 120) ?? "";
  const requestedMatchStatus = first(query.matchStatus);
  const matchStatus = requestedMatchStatus === "matched" || requestedMatchStatus === "unmatched"
    ? requestedMatchStatus
    : "all";
  const searchPattern = patternFor(search.toLocaleLowerCase());
  const pageSize = parsePageSize(query.pageSize);
  const requestedPageNumber = requestedPage(first(query.page));
  const itemFilters = [
    eq(bankReconciliationItems.schoolId, context.schoolId),
    eq(bankReconciliationItems.reconciliationId, reconciliation.id),
    ...(matchStatus === "matched" ? [sql`${bankReconciliationItems.matchedLedgerLineId} IS NOT NULL`] : []),
    ...(matchStatus === "unmatched" ? [isNull(bankReconciliationItems.matchedLedgerLineId)] : []),
    ...(requestedMatchStatus && requestedMatchStatus !== "all" && matchStatus === "all"
      ? [eq(bankReconciliationItems.id, -1)]
      : []),
    ...(search ? [or(
      like(sql`lower(${bankReconciliationItems.description})`, searchPattern),
      like(sql`lower(${bankReconciliationItems.reference})`, searchPattern),
      like(sql`lower(${bankReconciliationItems.transactionDate})`, searchPattern),
      like(sql`lower(${bankReconciliationItems.amount})`, searchPattern),
    )] : []),
  ];
  const itemCondition = and(...itemFilters);
  const [countRow] = await db.select({ total: count() })
    .from(bankReconciliationItems)
    .where(itemCondition);
  const totalRows = countRow?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const page = Math.min(requestedPageNumber, pageCount);

  const [allItems, [ledgerTotals], visibleItems] = await Promise.all([
    db.select({
      amount: bankReconciliationItems.amount,
      matchedLedgerLineId: bankReconciliationItems.matchedLedgerLineId,
    }).from(bankReconciliationItems).where(and(
      eq(bankReconciliationItems.schoolId, context.schoolId),
      eq(bankReconciliationItems.reconciliationId, reconciliation.id),
    )),
    db.select({
      bookBalance: sql<string>`COALESCE(SUM(${generalLedgerLines.debitAmount} - ${generalLedgerLines.creditAmount}), 0)`,
      outstandingLedgerAmount: sql<string>`COALESCE(SUM(CASE WHEN ${bankReconciliationItems.id} IS NULL THEN ${generalLedgerLines.debitAmount} - ${generalLedgerLines.creditAmount} ELSE 0 END), 0)`,
    }).from(generalLedgerLines)
      .innerJoin(generalLedgerEntries, and(
        eq(generalLedgerEntries.id, generalLedgerLines.entryId),
        eq(generalLedgerEntries.schoolId, generalLedgerLines.schoolId),
      ))
      .leftJoin(bankReconciliationItems, and(
        eq(bankReconciliationItems.matchedLedgerLineId, generalLedgerLines.id),
        eq(bankReconciliationItems.schoolId, context.schoolId),
      ))
      .where(and(
        eq(generalLedgerLines.schoolId, context.schoolId),
        eq(generalLedgerLines.bankAccountId, reconciliation.bankAccountId),
        eq(generalLedgerEntries.currency, reconciliation.currency),
        lte(generalLedgerEntries.postingDate, reconciliation.statementEndDate),
      )),
    db.select({
      id: bankReconciliationItems.id,
      lineNumber: bankReconciliationItems.lineNumber,
      transactionDate: bankReconciliationItems.transactionDate,
      description: bankReconciliationItems.description,
      reference: bankReconciliationItems.reference,
      amount: bankReconciliationItems.amount,
      matchedLedgerLineId: bankReconciliationItems.matchedLedgerLineId,
      matchedEntryNumber: generalLedgerEntries.entryNumber,
      matchedPostingDate: generalLedgerEntries.postingDate,
      matchedDescription: sql<string>`COALESCE(${generalLedgerLines.description}, ${generalLedgerEntries.description})`,
    }).from(bankReconciliationItems)
      .leftJoin(generalLedgerLines, and(
        eq(generalLedgerLines.id, bankReconciliationItems.matchedLedgerLineId),
        eq(generalLedgerLines.schoolId, context.schoolId),
      ))
      .leftJoin(generalLedgerEntries, and(
        eq(generalLedgerEntries.id, generalLedgerLines.entryId),
        eq(generalLedgerEntries.schoolId, context.schoolId),
      ))
      .where(itemCondition)
      .orderBy(asc(bankReconciliationItems.transactionDate), asc(bankReconciliationItems.lineNumber))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);

  const statementAmountsMinor = allItems.map((item) => parseSignedMoneyMinorUnits(item.amount));
  if (statementAmountsMinor.some((amount) => amount === null)) {
    throw new Error("A stored bank statement amount is invalid.");
  }
  const openingBalanceMinor = parseSignedMoneyMinorUnits(reconciliation.openingBalance);
  const closingBalanceMinor = parseSignedMoneyMinorUnits(reconciliation.closingBalance);
  const bookBalanceMinor = parseSignedMoneyMinorUnits(ledgerTotals?.bookBalance ?? "0");
  const outstandingLedgerAmountMinor = parseSignedMoneyMinorUnits(ledgerTotals?.outstandingLedgerAmount ?? "0");
  const unmatchedStatementCount = allItems.filter((item) => item.matchedLedgerLineId === null).length;
  if (openingBalanceMinor === null || closingBalanceMinor === null ||
      bookBalanceMinor === null || outstandingLedgerAmountMinor === null) {
    throw new Error("Stored bank or ledger balance is invalid.");
  }
  const evaluation = evaluateBankReconciliation({
    openingBalanceMinor,
    closingBalanceMinor,
    statementAmountsMinor: statementAmountsMinor.filter((amount): amount is bigint => amount !== null),
    bookBalanceMinor,
    outstandingLedgerAmountMinor,
    unmatchedStatementCount,
  });
  const candidateAmounts = [...new Set(visibleItems
    .filter((item) => item.matchedLedgerLineId === null)
    .map((item) => parseSignedMoneyMinorUnits(item.amount))
    .filter((amount): amount is bigint => amount !== null)
    .map(formatSignedMoneyMinorUnits))];
  const candidateAmountFilter = candidateAmounts.length
    ? or(...candidateAmounts.map((amount) =>
      sql`(${generalLedgerLines.debitAmount} - ${generalLedgerLines.creditAmount}) = ${amount}`,
    ))
    : undefined;
  const candidateRows = !candidateAmountFilter ? [] : await db.select({
    id: generalLedgerLines.id,
    postingDate: generalLedgerEntries.postingDate,
    entryNumber: generalLedgerEntries.entryNumber,
    description: sql<string>`COALESCE(${generalLedgerLines.description}, ${generalLedgerEntries.description})`,
    debitAmount: generalLedgerLines.debitAmount,
    creditAmount: generalLedgerLines.creditAmount,
  }).from(generalLedgerLines)
    .innerJoin(generalLedgerEntries, and(
      eq(generalLedgerEntries.id, generalLedgerLines.entryId),
      eq(generalLedgerEntries.schoolId, generalLedgerLines.schoolId),
    ))
    .where(and(
      eq(generalLedgerLines.schoolId, context.schoolId),
      eq(generalLedgerLines.bankAccountId, reconciliation.bankAccountId),
      eq(generalLedgerEntries.currency, reconciliation.currency),
      lte(generalLedgerEntries.postingDate, reconciliation.statementEndDate),
      notExists(db.select({ id: bankReconciliationItems.id })
        .from(bankReconciliationItems)
        .where(eq(bankReconciliationItems.matchedLedgerLineId, generalLedgerLines.id))),
      candidateAmountFilter,
    ))
    .orderBy(desc(generalLedgerEntries.postingDate), desc(generalLedgerLines.id))
    .limit(500);
  const candidatesByAmount = new Map<string, Array<{ value: string; label: string }>>();
  for (const candidate of candidateRows) {
    const debit = parseSignedMoneyMinorUnits(candidate.debitAmount);
    const credit = parseSignedMoneyMinorUnits(candidate.creditAmount);
    if (debit === null || credit === null) throw new Error("A stored ledger amount is invalid.");
    const amount = formatSignedMoneyMinorUnits(debit - credit);
    const candidates = candidatesByAmount.get(amount) ?? [];
    candidates.push({
      value: String(candidate.id),
      label: `${formatCalendarDateLabel(candidate.postingDate)} · ${candidate.entryNumber} · ${candidate.description} · ${formatMoney(debit - credit, reconciliation.currency)}`,
    });
    candidatesByAmount.set(amount, candidates);
  }
  const pageHref = (nextPage: number) => {
    const params = new URLSearchParams({ pageSize: String(pageSize), page: String(nextPage) });
    if (search) params.set("search", search);
    if (matchStatus !== "all") params.set("matchStatus", matchStatus);
    return `/admin/accounts/reconciliations/${reconciliation.publicId}?${params.toString()}`;
  };
  const blockingReasons = [
    !evaluation.statementMovementMatches ? "Statement transactions do not add up to the opening-to-closing balance movement." : null,
    unmatchedStatementCount > 0 ? `${unmatchedStatementCount} statement transaction(s) are unmatched.` : null,
    evaluation.balanceDifferenceMinor !== BigInt(0) ? "The adjusted bank balance does not equal the ledger balance." : null,
  ].filter((reason): reason is string => reason !== null);
  const formatStoredBalance = (value: string) => {
    const minor = parseSignedMoneyMinorUnits(value);
    if (minor === null) throw new Error("A stored bank balance is invalid.");
    return formatMoney(minor, reconciliation.currency);
  };

  return (
    <main className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <p className="text-sm font-semibold text-violet-700">Finance · Accounts</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Bank reconciliation</h1>
        <p className="mt-2 text-sm text-slate-600">
          {reconciliation.accountName} · {reconciliation.bankName} · {formatCalendarDateLabel(reconciliation.statementStartDate)} to {formatCalendarDateLabel(reconciliation.statementEndDate)}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/accounts/reconciliations" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">
          ← All reconciliations
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {reconciliation.status === "draft" && (
            <DeleteDraftBankReconciliationForm reconciliationPublicId={reconciliation.publicId} />
          )}
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${reconciliation.status === "completed" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
            {reconciliation.status}{reconciliation.completedAt ? ` · ${new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(reconciliation.completedAt))}` : ""}
          </span>
        </div>
      </div>

      <section aria-label="Reconciliation balances" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Opening balance", formatStoredBalance(reconciliation.openingBalance)],
          ["Closing balance", formatStoredBalance(reconciliation.closingBalance)],
          ["Statement movement", formatMoney(evaluation.statementMovementMinor, reconciliation.currency)],
          ["Unmatched ledger movement", formatMoney(outstandingLedgerAmountMinor, reconciliation.currency)],
          ["Adjusted bank balance", formatMoney(evaluation.adjustedBankBalanceMinor, reconciliation.currency)],
          ["Ledger balance", formatMoney(bookBalanceMinor, reconciliation.currency)],
          ["Balance difference", formatMoney(evaluation.balanceDifferenceMinor, reconciliation.currency)],
        ].map(([label, amount]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-2 text-lg font-bold text-slate-900">{amount}</p>
          </div>
        ))}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Statement transactions</p>
          <p className="mt-2 text-lg font-bold text-slate-900">{allItems.length}</p>
          <p className="mt-1 text-sm text-slate-500">{unmatchedStatementCount} unmatched</p>
        </div>
      </section>

      {reconciliation.status === "draft" ? (
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Complete reconciliation</h2>
            {blockingReasons.length ? (
              <ul className="mt-1 list-inside list-disc text-sm text-amber-800">
                {blockingReasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-emerald-700">All statement transactions are matched and balances agree.</p>
            )}
          </div>
          <CompleteBankReconciliationForm
            reconciliationPublicId={reconciliation.publicId}
            disabled={!evaluation.canComplete}
          />
        </section>
      ) : (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          This reconciliation is complete. Its matched statement lines are locked.
        </p>
      )}

      <SmartFilterForm method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-sm font-medium text-slate-700">
          Search statement transactions
          <input type="search" name="search" defaultValue={search} placeholder="Description, reference, date, or amount"
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Match status
          <select name="matchStatus" defaultValue={matchStatus}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
            <option value="all">All transactions</option>
            <option value="matched">Matched</option>
            <option value="unmatched">Unmatched</option>
          </select>
        </label>
      </SmartFilterForm>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-semibold text-slate-900">Statement transactions</h2>
          <p className="mt-1 text-sm text-slate-500">{totalRows} matching transactions</p>
        </div>
        {visibleItems.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-[1050px] w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date / reference</th>
                  <th className="px-4 py-3">Statement description</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Ledger match</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((item) => {
                  const amount = parseSignedMoneyMinorUnits(item.amount);
                  if (amount === null) throw new Error("A stored bank statement amount is invalid.");
                  const candidateKey = formatSignedMoneyMinorUnits(amount);
                  const candidates = candidatesByAmount.get(candidateKey) ?? [];
                  return (
                    <tr key={item.id} className="align-top">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-medium text-slate-900">{formatCalendarDateLabel(item.transactionDate)}</span>
                        {item.reference && <span className="block text-xs text-slate-500">{item.reference}</span>}
                      </td>
                      <td className="px-4 py-3">{item.description}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${amount < BigInt(0) ? "text-rose-700" : "text-slate-900"}`}>
                        {formatMoney(amount, reconciliation.currency)}
                      </td>
                      <td className="px-4 py-3">
                        {item.matchedLedgerLineId ? (
                          <span className="text-sm text-emerald-800">
                            {item.matchedPostingDate} · {item.matchedEntryNumber}
                            <span className="block text-xs text-slate-500">{item.matchedDescription}</span>
                          </span>
                        ) : (
                          <span className="text-sm text-amber-800">Unmatched</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {reconciliation.status === "draft" && item.matchedLedgerLineId ? (
                          <UnmatchStatementItemForm
                            reconciliationPublicId={reconciliation.publicId}
                            itemId={item.id}
                          />
                        ) : reconciliation.status === "draft" ? (
                          <MatchStatementItemForm
                            reconciliationPublicId={reconciliation.publicId}
                            itemId={item.id}
                            candidates={candidates}
                          />
                        ) : (
                          <span className="text-xs text-slate-500">Locked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-7 text-center text-sm text-slate-500">No statement transactions match these filters.</p>
        )}
        <TablePagination ariaLabel="Statement transactions" currentPage={page} pageSize={pageSize}
          totalRows={totalRows} hrefForPage={pageHref} />
      </section>
    </main>
  );
}
