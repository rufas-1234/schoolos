import { describe, expect, it } from "vitest";
import {
  evaluateBankReconciliation,
  formatSignedMoneyMinorUnits,
  parseBankStatementCsv,
  parseSignedMoneyMinorUnits,
} from "./bank-reconciliation-policy";

describe("bank reconciliation money", () => {
  it("parses signed amounts and valid grouped thousands exactly", () => {
    expect(parseSignedMoneyMinorUnits("-1,234.50")).toBe(BigInt(-123450));
    expect(parseSignedMoneyMinorUnits("+25")).toBe(BigInt(2500));
    expect(parseSignedMoneyMinorUnits("1,23.00")).toBeNull();
    expect(formatSignedMoneyMinorUnits(BigInt(-123450))).toBe("-1234.50");
  });
});

describe("parseBankStatementCsv", () => {
  it("imports signed amount columns and normalizes day-first dates", () => {
    expect(parseBankStatementCsv(
      'Date,Description,Amount,Reference\r\n01/02/2026,Fee deposit,"1,000.50",R-1\r\n02/02/2026,School supplies,-25.00,R-2',
      { startDate: "2026-02-01", endDate: "2026-02-28" },
    )).toEqual([
      { transactionDate: "2026-02-01", description: "Fee deposit", reference: "R-1", amountMinor: BigInt(100050) },
      { transactionDate: "2026-02-02", description: "School supplies", reference: "R-2", amountMinor: BigInt(-2500) },
    ]);
  });

  it("accepts debit and credit columns and rejects invalid period or amount rows", () => {
    expect(parseBankStatementCsv(
      "posting_date,details,debit,credit,ref\n2026-02-02,Withdrawal,50.00,0.00,W1",
      { startDate: "2026-02-01", endDate: "2026-02-28" },
    )[0]?.amountMinor).toBe(BigInt(-5000));
    expect(() => parseBankStatementCsv(
      "date,description,amount\n2026-03-01,Out of period,5",
      { startDate: "2026-02-01", endDate: "2026-02-28" },
    )).toThrow("outside the statement period");
    expect(() => parseBankStatementCsv(
      "date,description,debit,credit\n2026-02-02,Ambiguous,10,5",
      { startDate: "2026-02-01", endDate: "2026-02-28" },
    )).toThrow("one non-zero amount");
  });
});

describe("evaluateBankReconciliation", () => {
  it("completes when statement movements and outstanding book entries reconcile", () => {
    const result = evaluateBankReconciliation({
      openingBalanceMinor: BigInt(100000),
      closingBalanceMinor: BigInt(105000),
      statementAmountsMinor: [BigInt(5000)],
      bookBalanceMinor: BigInt(95000),
      outstandingLedgerAmountMinor: BigInt(-10000),
      unmatchedStatementCount: 0,
    });
    expect(result.statementMovementMatches).toBe(true);
    expect(result.balanceDifferenceMinor).toBe(BigInt(0));
    expect(result.canComplete).toBe(true);
  });

  it("blocks completion for incomplete statement rows, unmatched items, or balance differences", () => {
    const result = evaluateBankReconciliation({
      openingBalanceMinor: BigInt(100000),
      closingBalanceMinor: BigInt(105000),
      statementAmountsMinor: [BigInt(4000)],
      bookBalanceMinor: BigInt(105000),
      outstandingLedgerAmountMinor: BigInt(0),
      unmatchedStatementCount: 1,
    });
    expect(result.statementMovementMatches).toBe(false);
    expect(result.canComplete).toBe(false);
  });
});
