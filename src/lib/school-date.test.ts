import { describe, expect, it } from "vitest";
import { formatCalendarDateLabel, todayInTimezone } from "./school-date";

describe("school-local calendar dates", () => {
  it("uses the configured timezone when UTC and school dates differ", () => {
    expect(todayInTimezone("Africa/Nairobi", new Date("2025-01-01T22:30:00.000Z"))).toBe("2025-01-02");
  });

  it("formats calendar dates with the day before the month and year", () => {
    expect(formatCalendarDateLabel("2026-03-08")).toBe("8 Mar 2026");
  });

  it("preserves invalid calendar date values", () => {
    expect(formatCalendarDateLabel("2026-02-31")).toBe("2026-02-31");
  });
});
