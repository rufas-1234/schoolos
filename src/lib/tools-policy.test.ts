import { describe, expect, it } from "vitest";
import {
  defaultReportCardTemplate,
  escapeCsvCell,
  printRuntimeConfigSchema,
  reportCardTemplateSchema,
  resolvePrintPreferences,
} from "./tools-policy";

describe("tools policy", () => {
  it("uses document-specific print preferences before the school defaults", () => {
    const config = printRuntimeConfigSchema.parse({
      defaults: {
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 12,
        showSchoolLogo: true,
        footerText: "School records",
        heading: { title: "School", subtitle: "Official documents" },
      },
      formats: [{
        documentType: "fee-receipt",
        pageSize: "Letter",
        orientation: "landscape",
        marginMm: 8,
        showSchoolLogo: false,
        footerText: null,
        heading: null,
      }],
    });

    expect(resolvePrintPreferences(config, "fee-receipt")).toEqual({
      pageSize: "Letter",
      orientation: "landscape",
      marginMm: 8,
      showSchoolLogo: false,
      footerText: "School records",
      heading: { title: "School", subtitle: "Official documents" },
    });
    expect(resolvePrintPreferences(config, "fee-structure").pageSize).toBe("A4");
  });

  it("quotes CSV values and neutralizes spreadsheet formulas", () => {
    expect(escapeCsvCell('Hall, "A"')).toBe('"Hall, ""A"""');
    expect(escapeCsvCell("=HYPERLINK(\"https://example.com\")")).toBe(
      '"\'=HYPERLINK(""https://example.com"")"',
    );
    expect(escapeCsvCell(null)).toBe('""');
  });

  it("accepts only the built-in report card templates", () => {
    expect(defaultReportCardTemplate).toBe("minimal-editorial");
    for (const template of ["minimal-editorial", "heritage-signature", "modern-progress"]) {
      expect(reportCardTemplateSchema.parse(template)).toBe(template);
    }
    expect(reportCardTemplateSchema.safeParse("custom-html").success).toBe(false);
  });
});
