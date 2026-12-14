import { describe, expect, it } from "vitest";
import {
  attendanceStatuses,
  isAttendanceStatus,
  isValidAttendanceDateRange,
} from "./attendance-policy";

describe("attendance policy", () => {
  it("accepts only supported attendance states", () => {
    for (const status of attendanceStatuses) {
      expect(isAttendanceStatus(status)).toBe(true);
    }

    expect(isAttendanceStatus("unexcused")).toBe(false);
    expect(isAttendanceStatus("")).toBe(false);
  });

  it("accepts valid attendance report ranges up to 366 days", () => {
    expect(isValidAttendanceDateRange("2025-01-01", "2026-01-02")).toBe(true);
    expect(isValidAttendanceDateRange("2025-01-01", "2026-01-03")).toBe(false);
    expect(isValidAttendanceDateRange("2026-02-29", "2026-03-01")).toBe(false);
    expect(isValidAttendanceDateRange("2026-03-02", "2026-03-01")).toBe(false);
  });
});
