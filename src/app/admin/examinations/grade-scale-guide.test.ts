import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GradeScaleGuide } from "./grade-scale-guide";

describe("GradeScaleGuide", () => {
  it("keeps test bands visible on screen but marks their wording hidden for print", () => {
    const bands = [
      { minPercent: 0, maxPercent: 40, grade: "F", description: "Needs improvement", performanceRemark: "Practice" },
      { minPercent: 40, maxPercent: 50, grade: "T", description: "Test band", performanceRemark: "Needs support" },
      { minPercent: 50, maxPercent: 60, grade: "X", description: "Temporary", performanceRemark: "Manual note: Test band - needs support" },
    ];

    const markup = renderToStaticMarkup(createElement(GradeScaleGuide, { bands }));

    expect(markup).toContain("Needs improvement");
    expect(markup).toContain("<strong>T</strong>");
    expect(markup).toContain("Temporary");
    expect(markup).toContain('<span class="print:hidden">Test band</span>');
    expect(markup).toContain("needs support");
    expect(bands).toHaveLength(3);
  });
});
