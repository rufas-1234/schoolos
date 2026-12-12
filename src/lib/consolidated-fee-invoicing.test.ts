import { describe, expect, it } from "vitest";
import {
  allocateConsolidatedPayment,
  groupConsolidatedFeeLines,
  type ConsolidatableFeeLine,
} from "./consolidated-fee-invoicing";

const line = (overrides: Partial<ConsolidatableFeeLine> = {}): ConsolidatableFeeLine => ({
  feeStructureId: 1,
  description: "Tuition",
  academicTermId: 3,
  currency: "KES",
  dueDate: "2026-12-01",
  amountMinor: 10000,
  discountMinor: 0,
  discountId: null,
  fineType: "none",
  fineValue: "0",
  ...overrides,
});

describe("consolidated fee invoicing", () => {
  it("groups fees by term and currency using the latest due date", () => {
    const groups = groupConsolidatedFeeLines([
      line({ feeStructureId: 1, fineType: "fixed", fineValue: "5.00" }),
      line({ feeStructureId: 2, amountMinor: 5000, discountMinor: 500, fineType: "percentage", fineValue: "10" }),
      line({ feeStructureId: 3, dueDate: "2026-12-15" }),
      line({ feeStructureId: 4, academicTermId: null }),
      line({ feeStructureId: 5, currency: "USD" }),
    ]);

    expect(groups).toHaveLength(3);
    expect(groups[0]).toMatchObject({
      amountMinor: 25000,
      discountMinor: 500,
      fineMinor: 950,
      dueDate: "2026-12-15",
      lines: [
        { feeStructureId: 1 },
        { feeStructureId: 2, fineMinor: 450 },
        { feeStructureId: 3 },
      ],
    });
  });

  it("allocates received payments across invoice items in order", () => {
    expect(allocateConsolidatedPayment([
      { amountMinor: 10000, discountMinor: 1000, fineMinor: 500 },
      { amountMinor: 5000, discountMinor: 0, fineMinor: 0 },
    ], 11000)).toEqual([
      { paidMinor: 9500, balanceMinor: 0 },
      { paidMinor: 1500, balanceMinor: 3500 },
    ]);
    expect(() => allocateConsolidatedPayment([
      { amountMinor: 100, discountMinor: 0, fineMinor: 0 },
    ], 101)).toThrow("Consolidated invoice payments exceed its item totals.");
  });
});
