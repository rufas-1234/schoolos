export type StudentBillingCategory = "day_scholar" | "boarder";
export type FeeStructureBillingCategory = "all" | StudentBillingCategory;
export const studentBillingCategories = ["day_scholar", "boarder"] as const;
export const feeStructureBillingCategories = [
  "all",
  ...studentBillingCategories,
] as const;

export function resolveFeeStructureCategoryConflict(
  existingCategory: FeeStructureBillingCategory | null,
  requestedCategory: FeeStructureBillingCategory,
): "merge" | "duplicate" {
  return existingCategory !== null && existingCategory !== requestedCategory
    ? "merge"
    : "duplicate";
}

export type TargetableFeeStructure = {
  id: number;
  studentId: number | null;
  classLevelId: number;
  feeTypeId: number;
  academicTermId: number | null;
  billingCategory: FeeStructureBillingCategory;
};

export function selectApplicableFeeStructures<T extends TargetableFeeStructure>(
  structures: T[],
  studentId: number,
  billingCategory: StudentBillingCategory,
): T[] {
  const selected = new Map<string, { priority: number; structures: T[] }>();

  for (const structure of structures) {
    if (structure.studentId !== null && structure.studentId !== studentId) continue;
    if (structure.billingCategory !== "all" && structure.billingCategory !== billingCategory) continue;

    const priority = (structure.studentId === studentId ? 2 : 0) +
      (structure.billingCategory === billingCategory ? 1 : 0);
    const key = JSON.stringify([
      structure.classLevelId,
      structure.feeTypeId,
      structure.academicTermId,
    ]);
    const current = selected.get(key);
    if (!current || priority > current.priority) {
      selected.set(key, { priority, structures: [structure] });
    } else if (priority === current.priority) {
      current.structures.push(structure);
    }
  }

  return [...selected.values()].flatMap(({ structures: matches }) => matches);
}
