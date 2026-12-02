"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, gte, lte, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import {
  auditLogs,
  chartOfAccounts,
  schoolBudgetLines,
  schoolBudgets,
  schoolCurrencies,
  schools,
} from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isDuplicateEntryError } from "@/lib/db-errors";
import { parseCostMinorUnits, formatCostMinorUnits } from "@/lib/inventory-policy";
import { budgetPeriodsOverlap, isValidBudgetPeriod } from "@/lib/budget-policy";

export type BudgetActionState = {
  error?: string;
  success?: boolean;
  message?: string;
  budgetPublicId?: string;
};

const publicIdField = z.string().uuid();
const idField = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive().safe());

function value(formData: FormData, key: string): string {
  const field = formData.get(key);
  return typeof field === "string" ? field : "";
}

function revalidateBudgets(publicId?: string) {
  revalidatePath("/admin/accounts");
  revalidatePath("/admin/accounts/budgets");
  if (publicId) revalidatePath(`/admin/accounts/budgets/${publicId}`);
}

class BudgetWorkflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BudgetWorkflowError";
  }
}

async function validateCurrency(schoolId: number, currency: string): Promise<boolean> {
  const [school] = await db.select({ currency: schools.currency })
    .from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (school?.currency === currency) return true;
  const [configuredCurrency] = await db.select({ id: schoolCurrencies.id })
    .from(schoolCurrencies).where(and(
      eq(schoolCurrencies.schoolId, schoolId),
      eq(schoolCurrencies.code, currency),
    )).limit(1);
  return Boolean(configuredCurrency);
}

export async function createBudget(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    name: z.string().trim().min(1).max(160),
    startDate: z.string(),
    endDate: z.string(),
    currency: z.string().regex(/^[A-Z]{3}$/),
  }).safeParse({
    name: value(formData, "name"),
    startDate: value(formData, "startDate"),
    endDate: value(formData, "endDate"),
    currency: value(formData, "currency"),
  });
  if (!parsed.success || !isValidBudgetPeriod(parsed.data.startDate, parsed.data.endDate)) {
    return { error: "Enter a budget name and a valid date range." };
  }
  if (!await validateCurrency(context.schoolId, parsed.data.currency)) {
    return { error: "Choose a currency configured for this school." };
  }

  const publicId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(schoolBudgets).values({
      publicId,
      schoolId: context.schoolId,
      name: parsed.data.name,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      currency: parsed.data.currency,
      createdBy: context.user.id,
    });
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "budget.created",
      resourceType: "school_budget",
      resourcePublicId: publicId,
      changedFields: ["name", "startDate", "endDate", "currency"],
    });
  });
  revalidateBudgets(publicId);
  return { success: true, message: "Budget created. Add income or expense account allocations.", budgetPublicId: publicId };
}

export async function addBudgetLine(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    budgetPublicId: publicIdField,
    accountId: idField,
    amount: z.string().trim(),
    note: z.string().trim().max(500),
  }).safeParse({
    budgetPublicId: value(formData, "budgetPublicId"),
    accountId: value(formData, "accountId"),
    amount: value(formData, "amount"),
    note: value(formData, "note"),
  });
  const amountMinor = parseCostMinorUnits(parsed.success ? parsed.data.amount : "");
  if (!parsed.success || amountMinor === null || amountMinor <= BigInt(0)) {
    return { error: "Choose an account and enter a positive budget amount." };
  }

  try {
    await db.transaction(async (tx) => {
      const [budget] = await tx.select({ id: schoolBudgets.id, status: schoolBudgets.status })
        .from(schoolBudgets).where(and(
          eq(schoolBudgets.schoolId, context.schoolId),
          eq(schoolBudgets.publicId, parsed.data.budgetPublicId),
        )).for("update").limit(1);
      if (!budget || budget.status !== "draft") {
        throw new BudgetWorkflowError("Only a draft budget can be changed.");
      }
      const [account] = await tx.select({
        id: chartOfAccounts.id,
        accountType: chartOfAccounts.accountType,
        status: chartOfAccounts.status,
      }).from(chartOfAccounts).where(and(
        eq(chartOfAccounts.id, parsed.data.accountId),
        eq(chartOfAccounts.schoolId, context.schoolId),
      )).limit(1);
      if (!account || account.status !== "active" ||
          (account.accountType !== "income" && account.accountType !== "expense")) {
        throw new BudgetWorkflowError("Choose an active income or expense account from this school.");
      }
      await tx.insert(schoolBudgetLines).values({
        schoolId: context.schoolId,
        budgetId: budget.id,
        accountId: account.id,
        amount: formatCostMinorUnits(amountMinor),
        note: parsed.data.note || null,
      });
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "budget.line_added",
        resourceType: "school_budget",
        resourcePublicId: parsed.data.budgetPublicId,
        changedFields: ["accountId", "amount", "note"],
      });
    });
  } catch (error) {
    if (error instanceof BudgetWorkflowError) return { error: error.message };
    if (isDuplicateEntryError(error)) return { error: "This account already has an allocation in the budget." };
    throw error;
  }
  revalidateBudgets(parsed.data.budgetPublicId);
  return { success: true, message: "Budget allocation added." };
}

export async function updateBudgetLine(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    budgetPublicId: publicIdField,
    lineId: idField,
    amount: z.string().trim(),
    note: z.string().trim().max(500),
  }).safeParse({
    budgetPublicId: value(formData, "budgetPublicId"),
    lineId: value(formData, "lineId"),
    amount: value(formData, "amount"),
    note: value(formData, "note"),
  });
  const amountMinor = parseCostMinorUnits(parsed.success ? parsed.data.amount : "");
  if (!parsed.success || amountMinor === null || amountMinor <= BigInt(0)) {
    return { error: "Enter a positive budget amount." };
  }

  try {
    await db.transaction(async (tx) => {
      const [budget] = await tx.select({ id: schoolBudgets.id, status: schoolBudgets.status })
        .from(schoolBudgets).where(and(
          eq(schoolBudgets.schoolId, context.schoolId),
          eq(schoolBudgets.publicId, parsed.data.budgetPublicId),
        )).for("update").limit(1);
      if (!budget || budget.status !== "draft") {
        throw new BudgetWorkflowError("Only a draft budget can be changed.");
      }
      const [line] = await tx.select({ id: schoolBudgetLines.id })
        .from(schoolBudgetLines).where(and(
          eq(schoolBudgetLines.id, parsed.data.lineId),
          eq(schoolBudgetLines.budgetId, budget.id),
          eq(schoolBudgetLines.schoolId, context.schoolId),
        )).for("update").limit(1);
      if (!line) throw new BudgetWorkflowError("This budget allocation was not found.");
      await tx.update(schoolBudgetLines).set({
        amount: formatCostMinorUnits(amountMinor),
        note: parsed.data.note || null,
      }).where(and(
        eq(schoolBudgetLines.id, line.id),
        eq(schoolBudgetLines.budgetId, budget.id),
        eq(schoolBudgetLines.schoolId, context.schoolId),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "budget.line_updated",
        resourceType: "school_budget",
        resourcePublicId: parsed.data.budgetPublicId,
        changedFields: ["amount", "note"],
      });
    });
  } catch (error) {
    if (error instanceof BudgetWorkflowError) return { error: error.message };
    throw error;
  }
  revalidateBudgets(parsed.data.budgetPublicId);
  return { success: true, message: "Budget allocation updated." };
}

export async function deleteBudgetLine(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = z.object({
    budgetPublicId: publicIdField,
    lineId: idField,
  }).safeParse({
    budgetPublicId: value(formData, "budgetPublicId"),
    lineId: value(formData, "lineId"),
  });
  if (!parsed.success) return { error: "Choose a valid budget allocation." };

  try {
    await db.transaction(async (tx) => {
      const [budget] = await tx.select({ id: schoolBudgets.id, status: schoolBudgets.status })
        .from(schoolBudgets).where(and(
          eq(schoolBudgets.schoolId, context.schoolId),
          eq(schoolBudgets.publicId, parsed.data.budgetPublicId),
        )).for("update").limit(1);
      if (!budget || budget.status !== "draft") {
        throw new BudgetWorkflowError("Only a draft budget can be changed.");
      }
      const [line] = await tx.select({ id: schoolBudgetLines.id })
        .from(schoolBudgetLines).where(and(
          eq(schoolBudgetLines.id, parsed.data.lineId),
          eq(schoolBudgetLines.budgetId, budget.id),
          eq(schoolBudgetLines.schoolId, context.schoolId),
        )).for("update").limit(1);
      if (!line) throw new BudgetWorkflowError("This budget allocation was not found.");
      await tx.delete(schoolBudgetLines).where(and(
        eq(schoolBudgetLines.id, line.id),
        eq(schoolBudgetLines.budgetId, budget.id),
        eq(schoolBudgetLines.schoolId, context.schoolId),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "budget.line_deleted",
        resourceType: "school_budget",
        resourcePublicId: parsed.data.budgetPublicId,
        changedFields: ["accountId", "amount", "note"],
      });
    });
  } catch (error) {
    if (error instanceof BudgetWorkflowError) return { error: error.message };
    throw error;
  }
  revalidateBudgets(parsed.data.budgetPublicId);
  return { success: true, message: "Budget allocation removed." };
}

export async function approveBudget(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = publicIdField.safeParse(formData.get("budgetPublicId"));
  if (!parsed.success) return { error: "Choose a valid budget." };

  try {
    await db.transaction(async (tx) => {
      const [school] = await tx.select({ id: schools.id }).from(schools)
        .where(eq(schools.id, context.schoolId)).for("update").limit(1);
      if (!school) throw new Error("The school could not be loaded.");
      const [budget] = await tx.select({
        id: schoolBudgets.id,
        startDate: schoolBudgets.startDate,
        endDate: schoolBudgets.endDate,
        currency: schoolBudgets.currency,
        status: schoolBudgets.status,
      }).from(schoolBudgets).where(and(
        eq(schoolBudgets.schoolId, context.schoolId),
        eq(schoolBudgets.publicId, parsed.data),
      )).for("update").limit(1);
      if (!budget || budget.status !== "draft") {
        throw new BudgetWorkflowError("Only a draft budget can be approved.");
      }
      const [lineCount] = await tx.select({ total: count() }).from(schoolBudgetLines)
        .where(and(
          eq(schoolBudgetLines.schoolId, context.schoolId),
          eq(schoolBudgetLines.budgetId, budget.id),
        ));
      if (!lineCount?.total) {
        throw new BudgetWorkflowError("Add at least one account allocation before approving this budget.");
      }
      const overlappingBudgets = await tx.select({
        startDate: schoolBudgets.startDate,
        endDate: schoolBudgets.endDate,
      }).from(schoolBudgets).where(and(
        eq(schoolBudgets.schoolId, context.schoolId),
        eq(schoolBudgets.currency, budget.currency),
        eq(schoolBudgets.status, "approved"),
        ne(schoolBudgets.id, budget.id),
        lte(schoolBudgets.startDate, budget.endDate),
        gte(schoolBudgets.endDate, budget.startDate),
      ));
      if (overlappingBudgets.some((existing) => budgetPeriodsOverlap(
        { startDate: budget.startDate, endDate: budget.endDate },
        existing,
      ))) {
        throw new BudgetWorkflowError("Another approved budget overlaps this period and currency.");
      }
      await tx.update(schoolBudgets).set({
        status: "approved",
        approvedBy: context.user.id,
        approvedAt: new Date(),
      }).where(and(
        eq(schoolBudgets.id, budget.id),
        eq(schoolBudgets.schoolId, context.schoolId),
        eq(schoolBudgets.status, "draft"),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "budget.approved",
        resourceType: "school_budget",
        resourcePublicId: parsed.data,
        changedFields: ["status", "approvedBy", "approvedAt"],
      });
    });
  } catch (error) {
    if (error instanceof BudgetWorkflowError) return { error: error.message };
    throw error;
  }
  revalidateBudgets(parsed.data);
  return { success: true, message: "Budget approved and locked." };
}

export async function archiveBudget(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = publicIdField.safeParse(formData.get("budgetPublicId"));
  if (!parsed.success) return { error: "Choose a valid budget." };

  try {
    await db.transaction(async (tx) => {
      const [budget] = await tx.select({
        id: schoolBudgets.id,
        status: schoolBudgets.status,
      }).from(schoolBudgets).where(and(
        eq(schoolBudgets.schoolId, context.schoolId),
        eq(schoolBudgets.publicId, parsed.data),
      )).for("update").limit(1);
      if (!budget || budget.status !== "approved") {
        throw new BudgetWorkflowError("Only an approved budget can be archived.");
      }
      await tx.update(schoolBudgets).set({
        status: "archived",
        archivedBy: context.user.id,
        archivedAt: new Date(),
      }).where(and(
        eq(schoolBudgets.id, budget.id),
        eq(schoolBudgets.schoolId, context.schoolId),
        eq(schoolBudgets.status, "approved"),
      ));
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "budget.archived",
        resourceType: "school_budget",
        resourcePublicId: parsed.data,
        changedFields: ["status", "archivedBy", "archivedAt"],
      });
    });
  } catch (error) {
    if (error instanceof BudgetWorkflowError) return { error: error.message };
    throw error;
  }
  revalidateBudgets(parsed.data);
  return { success: true, message: "Budget archived." };
}

export async function deleteDraftBudget(
  _state: BudgetActionState,
  formData: FormData,
): Promise<BudgetActionState> {
  const context = await requireSchoolPermission("accounts.manage");
  const parsed = publicIdField.safeParse(formData.get("budgetPublicId"));
  if (!parsed.success) return { error: "Choose a valid budget." };

  try {
    await db.transaction(async (tx) => {
      const [budget] = await tx.select({ id: schoolBudgets.id, status: schoolBudgets.status })
        .from(schoolBudgets).where(and(
          eq(schoolBudgets.schoolId, context.schoolId),
          eq(schoolBudgets.publicId, parsed.data),
        )).for("update").limit(1);
      if (!budget || budget.status !== "draft") {
        throw new BudgetWorkflowError("Only a draft budget can be deleted.");
      }
      await tx.insert(auditLogs).values({
        schoolId: context.schoolId,
        actorUserId: context.user.id,
        action: "budget.draft_deleted",
        resourceType: "school_budget",
        resourcePublicId: parsed.data,
        changedFields: ["budgetLines", "budget"],
      });
      await tx.delete(schoolBudgetLines).where(and(
        eq(schoolBudgetLines.schoolId, context.schoolId),
        eq(schoolBudgetLines.budgetId, budget.id),
      ));
      await tx.delete(schoolBudgets).where(and(
        eq(schoolBudgets.id, budget.id),
        eq(schoolBudgets.schoolId, context.schoolId),
        eq(schoolBudgets.status, "draft"),
      ));
    });
  } catch (error) {
    if (error instanceof BudgetWorkflowError) return { error: error.message };
    throw error;
  }
  revalidateBudgets();
  redirect("/admin/accounts/budgets");
}
