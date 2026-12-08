import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildFinancialDocumentPdf, financialPdfFilename } from "./financial-pdf";

const sampleDocument = {
  issuerName: "Koya Nursery School",
  recipientLabel: "Billed to",
  recipientName: "Parent One",
  documentTitle: "Fee invoice",
  documentNumber: "INV-2026-001",
  statusLabel: "Issued",
  issuedAt: "08 Dec 2026",
  dueAt: "22 Dec 2026",
  amountLabel: "Invoice amount",
  amount: "1200.00",
  currency: "KES",
  details: [
    { label: "Student", value: "Student One" },
    { label: "Fee", value: "Tuition" },
  ],
};

describe("buildFinancialDocumentPdf", () => {
  it("creates a readable PDF document for the supplied invoice details", async () => {
    const content = await buildFinancialDocumentPdf(sampleDocument);
    const loaded = await PDFDocument.load(content);

    expect(content.subarray(0, 5).toString()).toBe("%PDF-");
    expect(loaded.getTitle()).toBe("Fee invoice INV-2026-001");
    expect(loaded.getPageCount()).toBe(1);
  });

  it("continues long document details on another page and sanitizes attachment names", async () => {
    const content = await buildFinancialDocumentPdf({
      ...sampleDocument,
      details: Array.from({ length: 32 }, (_, index) => ({
        label: `Detail ${index + 1}`,
        value: "A lengthy school record detail that wraps across the document layout.",
      })),
    });
    const loaded = await PDFDocument.load(content);

    expect(loaded.getPageCount()).toBeGreaterThan(1);
    expect(financialPdfFilename("fee-invoice", "INV/2026 #1")).toBe("fee-invoice-INV_2026__1.pdf");
  });
});
