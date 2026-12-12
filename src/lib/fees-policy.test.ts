import { describe, expect, it } from "vitest";
import {
  calculateDiscountMinorUnits,
  calculateFineMinorUnits,
  calculateOutstandingInvoiceBalance,
  feeDisplayName,
  feePaymentDateRangeInTimezone,
  feeInvoiceStatus,
  formatFeeReportDate,
  formatFeeReportDateLabel,
  isPayDateOnOrAfterDueDate,
  parseMoneyToMinorUnits,
  resolveFeeDiscountTerms,
  resolveFeeReportDateRange,
} from "./fees-policy";

describe("fees policies", () => {
  it("shows concise catalog names without demo prefixes", () => {
    expect(feeDisplayName("DEMO TEST - Tuition")).toBe("Tuition");
    expect(feeDisplayName("DEMO - Fee group")).toBe("Fee group");
    expect(feeDisplayName("Tuition")).toBe("Tuition");
    expect(feeDisplayName("DEMO TEST - ")).toBe("DEMO TEST - ");
  });

  it("parses money exactly to minor units", () => {
    expect(parseMoneyToMinorUnits("125")).toBe(12500);
    expect(parseMoneyToMinorUnits("12.3")).toBe(1230);
    expect(parseMoneyToMinorUnits("12.34")).toBe(1234);
    expect(parseMoneyToMinorUnits("-1")).toBeNull();
    expect(parseMoneyToMinorUnits("1.234")).toBeNull();
  });

  it("caps fixed and percentage discounts at the fee amount", () => {
    expect(calculateDiscountMinorUnits(10000, "fixed", "15.50")).toBe(1550);
    expect(calculateDiscountMinorUnits(5, "percentage", "10.00")).toBe(1);
    expect(calculateDiscountMinorUnits(10000, "fixed", 15.5)).toBe(1550);
    expect(calculateDiscountMinorUnits(10000, "percentage", 12.5)).toBe(1250);
    expect(calculateDiscountMinorUnits(1, "percentage", 50)).toBe(1);
    expect(calculateDiscountMinorUnits(10000, "percentage", 120)).toBeNull();
    expect(calculateDiscountMinorUnits(10000, "fixed", 110)).toBe(10000);
    expect(calculateDiscountMinorUnits(10000, "unknown", 1)).toBeNull();
  });

  it("treats a full scholarship as an automatic 100% discount and preserves partial methods", () => {
    const fullTerms = resolveFeeDiscountTerms({
      scholarshipCategory: "full",
      discountType: "fixed",
      value: "25",
    });
    expect(fullTerms).toEqual({ discountType: "percentage", value: "100" });
    expect(calculateDiscountMinorUnits(12500, fullTerms!.discountType, fullTerms!.value)).toBe(12500);
    expect(resolveFeeDiscountTerms({
      scholarshipCategory: "partial",
      discountType: "fixed",
      value: "25",
    })).toEqual({ discountType: "fixed", value: "25" });
    expect(resolveFeeDiscountTerms({
      scholarshipCategory: null,
      discountType: "percentage",
      value: "40",
    })).toEqual({ discountType: "percentage", value: "40" });
  });

  it("calculates configured fixed and percentage late fines", () => {
    expect(calculateFineMinorUnits(10000, "none", 0)).toBe(0);
    expect(calculateFineMinorUnits(10000, "fixed", 25)).toBe(2500);
    expect(calculateFineMinorUnits(10000, "percentage", 2.5)).toBe(250);
    expect(calculateFineMinorUnits(101, "percentage", 2.5)).toBe(3);
    expect(calculateFineMinorUnits(10000, "percentage", 101)).toBeNull();
  });

  it("derives unpaid, partial, and paid states from minor-unit totals", () => {
    expect(feeInvoiceStatus(1000, 0)).toBe("unpaid");
    expect(feeInvoiceStatus(1000, 1)).toBe("partial");
    expect(feeInvoiceStatus(1000, 1000)).toBe("paid");
    expect(feeInvoiceStatus(1000, 1001)).toBeNull();
  });

  it("calculates outstanding invoices after discounts, overdue fines, and net payments", () => {
    expect(calculateOutstandingInvoiceBalance({
      amount: "100.00",
      discountAmount: "10.00",
      fineType: "fixed",
      fineValue: "5.00",
      dueDate: "2026-11-01",
      paidMinor: 6000,
      today: "2026-11-15",
    })).toBe(3500);
    expect(calculateOutstandingInvoiceBalance({
      amount: "100.00",
      discountAmount: "10.00",
      fineType: "fixed",
      fineValue: "5.00",
      dueDate: "2026-12-01",
      paidMinor: 9000,
      today: "2026-11-15",
    })).toBe(0);
    expect(calculateOutstandingInvoiceBalance({
      amount: "100.00",
      discountAmount: "101.00",
      fineType: "none",
      fineValue: "0",
      dueDate: "2026-12-01",
      paidMinor: 0,
      today: "2026-11-15",
    })).toBeNull();
  });

  it("validates the payment date before considering a late fee", () => {
    expect(isPayDateOnOrAfterDueDate("2026-04-01", "2026-04-01")).toBe(true);
    expect(isPayDateOnOrAfterDueDate("2026-03-31", "2026-04-01")).toBe(false);
    expect(isPayDateOnOrAfterDueDate("invalid", "2026-04-01")).toBe(false);
  });

  it("uses the school's timezone for inclusive report date ranges", () => {
    const range = feePaymentDateRangeInTimezone("2026-03-08", "2026-03-08", "America/Los_Angeles");
    expect(range?.start.toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(range?.endExclusive.toISOString()).toBe("2026-03-09T07:00:00.000Z");
    expect(feePaymentDateRangeInTimezone("2026-04-02", "2026-04-01", "UTC")).toBeNull();
  });

  it("preserves selected fee-report dates, including future due-date ranges", () => {
    expect(resolveFeeReportDateRange("2026-12-01", "2026-12-31", "2026-11-16"))
      .toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(resolveFeeReportDateRange("2026-11-20", "2026-11-10", "2026-11-16"))
      .toEqual({ from: "2026-11-10", to: "2026-11-20" });
    expect(resolveFeeReportDateRange("invalid", undefined, "2026-11-16"))
      .toEqual({ from: "2026-11-01", to: "2026-11-16" });
  });

  it("formats payment dates in the school's timezone", () => {
    expect(formatFeeReportDate(new Date("2026-03-08T07:30:00.000Z"), "America/Los_Angeles"))
      .toBe("2026-03-07");
    expect(formatFeeReportDate(new Date("2026-03-08T07:30:00.000Z"), "UTC"))
      .toBe("2026-03-08");
  });

  it("displays fee report dates in day-month-year order", () => {
    expect(formatFeeReportDateLabel(new Date("2026-03-08T07:30:00.000Z"), "America/Los_Angeles"))
      .toBe("7 Mar 2026");
    expect(formatFeeReportDateLabel(new Date("2026-03-08T07:30:00.000Z"), "UTC"))
      .toBe("8 Mar 2026");
  });
});
