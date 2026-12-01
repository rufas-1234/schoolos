export type GeneralLedgerLineDraft = {
  accountId: number;
  bankAccountId?: number | null;
  debitMinor: bigint;
  creditMinor: bigint;
  description?: string | null;
};

export function getGeneralLedgerLineError(lines: GeneralLedgerLineDraft[]): string | null {
  if (lines.length < 2) return "A ledger entry must contain at least two lines.";

  let debits = BigInt(0);
  let credits = BigInt(0);
  for (const line of lines) {
    if (!Number.isSafeInteger(line.accountId) || line.accountId <= 0) {
      return "Every ledger line must reference a valid account.";
    }
    if (line.bankAccountId !== null && line.bankAccountId !== undefined &&
      (!Number.isSafeInteger(line.bankAccountId) || line.bankAccountId <= 0)) {
      return "Every ledger line must reference a valid bank account.";
    }
    if (line.debitMinor < 0 || line.creditMinor < 0 ||
      (line.debitMinor > 0) === (line.creditMinor > 0)) {
      return "Each ledger line must contain one positive debit or credit.";
    }
    debits += line.debitMinor;
    credits += line.creditMinor;
  }

  return debits > 0 && debits === credits ? null : "Ledger debits and credits must balance.";
}

export function feeReceiptLedgerAccountCodes(paymentMethod: string): {
  debit: string;
  credit: string;
} {
  if (paymentMethod === "advance_credit") return { debit: "2100", credit: "4000" };
  return { debit: paymentMethod === "cash" ? "1000" : "1020", credit: "4000" };
}

export function reverseTwoLineLedgerEntry(
  lines: GeneralLedgerLineDraft[],
  amountMinor: bigint,
): GeneralLedgerLineDraft[] | null {
  if (lines.length !== 2 || getGeneralLedgerLineError(lines)) return null;
  const debitTotal = lines.reduce((total, line) => total + line.debitMinor, BigInt(0));
  const creditTotal = lines.reduce((total, line) => total + line.creditMinor, BigInt(0));
  if (debitTotal !== creditTotal || amountMinor <= 0 || amountMinor > debitTotal) return null;

  return lines.map((line) => ({
    accountId: line.accountId,
    bankAccountId: line.bankAccountId ?? null,
    debitMinor: line.creditMinor > 0 ? amountMinor : BigInt(0),
    creditMinor: line.debitMinor > 0 ? amountMinor : BigInt(0),
  }));
}
