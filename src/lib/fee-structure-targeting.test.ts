import { describe, expect, it } from "vitest";
import {
  resolveFeeStructureCategoryConflict,
  selectApplicableFeeStructures,
  type TargetableFeeStructure,
} from "./fee-structure-targeting";

const structure = (
  id: number,
  feeTypeId: number,
  academicTermId: number | null,
  billingCategory: TargetableFeeStructure["billingCategory"],
  studentId: number | null = null,
  classLevelId = 1,
): TargetableFeeStructure => ({
  id,
  feeTypeId,
  classLevelId,
  academicTermId,
  billingCategory,
  studentId,
});

describe("selectApplicableFeeStructures", () => {
  it("uses category fees instead of the general fee for the same type and term", () => {
    const structures = [
      structure(1, 10, 1, "all"),
      structure(2, 10, 1, "boarder"),
      structure(3, 11, 1, "all"),
      structure(4, 10, 2, "all"),
    ];

    expect(selectApplicableFeeStructures(structures, 20, "boarder").map(({ id }) => id).sort())
      .toEqual([2, 3, 4]);
    expect(selectApplicableFeeStructures(structures, 21, "day_scholar").map(({ id }) => id).sort())
      .toEqual([1, 3, 4]);
  });

  it("gives a student-specific structure precedence over category and general structures", () => {
    const structures = [
      structure(1, 10, null, "all"),
      structure(2, 10, null, "boarder"),
      structure(3, 10, null, "all", 20),
      structure(4, 10, null, "boarder", 20),
    ];

    expect(selectApplicableFeeStructures(structures, 20, "boarder").map(({ id }) => id))
      .toEqual([4]);
    expect(selectApplicableFeeStructures(structures, 21, "boarder").map(({ id }) => id))
      .toEqual([2]);
  });

  it("keeps structures for separate classes independent", () => {
    const structures = [
      structure(1, 10, 1, "all", null, 2),
      structure(2, 10, 1, "boarder", null, 3),
    ];

    expect(selectApplicableFeeStructures(structures, 20, "boarder").map(({ id }) => id).sort())
      .toEqual([1, 2]);
  });
});

describe("resolveFeeStructureCategoryConflict", () => {
  it("merges an edited structure into the matching requested category", () => {
    expect(resolveFeeStructureCategoryConflict("boarder", "all")).toBe("merge");
  });

  it("keeps duplicate creation and same-category conflicts blocked", () => {
    expect(resolveFeeStructureCategoryConflict(null, "all")).toBe("duplicate");
    expect(resolveFeeStructureCategoryConflict("all", "all")).toBe("duplicate");
  });
});
