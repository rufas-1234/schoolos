import { describe, expect, it } from "vitest";
import { getPinchReportZoom } from "./report-content-zoom";

describe("getPinchReportZoom", () => {
  it("scales proportionally to the pinch distance", () => {
    expect(getPinchReportZoom(1, 100, 150)).toBe(1.5);
    expect(getPinchReportZoom(2, 100, 50)).toBe(1);
  });

  it("keeps report zoom between the supported bounds", () => {
    expect(getPinchReportZoom(1, 100, 500)).toBe(3);
    expect(getPinchReportZoom(2, 0, 100)).toBe(2);
  });
});
