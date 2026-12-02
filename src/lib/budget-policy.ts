import { isCalendarDate } from "./academic-policy";

export type BudgetAccountType = "income" | "expense";

export function budgetAccountsForType<T extends { accountType: BudgetAccountType }>(
  accounts: readonly T[],
  accountType: BudgetAccountType,
): T[] {
  return accounts.filter((account) => account.accountType === accountType);
}

export function isValidBudgetPeriod(startDate: string, endDate: string): boolean {
  return isCalendarDate(startDate) && isCalendarDate(endDate) && startDate <= endDate;
}

export function budgetPeriodsOverlap(
  first: { startDate: string; endDate: string },
  second: { startDate: string; endDate: string },
): boolean {
  return first.startDate <= second.endDate && second.startDate <= first.endDate;
}

export function actualAmountMinorUnits(
  accountType: BudgetAccountType,
  debitMinor: bigint,
  creditMinor: bigint,
): bigint {
  return accountType === "expense" ? debitMinor - creditMinor : creditMinor - debitMinor;
}

export function budgetVarianceMinorUnits(
  accountType: BudgetAccountType,
  budgetMinor: bigint,
  actualMinor: bigint,
): bigint {
  return accountType === "expense" ? budgetMinor - actualMinor : actualMinor - budgetMinor;
}
