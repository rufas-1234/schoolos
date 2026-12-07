import { describe, expect, it } from "vitest";
import {
  formatDateInputValue,
  isDateInputValueInRange,
  parseDateInputValue,
} from "./date-input-format";

describe("date input formatting", () => {
  it("displays and parses dates in day/month/year order", () => {
    expect(formatDateInputValue("2026-12-07")).toBe("07/12/2026");
    expect(parseDateInputValue("07/12/2026")).toBe("2026-12-07");
  });

  it("rejects malformed or impossible calendar dates", () => {
    expect(parseDateInputValue("12/07/2026")).toBe("2026-07-12");
    expect(parseDateInputValue("31/02/2026")).toBeNull();
    expect(parseDateInputValue("7/12/2026")).toBeNull();
  });

  it("checks date range bounds using ISO calendar ordering", () => {
    expect(isDateInputValueInRange("2026-05-10", "2026-05-01", "2026-05-31")).toBe(true);
    expect(isDateInputValueInRange("2026-04-30", "2026-05-01", "2026-05-31")).toBe(false);
    expect(isDateInputValueInRange("2026-06-01", "2026-05-01", "2026-05-31")).toBe(false);
  });
});
