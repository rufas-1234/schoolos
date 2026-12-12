import { calculateFineMinorUnits } from "./fees-policy";

export type ConsolidatableFeeLine = {
  feeStructureId: number;
  description: string;
  academicTermId: number | null;
  currency: string;
  dueDate: string;
  amountMinor: number;
  discountMinor: number;
  discountId: number | null;
  fineType: string;
  fineValue: string;
};

export type ConsolidatedFeeGroup = {
  academicTermId: number | null;
  currency: string;
  dueDate: string;
  lines: Array<ConsolidatableFeeLine & { fineMinor: number }>;
  amountMinor: number;
  discountMinor: number;
  fineMinor: number;
};

export function groupConsolidatedFeeLines(
  lines: ConsolidatableFeeLine[],
): ConsolidatedFeeGroup[] {
  const groups = new Map<string, ConsolidatedFeeGroup>();

  for (const line of lines) {
    if (
      !Number.isSafeInteger(line.amountMinor) ||
      line.amountMinor <= 0 ||
      !Number.isSafeInteger(line.discountMinor) ||
      line.discountMinor < 0 ||
      line.discountMinor > line.amountMinor
    ) {
      throw new Error("Consolidated invoice line amounts are invalid.");
    }

    const fineMinor = calculateFineMinorUnits(
      line.amountMinor - line.discountMinor,
      line.fineType,
      line.fineValue,
    );
    if (fineMinor === null) throw new Error("Consolidated invoice fine is invalid.");

    const key = JSON.stringify([
      line.academicTermId,
      line.currency,
    ]);
    let group = groups.get(key);
    if (!group) {
      group = {
        academicTermId: line.academicTermId,
        currency: line.currency,
        dueDate: line.dueDate,
        lines: [],
        amountMinor: 0,
        discountMinor: 0,
        fineMinor: 0,
      };
      groups.set(key, group);
    }

    if (line.dueDate > group.dueDate) group.dueDate = line.dueDate;
    group.amountMinor += line.amountMinor;
    group.discountMinor += line.discountMinor;
    group.fineMinor += fineMinor;
    if (
      !Number.isSafeInteger(group.amountMinor) ||
      !Number.isSafeInteger(group.discountMinor) ||
      !Number.isSafeInteger(group.fineMinor)
    ) {
      throw new Error("Consolidated invoice total exceeds the supported range.");
    }
    group.lines.push({ ...line, fineMinor });
  }

  return [...groups.values()].map((group) => ({
    ...group,
    lines: group.lines.sort((left, right) =>
      left.dueDate.localeCompare(right.dueDate) ||
      left.feeStructureId - right.feeStructureId,
    ),
  }));
}

export function allocateConsolidatedPayment(
  lines: Array<{ amountMinor: number; discountMinor: number; fineMinor: number }>,
  paidMinor: number,
): Array<{ paidMinor: number; balanceMinor: number }> {
  if (!Number.isSafeInteger(paidMinor) || paidMinor < 0) {
    throw new Error("Consolidated invoice payment total is invalid.");
  }
  const totalMinor = lines.reduce((total, line) => {
    const balance = line.amountMinor - line.discountMinor + line.fineMinor;
    if (!Number.isSafeInteger(balance) || balance < 0 || !Number.isSafeInteger(total + balance)) {
      throw new Error("Consolidated invoice item balance is invalid.");
    }
    return total + balance;
  }, 0);
  if (paidMinor > totalMinor) throw new Error("Consolidated invoice payments exceed its item totals.");

  let remainingPaid = paidMinor;
  return lines.map((line) => {
    const balanceMinor = line.amountMinor - line.discountMinor + line.fineMinor;
    if (!Number.isSafeInteger(balanceMinor) || balanceMinor < 0) {
      throw new Error("Consolidated invoice item balance is invalid.");
    }
    const paid = Math.min(balanceMinor, remainingPaid);
    remainingPaid -= paid;
    return { paidMinor: paid, balanceMinor: balanceMinor - paid };
  });
}
