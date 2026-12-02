import { describe, expect, it } from "vitest";
import {
  actualAmountMinorUnits,
  budgetPeriodsOverlap,
  budgetVarianceMinorUnits,
  isValidBudgetPeriod,
} from "./budget-policy";

describe("budget period validation", () => {
  it("accepts valid ranges and rejects invalid or reversed dates", () => {
    expect(isValidBudgetPeriod("2026-01-01", "2026-12-31")).toBe(true);
    expect(isValidBudgetPeriod("2026-02-30", "2026-12-31")).toBe(false);
    expect(isValidBudgetPeriod("2026-12-31", "2026-01-01")).toBe(false);
  });

  it("treats a shared boundary as overlapping", () => {
    expect(budgetPeriodsOverlap(
      { startDate: "2026-01-01", endDate: "2026-06-30" },
      { startDate: "2026-06-30", endDate: "2026-12-31" },
    )).toBe(true);
  });
});

describe("budget actuals and variance", () => {
  it("uses the normal debit or credit balance for each account type", () => {
    expect(actualAmountMinorUnits("expense", BigInt(8000), BigInt(500))).toBe(BigInt(7500));
    expect(actualAmountMinorUnits("income", BigInt(500), BigInt(8000))).toBe(BigInt(7500));
  });

  it("marks under-spending and above-target income as favorable", () => {
    expect(budgetVarianceMinorUnits("expense", BigInt(10000), BigInt(7500))).toBe(BigInt(2500));
    expect(budgetVarianceMinorUnits("income", BigInt(10000), BigInt(12000))).toBe(BigInt(2000));
    expect(budgetVarianceMinorUnits("expense", BigInt(10000), BigInt(12000))).toBe(BigInt(-2000));
  });
});
