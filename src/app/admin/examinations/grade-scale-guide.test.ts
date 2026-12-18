import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GradeScaleGuide } from "./grade-scale-guide";

describe("GradeScaleGuide", () => {
  it("hides test bands without changing the source grade bands", () => {
    const bands = [
      { minPercent: 0, maxPercent: 40, grade: "F", description: "Needs improvement", performanceRemark: "Practice" },
      { minPercent: 40, maxPercent: 50, grade: "T", description: "Test band", performanceRemark: "Needs support" },
    ];

    const markup = renderToStaticMarkup(createElement(GradeScaleGuide, { bands }));

    expect(markup).toContain("Needs improvement");
    expect(markup).not.toContain("Test band");
    expect(bands).toHaveLength(2);
  });
});
