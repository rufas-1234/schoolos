import { describe, expect, it } from "vitest";
import {
  canApproveSchool,
  canRejectSchool,
  canReopenSchoolReview,
  getSchoolDisplayStatus,
  getPermanentSchoolDeletionBlockReason,
  getSchoolSuspensionResumeDate,
  isSchoolSuspended,
  isSchoolAvailable,
} from "./school-lifecycle-policy";

describe("school lifecycle policy", () => {
  it("only exposes approved, non-archived schools", () => {
    expect(isSchoolAvailable("active", null)).toBe(true);
    expect(isSchoolAvailable("pending", null)).toBe(false);
    expect(isSchoolAvailable("rejected", null)).toBe(false);
    expect(isSchoolAvailable("active", new Date())).toBe(false);
  });

  it("denies active suspensions and automatically expires suspensions after their end date", () => {
    const suspendedAt = new Date("2026-01-01T00:00:00.000Z");
    expect(isSchoolSuspended(suspendedAt, null, "2026-01-02")).toBe(true);
    expect(isSchoolSuspended(suspendedAt, "2026-01-03", "2026-01-03")).toBe(true);
    expect(isSchoolSuspended(suspendedAt, "2026-01-02", "2026-01-03")).toBe(false);
    expect(getSchoolSuspensionResumeDate("2026-01-03")).toBe("2026-01-04");
    expect(getSchoolSuspensionResumeDate("2026-12-31")).toBe("2027-01-01");
    expect(getSchoolSuspensionResumeDate(null)).toBeNull();
    expect(isSchoolAvailable("active", null, suspendedAt, "2026-01-03", "2026-01-03")).toBe(false);
    expect(isSchoolAvailable("active", null, suspendedAt, "2026-01-02", "2026-01-03")).toBe(true);
  });

  it("allows approval of pending or rejected applications, but rejects only pending ones", () => {
    expect(canApproveSchool("pending")).toBe(true);
    expect(canApproveSchool("rejected")).toBe(true);
    expect(canApproveSchool("active")).toBe(false);
    expect(canRejectSchool("pending")).toBe(true);
    expect(canRejectSchool("active")).toBe(false);
    expect(canReopenSchoolReview("active")).toBe(true);
    expect(canReopenSchoolReview("pending")).toBe(false);
  });

  it("shows archived state without losing the underlying approval state", () => {
    expect(getSchoolDisplayStatus("active", new Date())).toBe("archived");
    expect(getSchoolDisplayStatus("pending", null)).toBe("pending");
    expect(getSchoolDisplayStatus("active", null, null, new Date(), null, "2026-01-02")).toBe("suspended");
    expect(getSchoolDisplayStatus("active", new Date(), null, new Date(), null)).toBe("archived");
  });

  it("only allows permanent deletion after soft deletion and after linked practice workspaces are removed", () => {
    expect(getPermanentSchoolDeletionBlockReason(false, false)).toMatch(/move this workspace to deleted/i);
    expect(getPermanentSchoolDeletionBlockReason(true, true)).toMatch(/linked practice workspaces first/i);
    expect(getPermanentSchoolDeletionBlockReason(true, false)).toBeNull();
  });
});
