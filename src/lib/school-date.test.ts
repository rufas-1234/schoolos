import { describe, expect, it } from "vitest";
import { todayInTimezone } from "./school-date";

describe("school-local calendar dates", () => {
  it("uses the configured timezone when UTC and school dates differ", () => {
    expect(todayInTimezone("Africa/Nairobi", new Date("2025-01-01T22:30:00.000Z"))).toBe("2025-01-02");
  });
});
