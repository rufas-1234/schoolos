import Link from "next/link";
import { Children } from "react";
import { and, count, desc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import {
  ArrowUpRight,
  Banknote,
  CircleAlert,
  PackageOpen,
} from "lucide-react";
import { ManagementPortalShell } from "@/app/portal/management-portal-shell";
import { db } from "@/db";
import {
  accountTransactions,
  chartOfAccounts,
  feePaymentReversals,
  feePayments,
  fundTransfers,
  inventoryAssets,
  inventoryItems,
  inventoryMovements,
  schoolCurrencies,
  schoolBankAccounts,
  schools,
  studentFeeInvoices,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { getSchoolAcademicYearSelection } from "@/lib/academic-year-selection";
import {
  buildFinanceTrend,
  getFinanceMonthKeys,
  type FinanceMonthTransaction,
} from "@/lib/finance-overview";
import { parseCostMinorUnits } from "@/lib/inventory-policy";
import { FinanceMixChart, FinanceTrendChart } from "./finance-charts";
import { FinanceOverviewNavigation } from "./finance-overview-navigation";

export const dynamic = "force-dynamic";

async function cachedFeeOverviewQuery<T>(
  schoolId: number,
  today: string,
  queryName: string,
  query: () => Promise<T>,
): Promise<T> {
  const load = unstable_cache(query, ["fee-overview-v1", String(schoolId), today, queryName], {
    revalidate: 30,
    tags: [`fees-overview-${schoolId}`],
  });
  return load();
}

function dateInTimezone(timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function minorUnits(value: string | null | undefined): bigint {
  if (!value) return BigInt(0);
  const parsed = parseCostMinorUnits(value);
  if (parsed === null) throw new Error("Stored finance amount is invalid.");
  return parsed;
}

function currencyAmount(minor: bigint, currency: string): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(Number(minor) / 100);
}

function formatOverviewDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

export async function FinanceOverviewPage({
  adminView = false,
  mode = "finance",
}: {
  adminView?: boolean;
  mode?: "finance" | "fees";
} = {}) {
  const context = await requireSchoolPermission([
    "accounts.manage",
    "fees.manage",
    "payments.record",
    "inventory.manage",
  ]);
  const permissions = new Set(context.grantedPermissions);
  const canManageFees = permissions.has("fees.manage") || permissions.has("payments.record");
  const canManageAccounts = mode === "finance" && permissions.has("accounts.manage");
  const canManageInventory = mode === "finance" && permissions.has("inventory.manage");
  const canSelectAcademicYear = context.grantedPermissions.some((permission) => [
    "academics.manage",
    "school.settings.manage",
    "students.view",
    "students.update",
    "examinations.create",
    "results.enter",
    "results.publish",
    "fees.manage",
    "payments.record",
    "accounts.manage",
  ].includes(permission));
  const academicYearSelection = canSelectAcademicYear
    ? await getSchoolAcademicYearSelection(context.schoolId)
    : null;
  const [school] = await db.select({
    currency: schools.currency,
    timezone: schools.timezone,
  }).from(schools).where(eq(schools.id, context.schoolId)).limit(1);
  const currency = school?.currency ?? "USD";
  const configuredCurrencies = await db.select({
    code: schoolCurrencies.code,
    name: schoolCurrencies.name,
  }).from(schoolCurrencies).where(eq(schoolCurrencies.schoolId, context.schoolId));
  const today = dateInTimezone(school?.timezone ?? "UTC");
  const monthStart = `${today.slice(0, 7)}-01`;
  const startAt = new Date(`${monthStart}T00:00:00.000Z`);
  const endAt = new Date(`${today}T23:59:59.999Z`);
  const trendMonths = getFinanceMonthKeys(today, 6);
  const trendStartMonth = trendMonths[0];
  const trendStartAt = new Date(`${trendStartMonth}-01T00:00:00.000Z`);
  const schoolId = context.schoolId;

  const paymentIncomeQuery = db.select({
    currency: studentFeeInvoices.currency,
    total: sql<string>`COALESCE(SUM(${feePayments.amount} + ${feePayments.fineAmount}), 0)`,
  }).from(feePayments)
    .innerJoin(studentFeeInvoices, and(
      eq(studentFeeInvoices.id, feePayments.invoiceId),
      eq(studentFeeInvoices.schoolId, schoolId),
    ))
    .where(and(
    eq(feePayments.schoolId, schoolId),
    gte(feePayments.paidAt, startAt),
    lte(feePayments.paidAt, endAt),
    sql`(${feePayments.notes} IS NULL OR ${feePayments.notes} NOT LIKE 'TEST DATA ONLY -%')`,
  )).groupBy(studentFeeInvoices.currency);
  const reversalIncomeQuery = db.select({
    currency: studentFeeInvoices.currency,
    total: sql<string>`COALESCE(SUM(${feePaymentReversals.amount} + ${feePaymentReversals.fineAmount}), 0)`,
  }).from(feePaymentReversals)
    .innerJoin(feePayments, and(
      eq(feePayments.id, feePaymentReversals.paymentId),
      eq(feePayments.schoolId, schoolId),
    ))
    .innerJoin(studentFeeInvoices, and(
      eq(studentFeeInvoices.id, feePayments.invoiceId),
      eq(studentFeeInvoices.schoolId, schoolId),
    ))
    .where(and(
      eq(feePaymentReversals.schoolId, schoolId),
      gte(feePaymentReversals.createdAt, startAt),
      lte(feePaymentReversals.createdAt, endAt),
      sql`(${feePayments.notes} IS NULL OR ${feePayments.notes} NOT LIKE 'TEST DATA ONLY -%')`,
    )).groupBy(studentFeeInvoices.currency);

  const paymentTrendQuery = db.select({
    month: sql<string>`DATE_FORMAT(${feePayments.paidAt}, '%Y-%m')`,
    currency: studentFeeInvoices.currency,
    amount: sql<string>`COALESCE(SUM(${feePayments.amount} + ${feePayments.fineAmount}), 0)`,
  }).from(feePayments)
    .innerJoin(studentFeeInvoices, and(
      eq(studentFeeInvoices.id, feePayments.invoiceId),
      eq(studentFeeInvoices.schoolId, schoolId),
    ))
    .where(and(
      eq(feePayments.schoolId, schoolId),
      gte(feePayments.paidAt, trendStartAt),
      lte(feePayments.paidAt, endAt),
      sql`(${feePayments.notes} IS NULL OR ${feePayments.notes} NOT LIKE 'TEST DATA ONLY -%')`,
    ))
    .groupBy(sql`DATE_FORMAT(${feePayments.paidAt}, '%Y-%m')`, studentFeeInvoices.currency);
  const reversalTrendQuery = db.select({
    month: sql<string>`DATE_FORMAT(${feePaymentReversals.createdAt}, '%Y-%m')`,
    currency: studentFeeInvoices.currency,
    amount: sql<string>`COALESCE(SUM(${feePaymentReversals.amount} + ${feePaymentReversals.fineAmount}), 0)`,
  }).from(feePaymentReversals)
    .innerJoin(feePayments, and(
      eq(feePayments.id, feePaymentReversals.paymentId),
      eq(feePayments.schoolId, schoolId),
    ))
    .innerJoin(studentFeeInvoices, and(
      eq(studentFeeInvoices.id, feePayments.invoiceId),
      eq(studentFeeInvoices.schoolId, schoolId),
    ))
    .where(and(
      eq(feePaymentReversals.schoolId, schoolId),
      gte(feePaymentReversals.createdAt, trendStartAt),
      lte(feePaymentReversals.createdAt, endAt),
      sql`(${feePayments.notes} IS NULL OR ${feePayments.notes} NOT LIKE 'TEST DATA ONLY -%')`,
    ))
    .groupBy(sql`DATE_FORMAT(${feePaymentReversals.createdAt}, '%Y-%m')`, studentFeeInvoices.currency);
  const accountTrendQuery = db.select({
    month: sql<string>`DATE_FORMAT(${accountTransactions.transactionDate}, '%Y-%m')`,
    currency: accountTransactions.currency,
    transactionType: accountTransactions.transactionType,
    amount: sql<string>`COALESCE(SUM(${accountTransactions.amount}), 0)`,
  }).from(accountTransactions)
    .innerJoin(chartOfAccounts, and(
      eq(chartOfAccounts.id, accountTransactions.categoryAccountId),
      eq(chartOfAccounts.schoolId, schoolId),
    ))
    .where(and(
      eq(accountTransactions.schoolId, schoolId),
      eq(accountTransactions.status, "approved"),
      gte(accountTransactions.transactionDate, `${trendStartMonth}-01`),
      lte(accountTransactions.transactionDate, today),
      sql`(${accountTransactions.transactionType} <> 'income' OR ${chartOfAccounts.code} <> '4000')`,
    ))
    .groupBy(
      sql`DATE_FORMAT(${accountTransactions.transactionDate}, '%Y-%m')`,
      accountTransactions.currency,
      accountTransactions.transactionType,
    );

  const paymentTotals = db.select({
    invoiceId: feePayments.invoiceId,
    paid: sql<string>`COALESCE(SUM(${feePayments.amount} - ${feePayments.reversedAmount}), 0)`.as("paid"),
  }).from(feePayments)
    .where(eq(feePayments.schoolId, schoolId))
    .groupBy(feePayments.invoiceId)
    .as("finance_invoice_payment_totals");
  const fineDue = sql`CASE
    WHEN ${studentFeeInvoices.fineType} = 'none' OR ${studentFeeInvoices.dueDate} >= ${today} THEN 0
    WHEN ${studentFeeInvoices.fineType} = 'fixed' THEN ${studentFeeInvoices.fineValue}
    WHEN ${studentFeeInvoices.fineType} = 'percentage'
      THEN ROUND((${studentFeeInvoices.amount} - ${studentFeeInvoices.discountAmount}) * ${studentFeeInvoices.fineValue} / 100, 2)
    ELSE 0
  END`;
  const totalDue = sql`(${studentFeeInvoices.amount} - ${studentFeeInvoices.discountAmount} + ${fineDue})`;
  const paid = sql`COALESCE(${paymentTotals.paid}, 0)`;
  const balanceMinor = sql<number>`GREATEST(0, ROUND((${totalDue} - ${paid}) * 100))`;

  const [
    paymentIncome,
    reversalIncome,
    invoiceSummary,
    accountSummary,
    pendingSummary,
    recentPayments,
    recentTransactions,
    inventorySummary,
    recentInventoryMovements,
    paymentTrend,
    reversalTrend,
    accountTrend,
    bankAccounts,
    bankTransactionTotals,
    transferDebits,
    transferCredits,
  ] =
    await Promise.all([
      canManageFees ? cachedFeeOverviewQuery(schoolId, today, "payment-income", () => paymentIncomeQuery) : Promise.resolve([] as Array<{ currency: string; total: string }>),
      canManageFees ? cachedFeeOverviewQuery(schoolId, today, "reversal-income", () => reversalIncomeQuery) : Promise.resolve([] as Array<{ currency: string; total: string }>),
      canManageFees
        ? cachedFeeOverviewQuery(schoolId, today, "invoice-summary", () => db.select({
          currency: studentFeeInvoices.currency,
          count: count(),
          balanceMinor: sql<string>`COALESCE(SUM(${balanceMinor}), 0)`,
          overdueCount: sql<number>`COALESCE(SUM(CASE WHEN ${studentFeeInvoices.dueDate} < ${today} THEN 1 ELSE 0 END), 0)`,
          overdueBalanceMinor: sql<string>`COALESCE(SUM(CASE WHEN ${studentFeeInvoices.dueDate} < ${today} THEN ${balanceMinor} ELSE 0 END), 0)`,
        }).from(studentFeeInvoices)
          .leftJoin(paymentTotals, eq(paymentTotals.invoiceId, studentFeeInvoices.id))
          .where(and(
            eq(studentFeeInvoices.schoolId, schoolId),
            gt(totalDue, paid),
          )).groupBy(studentFeeInvoices.currency))
        : Promise.resolve([]),
      canManageAccounts
        ? db.select({
          currency: accountTransactions.currency,
          income: sql<string>`COALESCE(SUM(CASE
            WHEN ${accountTransactions.transactionType} = 'income' AND ${chartOfAccounts.code} <> '4000'
              THEN ${accountTransactions.amount}
            ELSE 0
          END), 0)`,
          expenses: sql<string>`COALESCE(SUM(CASE
            WHEN ${accountTransactions.transactionType} = 'expense' THEN ${accountTransactions.amount}
            ELSE 0
          END), 0)`,
        }).from(accountTransactions)
          .innerJoin(chartOfAccounts, and(
            eq(chartOfAccounts.id, accountTransactions.categoryAccountId),
            eq(chartOfAccounts.schoolId, schoolId),
          ))
          .where(and(
            eq(accountTransactions.schoolId, schoolId),
            eq(accountTransactions.status, "approved"),
            gte(accountTransactions.transactionDate, monthStart),
            lte(accountTransactions.transactionDate, today),
          )).groupBy(accountTransactions.currency)
        : Promise.resolve([] as Array<{ currency: string; income: string; expenses: string }>),
      canManageAccounts
        ? db.select({
          currency: accountTransactions.currency,
          value: count(),
          amount: sql<string>`COALESCE(SUM(${accountTransactions.amount}), 0)`,
        }).from(accountTransactions).where(and(
          eq(accountTransactions.schoolId, schoolId),
          eq(accountTransactions.status, "pending"),
        )).groupBy(accountTransactions.currency)
        : Promise.resolve([]),
      canManageFees
        ? cachedFeeOverviewQuery(schoolId, today, "recent-payments", () => db.select({
          id: feePayments.id,
          receiptNumber: feePayments.receiptNumber,
          amount: feePayments.amount,
          fineAmount: feePayments.fineAmount,
          currency: studentFeeInvoices.currency,
          paidAt: feePayments.paidAt,
        }).from(feePayments)
          .innerJoin(studentFeeInvoices, and(
            eq(studentFeeInvoices.id, feePayments.invoiceId),
            eq(studentFeeInvoices.schoolId, schoolId),
          ))
          .where(and(
            eq(feePayments.schoolId, schoolId),
            sql`(${feePayments.notes} IS NULL OR ${feePayments.notes} NOT LIKE 'TEST DATA ONLY -%')`,
          ))
          .orderBy(desc(feePayments.paidAt), desc(feePayments.id))
          .limit(5))
        : Promise.resolve([]),
      canManageAccounts
        ? db.select({
          id: accountTransactions.id,
          transactionType: accountTransactions.transactionType,
          transactionDate: accountTransactions.transactionDate,
          amount: accountTransactions.amount,
          currency: accountTransactions.currency,
          description: accountTransactions.description,
          status: accountTransactions.status,
          accountName: chartOfAccounts.name,
        }).from(accountTransactions)
          .innerJoin(chartOfAccounts, and(
            eq(chartOfAccounts.id, accountTransactions.categoryAccountId),
            eq(chartOfAccounts.schoolId, schoolId),
          ))
          .where(eq(accountTransactions.schoolId, schoolId))
          .orderBy(desc(accountTransactions.createdAt), desc(accountTransactions.id))
          .limit(5)
        : Promise.resolve([]),
      canManageInventory
        ? Promise.all([
          db.select({
            itemCount: count(),
            lowStockCount: sql<number>`COALESCE(SUM(CASE WHEN ${inventoryItems.quantityOnHand} <= ${inventoryItems.reorderLevel} THEN 1 ELSE 0 END), 0)`,
            stockValue: sql<string>`ROUND(COALESCE(SUM(${inventoryItems.quantityOnHand} * ${inventoryItems.averageUnitCost}), 0), 2)`,
          }).from(inventoryItems).where(and(
            eq(inventoryItems.schoolId, schoolId),
            eq(inventoryItems.status, "active"),
          )),
          db.select({
            assetCount: count(),
            assetValue: sql<string>`COALESCE(SUM(${inventoryAssets.acquisitionCost}), 0)`,
          }).from(inventoryAssets).where(and(
            eq(inventoryAssets.schoolId, schoolId),
            eq(inventoryAssets.status, "active"),
          )),
        ])
        : Promise.resolve([
          [{ itemCount: 0, lowStockCount: 0, stockValue: "0" }],
          [{ assetCount: 0, assetValue: "0" }],
        ] as const),
      canManageInventory
        ? db.select({
          id: inventoryMovements.id,
          name: inventoryItems.name,
          sku: inventoryItems.sku,
          movementType: inventoryMovements.movementType,
          quantity: inventoryMovements.quantity,
          reference: inventoryMovements.reference,
          createdAt: inventoryMovements.createdAt,
        }).from(inventoryMovements)
          .innerJoin(inventoryItems, and(
            eq(inventoryItems.id, inventoryMovements.itemId),
            eq(inventoryItems.schoolId, schoolId),
          ))
          .where(eq(inventoryMovements.schoolId, schoolId))
          .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
          .limit(5)
        : Promise.resolve([]),
      canManageFees ? cachedFeeOverviewQuery(schoolId, today, "payment-trend", () => paymentTrendQuery) : Promise.resolve([]),
      canManageFees ? cachedFeeOverviewQuery(schoolId, today, "reversal-trend", () => reversalTrendQuery) : Promise.resolve([]),
      canManageAccounts ? accountTrendQuery : Promise.resolve([]),
      canManageAccounts
        ? db.select({
          id: schoolBankAccounts.id,
          accountName: schoolBankAccounts.accountName,
          bankName: schoolBankAccounts.bankName,
          accountNumberLast4: schoolBankAccounts.accountNumberLast4,
          currency: schoolBankAccounts.currency,
          openingBalance: schoolBankAccounts.openingBalance,
        }).from(schoolBankAccounts).where(and(
          eq(schoolBankAccounts.schoolId, schoolId),
          eq(schoolBankAccounts.status, "active"),
        )).orderBy(schoolBankAccounts.accountName)
        : Promise.resolve([]),
      canManageAccounts
        ? db.select({
          bankAccountId: accountTransactions.bankAccountId,
          income: sql<string>`COALESCE(SUM(CASE WHEN ${accountTransactions.transactionType} = 'income' THEN ${accountTransactions.amount} ELSE 0 END), 0)`,
          expenses: sql<string>`COALESCE(SUM(CASE WHEN ${accountTransactions.transactionType} = 'expense' THEN ${accountTransactions.amount} ELSE 0 END), 0)`,
        }).from(accountTransactions).where(and(
          eq(accountTransactions.schoolId, schoolId),
          eq(accountTransactions.status, "approved"),
        )).groupBy(accountTransactions.bankAccountId)
        : Promise.resolve([]),
      canManageAccounts
        ? db.select({
          bankAccountId: fundTransfers.sourceBankAccountId,
          amount: sql<string>`COALESCE(SUM(${fundTransfers.amount}), 0)`,
        }).from(fundTransfers)
          .where(eq(fundTransfers.schoolId, schoolId))
          .groupBy(fundTransfers.sourceBankAccountId)
        : Promise.resolve([]),
      canManageAccounts
        ? db.select({
          bankAccountId: fundTransfers.destinationBankAccountId,
          amount: sql<string>`COALESCE(SUM(${fundTransfers.amount}), 0)`,
        }).from(fundTransfers)
          .where(eq(fundTransfers.schoolId, schoolId))
          .groupBy(fundTransfers.destinationBankAccountId)
        : Promise.resolve([]),
    ]);

  const accountTrendRows: FinanceMonthTransaction[] = accountTrend.map((row) => {
    if (row.transactionType !== "income" && row.transactionType !== "expense") {
      throw new Error("Stored accounting transaction type is invalid.");
    }
    return {
      month: row.month,
      currency: row.currency,
      transactionType: row.transactionType,
      amount: row.amount,
    };
  });
  const bankActivity = new Map<number, { income: bigint; expenses: bigint }>();
  for (const row of bankTransactionTotals) {
    if (row.bankAccountId === null) continue;
    bankActivity.set(row.bankAccountId, {
      income: minorUnits(row.income),
      expenses: minorUnits(row.expenses),
    });
  }
  const debitTotals = new Map(transferDebits.map((row) => [row.bankAccountId, minorUnits(row.amount)]));
  const creditTotals = new Map(transferCredits.map((row) => [row.bankAccountId, minorUnits(row.amount)]));
  const bankBalances = new Map(bankAccounts.map((bank) => {
    const activity = bankActivity.get(bank.id) ?? { income: BigInt(0), expenses: BigInt(0) };
    const balance = minorUnits(bank.openingBalance)
      + activity.income
      - activity.expenses
      - (debitTotals.get(bank.id) ?? BigInt(0))
      + (creditTotals.get(bank.id) ?? BigInt(0));
    return [bank.id, balance] as const;
  }));
  const currencies = new Set([
    currency,
    ...configuredCurrencies.map((item) => item.code),
    ...paymentIncome.map((item) => item.currency),
    ...invoiceSummary.map((item) => item.currency),
    ...accountSummary.map((item) => item.currency),
    ...pendingSummary.map((item) => item.currency),
    ...bankAccounts.map((item) => item.currency),
    ...paymentTrend.map((item) => item.currency),
    ...reversalTrend.map((item) => item.currency),
    ...accountTrendRows.map((item) => item.currency),
  ]);
  const financeSummaries = [...currencies].sort().map((code) => {
    const netFees = paymentIncome.filter((row) => row.currency === code)
      .reduce((total, row) => total + minorUnits(row.total), BigInt(0))
      - reversalIncome.filter((row) => row.currency === code)
        .reduce((total, row) => total + minorUnits(row.total), BigInt(0));
    const outstanding = invoiceSummary.find((row) => row.currency === code);
    const account = accountSummary.find((row) => row.currency === code);
    const pending = pendingSummary.find((row) => row.currency === code);
    const matchingBankAccounts = bankAccounts.filter((row) => row.currency === code);
    const otherIncome = minorUnits(account?.income);
    const expenses = minorUnits(account?.expenses);
    return {
      code,
      name: configuredCurrencies.find((item) => item.code === code)?.name ?? code,
      netFees,
      outstandingBalance: BigInt(outstanding?.balanceMinor ?? "0"),
      outstandingCount: Number(outstanding?.count ?? 0),
      overdueBalance: BigInt(outstanding?.overdueBalanceMinor ?? "0"),
      overdueCount: Number(outstanding?.overdueCount ?? 0),
      otherIncome,
      totalIncome: netFees + otherIncome,
      expenses,
      netSurplus: netFees + otherIncome - expenses,
      pendingCount: Number(pending?.value ?? 0),
      pendingAmount: minorUnits(pending?.amount),
      bankAccountCount: matchingBankAccounts.length,
      bankBalance: matchingBankAccounts.reduce(
        (total, bank) => total + (bankBalances.get(bank.id) ?? BigInt(0)),
        BigInt(0),
      ),
      trend: buildFinanceTrend(trendMonths, code, paymentTrend, reversalTrend, accountTrendRows),
    };
  });
  const reviewCount = pendingSummary.reduce((total, row) => total + Number(row.value), 0);
  const [inventoryCounts, assetCounts] = inventorySummary;
  const activeStockCount = Number(inventoryCounts[0]?.itemCount ?? 0);
  const lowStockCount = Number(inventoryCounts[0]?.lowStockCount ?? 0);
  const stockValue = minorUnits(inventoryCounts[0]?.stockValue);
  const activeAssetCount = Number(assetCounts[0]?.assetCount ?? 0);
  const assetValue = minorUnits(assetCounts[0]?.assetValue);

  return (
    <ManagementPortalShell
      schoolName={context.schoolName}
      schoolLogoUrl={context.schoolLogoUrl}
      schoolEmail={context.schoolEmail}
      schoolPhone={context.schoolPhone}
      schoolAddress={context.schoolAddress}
      userName={context.user.name}
      portalType="finance"
      adminMode={adminView}
      permissions={context.grantedPermissions}
      academicYears={academicYearSelection?.years.map(({ id, name }) => ({ id, name }))}
      selectedAcademicYearId={academicYearSelection?.selectedYear?.id ?? null}
    >
      <main className="print-report-page min-w-0 space-y-5 bg-[#f5f6f8] p-4 sm:p-6 lg:p-8">
        <header className="print:hidden flex flex-col gap-4 rounded-[28px] border border-slate-100 bg-white p-5 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-7">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-violet-700">{mode === "fees" ? "Finance · Fees" : "School finance"}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{mode === "fees" ? "Fees overview" : "Finance overview"}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              {mode === "fees"
                ? "A live summary of fee collections, outstanding invoices, and recent receipts."
                : "A single view of fee collections, account activity, and school stock and assets."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {mode === "fees" && canManageFees && (
              <Link href="/admin/fees/collection?action=add-payment" className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800">
                Record payment <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
            {mode === "fees" && permissions.has("fees.manage") && <>
              <Link href="/admin/fees?section=invoices" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Generate invoices <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/admin/fees?section=structure" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Add fee structure <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/admin/fees?section=discounts" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Manage discounts <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </>}
            {canManageAccounts && <>
              <Link href="/admin/accounts?section=income" className="inline-flex h-10 items-center gap-2 rounded-full bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800">
                Record income <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/admin/accounts?section=expenses" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Add expense <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/admin/accounts?section=bank" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Add bank account <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </>}
            {canManageInventory && (
              <Link href="/admin/inventory?view=assets" className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Register asset <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
          </div>
        </header>

        <FinanceOverviewNavigation
          mode={mode}
          canManageFees={canManageFees}
          canManageFeeSetup={permissions.has("fees.manage")}
          canManageAccounts={canManageAccounts}
          canManageInventory={canManageInventory}
        />

        <section id="finance-overview-report" className="print-report-content space-y-5 print:space-y-4">
          <header className="print-report-heading rounded-[26px] border border-slate-100 bg-white p-5 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
            <p className="print-report-kicker text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">{mode === "fees" ? "Fees" : "Finance"} · {context.schoolName}</p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">{mode === "fees" ? "Your fees snapshot" : "Your financial snapshot"}</h2>
            <p className="mt-1 text-sm text-slate-500">Month to date · {monthStart} – {today} · six-month trend</p>
          </header>

          {(canManageFees || canManageAccounts) && financeSummaries.map((summary) => {
            const matchingBanks = bankAccounts.filter((bank) => bank.currency === summary.code);

            return (
              <section
                key={summary.code}
                aria-label={`${summary.name} monthly finance summary`}
                className="space-y-4 rounded-[28px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6"
              >
                <header className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-50 text-sm font-bold text-violet-700">
                      {summary.code}
                    </span>
                    <div>
                      <h3 className="font-semibold text-slate-950">{summary.name}</h3>
                      <p className="text-xs text-slate-500">Month-to-date overview</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500">
                    {monthStart} – {today}
                  </span>
                </header>

                {(canManageFees || canManageAccounts) && (
                  <>
                    <div className="grid min-w-0 gap-4 xl:grid-cols-3">
                      {canManageAccounts ? (
                        <CashAccountsCard
                          currency={summary.code}
                          balance={summary.bankBalance}
                          banks={matchingBanks}
                          bankBalances={bankBalances}
                        />
                      ) : (
                        <ReceivablesCard
                          currency={summary.code}
                          outstanding={summary.outstandingBalance}
                          outstandingCount={summary.outstandingCount}
                          overdue={summary.overdueBalance}
                          overdueCount={summary.overdueCount}
                        />
                      )}
                      <FinanceCashFlowCard
                        currency={summary.code}
                        income={summary.totalIncome}
                        expenses={summary.expenses}
                        net={summary.netSurplus}
                        canManageFees={canManageFees}
                        canManageAccounts={canManageAccounts}
                        feesOnly={mode === "fees"}
                      />
                      <FinanceMixChart
                        currency={summary.code}
                        values={[
                          { key: "feeCollections", amount: Number(summary.netFees) / 100 },
                          { key: "otherIncome", amount: Number(summary.otherIncome) / 100 },
                          { key: "expenses", amount: Number(summary.expenses) / 100 },
                        ]}
                      />
                    </div>

                    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {canManageFees && canManageAccounts && <>
                        <SummaryCard href="/admin/fees/collection?status=outstanding" label={`Outstanding fees · ${summary.outstandingCount} invoices`} value={currencyAmount(summary.outstandingBalance, summary.code)} icon={<CircleAlert size={19} />} alert={summary.outstandingBalance > BigInt(0)} />
                        <SummaryCard href="/admin/fees/collection?status=outstanding&overdue=true" label={`Overdue fees · ${summary.overdueCount} invoices`} value={currencyAmount(summary.overdueBalance, summary.code)} icon={<CircleAlert size={19} />} alert={summary.overdueBalance > BigInt(0)} />
                      </>}
                      {canManageAccounts && (
                        <SummaryCard href="/admin/accounts?section=reports&status=pending" label={`Awaiting review · ${summary.pendingCount} transactions`} value={currencyAmount(summary.pendingAmount, summary.code)} icon={<CircleAlert size={19} />} alert={summary.pendingCount > 0} />
                      )}
                    </div>

                    <FinanceTrendChart
                      currency={summary.code}
                      points={summary.trend.map((point) => ({
                        month: point.month,
                        feeCollections: Number(point.feeCollections) / 100,
                        income: Number(point.feeCollections + point.otherIncome) / 100,
                        expenses: Number(point.expenses) / 100,
                      }))}
                      feesOnly={mode === "fees"}
                    />
                  </>
                )}
              </section>
            );
          })}

          {canManageInventory && <section aria-label="Inventory and asset snapshot" className="space-y-4 rounded-[28px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">Inventory snapshot</h3>
              <p className="mt-1 text-xs text-slate-500">Active stock valued at average cost; assets shown at acquisition cost.</p>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
              <SummaryCard href="/admin/inventory?view=register" label="Active stock items" value={String(activeStockCount)} icon={<PackageOpen size={19} />} />
              <SummaryCard href="/admin/inventory?view=register" label="Stock value" value={currencyAmount(stockValue, currency)} icon={<PackageOpen size={19} />} />
              <SummaryCard href="/admin/inventory?view=register" label="Items at or below reorder level" value={String(lowStockCount)} icon={<CircleAlert size={19} />} alert={lowStockCount > 0} />
              <SummaryCard href="/admin/inventory?view=assets" label={`Active assets · ${activeAssetCount}`} value={currencyAmount(assetValue, currency)} icon={<Banknote size={19} />} />
            </div>
          </section>}

        </section>

        {canManageAccounts && reviewCount > 0 && (
          <aside className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-amber-200 bg-amber-50 p-4 text-amber-950">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CircleAlert size={18} />
              {reviewCount} transaction{reviewCount === 1 ? "" : "s"} awaiting approval
            </p>
            <Link href="/admin/accounts?section=reports&status=pending" className="text-sm font-bold underline underline-offset-2">
              Review transactions
            </Link>
          </aside>
        )}

        <section aria-label="Finance workspace shortcuts" className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {canManageFees && <>
            <ShortcutCard href="/admin/fees/collection" title="Fee collection" description="Find student invoices, record payments, and review balances." />
            <ShortcutCard href="/admin/fees/reports" title="Fee reports" description="Review fee collections, reversals, and outstanding balances." />
            {permissions.has("fees.manage") && <ShortcutCard href="/admin/fees" title="Fee setup" description="Manage fee structures, discounts, and scholarships." />}
          </>}
          {canManageAccounts && <>
            <ShortcutCard href="/admin/accounts?section=income" title="Income" description="Add income and review transaction status." />
            <ShortcutCard href="/admin/accounts?section=profit" title="Profit & loss" description="Review income and expense totals for a selected period." />
            <ShortcutCard href="/admin/accounts?section=expenses" title="Expenses" description="Add expenses and review approval status." />
            <ShortcutCard href="/admin/accounts?section=bank" title="Bank accounts" description="Review school cash and bank account balances." />
            <ShortcutCard href="/admin/accounts?section=reports" title="Accounts reports" description="Filter, print, and export finance activity." />
          </>}
          {canManageInventory && <>
            <ShortcutCard href="/admin/inventory" title="Inventory" description="Open stock levels, items, and recent movements." />
            <ShortcutCard href="/admin/inventory?view=assets" title="Assets" description="Register school property and review asset value and locations." />
          </>}
        </section>

        {(canManageFees || canManageAccounts || canManageInventory) && <section className="grid min-w-0 gap-4 xl:grid-cols-2">
          {canManageFees && <ActivityCard
            title="Recent fee receipts"
            href="/admin/fees/reports"
            linkLabel="Open fee reports"
            empty="No fee receipts have been recorded yet."
          >
            {recentPayments.map((payment) => (
              <article key={payment.id} className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold text-slate-900">{payment.receiptNumber}</h3>
                  <p className="mt-1 text-xs text-slate-500">{formatOverviewDate(payment.paidAt)}</p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-slate-800">
                  {currencyAmount(minorUnits(payment.amount) + minorUnits(payment.fineAmount), payment.currency)}
                </span>
              </article>
            ))}
          </ActivityCard>}
          {canManageAccounts && <ActivityCard
            title="Recent account activity"
            href="/admin/accounts?section=reports"
            linkLabel="Open accounts reports"
            empty="No accounting transactions have been recorded yet."
          >
            {recentTransactions.map((transaction) => (
              <article key={transaction.id} className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold text-slate-900">{transaction.description}</h3>
                  <p className="mt-1 break-words text-xs text-slate-500">
                    {transaction.transactionDate} · {transaction.accountName} · {transaction.status}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-slate-800">
                  {currencyAmount(minorUnits(transaction.amount), transaction.currency)}
                </span>
              </article>
            ))}
          </ActivityCard>}
          {canManageInventory && <ActivityCard
            title="Recent stock movements"
            href="/admin/inventory?view=movements"
            linkLabel="Open inventory"
            empty="No stock movements have been recorded yet."
          >
            {recentInventoryMovements.map((movement) => (
              <article key={movement.id} className="flex min-w-0 items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div className="min-w-0">
                  <h3 className="break-words text-sm font-semibold text-slate-900">{movement.name} <span className="font-normal text-slate-500">· {movement.sku}</span></h3>
                  <p className="mt-1 break-words text-xs capitalize text-slate-500">
                    {movement.movementType.replaceAll("_", " ")} · {formatOverviewDate(movement.createdAt)}{movement.reference ? ` · Ref: ${movement.reference}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold text-slate-800">{movement.quantity}</span>
              </article>
            ))}
          </ActivityCard>}
        </section>}
      </main>
    </ManagementPortalShell>
  );
}

type BankAccountOverview = {
  id: number;
  accountName: string;
  bankName: string;
  accountNumberLast4: string | null;
  currency: string;
};

function CashAccountsCard({
  currency,
  balance,
  banks,
  bankBalances,
}: {
  currency: string;
  balance: bigint;
  banks: BankAccountOverview[];
  bankBalances: Map<number, bigint>;
}) {
  return (
    <article className="min-w-0 rounded-[24px] border border-slate-100 bg-white p-4 sm:p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-slate-900">Cash &amp; bank</h4>
          <p className="mt-1 text-xs text-slate-500">{banks.length} active account{banks.length === 1 ? "" : "s"}</p>
        </div>
        <Link
          href="/admin/accounts?section=bank"
          className="rounded-full bg-slate-50 p-2 text-slate-500 transition hover:bg-violet-50 hover:text-violet-700"
          aria-label="Manage bank accounts"
        >
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <p className="mt-5 break-words text-3xl font-semibold tracking-tight text-slate-950">
        {currencyAmount(balance, currency)}
      </p>
      <p className="mt-1 text-xs text-slate-500">Available across linked accounts</p>
      <div className="mt-5 space-y-3">
        {banks.slice(0, 3).map((bank) => (
          <div key={bank.id} className="flex min-w-0 items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-800">{bank.accountName}</p>
              <p className="truncate text-xs text-slate-500">
                {bank.bankName}{bank.accountNumberLast4 ? ` ···· ${bank.accountNumberLast4}` : ""}
              </p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">
              {currencyAmount(bankBalances.get(bank.id) ?? BigInt(0), currency)}
            </span>
          </div>
        ))}
        {banks.length === 0 && (
          <p className="border-t border-slate-100 pt-3 text-sm text-slate-500">
            No active accounts yet. Add a bank account to track available funds.
          </p>
        )}
      </div>
    </article>
  );
}

function ReceivablesCard({
  currency,
  outstanding,
  outstandingCount,
  overdue,
  overdueCount,
}: {
  currency: string;
  outstanding: bigint;
  outstandingCount: number;
  overdue: bigint;
  overdueCount: number;
}) {
  return (
    <article className="min-w-0 rounded-[24px] border border-slate-100 bg-white p-4 sm:p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-slate-900">Fee receivables</h4>
          <p className="mt-1 text-xs text-slate-500">Outstanding balances</p>
        </div>
        <span className="rounded-full bg-amber-50 p-2 text-amber-700">
          <CircleAlert size={16} aria-hidden="true" />
        </span>
      </header>
      <p className="mt-5 break-words text-3xl font-semibold tracking-tight text-slate-950">
        {currencyAmount(outstanding, currency)}
      </p>
      <p className="mt-1 text-xs text-slate-500">{outstandingCount} invoices outstanding</p>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div>
          <p className="text-xs font-medium text-slate-500">Overdue</p>
          <p className="mt-1 text-sm font-semibold text-rose-700">
            {currencyAmount(overdue, currency)} <span className="font-normal text-slate-500">· {overdueCount}</span>
          </p>
        </div>
        <Link
          href="/admin/fees/collection?status=outstanding"
          className="shrink-0 text-sm font-semibold text-violet-700 transition hover:text-violet-900"
        >
          Review
        </Link>
      </div>
    </article>
  );
}

function FinanceCashFlowCard({
  currency,
  income,
  expenses,
  net,
  canManageFees,
  canManageAccounts,
  feesOnly,
}: {
  currency: string;
  income: bigint;
  expenses: bigint;
  net: bigint;
  canManageFees: boolean;
  canManageAccounts: boolean;
  feesOnly: boolean;
}) {
  const positiveIncome = income > BigInt(0) ? income : BigInt(0);
  const positiveExpenses = expenses > BigInt(0) ? expenses : BigInt(0);
  const maximum = positiveIncome > positiveExpenses ? positiveIncome : positiveExpenses;
  const barWidth = (amount: bigint) => maximum > BigInt(0)
    ? Number(amount * BigInt(10000) / maximum) / 100
    : 0;
  const incomeLabel = feesOnly
    ? "Net fee collections"
    : canManageFees && canManageAccounts
      ? "Operating income"
      : "Approved income";

  return (
    <article className="min-w-0 rounded-[24px] border border-slate-100 bg-white p-4 sm:p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-slate-900">{feesOnly ? "Fee collections" : "Monthly cash flow"}</h4>
          <p className="mt-1 text-xs text-slate-500">Actuals for this month</p>
        </div>
        <Link
          href={canManageAccounts ? "/admin/accounts?section=profit" : "/admin/fees/reports"}
          className="text-xs font-semibold text-violet-700 transition hover:text-violet-900"
        >
          Details <ArrowUpRight className="inline" size={13} aria-hidden="true" />
        </Link>
      </header>
      <p className="mt-5 break-words text-3xl font-semibold tracking-tight text-slate-950">
        {currencyAmount(income, currency)}
      </p>
      <p className="mt-1 text-xs text-slate-500">{incomeLabel}</p>
      <div className="mt-5 space-y-4">
        <CashFlowBar label={incomeLabel} value={positiveIncome} width={barWidth(positiveIncome)} color="bg-violet-600" currency={currency} />
        {canManageAccounts && (
          <CashFlowBar label="Approved expenses" value={positiveExpenses} width={barWidth(positiveExpenses)} color="bg-slate-900" currency={currency} />
        )}
      </div>
      {canManageAccounts && (
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <span className="text-xs font-medium text-slate-500">Net cash flow</span>
          <span className={`text-sm font-semibold tabular-nums ${net < BigInt(0) ? "text-rose-700" : "text-slate-900"}`}>
            {currencyAmount(net, currency)}
          </span>
        </div>
      )}
    </article>
  );
}

function CashFlowBar({
  label,
  value,
  width,
  color,
  currency,
}: {
  label: string;
  value: bigint;
  width: number;
  color: string;
  currency: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium text-slate-600">{label}</span>
        <span className="shrink-0 tabular-nums text-slate-700">{currencyAmount(value, currency)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  alert = false,
  href,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  alert?: boolean;
  href: string;
}) {
  return <Link href={href} className="group block min-w-0 rounded-[22px] border border-slate-100 bg-white p-4 transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:p-5">
    <div className="flex items-start justify-between gap-3">
      <p className="min-w-0 text-sm font-medium leading-snug text-slate-600">{label}</p>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${alert ? "bg-rose-50 text-rose-600" : "bg-violet-50 text-violet-700"}`}>{icon}</span>
    </div>
    <p className={`mt-3 break-words text-xl font-semibold tabular-nums sm:text-2xl ${alert ? "text-rose-700" : "text-slate-950"}`}>{value}</p>
    <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 transition group-hover:text-violet-900 print:hidden">
      View details <ArrowUpRight size={13} aria-hidden="true" />
    </span>
  </Link>;
}

function ShortcutCard({
  href,
  title,
  description,
}: {
  href: string;
  title: string;
  description: string;
}) {
  return <Link href={href}
    className="min-w-0 rounded-[22px] border border-slate-100 bg-white p-4 transition hover:border-violet-200 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700">
    <h2 className="break-words font-semibold text-slate-950">{title}</h2>
    <p className="mt-1 break-words text-sm text-slate-600">{description}</p>
  </Link>;
}

function ActivityCard({
  title,
  href,
  linkLabel,
  empty,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  empty: string;
  children: React.ReactNode;
}) {
  return <section className="min-w-0 overflow-hidden rounded-[24px] border border-slate-100 bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
      <h2 className="font-semibold text-slate-950">{title}</h2>
      <Link href={href} className="text-sm font-semibold text-violet-700">{linkLabel}</Link>
    </header>
    <div className="space-y-2 p-3 sm:p-4">
      {Children.count(children) > 0 ? children : <p className="py-5 text-center text-sm text-slate-500">{empty}</p>}
    </div>
  </section>;
}
