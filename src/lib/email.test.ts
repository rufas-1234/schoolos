import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createTransport, sendMail } = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  default: { createTransport },
}));

import { sendTransactionalEmail, SmtpConfigurationError } from "./email";

describe("sendTransactionalEmail", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USERNAME", "mailbox@example.com");
    vi.stubEnv("SMTP_PASSWORD", "test-password");
    vi.stubEnv("SMTP_FROM_EMAIL", "mailbox@example.com");
    vi.stubEnv("SMTP_FROM_NAME", "notifications");
    createTransport.mockReset().mockReturnValue({ sendMail });
    sendMail.mockReset().mockResolvedValue({ accepted: ["parent@example.com"], rejected: [] });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("uses authenticated STARTTLS and sends the transactional message", async () => {
    const pdf = Buffer.from("%PDF-1.7 test");
    await sendTransactionalEmail({
      to: "parent@example.com",
      replyTo: "school@example.com",
      subject: "Invoice INV-1",
      text: "Invoice details",
      html: "<!doctype html><html lang=\"en\"><body><main><p>Invoice details</p></main></body></html>",
      attachments: [{
        filename: "invoice-INV-1.pdf",
        content: pdf,
        contentType: "application/pdf",
      }],
    });

    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.example.com",
      port: 587,
      secure: false,
      requireTLS: true,
    }));
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: { name: "Kamlytics SchoolOS", address: "mailbox@example.com" },
      to: "parent@example.com",
      replyTo: "school@example.com",
      subject: "Invoice INV-1",
    }));
    expect(sendMail.mock.calls[0][0].html).toContain("alt=\"Kamlytics SchoolOS logo\"");
    expect(sendMail.mock.calls[0][0].html).toContain("https://www.kamlytics.com/api/platform/branding/logo");
    expect(sendMail.mock.calls[0][0].html).not.toContain("schoolos-favicon-192.png");
    expect(sendMail.mock.calls[0][0].html).toContain("background:#fff");
    expect(sendMail.mock.calls[0][0].html).not.toContain("#7027b8");
    expect(sendMail.mock.calls[0][0].html).toContain("<p>Invoice details</p>");
    expect(sendMail.mock.calls[0][0].html).not.toContain("<html lang=\"en\"><body>");
    expect(sendMail.mock.calls[0][0].attachments).toEqual([{
      filename: "invoice-INV-1.pdf",
      content: pdf,
      contentType: "application/pdf",
    }]);
  });

  it("reports missing SMTP configuration without attempting delivery", async () => {
    vi.stubEnv("SMTP_PASSWORD", "");

    await expect(sendTransactionalEmail({
      to: "parent@example.com",
      subject: "Invoice INV-1",
      text: "Invoice details",
      html: "<p>Invoice details</p>",
    })).rejects.toBeInstanceOf(SmtpConfigurationError);
    expect(createTransport).not.toHaveBeenCalled();
  });
});
