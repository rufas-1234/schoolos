import { describe, expect, it } from "vitest";
import { calculateSubscriptionEstimate } from "./subscription-pricing";

describe("subscription pricing estimates", () => {
  it("multiplies per-student prices by the entered student count", () => {
    expect(
      calculateSubscriptionEstimate({
        amount: "1.25",
        pricingModel: "per_student",
        studentCount: 120,
        studentLimit: 250,
      }),
    ).toEqual({
      unitAmountMinor: 125,
      totalAmountMinor: 15000,
      exceedsStudentLimit: false,
    });
  });

  it("keeps flat plan prices fixed and flags counts above the plan limit", () => {
    expect(
      calculateSubscriptionEstimate({
        amount: "125.50",
        pricingModel: "flat",
        studentCount: 301,
        studentLimit: 300,
      }),
    ).toEqual({
      unitAmountMinor: 12550,
      totalAmountMinor: 12550,
      exceedsStudentLimit: true,
    });
  });

  it("rejects invalid counts, prices, and totals that exceed safe integer precision", () => {
    const base = {
      amount: "1.00",
      pricingModel: "per_student",
      studentLimit: null,
    };

    expect(calculateSubscriptionEstimate({ ...base, studentCount: 0 })).toBeNull();
    expect(calculateSubscriptionEstimate({ ...base, amount: "1.001", studentCount: 2 })).toBeNull();
    expect(
      calculateSubscriptionEstimate({
        ...base,
        amount: "9999999999.99",
        studentCount: Number.MAX_SAFE_INTEGER,
      }),
    ).toBeNull();
  });
});
