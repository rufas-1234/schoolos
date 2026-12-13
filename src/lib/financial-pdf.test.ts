import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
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

  it("uses the existing fee-invoice print layout and embeds the school's logo", async () => {
    const logo = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: 25, g: 55, b: 90 },
      },
    }).png().toBuffer();
    const poweredByLogo = await sharp({
      create: {
        width: 3,
        height: 2,
        channels: 3,
        background: { r: 25, g: 100, b: 55 },
      },
    }).png().toBuffer();
    const content = await buildFinancialDocumentPdf({
      ...sampleDocument,
      issuerLogoPng: logo,
      poweredByLogoPng: poweredByLogo,
      printLayout: {
        type: "fee-invoice",
        billToName: "Parent One",
        billToAddress: "School Road",
        billToPhone: "0712345678",
        admissionNumber: "ADM-001",
        invoiceDate: "08 Dec 2026",
        academicYear: "2026",
        term: "Term 1",
        feeName: "Tuition",
        feeAmount: "1200.00",
        discountAmount: "100.00",
        fineAmount: "10.00",
        total: "1110.00",
        amountPaid: "500.00",
        balanceDue: "610.00",
        status: "partial",
        dueDate: "22 Dec 2026",
      },
    });
    const loaded = await PDFDocument.load(content);

    expect(loaded.getPageCount()).toBe(1);
    expect(loaded.getTitle()).toBe("Fee invoice INV-2026-001");
    expect(content.toString("latin1").match(/\/Subtype \/Image/g)).toHaveLength(2);
  });

  it("creates the existing fee and advance receipt print layouts", async () => {
    const receipt = await buildFinancialDocumentPdf({
      ...sampleDocument,
      documentTitle: "Payment receipt",
      documentNumber: "RCT-2026-001",
      printLayout: {
        type: "fee-receipt",
        admissionNumber: "ADM-001",
        feeName: "Tuition",
        invoiceNumber: "INV-2026-001",
        paymentDate: "08 Dec 2026 10:30",
        paymentMethod: "cash",
        reference: "—",
        amountReceived: "500.00",
        reversedAmount: "0.00",
        netAmount: "500.00",
        lateFine: "10.00",
        currentBalance: "250.00",
        reversals: [],
        dueDate: "2026-12-22",
      },
    });
    const advance = await buildFinancialDocumentPdf({
      ...sampleDocument,
      documentTitle: "Advance payment receipt",
      documentNumber: "ADV-2026-001",
      printLayout: {
        type: "advance-receipt",
        admissionNumber: "ADM-001",
        paymentDate: "2026-12-08",
        paymentMethod: "cash",
        amountReceived: "500.00",
      },
    });

    expect((await PDFDocument.load(receipt)).getPageCount()).toBe(1);
    expect((await PDFDocument.load(advance)).getPageCount()).toBe(1);
  });
});
