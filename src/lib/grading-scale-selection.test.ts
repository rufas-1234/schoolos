import { describe, expect, it } from "vitest";
import { resolveDefaultGradingScaleId } from "./grading-scale-selection";

describe("resolveDefaultGradingScaleId", () => {
  it("chooses the most recently selected non-test default if stale test defaults remain", () => {
    const scales = [
      { id: 2, name: "TEST DATA - Practice", isDefault: true, updatedAt: new Date("2026-01-01") },
      { id: 4, name: "Legacy school scale", isDefault: false, updatedAt: new Date("2026-02-01") },
      { id: 8, name: "Kenya Junior Secondary CBC", isDefault: true, updatedAt: new Date("2026-03-01") },
    ];

    expect(resolveDefaultGradingScaleId(scales)).toBe(8);
  });

  it("falls back to the oldest regular scale when no scale is marked default", () => {
    const scales = [
      { id: 9, name: "Later scale", isDefault: false },
      { id: 3, name: "First scale", isDefault: false },
      { id: 1, name: "TEST DATA - Practice", isDefault: true },
    ];

    expect(resolveDefaultGradingScaleId(scales)).toBe(3);
  });

  it("returns null when the school only has test scales", () => {
    expect(resolveDefaultGradingScaleId([
      { id: 1, name: "TEST DATA - Practice", isDefault: true },
    ])).toBeNull();
  });
});
