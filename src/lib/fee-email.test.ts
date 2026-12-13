import { describe, expect, it } from "vitest";
import {
  buildFeeInvoiceEmail,
  buildFeeReceiptEmail,
  resolveFeeEmailRecipient,
} from "./fee-email";

describe("resolveFeeEmailRecipient", () => {
  it("prefers the guardian address and falls back to the student's address", () => {
    expect(resolveFeeEmailRecipient(" guardian@example.com ", "student@example.com"))
      .toBe("guardian@example.com");
    expect(resolveFeeEmailRecipient(null, "student@example.com")).toBe("student@example.com");
    expect(resolveFeeEmailRecipient("invalid", "student@example.com")).toBe("student@example.com");
    expect(resolveFeeEmailRecipient(null, null)).toBeNull();
  });
});

describe("fee email content", () => {
  it("escapes untrusted invoice details in HTML", () => {
    const email = buildFeeInvoiceEmail({
      schoolName: "<School>",
      studentName: "A & B",
      guardianName: "Parent",
      invoiceNumber: "INV-1",
      feeName: "Tuition",
      currency: "KES",
      amount: "100.00",
      balanceDue: "75.00",
      discountAmount: "0.00",
      dueDate: "2026-12-31",
    });

    expect(email.subject).toBe("Invoice INV-1 from <School>");
    expect(email.html).toContain("&lt;School&gt;");
    expect(email.html).toContain("A &amp; B");
    expect(email.html).toContain("PDF attached");
    expect(email.html).toContain("KES 75.00");
    expect(email.html).toContain("color:#111");
    expect(email.html).not.toContain("#7027b8");
    expect(email.html).not.toContain("#f38020");
    expect(email.text).toContain("attached as a PDF");
    expect(email.text).toContain("Balance due: KES 75.00");
    expect(email.html).not.toContain("<School>");
  });

  it("includes the receipt reference only when one is present", () => {
    const email = buildFeeReceiptEmail({
      schoolName: "Example School",
      studentName: "Student One",
      guardianName: null,
      receiptNumber: "RCT-1",
      invoiceNumber: "INV-1",
      feeName: "Tuition",
      currency: "KES",
      amount: "500.00",
      currentBalance: "250.00",
      paidAt: "2026-12-08 10:00",
      paymentMethod: "mobile_money",
      reference: "PAY-123",
    });

    expect(email.text).toContain("Reference: PAY-123");
    expect(email.text).toContain("Payment method: mobile money");
    expect(email.text).toContain("Current invoice balance: KES 250.00");
  });
});
