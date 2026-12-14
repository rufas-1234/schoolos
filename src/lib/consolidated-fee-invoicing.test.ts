import { afterEach, describe, expect, it, vi } from "vitest";
import {
  allocateConsolidatedPayments,
  allocateConsolidatedPayment,
  formatFeeGroupSummary,
  feeTypeNameFromDescription,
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("consolidated fee invoicing", () => {
  it("shows each fee group once with its fee types in parentheses", () => {
    expect(formatFeeGroupSummary([
      "Junior School (Grades 7-9) · Tuition",
      "Junior School (Grades 7-9) · Feeding",
      "Boarding · Food",
    ])).toBe("Junior School (Grades 7-9) (Tuition, Feeding); Boarding (Food)");
    expect(feeTypeNameFromDescription("Junior School (Grades 7-9) · Tuition"))
      .toBe("Tuition");
  });

  it("handles legacy ungrouped fee descriptions", () => {
    expect(formatFeeGroupSummary(["Tuition", "Feeding"])).toBe("Tuition, Feeding");
  });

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

  it("allocates targeted payments to their chosen item while keeping older payments FIFO", () => {
    expect(allocateConsolidatedPayments([
      { id: 11, amountMinor: 1000, discountMinor: 0, fineMinor: 0 },
      { id: 12, amountMinor: 1500, discountMinor: 0, fineMinor: 0 },
    ], [
      { amountMinor: 400, reversedMinor: 0, invoiceItemId: null },
      { amountMinor: 700, reversedMinor: 0, invoiceItemId: 12 },
      { amountMinor: 100, reversedMinor: 20, invoiceItemId: 11 },
    ])).toEqual([
      { paidMinor: 480, balanceMinor: 520 },
      { paidMinor: 700, balanceMinor: 800 },
    ]);
  });

  it("applies a targeted payment's excess to other outstanding invoice items", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(allocateConsolidatedPayments([
      { id: 11, amountMinor: 1000, discountMinor: 0, fineMinor: 0 },
      { id: 12, amountMinor: 1500, discountMinor: 0, fineMinor: 0 },
    ], [
      { amountMinor: 1200, reversedMinor: 0, invoiceItemId: 11 },
    ])).toEqual([
      { paidMinor: 1000, balanceMinor: 0 },
      { paidMinor: 200, balanceMinor: 1300 },
    ]);
    expect(warning).toHaveBeenCalledWith(
      "A fee payment exceeded its item's current balance; the remainder is being applied to other invoice items.",
    );
  });

  it("caps payments at the current invoice total and warns about the unapplied excess", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(allocateConsolidatedPayments([
      { id: 11, amountMinor: 1000, discountMinor: 0, fineMinor: 0 },
    ], [
      { amountMinor: 1100, reversedMinor: 0, invoiceItemId: null },
    ])).toEqual([
      { paidMinor: 1000, balanceMinor: 0 },
    ]);
    expect(warning).toHaveBeenCalledWith(
      "Fee payments exceeded the current invoice item totals; the excess was not allocated.",
    );
  });
});
