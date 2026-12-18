import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GradeScaleGuide } from "./grade-scale-guide";

describe("GradeScaleGuide", () => {
  it("hides the entire test band and its comments in print without removing data", () => {
    const bands = [
      { minPercent: 0, maxPercent: 40, grade: "F", description: "Needs improvement", performanceRemark: "Practice" },
      { minPercent: 40, maxPercent: 50, grade: "T", description: "Test band", performanceRemark: "Needs support" },
      { minPercent: 50, maxPercent: 60, grade: "X", description: "Temporary", performanceRemark: "Manual note: Test band - needs support" },
    ];

    const markup = renderToStaticMarkup(createElement(GradeScaleGuide, { bands }));
    const printHiddenBand = markup.match(/<article class="print:hidden">([\s\S]*?)<\/article>/)?.[1];

    expect(markup).toContain("Needs improvement");
    expect(markup).toContain("Temporary");
    expect(printHiddenBand).toContain("<strong>T</strong>");
    expect(printHiddenBand).toContain("Test band");
    expect(printHiddenBand).toContain("Needs support");
    expect(bands).toHaveLength(3);
  });
});
