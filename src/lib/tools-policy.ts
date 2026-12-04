import { z } from "zod";

export const printPageSizeSchema = z.enum(["A4", "A3", "Letter", "Legal"]);
export const printOrientationSchema = z.enum(["portrait", "landscape"]);
export const reportCardTemplateSchema = z.enum([
  "minimal-editorial",
  "heritage-signature",
  "modern-progress",
]);
export const printDocumentTypeSchema = z.enum([
  "generic",
  "fee-receipt",
  "fee-structure",
  "fee-invoice",
  "student-id",
  "class-roster",
]);

const printHeadingSchema = z.object({
  title: z.string().max(120),
  subtitle: z.string().max(250),
});

const printPreferencesSchema = z.object({
  pageSize: printPageSizeSchema,
  orientation: printOrientationSchema,
  marginMm: z.number().int().min(0).max(30),
  showSchoolLogo: z.boolean(),
  footerText: z.string().max(500).nullable().default(null),
  showFooterLogo: z.boolean().default(false),
  heading: printHeadingSchema.nullable(),
});

export const printRuntimeConfigSchema = z.object({
  defaults: printPreferencesSchema,
  formats: z.array(printPreferencesSchema.extend({
    documentType: printDocumentTypeSchema,
    showFooterLogo: z.boolean().nullable().default(null),
  })),
});

export type PrintPageSize = z.infer<typeof printPageSizeSchema>;
export type PrintOrientation = z.infer<typeof printOrientationSchema>;
export type PrintColorMode = "color" | "monochrome";
export type ReportCardTemplate = z.infer<typeof reportCardTemplateSchema>;
export type PrintDocumentType = z.infer<typeof printDocumentTypeSchema>;
export type PrintPreferences = z.infer<typeof printPreferencesSchema>;
export type PrintRuntimeConfig = z.infer<typeof printRuntimeConfigSchema>;

export const defaultReportCardTemplate: ReportCardTemplate = "minimal-editorial";
export const reportCardTemplateOptions: ReadonlyArray<{
  value: ReportCardTemplate;
  label: string;
  description: string;
}> = [
  {
    value: "minimal-editorial",
    label: "Minimal Editorial",
    description: "Clean typography, generous white space, and an ink-friendly finish.",
  },
  {
    value: "heritage-signature",
    label: "Heritage Signature",
    description: "A formal crest-led design with forest green and subtle gold details.",
  },
  {
    value: "modern-progress",
    label: "Modern Progress",
    description: "A bold academic dashboard with blue-teal accents and clear score panels.",
  },
];

export function resolvePrintPreferences(
  config: PrintRuntimeConfig,
  documentType: PrintDocumentType,
): PrintPreferences {
  const format = config.formats.find((item) => item.documentType === documentType)
    ?? config.formats.find((item) => item.documentType === "generic");
  if (!format) return config.defaults;
  return {
    ...config.defaults,
    pageSize: format.pageSize,
    orientation: format.orientation,
    marginMm: format.marginMm,
    showSchoolLogo: format.showSchoolLogo,
    footerText: format.footerText ?? config.defaults.footerText,
    showFooterLogo: format.showFooterLogo ?? config.defaults.showFooterLogo,
    heading: format.heading ?? config.defaults.heading,
  };
}

export function escapeCsvCell(value: string | number | Date | null | undefined): string {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
