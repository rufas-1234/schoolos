import { describe, expect, it } from "vitest";
import { buildSubscriptionInvoiceEmail } from "./subscription-invoice-email";
import { resolveSchoolEmailRecipient } from "./school-email";

describe("resolveSchoolEmailRecipient", () => {
  it("prefers the school contact email and falls back to the administrator", () => {
    expect(resolveSchoolEmailRecipient(" billing@example.com ", "admin@example.com"))
      .toBe("billing@example.com");
    expect(resolveSchoolEmailRecipient("invalid", "admin@example.com"))
      .toBe("admin@example.com");
    expect(resolveSchoolEmailRecipient(null, null)).toBeNull();
  });
});

describe("buildSubscriptionInvoiceEmail", () => {
  it("includes the invoice report details and escapes dynamic HTML content", () => {
    const email = buildSubscriptionInvoiceEmail({
      schoolName: "<Example & School>",
      invoiceNumber: "SO-2026-AB12CD34",
      amount: "1200.00",
      currency: "KES",
      periodStart: new Date("2026-01-01T00:00:00.000Z"),
      periodEnd: new Date("2026-02-01T00:00:00.000Z"),
      dueAt: new Date("2026-01-15T00:00:00.000Z"),
    });

    expect(email.subject).toBe("Kamlytics SchoolOS subscription invoice SO-2026-AB12CD34");
    expect(email.text).toContain("Amount due: KES 1200.00");
    expect(email.text).toContain("Payment due: 15 Jan 2026");
    expect(email.text).toContain("attached as a PDF");
    expect(email.html).toContain("&lt;Example &amp; School&gt;");
    expect(email.html).toContain("PDF attached");
    expect(email.html).not.toContain("<Example & School>");
  });
});
