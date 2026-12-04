import { parseMoneyToMinorUnits } from "./fees-policy";

export type SubscriptionEstimateInput = {
  amount: string;
  pricingModel: string;
  studentCount: number;
  studentLimit: number | null;
};

export type SubscriptionEstimate = {
  unitAmountMinor: number;
  totalAmountMinor: number;
  exceedsStudentLimit: boolean;
};

export function calculateSubscriptionEstimate(
  input: SubscriptionEstimateInput,
): SubscriptionEstimate | null {
  if (!Number.isSafeInteger(input.studentCount) || input.studentCount < 1) {
    return null;
  }

  const unitAmountMinor = parseMoneyToMinorUnits(input.amount);
  if (unitAmountMinor === null) return null;

  const totalAmountMinor =
    input.pricingModel === "per_student"
      ? unitAmountMinor * input.studentCount
      : unitAmountMinor;
  if (!Number.isSafeInteger(totalAmountMinor)) return null;

  return {
    unitAmountMinor,
    totalAmountMinor,
    exceedsStudentLimit:
      input.studentLimit !== null && input.studentCount > input.studentLimit,
  };
}
