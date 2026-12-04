import { describe, expect, it } from "vitest";
import { groupFeeBalancesByCurrency } from "./fee-currency-balances";

describe("groupFeeBalancesByCurrency", () => {
  it("groups invoice balances and includes configured currencies with zero balances", () => {
    expect(groupFeeBalancesByCurrency(
      [
        { currency: "KES", balanceMinor: 12500 },
        { currency: "USD", balanceMinor: 800 },
        { currency: "KES", balanceMinor: 2500 },
      ],
      ["KES", "USD", "UGX"],
    )).toEqual([
      { currency: "KES", balanceMinor: 15000 },
      { currency: "USD", balanceMinor: 800 },
      { currency: "UGX", balanceMinor: 0 },
    ]);
  });

  it("preserves invoice currencies that are no longer configured", () => {
    expect(groupFeeBalancesByCurrency(
      [{ currency: "EUR", balanceMinor: 950 }],
      ["KES"],
    )).toEqual([
      { currency: "KES", balanceMinor: 0 },
      { currency: "EUR", balanceMinor: 950 },
    ]);
  });
});
