import { parseCsvRows } from "./csv-import";
import { isCalendarDate } from "./academic-policy";

export type BankStatementRow = {
  transactionDate: string;
  description: string;
  reference: string | null;
  amountMinor: bigint;
};

export class BankStatementValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BankStatementValidationError";
  }
}

function statementDate(value: string): string | null {
  const trimmed = value.trim();
  const match = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  const normalized = match
    ? `${match[3]}-${match[2]}-${match[1]}`
    : trimmed;
  return isCalendarDate(normalized) ? normalized : null;
}

export function parseSignedMoneyMinorUnits(value: string): bigint | null {
  const trimmed = value.trim();
  const match = /^([+-]?)(0|[1-9]\d{0,9}|[1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;
  const whole = match[2].replace(/,/g, "");
  const fraction = (match[3] ?? "").padEnd(2, "0");
  const minor = BigInt(whole) * BigInt(100) + BigInt(fraction || "0");
  return match[1] === "-" ? -minor : minor;
}

export function formatSignedMoneyMinorUnits(value: bigint): string {
  const sign = value < 0 ? "-" : "";
  const absolute = value < 0 ? -value : value;
  return `${sign}${absolute / BigInt(100)}.${(absolute % BigInt(100)).toString().padStart(2, "0")}`;
}

function headerIndex(headers: string[], aliases: string[]): number {
  return headers.findIndex((header) => aliases.includes(header));
}

export function parseBankStatementCsv(
  content: string,
  period: { startDate: string; endDate: string },
): BankStatementRow[] {
  let rows: string[][];
  try {
    rows = parseCsvRows(content);
  } catch (error) {
    if (error instanceof Error) throw new BankStatementValidationError(error.message);
    throw error;
  }

  const headerRow = rows[0];
  if (!headerRow) throw new BankStatementValidationError("The CSV file is empty.");
  const headers = headerRow.map((header) => header.trim().toLocaleLowerCase().replace(/[\s_-]+/g, " "));
  const dateIndex = headerIndex(headers, ["date", "transaction date", "posting date", "value date"]);
  const descriptionIndex = headerIndex(headers, ["description", "details", "narration", "transaction details"]);
  const amountIndex = headerIndex(headers, ["amount", "transaction amount"]);
  const debitIndex = headerIndex(headers, ["debit", "withdrawal", "money out"]);
  const creditIndex = headerIndex(headers, ["credit", "deposit", "money in"]);
  const referenceIndex = headerIndex(headers, ["reference", "transaction reference", "ref", "cheque number"]);

  if (dateIndex < 0 || descriptionIndex < 0 || (amountIndex < 0 && (debitIndex < 0 || creditIndex < 0))) {
    throw new BankStatementValidationError(
      "CSV needs Date, Description, and Amount columns, or Date, Description, Debit, and Credit columns.",
    );
  }

  const parsedRows: BankStatementRow[] = [];
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    if (!row || row.every((cell) => !cell.trim())) continue;
    if (row.length > headers.length && row.slice(headers.length).some((cell) => cell.trim())) {
      throw new BankStatementValidationError(`CSV row ${rowIndex + 1} has more fields than the header.`);
    }

    const date = statementDate(row[dateIndex] ?? "");
    const description = (row[descriptionIndex] ?? "").trim();
    const reference = referenceIndex < 0 ? "" : (row[referenceIndex] ?? "").trim();
    if (!date || date < period.startDate || date > period.endDate) {
      throw new BankStatementValidationError(`CSV row ${rowIndex + 1} has a date outside the statement period.`);
    }
    if (!description || description.length > 500 || reference.length > 120) {
      throw new BankStatementValidationError(`CSV row ${rowIndex + 1} has an invalid description or reference.`);
    }

    let amountMinor: bigint | null;
    if (amountIndex >= 0) {
      amountMinor = parseSignedMoneyMinorUnits(row[amountIndex] ?? "");
    } else {
      const debit = parseSignedMoneyMinorUnits(row[debitIndex] ?? "");
      const credit = parseSignedMoneyMinorUnits(row[creditIndex] ?? "");
      amountMinor = debit === null || credit === null || debit < 0 || credit < 0 || (debit > 0 && credit > 0)
        ? null
        : credit - debit;
    }
    if (amountMinor === null || amountMinor === BigInt(0)) {
      throw new BankStatementValidationError(`CSV row ${rowIndex + 1} must have one non-zero amount.`);
    }
    parsedRows.push({ transactionDate: date, description, reference: reference || null, amountMinor });
    if (parsedRows.length > 1000) {
      throw new BankStatementValidationError("A statement can contain at most 1,000 transactions per upload.");
    }
  }

  if (parsedRows.length === 0) throw new BankStatementValidationError("The CSV contains no bank transactions.");
  return parsedRows;
}

export function evaluateBankReconciliation(input: {
  openingBalanceMinor: bigint;
  closingBalanceMinor: bigint;
  statementAmountsMinor: bigint[];
  bookBalanceMinor: bigint;
  outstandingLedgerAmountMinor: bigint;
  unmatchedStatementCount: number;
}) {
  const statementMovementMinor = input.statementAmountsMinor.reduce(
    (total, amount) => total + amount,
    BigInt(0),
  );
  const expectedMovementMinor = input.closingBalanceMinor - input.openingBalanceMinor;
  const adjustedBankBalanceMinor = input.closingBalanceMinor + input.outstandingLedgerAmountMinor;
  const balanceDifferenceMinor = input.bookBalanceMinor - adjustedBankBalanceMinor;
  const statementMovementMatches = statementMovementMinor === expectedMovementMinor;
  return {
    statementMovementMinor,
    expectedMovementMinor,
    statementMovementMatches,
    adjustedBankBalanceMinor,
    balanceDifferenceMinor,
    canComplete: statementMovementMatches &&
      input.unmatchedStatementCount === 0 &&
      balanceDifferenceMinor === BigInt(0),
  };
}
