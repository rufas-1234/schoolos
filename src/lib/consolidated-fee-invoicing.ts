import { calculateFineMinorUnits } from "./fees-policy";

const feeGroupDescriptionSeparator = " · ";

export function feeTypeNameFromDescription(description: string): string {
  const separatorIndex = description.lastIndexOf(feeGroupDescriptionSeparator);
  return separatorIndex < 0
    ? description.trim()
    : description.slice(separatorIndex + feeGroupDescriptionSeparator.length).trim();
}

export function formatFeeGroupSummary(descriptions: readonly string[]): string {
  const groups = new Map<string, Set<string>>();

  for (const description of descriptions) {
    const value = description.trim();
    if (!value) continue;
    const separatorIndex = value.lastIndexOf(feeGroupDescriptionSeparator);
    const groupName = separatorIndex < 0 ? "" : value.slice(0, separatorIndex).trim();
    const feeTypeName = feeTypeNameFromDescription(value);
    if (!feeTypeName) continue;
    const feeTypes = groups.get(groupName) ?? new Set<string>();
    feeTypes.add(feeTypeName);
    groups.set(groupName, feeTypes);
  }

  return [...groups]
    .map(([groupName, feeTypes]) => {
      const feeTypeList = [...feeTypes].join(", ");
      return groupName ? `${groupName} (${feeTypeList})` : feeTypeList;
    })
    .join("; ");
}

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

export function allocateConsolidatedPayments(
  lines: Array<{ id: number; amountMinor: number; discountMinor: number; fineMinor: number }>,
  payments: Array<{ amountMinor: number; reversedMinor: number; invoiceItemId: number | null }>,
): Array<{ paidMinor: number; balanceMinor: number }> {
  const balances = lines.map((line) => {
    const balanceMinor = line.amountMinor - line.discountMinor + line.fineMinor;
    if (!Number.isSafeInteger(balanceMinor) || balanceMinor < 0) {
      throw new Error("Consolidated invoice item balance is invalid.");
    }
    return balanceMinor;
  });
  const paid = lines.map(() => 0);
  const lineIndexes = new Map(lines.map((line, index) => [line.id, index]));

  for (const payment of payments) {
    if (
      !Number.isSafeInteger(payment.amountMinor) ||
      payment.amountMinor < 0 ||
      !Number.isSafeInteger(payment.reversedMinor) ||
      payment.reversedMinor < 0 ||
      payment.reversedMinor > payment.amountMinor
    ) {
      throw new Error("Consolidated invoice payment total is invalid.");
    }
    let remaining = payment.amountMinor - payment.reversedMinor;
    if (payment.invoiceItemId !== null) {
      const index = lineIndexes.get(payment.invoiceItemId);
      if (index === undefined) throw new Error("Consolidated invoice payment item is invalid.");
      const allocated = Math.min(balances[index], remaining);
      balances[index] -= allocated;
      paid[index] += allocated;
      remaining -= allocated;
      if (remaining > 0) {
        console.warn(
          "A fee payment exceeded its item's current balance; the remainder is being applied to other invoice items.",
        );
      }
    }

    for (let index = 0; index < balances.length && remaining > 0; index += 1) {
      if (payment.invoiceItemId !== null && lineIndexes.get(payment.invoiceItemId) === index) continue;
      const allocated = Math.min(balances[index], remaining);
      balances[index] -= allocated;
      paid[index] += allocated;
      remaining -= allocated;
    }

    if (remaining > 0) {
      console.warn("Fee payments exceeded the current invoice item totals; the excess was not allocated.");
    }
  }

  return paid.map((paidMinor, index) => ({ paidMinor, balanceMinor: balances[index] }));
}
