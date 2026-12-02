"use server";

import { randomUUID } from "node:crypto";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  bankReconciliationItems,
  bankReconciliations,
  generalLedgerEntries,
  generalLedgerLines,
  schoolBankAccounts,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isCalendarDate } from "@/lib/academic-policy";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { parseCostMinorUnits } from "@/lib/inventory-policy";
import {
  BankStatementValidationError,
  evaluateBankReconciliation,
  formatSignedMoneyMinorUnits,
  parseBankStatementCsv,
  parseSignedMoneyMinorUnits,
} from "@/lib/bank-reconciliation-policy";

export type BankReconciliationActionState = {
  error?: string;
  success?: boolean;
  message?: string;
  reconciliationPublicId?: string;
};

const idField = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe());
const publicIdField = z.string().uuid();

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function revalidateReconciliations(publicId?: string) {
  revalidatePath("/admin/accounts");
  revalidatePath("/admin/accounts/reconciliations");
  if (publicId) revalidatePath(`/admin/accounts/reconciliations/${publicId}`);
}

class ReconciliationWorkflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReconciliationWorkflowError";
  }
}

export async function createBankReconciliation(
  _state: BankReconciliationActionState,
  formData: FormData,
): Promise<BankReconciliationActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    bankAccountId: idField,
    startDate: z.string().refine(isCalendarDate),
    endDate: z.string().refine(isCalendarDate),
    openingBalance: z.string().trim(),
    closingBalance: z.string().trim(),
  }).safeParse({
    bankAccountId: value(formData, "bankAccountId"),
    startDate: value(formData, "startDate"),
    endDate: value(formData, "endDate"),
    openingBalance: value(formData, "openingBalance"),
    closingBalance: value(formData, "closingBalance"),
  });
  const openingBalance = parseSignedMoneyMinorUnits(parsed.success ? parsed.data.openingBalance : "");
  const closingBalance = parseSignedMoneyMinorUnits(parsed.success ? parsed.data.closingBalance : "");
  const file = formData.get("statementCsv");
  if (!parsed.success || openingBalance === null || closingBalance === null ||
      parsed.data.startDate > parsed.data.endDate) {
    return { error: "Enter a valid bank account, statement period, and opening and closing balances." };
  }
  if (!(file instanceof File) || file.size === 0 || file.size > 700 * 1024 ||
      !file.name.toLocaleLowerCase().endsWith(".csv")) {
    return { error: "Choose a non-empty CSV file smaller than 700 KB." };
  }

  let statementRows;
  try {
    statementRows = parseBankStatementCsv(await file.text(), {
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
    });
  } catch (error) {
    if (error instanceof BankStatementValidationError) return { error: error.message };
    throw error;
  }

  const publicId = randomUUID();
  try {
    await db.transaction(async (tx) => {
      const [bankAccount] = await tx.select({
        id: schoolBankAccounts.id,
        currency: schoolBankAccounts.currency,
      }).from(schoolBankAccounts).where(and(
        eq(schoolBankAccounts.id, parsed.data.bankAccountId),
        eq(schoolBankAccounts.schoolId, context.schoolId),
        eq(schoolBankAccounts.status, "active"),
      )).for("update").limit(1);
      if (!bankAccount) {
        throw new ReconciliationWorkflowError("Choose an active bank or cash account belonging to this school.");
      }

      const [overlap] = await tx.select({ id: bankReconciliations.id })
        .from(bankReconciliations)
        .where(and(
          eq(bankReconciliations.schoolId, context.schoolId),
          eq(bankReconciliations.bankAccountId, bankAccount.id),
          lte(bankReconciliations.statementStartDate, parsed.data.endDate),
          gte(bankReconciliations.statementEndDate, parsed.data.startDate),
        )).for("update").limit(1);
      if (overlap) {
        throw new ReconciliationWorkflowError("A reconciliation already exists for an overlapping statement period.");
      }

      await tx.insert(bankReconciliations).values({
        publicId,
        schoolId: context.schoolId,
        bankAccountId: bankAccount.id,
        statementStartDate: parsed.data.startDate,
        statementEndDate: parsed.data.endDate,
        openingBalance: formatSignedMoneyMinorUnits(openingBalance),
        closingBalance: formatSignedMoneyMinorUnits(closingBalance),
        currency: bankAccount.currency,
        createdBy: context.user.id,
      });
      const [reconciliation] = await tx.select({ id: bankReconciliations.id })
        .from(bankReconciliations).where(and(
          eq(bankReconciliations.schoolId, context.schoolId),
          eq(bankReconciliations.publicId, publicId),
        )).limit(1);
      if (!reconciliation) throw new Error("The bank reconciliation could not be created.");

      await tx.insert(bankReconciliationItems).values(statementRows.map((row, index) => ({
        schoolId: context.schoolId,
        reconciliationId: reconciliation.id,
        lineNumber: index + 1,
        transactionDate: row.transactionDate,
        description: row.description,
        reference: row.reference,
        amount: formatSignedMoneyMinorUnits(row.amountMinor),
      })));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "bank_reconciliation.created",
        resourceType: "bank_reconciliation",
        resourcePublicId: publicId,
        changedFields: ["bankAccountId", "statementStartDate", "statementEndDate", "openingBalance", "closingBalance", "statementRows"],
      });
    });
  } catch (error) {
    if (error instanceof ReconciliationWorkflowError) return { error: error.message };
    if (isDuplicateEntryError(error)) {
      return { error: "This bank statement period has already been imported." };
    }
    throw error;
  }

  revalidateReconciliations(publicId);
  return {
    success: true,
    message: `${statementRows.length} statement transactions imported.`,
    reconciliationPublicId: publicId,
  };
}

export async function matchBankStatementItem(
  _state: BankReconciliationActionState,
  formData: FormData,
): Promise<BankReconciliationActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    reconciliationPublicId: publicIdField,
    itemId: idField,
    ledgerLineId: idField,
  }).safeParse({
    reconciliationPublicId: value(formData, "reconciliationPublicId"),
    itemId: value(formData, "itemId"),
    ledgerLineId: value(formData, "ledgerLineId"),
  });
  if (!parsed.success) return { error: "Choose a valid bank transaction and ledger entry." };

  try {
    await db.transaction(async (tx) => {
      const [reconciliation] = await tx.select({
        id: bankReconciliations.id,
        bankAccountId: bankReconciliations.bankAccountId,
        statementEndDate: bankReconciliations.statementEndDate,
        currency: bankReconciliations.currency,
        status: bankReconciliations.status,
      }).from(bankReconciliations).where(and(
        eq(bankReconciliations.schoolId, context.schoolId),
        eq(bankReconciliations.publicId, parsed.data.reconciliationPublicId),
      )).for("update").limit(1);
      if (!reconciliation || reconciliation.status !== "draft") {
        throw new ReconciliationWorkflowError("This reconciliation is unavailable or has already been completed.");
      }
      const [item] = await tx.select({
        id: bankReconciliationItems.id,
        amount: bankReconciliationItems.amount,
        matchedLedgerLineId: bankReconciliationItems.matchedLedgerLineId,
      }).from(bankReconciliationItems).where(and(
        eq(bankReconciliationItems.id, parsed.data.itemId),
        eq(bankReconciliationItems.reconciliationId, reconciliation.id),
        eq(bankReconciliationItems.schoolId, context.schoolId),
      )).for("update").limit(1);
      if (!item || item.matchedLedgerLineId !== null) {
        throw new ReconciliationWorkflowError("This bank transaction is unavailable or is already matched.");
      }

      const [ledgerLine] = await tx.select({
        id: generalLedgerLines.id,
        debitAmount: generalLedgerLines.debitAmount,
        creditAmount: generalLedgerLines.creditAmount,
      }).from(generalLedgerLines)
        .innerJoin(generalLedgerEntries, and(
          eq(generalLedgerEntries.id, generalLedgerLines.entryId),
          eq(generalLedgerEntries.schoolId, generalLedgerLines.schoolId),
        ))
        .where(and(
          eq(generalLedgerLines.id, parsed.data.ledgerLineId),
          eq(generalLedgerLines.schoolId, context.schoolId),
          eq(generalLedgerLines.bankAccountId, reconciliation.bankAccountId),
          eq(generalLedgerEntries.currency, reconciliation.currency),
          lte(generalLedgerEntries.postingDate, reconciliation.statementEndDate),
        )).for("update").limit(1);
      if (!ledgerLine) {
        throw new ReconciliationWorkflowError("Choose an unreconciled ledger entry for this bank account and currency.");
      }
      const existingMatch = await tx.select({ id: bankReconciliationItems.id })
        .from(bankReconciliationItems)
        .where(eq(bankReconciliationItems.matchedLedgerLineId, ledgerLine.id))
        .limit(1)
        .for("update");
      if (existingMatch.length) {
        throw new ReconciliationWorkflowError("That ledger entry has already been matched in another reconciliation.");
      }

      const debit = parseCostMinorUnits(ledgerLine.debitAmount);
      const credit = parseCostMinorUnits(ledgerLine.creditAmount);
      const statementAmount = parseSignedMoneyMinorUnits(item.amount);
      if (debit === null || credit === null || statementAmount === null || debit - credit !== statementAmount) {
        throw new ReconciliationWorkflowError("The statement amount must exactly match the ledger amount.");
      }
      await tx.update(bankReconciliationItems).set({
        matchedLedgerLineId: ledgerLine.id,
        matchedBy: context.user.id,
        matchedAt: new Date(),
      }).where(and(
        eq(bankReconciliationItems.id, item.id),
        eq(bankReconciliationItems.schoolId, context.schoolId),
        eq(bankReconciliationItems.reconciliationId, reconciliation.id),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "bank_reconciliation.item_matched",
        resourceType: "bank_reconciliation",
        resourcePublicId: parsed.data.reconciliationPublicId,
        changedFields: ["matchedLedgerLineId"],
      });
    });
  } catch (error) {
    if (error instanceof ReconciliationWorkflowError) return { error: error.message };
    if (isDuplicateEntryError(error)) return { error: "That ledger entry was matched by another request. Refresh and retry." };
    throw error;
  }

  revalidateReconciliations(parsed.data.reconciliationPublicId);
  return { success: true, message: "Bank transaction matched." };
}

export async function unmatchBankStatementItem(
  _state: BankReconciliationActionState,
  formData: FormData,
): Promise<BankReconciliationActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    reconciliationPublicId: publicIdField,
    itemId: idField,
  }).safeParse({
    reconciliationPublicId: value(formData, "reconciliationPublicId"),
    itemId: value(formData, "itemId"),
  });
  if (!parsed.success) return { error: "Choose a valid bank transaction." };

  try {
    await db.transaction(async (tx) => {
      const [reconciliation] = await tx.select({
        id: bankReconciliations.id,
        status: bankReconciliations.status,
      }).from(bankReconciliations).where(and(
        eq(bankReconciliations.schoolId, context.schoolId),
        eq(bankReconciliations.publicId, parsed.data.reconciliationPublicId),
      )).for("update").limit(1);
      if (!reconciliation || reconciliation.status !== "draft") {
        throw new ReconciliationWorkflowError("This reconciliation is unavailable or has already been completed.");
      }
      const [item] = await tx.select({
        id: bankReconciliationItems.id,
        matchedLedgerLineId: bankReconciliationItems.matchedLedgerLineId,
      }).from(bankReconciliationItems).where(and(
        eq(bankReconciliationItems.id, parsed.data.itemId),
        eq(bankReconciliationItems.reconciliationId, reconciliation.id),
        eq(bankReconciliationItems.schoolId, context.schoolId),
      )).for("update").limit(1);
      if (!item || item.matchedLedgerLineId === null) {
        throw new ReconciliationWorkflowError("This bank transaction is not matched.");
      }
      await tx.update(bankReconciliationItems).set({
        matchedLedgerLineId: null,
        matchedBy: null,
        matchedAt: null,
      }).where(and(
        eq(bankReconciliationItems.id, item.id),
        eq(bankReconciliationItems.schoolId, context.schoolId),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "bank_reconciliation.item_unmatched",
        resourceType: "bank_reconciliation",
        resourcePublicId: parsed.data.reconciliationPublicId,
        changedFields: ["matchedLedgerLineId"],
      });
    });
  } catch (error) {
    if (error instanceof ReconciliationWorkflowError) return { error: error.message };
    throw error;
  }

  revalidateReconciliations(parsed.data.reconciliationPublicId);
  return { success: true, message: "Bank transaction unmatched." };
}

export async function deleteDraftBankReconciliation(
  _state: BankReconciliationActionState,
  formData: FormData,
): Promise<BankReconciliationActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = publicIdField.safeParse(formData.get("reconciliationPublicId"));
  if (!parsed.success) return { error: "Choose a valid bank reconciliation." };

  try {
    await db.transaction(async (tx) => {
      const [reconciliation] = await tx.select({
        id: bankReconciliations.id,
        status: bankReconciliations.status,
      }).from(bankReconciliations).where(and(
        eq(bankReconciliations.schoolId, context.schoolId),
        eq(bankReconciliations.publicId, parsed.data),
      )).for("update").limit(1);
      if (!reconciliation || reconciliation.status !== "draft") {
        throw new ReconciliationWorkflowError("Only a draft reconciliation can be deleted.");
      }

      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "bank_reconciliation.draft_deleted",
        resourceType: "bank_reconciliation",
        resourcePublicId: parsed.data,
        changedFields: ["statementItems", "reconciliation"],
      });
      await tx.delete(bankReconciliationItems).where(and(
        eq(bankReconciliationItems.schoolId, context.schoolId),
        eq(bankReconciliationItems.reconciliationId, reconciliation.id),
      ));
      await tx.delete(bankReconciliations).where(and(
        eq(bankReconciliations.id, reconciliation.id),
        eq(bankReconciliations.schoolId, context.schoolId),
        eq(bankReconciliations.status, "draft"),
      ));
    });
  } catch (error) {
    if (error instanceof ReconciliationWorkflowError) return { error: error.message };
    throw error;
  }

  revalidateReconciliations(parsed.data);
  return { success: true, message: "Draft reconciliation deleted." };
}

export async function completeBankReconciliation(
  _state: BankReconciliationActionState,
  formData: FormData,
): Promise<BankReconciliationActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const reconciliationPublicId = formData.get("reconciliationPublicId");
  const parsed = publicIdField.safeParse(reconciliationPublicId);
  if (!parsed.success) return { error: "Choose a valid bank reconciliation." };

  try {
    await db.transaction(async (tx) => {
      const [reconciliation] = await tx.select({
        id: bankReconciliations.id,
        bankAccountId: bankReconciliations.bankAccountId,
        statementEndDate: bankReconciliations.statementEndDate,
        openingBalance: bankReconciliations.openingBalance,
        closingBalance: bankReconciliations.closingBalance,
        currency: bankReconciliations.currency,
        status: bankReconciliations.status,
      }).from(bankReconciliations).where(and(
        eq(bankReconciliations.schoolId, context.schoolId),
        eq(bankReconciliations.publicId, parsed.data),
      )).for("update").limit(1);
      if (!reconciliation || reconciliation.status !== "draft") {
        throw new ReconciliationWorkflowError("This reconciliation is unavailable or has already been completed.");
      }

      const items = await tx.select({
        amount: bankReconciliationItems.amount,
        matchedLedgerLineId: bankReconciliationItems.matchedLedgerLineId,
      }).from(bankReconciliationItems).where(and(
        eq(bankReconciliationItems.schoolId, context.schoolId),
        eq(bankReconciliationItems.reconciliationId, reconciliation.id),
      ));
      const amounts = items.map((item) => parseSignedMoneyMinorUnits(item.amount));
      if (amounts.some((amount) => amount === null)) {
        throw new Error("A stored bank statement amount is invalid.");
      }
      const statementAmountsMinor = amounts.filter((amount): amount is bigint => amount !== null);
      const [ledgerTotals] = await tx.select({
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
        ));
      const openingBalanceMinor = parseSignedMoneyMinorUnits(reconciliation.openingBalance);
      const closingBalanceMinor = parseSignedMoneyMinorUnits(reconciliation.closingBalance);
      const bookBalanceMinor = parseSignedMoneyMinorUnits(ledgerTotals?.bookBalance ?? "0");
      const outstandingLedgerAmountMinor = parseSignedMoneyMinorUnits(ledgerTotals?.outstandingLedgerAmount ?? "0");
      const unmatchedStatementCount = items.filter((item) => item.matchedLedgerLineId === null).length;
      if (openingBalanceMinor === null || closingBalanceMinor === null ||
          bookBalanceMinor === null || outstandingLedgerAmountMinor === null) {
        throw new Error("Stored bank or ledger balance is invalid.");
      }
      const evaluation = evaluateBankReconciliation({
        openingBalanceMinor,
        closingBalanceMinor,
        statementAmountsMinor,
        bookBalanceMinor,
        outstandingLedgerAmountMinor,
        unmatchedStatementCount,
      });
      if (!evaluation.statementMovementMatches) {
        throw new ReconciliationWorkflowError(
          "The imported statement totals do not match its opening and closing balances.",
        );
      }
      if (unmatchedStatementCount > 0) {
        throw new ReconciliationWorkflowError("Match every statement transaction before completing reconciliation.");
      }
      if (evaluation.balanceDifferenceMinor !== BigInt(0)) {
        throw new ReconciliationWorkflowError(
          `The adjusted bank and ledger balances differ by ${formatSignedMoneyMinorUnits(evaluation.balanceDifferenceMinor)} ${reconciliation.currency ?? ""}.`,
        );
      }

      await tx.update(bankReconciliations).set({
        status: "completed",
        completedBy: context.user.id,
        completedAt: new Date(),
      }).where(and(
        eq(bankReconciliations.id, reconciliation.id),
        eq(bankReconciliations.schoolId, context.schoolId),
        eq(bankReconciliations.status, "draft"),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "bank_reconciliation.completed",
        resourceType: "bank_reconciliation",
        resourcePublicId: parsed.data,
        changedFields: ["status", "completedAt", "completedBy"],
      });
    });
  } catch (error) {
    if (error instanceof ReconciliationWorkflowError) return { error: error.message };
    throw error;
  }

  revalidateReconciliations(parsed.data);
  return { success: true, message: "Bank reconciliation completed." };
}
