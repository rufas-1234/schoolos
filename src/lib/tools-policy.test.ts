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
        footerText: "School-wide footer",
        heading: { title: "School", subtitle: "Official documents" },
      },
      formats: [{
        documentType: "fee-receipt",
        pageSize: "Letter",
        orientation: "landscape",
        marginMm: 8,
        showSchoolLogo: false,
        footerText: "Receipt-specific footer",
        showFooterLogo: true,
        heading: null,
      }],
    });

    expect(config.defaults.showFooterLogo).toBe(false);
    expect(resolvePrintPreferences(config, "fee-receipt")).toEqual({
      pageSize: "Letter",
      orientation: "landscape",
      marginMm: 8,
      showSchoolLogo: false,
      footerText: "Receipt-specific footer",
      showFooterLogo: true,
      heading: { title: "School", subtitle: "Official documents" },
    });
    expect(resolvePrintPreferences(config, "fee-structure").pageSize).toBe("A4");
    expect(resolvePrintPreferences(config, "fee-structure").footerText).toBe("School-wide footer");
    expect(resolvePrintPreferences(config, "fee-structure").showFooterLogo).toBe(false);
  });

  it("inherits the school footer when a document format has no override", () => {
    const config = printRuntimeConfigSchema.parse({
      defaults: {
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 12,
        showSchoolLogo: true,
        footerText: "School-wide footer",
        showFooterLogo: true,
        heading: null,
      },
      formats: [{
        documentType: "fee-structure",
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 12,
        showSchoolLogo: true,
        footerText: null,
        showFooterLogo: null,
        heading: null,
      }],
    });

    expect(resolvePrintPreferences(config, "fee-structure").footerText).toBe("School-wide footer");
    expect(resolvePrintPreferences(config, "fee-structure").showFooterLogo).toBe(true);
  });

  it("supports a document-specific scholarship register print format", () => {
    const config = printRuntimeConfigSchema.parse({
      defaults: {
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 12,
        showSchoolLogo: true,
        heading: null,
      },
      formats: [{
        documentType: "fee-support-register",
        pageSize: "Letter",
        orientation: "landscape",
        marginMm: 10,
        showSchoolLogo: true,
        heading: null,
      }],
    });

    expect(resolvePrintPreferences(config, "fee-support-register")).toMatchObject({
      pageSize: "Letter",
      orientation: "landscape",
      marginMm: 10,
    });
  });

  it("supports document-specific print preferences for school event reports", () => {
    const config = printRuntimeConfigSchema.parse({
      defaults: {
        pageSize: "A4",
        orientation: "portrait",
        marginMm: 12,
        showSchoolLogo: true,
        footerText: null,
        showFooterLogo: false,
        heading: null,
      },
      formats: [{
        documentType: "school-events",
        pageSize: "Letter",
        orientation: "landscape",
        marginMm: 8,
        showSchoolLogo: false,
        footerText: "Events office",
        showFooterLogo: true,
        heading: { title: "School calendar", subtitle: "Official events" },
      }],
    });

    expect(resolvePrintPreferences(config, "school-events")).toMatchObject({
      pageSize: "Letter",
      orientation: "landscape",
      marginMm: 8,
      showSchoolLogo: false,
      footerText: "Events office",
      showFooterLogo: true,
      heading: { title: "School calendar", subtitle: "Official events" },
    });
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
