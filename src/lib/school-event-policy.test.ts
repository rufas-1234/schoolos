import { describe, expect, it } from "vitest";
import { schoolEventInputSchema } from "./school-event-policy";

const validEvent = {
  title: "Science exhibition",
  category: "academic",
  description: "Student science projects and demonstrations.",
  startDate: "2026-07-14",
  endDate: "",
  startTime: "09:00",
  endTime: "12:00",
  venue: "Main hall",
  organizer: "Science department",
  audience: "all",
  status: "scheduled",
};

describe("school event input", () => {
  it("accepts a single-day event with a valid time range", () => {
    expect(schoolEventInputSchema.safeParse(validEvent).success).toBe(true);
  });

  it("accepts and trims a custom event category", () => {
    const result = schoolEventInputSchema.safeParse({ ...validEvent, category: "  Awards ceremony  " });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.category).toBe("Awards ceremony");
  });

  it("normalizes a built-in category label to its stored value", () => {
    const result = schoolEventInputSchema.safeParse({ ...validEvent, category: "Academic" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.category).toBe("academic");
  });

  it("rejects an event category that exceeds the database limit", () => {
    expect(schoolEventInputSchema.safeParse({ ...validEvent, category: "a".repeat(41) }).success).toBe(false);
  });

  it("rejects an end date before the start date", () => {
    const result = schoolEventInputSchema.safeParse({ ...validEvent, endDate: "2026-07-13" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["endDate"]);
  });

  it("rejects an end time that is not later for a single-day event", () => {
    const result = schoolEventInputSchema.safeParse({ ...validEvent, endTime: "09:00" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["endTime"]);
  });

  it("allows an overnight event whose end date is later", () => {
    expect(schoolEventInputSchema.safeParse({
      ...validEvent,
      startTime: "22:00",
      endTime: "01:00",
      endDate: "2026-07-15",
    }).success).toBe(true);
  });
});
