import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  chartOfAccounts,
  generalLedgerEntries,
  generalLedgerLines,
  schoolBankAccounts,
} from "@/db/schema";
import { isCalendarDate } from "@/lib/academic-policy";
import { formatCostMinorUnits, parseCostMinorUnits } from "@/lib/inventory-policy";
import {
  feeReceiptLedgerAccountCodes,
  getGeneralLedgerLineError,
  reverseTwoLineLedgerEntry,
  type GeneralLedgerLineDraft,
} from "@/lib/general-ledger-policy";

type LedgerTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type GeneralLedgerEntryInput = {
  schoolId: number;
  sourceType: string;
  sourcePublicId: string;
  reversalOfPublicId?: string | null;
  postingDate: string;
  currency: string;
  description: string;
  createdBy: string | null;
  lines: GeneralLedgerLineDraft[];
};

export async function requireSchoolChartAccount(
  tx: LedgerTransaction,
  schoolId: number,
  code: string,
  accountType: string,
): Promise<number> {
  const [account] = await tx.select({ id: chartOfAccounts.id }).from(chartOfAccounts)
    .where(and(
      eq(chartOfAccounts.schoolId, schoolId),
      eq(chartOfAccounts.code, code),
      eq(chartOfAccounts.accountType, accountType),
      eq(chartOfAccounts.status, "active"),
    )).limit(1);
  if (!account) throw new Error(`Required active chart account ${code} (${accountType}) is missing.`);
  return account.id;
}

export async function postGeneralLedgerEntry(
  tx: LedgerTransaction,
  entry: GeneralLedgerEntryInput,
): Promise<number> {
  const description = entry.description.trim();
  if (!Number.isSafeInteger(entry.schoolId) || entry.schoolId <= 0 ||
    !entry.sourceType.trim() || entry.sourceType.length > 40 ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(entry.sourcePublicId) ||
    !isCalendarDate(entry.postingDate) ||
    !/^[A-Z]{3}$/.test(entry.currency) ||
    !description || description.length > 1000) {
    throw new Error("General ledger entry details are invalid.");
  }
  const lineError = getGeneralLedgerLineError(entry.lines);
  if (lineError) throw new Error(lineError);

  const existing = await tx.select({ id: generalLedgerEntries.id }).from(generalLedgerEntries)
    .where(and(
      eq(generalLedgerEntries.schoolId, entry.schoolId),
      eq(generalLedgerEntries.sourceType, entry.sourceType),
      eq(generalLedgerEntries.sourcePublicId, entry.sourcePublicId),
    )).limit(1);
  if (existing[0]) return existing[0].id;

  const accountIds = [...new Set(entry.lines.map((line) => line.accountId))];
  const accounts = await tx.select({ id: chartOfAccounts.id }).from(chartOfAccounts)
    .where(and(
      eq(chartOfAccounts.schoolId, entry.schoolId),
      inArray(chartOfAccounts.id, accountIds),
    ));
  if (accounts.length !== accountIds.length) {
    throw new Error("Every general ledger account must belong to this school.");
  }

  const bankAccountIds = [...new Set(entry.lines
    .map((line) => line.bankAccountId ?? null)
    .filter((id): id is number => id !== null))];
  if (bankAccountIds.length) {
    const bankAccounts = await tx.select({
      id: schoolBankAccounts.id,
      chartAccountId: schoolBankAccounts.chartAccountId,
      currency: schoolBankAccounts.currency,
    }).from(schoolBankAccounts).where(and(
      eq(schoolBankAccounts.schoolId, entry.schoolId),
      inArray(schoolBankAccounts.id, bankAccountIds),
    ));
    if (bankAccounts.length !== bankAccountIds.length) {
      throw new Error("Every general ledger bank account must belong to this school.");
    }
    const bankById = new Map(bankAccounts.map((account) => [account.id, account]));
    for (const line of entry.lines) {
      if (line.bankAccountId === null || line.bankAccountId === undefined) continue;
      const bankAccount = bankById.get(line.bankAccountId);
      if (!bankAccount || bankAccount.chartAccountId !== line.accountId || bankAccount.currency !== entry.currency) {
        throw new Error("The ledger line must match its linked bank account and currency.");
      }
    }
  }

  const publicId = randomUUID();
  await tx.insert(generalLedgerEntries).values({
    publicId,
    schoolId: entry.schoolId,
    entryNumber: `GL-${entry.sourcePublicId.replace(/-/g, "").toUpperCase()}`,
    sourceType: entry.sourceType,
    sourcePublicId: entry.sourcePublicId,
    reversalOfPublicId: entry.reversalOfPublicId ?? null,
    postingDate: entry.postingDate,
    currency: entry.currency,
    description,
    createdBy: entry.createdBy,
  });
  const [createdEntry] = await tx.select({ id: generalLedgerEntries.id }).from(generalLedgerEntries)
    .where(and(
      eq(generalLedgerEntries.schoolId, entry.schoolId),
      eq(generalLedgerEntries.sourceType, entry.sourceType),
      eq(generalLedgerEntries.sourcePublicId, entry.sourcePublicId),
    )).limit(1);
  if (!createdEntry) throw new Error("The general ledger entry could not be loaded.");

  await tx.insert(generalLedgerLines).values(entry.lines.map((line, index) => ({
    schoolId: entry.schoolId,
    entryId: createdEntry.id,
    lineNumber: index + 1,
    accountId: line.accountId,
    bankAccountId: line.bankAccountId ?? null,
    debitAmount: formatCostMinorUnits(line.debitMinor),
    creditAmount: formatCostMinorUnits(line.creditMinor),
    description: line.description?.trim() || null,
  })));
  return createdEntry.id;
}

export async function postFeeReceipt(
  tx: LedgerTransaction,
  input: {
    schoolId: number;
    sourceType: string;
    sourcePublicId: string;
    postingDate: string;
    currency: string;
    amountMinor: bigint;
    paymentMethod: string;
    description: string;
    createdBy: string;
  },
) {
  const accounts = feeReceiptLedgerAccountCodes(input.paymentMethod);
  const debitType = accounts.debit === "2100" ? "liability" : "asset";
  const debitAccountId = await requireSchoolChartAccount(tx, input.schoolId, accounts.debit, debitType);
  const incomeAccountId = await requireSchoolChartAccount(tx, input.schoolId, accounts.credit, "income");
  await postGeneralLedgerEntry(tx, {
    ...input,
    lines: [
      { accountId: debitAccountId, debitMinor: input.amountMinor, creditMinor: BigInt(0) },
      { accountId: incomeAccountId, debitMinor: BigInt(0), creditMinor: input.amountMinor },
    ],
  });
}

export async function postFeeAdvanceReceipt(
  tx: LedgerTransaction,
  input: {
    schoolId: number;
    sourcePublicId: string;
    postingDate: string;
    currency: string;
    amountMinor: bigint;
    paymentMethod: string;
    description: string;
    createdBy: string;
  },
) {
  const assetCode = input.paymentMethod === "cash" ? "1000" : "1020";
  const assetAccountId = await requireSchoolChartAccount(tx, input.schoolId, assetCode, "asset");
  const liabilityAccountId = await requireSchoolChartAccount(tx, input.schoolId, "2100", "liability");
  await postGeneralLedgerEntry(tx, {
    ...input,
    sourceType: "fee_advance_received",
    lines: [
      { accountId: assetAccountId, debitMinor: input.amountMinor, creditMinor: BigInt(0) },
      { accountId: liabilityAccountId, debitMinor: BigInt(0), creditMinor: input.amountMinor },
    ],
  });
}

export async function postFeePaymentReversal(
  tx: LedgerTransaction,
  input: {
    schoolId: number;
    sourcePublicId: string;
    originalPaymentPublicId: string;
    postingDate: string;
    currency: string;
    amountMinor: bigint;
    description: string;
    createdBy: string;
  },
) {
  const [originalEntry] = await tx.select({
    id: generalLedgerEntries.id,
    currency: generalLedgerEntries.currency,
  }).from(generalLedgerEntries).where(and(
    eq(generalLedgerEntries.schoolId, input.schoolId),
    eq(generalLedgerEntries.sourceType, "fee_payment"),
    eq(generalLedgerEntries.sourcePublicId, input.originalPaymentPublicId),
  )).limit(1);
  if (!originalEntry || originalEntry.currency !== input.currency) {
    throw new Error("The original fee receipt ledger entry is missing or uses a different currency.");
  }

  const originalLines = await tx.select({
    accountId: generalLedgerLines.accountId,
    bankAccountId: generalLedgerLines.bankAccountId,
    debitAmount: generalLedgerLines.debitAmount,
    creditAmount: generalLedgerLines.creditAmount,
  }).from(generalLedgerLines).where(and(
    eq(generalLedgerLines.schoolId, input.schoolId),
    eq(generalLedgerLines.entryId, originalEntry.id),
  )).orderBy(asc(generalLedgerLines.lineNumber));
  if (originalLines.length !== 2) throw new Error("The original fee receipt cannot be reversed safely.");
  const sourceLines = originalLines.map((line) => {
    const debitMinor = parseCostMinorUnits(line.debitAmount);
    const creditMinor = parseCostMinorUnits(line.creditAmount);
    if (debitMinor === null || creditMinor === null) {
      throw new Error("Stored fee receipt ledger amount is invalid.");
    }
    return {
      accountId: line.accountId,
      bankAccountId: line.bankAccountId,
      debitMinor,
      creditMinor,
    };
  });
  const reversalLines = reverseTwoLineLedgerEntry(sourceLines, input.amountMinor);
  if (!reversalLines) {
    throw new Error("The fee payment reversal exceeds or does not balance against its original receipt.");
  }

  await postGeneralLedgerEntry(tx, {
    schoolId: input.schoolId,
    sourceType: "fee_payment_reversal",
    sourcePublicId: input.sourcePublicId,
    reversalOfPublicId: input.originalPaymentPublicId,
    postingDate: input.postingDate,
    currency: input.currency,
    description: input.description,
    createdBy: input.createdBy,
    lines: reversalLines,
  });
}
