import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { headers, sendTransactionalEmail, consumeRateLimit } = vi.hoisted(() => ({
  headers: vi.fn(),
  sendTransactionalEmail: vi.fn(),
  consumeRateLimit: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers }));
vi.mock("../../lib/email", () => ({ sendTransactionalEmail }));
vi.mock("../../lib/public-admission-rate-limit", () => ({
  consumePublicContactInquiryRateLimit: consumeRateLimit,
}));

import { submitContactInquiry, submitDemoBooking } from "./actions";

function createFormData() {
  const formData = new FormData();
  formData.set("name", "Taylor Smith");
  formData.set("school", "Example School");
  formData.set("email", "taylor@example.com");
  formData.set("topic", "Book a demo");
  formData.set("message", "Please arrange a demonstration for our school.");
  return formData;
}

describe("submitContactInquiry", () => {
  beforeEach(() => {
    vi.stubEnv("CONTACT_EMAIL", "inquiries@example.com");
    headers.mockResolvedValue(new Headers({ "x-forwarded-for": "203.0.113.8" }));
    sendTransactionalEmail.mockReset().mockResolvedValue(undefined);
    consumeRateLimit.mockReset().mockResolvedValue(true);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("sends a validated inquiry to the configured mailbox with reply-to set", async () => {
    const result = await submitContactInquiry({}, createFormData());

    expect(result.success).toContain("Your inquiry has been sent");
    expect(consumeRateLimit).toHaveBeenCalledWith({
      clientAddress: "203.0.113.8",
      maxRequests: 5,
      windowMs: 60 * 60 * 1000,
    });
    expect(sendTransactionalEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: "inquiries@example.com",
      replyTo: "taylor@example.com",
      subject: "New inquiry: Book a demo",
    }));
  });

  it("does not send malformed submissions", async () => {
    const formData = createFormData();
    formData.set("email", "not-an-email");

    const result = await submitContactInquiry({}, formData);

    expect(result.error).toContain("check the form");
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(sendTransactionalEmail).not.toHaveBeenCalled();
  });

  it("sends demo preferences and confirms the request without claiming a booking", async () => {
    const formData = new FormData();
    formData.set("name", "Taylor Smith");
    formData.set("school", "Example School");
    formData.set("email", "taylor@example.com");
    formData.set("phone", "+211 912 345 678");
    formData.set("preferredDate", "2026-12-20");
    formData.set("preferredTime", "morning");
    formData.set("interests", "Admissions and fee management");

    const result = await submitDemoBooking({}, formData);

    expect(result.success).toContain("request has been sent");
    expect(sendTransactionalEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: "inquiries@example.com",
      replyTo: "taylor@example.com",
      subject: "New inquiry: Book a demo",
      text: expect.stringContaining("Preferred date: 2026-12-20"),
    }));
    expect(sendTransactionalEmail.mock.calls[0][0].text).toContain(
      "Preferred time: Morning",
    );
    expect(sendTransactionalEmail.mock.calls[0][0].text).toContain(
      "Phone: +211 912 345 678",
    );
    expect(sendTransactionalEmail.mock.calls[0][0].text).toContain(
      "Admissions and fee management",
    );
  });
});
