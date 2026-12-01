import { describe, expect, it } from "vitest";
import {
  feeReceiptLedgerAccountCodes,
  getGeneralLedgerLineError,
  reverseTwoLineLedgerEntry,
  type GeneralLedgerLineDraft,
} from "./general-ledger-policy";

describe("general ledger posting policy", () => {
  it("accepts balanced multi-line postings in minor units", () => {
    const lines: GeneralLedgerLineDraft[] = [
      { accountId: 1, debitMinor: BigInt(1250), creditMinor: BigInt(0) },
      { accountId: 2, debitMinor: BigInt(750), creditMinor: BigInt(0) },
      { accountId: 3, debitMinor: BigInt(0), creditMinor: BigInt(2000) },
    ];

    expect(getGeneralLedgerLineError(lines)).toBeNull();
  });

  it("rejects unbalanced, empty, zero, negative, and two-sided lines", () => {
    const balancedDebit = { accountId: 1, debitMinor: BigInt(100), creditMinor: BigInt(0) };
    const balancedCredit = { accountId: 2, debitMinor: BigInt(0), creditMinor: BigInt(100) };

    expect(getGeneralLedgerLineError([])).toContain("at least two");
    expect(getGeneralLedgerLineError([balancedDebit, { ...balancedCredit, creditMinor: BigInt(99) }]))
      .toContain("balance");
    expect(getGeneralLedgerLineError([balancedDebit, { ...balancedCredit, creditMinor: BigInt(0) }]))
      .toContain("one positive");
    expect(getGeneralLedgerLineError([
      { accountId: 1, debitMinor: BigInt(-1), creditMinor: BigInt(0) },
      balancedCredit,
    ])).toContain("one positive");
    expect(getGeneralLedgerLineError([
      { accountId: 1, debitMinor: BigInt(100), creditMinor: BigInt(100) },
      balancedCredit,
    ])).toContain("one positive");
  });

  it("posts cash, non-cash, and advance-credit receipts to distinct asset/liability accounts", () => {
    expect(feeReceiptLedgerAccountCodes("cash")).toEqual({ debit: "1000", credit: "4000" });
    expect(feeReceiptLedgerAccountCodes("bank_transfer")).toEqual({ debit: "1020", credit: "4000" });
    expect(feeReceiptLedgerAccountCodes("advance_credit")).toEqual({ debit: "2100", credit: "4000" });
  });

  it("creates balanced partial reversals against the original two-line posting", () => {
    const original: GeneralLedgerLineDraft[] = [
      { accountId: 1, bankAccountId: 3, debitMinor: BigInt(2500), creditMinor: BigInt(0) },
      { accountId: 2, debitMinor: BigInt(0), creditMinor: BigInt(2500) },
    ];

    expect(reverseTwoLineLedgerEntry(original, BigInt(900))).toEqual([
      { accountId: 1, bankAccountId: 3, debitMinor: BigInt(0), creditMinor: BigInt(900) },
      { accountId: 2, bankAccountId: null, debitMinor: BigInt(900), creditMinor: BigInt(0) },
    ]);
    expect(reverseTwoLineLedgerEntry(original, BigInt(2501))).toBeNull();
    expect(reverseTwoLineLedgerEntry(original.slice(0, 1), BigInt(500))).toBeNull();
  });
});
