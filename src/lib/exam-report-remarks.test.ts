import { describe, expect, it } from "vitest";
import {
  resolveExamReportRemark,
  resolveSubjectPerformanceRemark,
} from "./exam-report-remarks";
import type { GradeBand } from "./examination-policy";

const veryGood: GradeBand = {
  minPercent: 70,
  maxPercent: 80,
  grade: "B",
  description: "Very good",
  performanceRemark: "Very good work",
};

describe("exam report remarks", () => {
  it("uses the selected grade band's configured remark for automatic report comments", () => {
    const selectedBand = {
      ...veryGood,
      grade: "EE1",
      description: "Exceeding Expectation 1 · Level 4 · 8 points",
      performanceRemark: "Keep extending your independent learning.",
    };

    expect(resolveExamReportRemark(null, selectedBand)).toBe(selectedBand.performanceRemark);
    expect(resolveSubjectPerformanceRemark("", selectedBand)).toBe(selectedBand.performanceRemark);
  });

  it("preserves custom remarks and avoids generating comments without a grade", () => {
    expect(resolveExamReportRemark("  Personal comment  ", veryGood))
      .toBe("Personal comment");
    expect(resolveExamReportRemark("", null)).toBeNull();
  });

  it("uses the configured subject remark when the teacher leaves it blank", () => {
    expect(resolveSubjectPerformanceRemark("", veryGood)).toBe("Very good work");
    expect(resolveSubjectPerformanceRemark("  Personal comment  ", veryGood)).toBe("Personal comment");
    expect(resolveSubjectPerformanceRemark(null, null)).toBeNull();
    expect(resolveSubjectPerformanceRemark("", {
      ...veryGood,
      minPercent: 30,
      description: "Developing",
      performanceRemark: "",
    })).toBe("Developing");
  });
});
