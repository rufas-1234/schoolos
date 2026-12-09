import { describe, expect, it } from "vitest";
import {
  getGovernanceRiskScore,
  governanceBodySchema,
  governanceMeetingSchema,
  governancePolicySchema,
  isGovernanceDateOverdue,
} from "./school-governance-policy";

const validBody = {
  name: "School Management Committee",
  bodyType: "school_management_committee",
  status: "active",
  establishedOn: "2025-01-15",
  termEndsOn: "",
  meetingFrequency: "Termly",
  mandate: "Oversee school improvement priorities.",
};

describe("school governance input policy", () => {
  it("accepts a body record and normalizes blank optional dates", () => {
    const result = governanceBodySchema.safeParse(validBody);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.termEndsOn).toBeUndefined();
  });

  it("rejects impossible meeting dates", () => {
    const result = governanceMeetingSchema.safeParse({
      bodyPublicId: "f2b211ca-3bed-43d9-95da-08fd731fa787",
      title: "Term meeting",
      meetingDate: "2025-02-31",
      minuteStatus: "draft",
    });
    expect(result.success).toBe(false);
  });

  it("requires secure links in the policy register", () => {
    const result = governancePolicySchema.safeParse({
      title: "Child safeguarding policy",
      category: "safeguarding",
      status: "draft",
      sourceUrl: "http://example.org/policy",
    });
    expect(result.success).toBe(false);
  });

  it("calculates risk scores and flags overdue dates", () => {
    expect(getGovernanceRiskScore("high", "critical")).toBe(12);
    expect(isGovernanceDateOverdue("2025-02-01", "2025-02-02")).toBe(true);
    expect(isGovernanceDateOverdue("2025-02-02", "2025-02-02")).toBe(false);
  });
});
