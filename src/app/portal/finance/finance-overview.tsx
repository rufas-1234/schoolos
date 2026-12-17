import Link from "next/link";
import { Children } from "react";
import { and, count, desc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import {
  ArrowUpRight,
  Banknote,
  ChartNoAxesCombined,
  CircleAlert,
  CreditCard,
  Landmark,
  PackageOpen,
  ReceiptText,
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
  students,
} from "@/db/schema";
import { AdminDataTable } from "@/components/admin-data-table";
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

const quickActionBaseClass = "inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-xs font-semibold leading-tight transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:text-sm";
const primaryQuickActionClass = `${quickActionBaseClass} bg-violet-700 text-white hover:bg-violet-800`;
const secondaryQuickActionClass = `${quickActionBaseClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;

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
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB", { dateStyle: "medium" });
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
  const hasQuickActions = mode === "fees"
    ? canManageFees || permissions.has("fees.manage")
    : canManageAccounts || canManageInventory;
  const usePlainSurfaces = mode === "finance";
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
    topOutstandingStudents,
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
        ? cachedFeeOverviewQuery(schoolId, today, "recent-receipts", () => db.select({
          id: feePayments.id,
          publicId: feePayments.publicId,
          receiptNumber: feePayments.receiptNumber,
          amount: feePayments.amount,
          currency: studentFeeInvoices.currency,
          paidAt: feePayments.paidAt,
          studentFirstName: students.firstName,
          studentLastName: students.lastName,
          admissionNumber: students.admissionNumber,
        }).from(feePayments)
          .innerJoin(studentFeeInvoices, and(
            eq(studentFeeInvoices.id, feePayments.invoiceId),
            eq(studentFeeInvoices.schoolId, schoolId),
          ))
          .innerJoin(students, and(
            eq(students.id, studentFeeInvoices.studentId),
            eq(students.schoolId, schoolId),
          ))
          .where(and(
            eq(feePayments.schoolId, schoolId),
            sql`(${feePayments.notes} IS NULL OR ${feePayments.notes} NOT LIKE 'TEST DATA ONLY -%')`,
          ))
          .orderBy(desc(feePayments.paidAt), desc(feePayments.id))
          .limit(50))
        : Promise.resolve([]),
      canManageFees
        ? cachedFeeOverviewQuery(schoolId, today, "top-outstanding-students", () => db.select({
          studentId: students.id,
          studentFirstName: students.firstName,
          studentLastName: students.lastName,
          admissionNumber: students.admissionNumber,
          currency: studentFeeInvoices.currency,
          invoiceCount: count(),
          overdueCount: sql<number>`COALESCE(SUM(CASE WHEN ${studentFeeInvoices.dueDate} < ${today} THEN 1 ELSE 0 END), 0)`,
          balanceMinor: sql<string>`COALESCE(SUM(${balanceMinor}), 0)`,
        }).from(studentFeeInvoices)
          .innerJoin(students, and(
            eq(students.id, studentFeeInvoices.studentId),
            eq(students.schoolId, schoolId),
          ))
          .leftJoin(paymentTotals, eq(paymentTotals.invoiceId, studentFeeInvoices.id))
          .where(and(
            eq(studentFeeInvoices.schoolId, schoolId),
            gt(totalDue, paid),
          ))
          .groupBy(
            students.id,
            students.firstName,
            students.lastName,
            students.admissionNumber,
            studentFeeInvoices.currency,
          )
          .orderBy(desc(sql`SUM(${balanceMinor})`))
          .limit(5))
        : Promise.resolve([] as Array<{
          studentId: number;
          studentFirstName: string;
          studentLastName: string;
          admissionNumber: string | null;
          currency: string;
          invoiceCount: number;
          overdueCount: number;
          balanceMinor: string;
        }>),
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
      schoolMotto={context.schoolMotto}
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
        <header className={`print:hidden bg-white p-5 sm:p-7 ${usePlainSurfaces ? "rounded-2xl" : "rounded-[28px] border border-slate-100 shadow-sm"}`}>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-violet-700">{mode === "fees" ? "Finance · Fees" : "School operations"}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{mode === "fees" ? "Fees overview" : "Finance overview"}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              {mode === "fees"
                ? "A live summary of fee collections, outstanding invoices, and recent receipts."
                : "A single view of fee collections, account activity, and school stock and assets."}
            </p>
          </div>
        </header>

        <FinanceOverviewNavigation
          mode={mode}
          canManageFees={canManageFees}
          canManageFeeSetup={permissions.has("fees.manage")}
          canManageAccounts={canManageAccounts}
          canManageInventory={canManageInventory}
        />

        {hasQuickActions && (
          <section aria-label="Finance quick actions" className={`space-y-3 bg-white p-4 sm:p-5 ${usePlainSurfaces ? "rounded-2xl" : "rounded-[24px] border border-slate-100 shadow-sm"}`}>
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Quick actions</h2>
            <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {mode === "fees" && canManageFees && (
                <Link href="/admin/fees/collection?action=add-payment" className={primaryQuickActionClass}>
                  Add payment <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
              )}
              {mode === "fees" && permissions.has("fees.manage") && <>
                <Link href="/admin/fees?section=invoices" className={secondaryQuickActionClass}>
                  Generate invoices <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
                <Link href="/admin/fees?section=structure" className={secondaryQuickActionClass}>
                  Add fee structure <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
                <Link href="/admin/fees?section=discounts" className={secondaryQuickActionClass}>
                  Manage discounts <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
              </>}
              {canManageAccounts && <>
                <Link href="/admin/accounts?section=income" className={primaryQuickActionClass}>
                  Add income <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
                <Link href="/admin/accounts?section=expenses" className={secondaryQuickActionClass}>
                  Add expense <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
                <Link href="/admin/accounts?section=bank" className={secondaryQuickActionClass}>
                  Add bank account <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
              </>}
              {canManageInventory && (
                <Link href="/admin/inventory?view=assets" className={secondaryQuickActionClass}>
                  Register asset <ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
                </Link>
              )}
            </nav>
          </section>
        )}

        <section id="finance-overview-report" className="print-report-content space-y-5 print:space-y-4">
          <header className={`print-report-heading bg-white p-5 sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none ${usePlainSurfaces ? "rounded-2xl" : "rounded-[26px] border border-slate-100 shadow-sm"}`}>
            <p className="print-report-kicker text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">{mode === "fees" ? "Fees" : "Finance"} · {context.schoolName}</p>
            <h2>{mode === "fees" ? "Fees dashboard" : "Finance dashboard"}</h2>
            <p>Month to date: {monthStart} through {today} · six-month trend · amounts shown by currency</p>
          </header>

          {financeSummaries.map((summary) => (
            <section
              key={summary.code}
              aria-label={`${summary.name} monthly finance summary`}
              className={usePlainSurfaces ? "space-y-4 sm:space-y-5" : "space-y-4 rounded-[28px] border border-slate-100 bg-white p-4 shadow-sm sm:space-y-5 sm:p-6"}
            >
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">
                {summary.code} · {summary.name}
              </h3>
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {canManageFees && <>
                  <SummaryCard plain={usePlainSurfaces} href={`/admin/fees/reports?from=${monthStart}&to=${today}`} label="Net fee collections · month to date" value={currencyAmount(summary.netFees, summary.code)} icon={<CreditCard size={19} />} />
                  <SummaryCard plain={usePlainSurfaces} href="/admin/fees/collection?status=outstanding" label={`Outstanding fees · ${summary.outstandingCount} invoices`} value={currencyAmount(summary.outstandingBalance, summary.code)} icon={<CircleAlert size={19} />} alert={summary.outstandingBalance > BigInt(0)} />
                  <SummaryCard plain={usePlainSurfaces} href="/admin/fees/collection?status=outstanding&overdue=true" label={`Overdue fees · ${summary.overdueCount} invoices`} value={currencyAmount(summary.overdueBalance, summary.code)} icon={<CircleAlert size={19} />} alert={summary.overdueBalance > BigInt(0)} />
                </>}
                {canManageAccounts && <>
                  {canManageFees && <SummaryCard plain={usePlainSurfaces} href={`/admin/accounts?section=profit&from=${monthStart}&to=${today}`} label="Total operating income · month to date" value={currencyAmount(summary.totalIncome, summary.code)} icon={<Banknote size={19} />} />}
                  <SummaryCard plain={usePlainSurfaces} href="/admin/accounts?section=income" label="Other approved income · month to date" value={currencyAmount(summary.otherIncome, summary.code)} icon={<Banknote size={19} />} />
                  <SummaryCard plain={usePlainSurfaces} href="/admin/accounts?section=expenses" label="Approved expenses · month to date" value={currencyAmount(summary.expenses, summary.code)} icon={<ReceiptText size={19} />} />
                  {canManageFees && <SummaryCard plain={usePlainSurfaces} href={`/admin/accounts?section=profit&from=${monthStart}&to=${today}`} label="Operating surplus / (deficit) · month to date" value={currencyAmount(summary.netSurplus, summary.code)} icon={<ChartNoAxesCombined size={19} />} alert={summary.netSurplus < BigInt(0)} />}
                  <SummaryCard plain={usePlainSurfaces} href="/admin/accounts?section=reports&status=pending" label={`Awaiting review · ${summary.pendingCount} transactions`} value={currencyAmount(summary.pendingAmount, summary.code)} icon={<CircleAlert size={19} />} alert={summary.pendingCount > 0} />
                  <SummaryCard plain={usePlainSurfaces} href="/admin/accounts?section=bank" label={`Cash & bank · ${summary.bankAccountCount} active accounts`} value={currencyAmount(summary.bankBalance, summary.code)} icon={<Landmark size={19} />} alert={summary.bankBalance < BigInt(0)} />
                </>}
              </div>
              {(canManageFees || canManageAccounts) && (
                <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
                  <FinanceTrendChart
                    currency={summary.code}
                    plain={usePlainSurfaces}
                    points={summary.trend.map((point) => ({
                      month: point.month,
                      feeCollections: Number(point.feeCollections) / 100,
                      income: Number(point.feeCollections + point.otherIncome) / 100,
                      expenses: Number(point.expenses) / 100,
                    }))}
                    feesOnly={mode === "fees"}
                  />
                  <FinanceMixChart
                    currency={summary.code}
                    plain={usePlainSurfaces}
                    values={[
                      { key: "feeCollections", amount: Number(summary.netFees) / 100 },
                      { key: "otherIncome", amount: Number(summary.otherIncome) / 100 },
                      { key: "expenses", amount: Number(summary.expenses) / 100 },
                    ]}
                  />
                </div>
              )}
            </section>
          ))}

          {canManageInventory && <section aria-label="Inventory and asset snapshot" className={usePlainSurfaces ? "space-y-4" : "space-y-4 rounded-[28px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6"}>
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">Inventory snapshot</h3>
              <p className="mt-1 text-xs text-slate-500">Active stock valued at average cost; assets shown at acquisition cost.</p>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4">
              <SummaryCard plain={usePlainSurfaces} href="/admin/inventory?view=register" label="Active stock items" value={String(activeStockCount)} icon={<PackageOpen size={19} />} />
              <SummaryCard plain={usePlainSurfaces} href="/admin/inventory?view=register" label="Stock value" value={currencyAmount(stockValue, currency)} icon={<PackageOpen size={19} />} />
              <SummaryCard plain={usePlainSurfaces} href="/admin/inventory?view=register" label="Items at or below reorder level" value={String(lowStockCount)} icon={<CircleAlert size={19} />} alert={lowStockCount > 0} />
              <SummaryCard plain={usePlainSurfaces} href="/admin/inventory?view=assets" label={`Active assets · ${activeAssetCount}`} value={currencyAmount(assetValue, currency)} icon={<Banknote size={19} />} />
            </div>
          </section>}

          {canManageAccounts && bankAccounts.length > 0 && (
            <section aria-label="Bank account balances" className={usePlainSurfaces ? "space-y-4" : "space-y-4 rounded-[28px] border border-slate-100 bg-white p-4 shadow-sm sm:p-6"}>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">Cash and bank position</h3>
                </div>
                <Link href="/admin/accounts?section=bank" className="text-sm font-semibold text-violet-700">Manage bank accounts</Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {bankAccounts.map((bank) => (
                  <article key={bank.id} className={`min-w-0 rounded-2xl p-4 ${usePlainSurfaces ? "bg-slate-50" : "border border-slate-100 bg-white"}`}>
                    <p className="break-words text-sm font-semibold text-slate-900">{bank.accountName}</p>
                    <p className="mt-1 break-words text-xs text-slate-500">
                      {bank.bankName}{bank.accountNumberLast4 ? ` ···· ${bank.accountNumberLast4}` : ""} · {bank.currency}
                    </p>
                    <p className="mt-3 break-words text-lg font-bold tabular-nums text-slate-950">
                      {currencyAmount(bankBalances.get(bank.id) ?? BigInt(0), bank.currency)}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}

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

        <section aria-label="Finance workspace shortcuts" className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">Explore finance</h2>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {canManageFees && <>
              <ShortcutCard plain={usePlainSurfaces} href="/admin/fees/collection" title="Fee collection" description="Find student invoices, record payments, and review balances." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/fees/reports" title="Fee reports" description="Review fee collections, reversals, and outstanding balances." />
              {permissions.has("fees.manage") && <ShortcutCard plain={usePlainSurfaces} href="/admin/fees" title="Fee setup" description="Manage fee structures, discounts, and scholarships." />}
            </>}
            {canManageAccounts && <>
              <ShortcutCard plain={usePlainSurfaces} href="/admin/accounts?section=income" title="Income" description="Add income and review transaction status." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/accounts?section=profit" title="Profit & loss" description="Review income and expense totals for a selected period." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/accounts?section=expenses" title="Expenses" description="Add expenses and review approval status." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/accounts/budgets" title="Budgets" description="Set income and expense targets, approve budgets, and compare them with actuals." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/accounts?section=bank" title="Bank accounts" description="Review school cash and bank account balances." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/accounts?section=reports" title="Accounts reports" description="Filter, print, and export finance activity." />
            </>}
            {canManageInventory && <>
              <ShortcutCard plain={usePlainSurfaces} href="/admin/inventory" title="Inventory" description="Open stock levels, items, and recent movements." />
              <ShortcutCard plain={usePlainSurfaces} href="/admin/inventory?view=assets" title="Assets" description="Register school property and review asset value and locations." />
            </>}
          </div>
        </section>

        {(canManageFees || canManageAccounts || canManageInventory) && <section className="grid min-w-0 gap-4 xl:grid-cols-2">
          {canManageFees && <AdminDataTable
            title="Recent fee receipts"
            columns={[
              { key: "receiptNumber", label: "Receipt" },
              { key: "paidOn", label: "Date" },
              { key: "student", label: "Student" },
              { key: "amount", label: "Amount" },
            ]}
            rows={recentPayments.map((payment) => {
              const studentName = `${payment.studentFirstName} ${payment.studentLastName}`.trim();
              const paidOn = formatOverviewDate(payment.paidAt);
              const amount = currencyAmount(minorUnits(payment.amount), payment.currency);
              return {
                id: payment.id,
                values: {
                  receiptNumber: payment.receiptNumber,
                  paidOn,
                  student: studentName,
                  amount,
                },
                searchableText: `${payment.receiptNumber} ${studentName} ${payment.admissionNumber ?? ""} ${paidOn} ${amount}`,
                actions: (
                  <Link
                    href={`/admin/fees/receipt/${encodeURIComponent(payment.publicId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Print receipt
                  </Link>
                ),
              };
            })}
            emptyMessage="No fee receipts have been recorded yet."
            hideDefaultView
            mobileCardView
            fitTableToContainer
            nowrapActions
            toolbarActions={
              <Link
                href="/admin/fees/reports"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Open fee reports
              </Link>
            }
          />}
          {canManageFees && <ActivityCard
            plain={usePlainSurfaces}
            title="Largest outstanding balances"
            href="/admin/fees/collection?status=outstanding"
            linkLabel="Review outstanding fees"
            empty="No student fee balances are currently outstanding."
          >
            {topOutstandingStudents.map((student) => {
              const studentName = `${student.studentFirstName} ${student.studentLastName}`.trim();
              return (
                <article
                  key={`${student.studentId}-${student.currency}`}
                  className={`flex min-w-0 items-start justify-between gap-3 rounded-xl p-3 ${usePlainSurfaces ? "bg-slate-50" : "border border-slate-100"}`}
                >
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold text-slate-900">{studentName}</h3>
                    <p className="mt-1 break-words text-xs text-slate-500">
                      {student.admissionNumber ? `${student.admissionNumber} · ` : ""}
                      {student.invoiceCount} outstanding invoice{student.invoiceCount === 1 ? "" : "s"}
                      {student.overdueCount > 0 ? ` · ${student.overdueCount} overdue` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-slate-800">
                    {currencyAmount(BigInt(student.balanceMinor), student.currency)}
                  </span>
                </article>
              );
            })}
          </ActivityCard>}
          {canManageAccounts && <ActivityCard
            plain={usePlainSurfaces}
            title="Recent account activity"
            href="/admin/accounts?section=reports"
            linkLabel="Open accounts reports"
            empty="No accounting transactions have been recorded yet."
          >
            {recentTransactions.map((transaction) => (
              <article key={transaction.id} className={`flex min-w-0 items-start justify-between gap-3 rounded-xl p-3 ${usePlainSurfaces ? "bg-slate-50" : "border border-slate-100"}`}>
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
            plain={usePlainSurfaces}
            title="Recent stock movements"
            href="/admin/inventory?view=movements"
            linkLabel="Open inventory"
            empty="No stock movements have been recorded yet."
          >
            {recentInventoryMovements.map((movement) => (
              <article key={movement.id} className={`flex min-w-0 items-start justify-between gap-3 rounded-xl p-3 ${usePlainSurfaces ? "bg-slate-50" : "border border-slate-100"}`}>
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

function SummaryCard({
  label,
  value,
  icon,
  alert = false,
  href,
  plain = false,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  alert?: boolean;
  href: string;
  plain?: boolean;
}) {
  return <Link href={href} className={`group block min-w-0 bg-white p-4 transition ${plain ? "rounded-2xl hover:bg-slate-50" : "rounded-[22px] border border-slate-100 hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-md"} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:p-5`}>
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
  plain = false,
}: {
  href: string;
  title: string;
  description: string;
  plain?: boolean;
}) {
  return <Link href={href}
    className={`min-w-0 bg-white p-4 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700 ${plain ? "rounded-2xl hover:bg-slate-50" : "rounded-[22px] border border-slate-100 hover:border-violet-200 hover:shadow-sm"}`}>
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
  plain = false,
}: {
  title: string;
  href: string;
  linkLabel: string;
  empty: string;
  children: React.ReactNode;
  plain?: boolean;
}) {
  return <section className={`min-w-0 overflow-hidden bg-white ${plain ? "rounded-2xl" : "rounded-[24px] border border-slate-100 shadow-sm"}`}>
    <header className={`flex flex-wrap items-center justify-between gap-3 p-4 ${plain ? "" : "border-b border-slate-100"}`}>
      <h2 className="font-semibold text-slate-950">{title}</h2>
      <Link href={href} className="text-sm font-semibold text-violet-700">{linkLabel}</Link>
    </header>
    <div className="space-y-2 p-3 sm:p-4">
      {Children.count(children) > 0 ? children : <p className="py-5 text-center text-sm text-slate-500">{empty}</p>}
    </div>
  </section>;
}
