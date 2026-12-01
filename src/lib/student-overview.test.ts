import { describe, expect, it } from "vitest";
import { buildStudentGenderDistribution } from "./student-overview";

describe("student overview gender distribution", () => {
  it("combines case and spelling variants, and keeps unspecified records", () => {
    expect(buildStudentGenderDistribution([
      { gender: "Female", total: 4 },
      { gender: "female", total: 3 },
      { gender: null, total: 2 },
      { gender: " ", total: 1 },
      { gender: "Prefer not to say", total: 1 },
      { gender: "prefer_not_to_say", total: 2 },
    ])).toEqual([
      { gender: "female", label: "Female", total: 7 },
      { gender: "unspecified", label: "Not specified", total: 3 },
      { gender: "prefer_not_to_say", label: "Prefer not to say", total: 3 },
    ]);
  });

  it("formats previously unseen values instead of dropping them", () => {
    expect(buildStudentGenderDistribution([
      { gender: "custom value", total: 1 },
    ])).toEqual([
      { gender: "custom_value", label: "Custom Value", total: 1 },
    ]);
  });
});
