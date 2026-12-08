import { describe, expect, it } from "vitest";
import { buildContactInquiryEmail } from "./contact-inquiry-email";

describe("buildContactInquiryEmail", () => {
  it("includes the inquiry details and escapes user-controlled HTML", () => {
    const email = buildContactInquiryEmail({
      name: "<script>alert(1)</script>",
      school: "Example School",
      email: "hello@example.com",
      topic: "Book a demo",
      message: "Please show us <strong>the platform</strong>.\nThank you.",
    });

    expect(email.subject).toBe("New inquiry: Book a demo");
    expect(email.text).toContain("School: Example School");
    expect(email.text).toContain("Reply to: hello@example.com");
    expect(email.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(email.html).toContain("&lt;strong&gt;the platform&lt;/strong&gt;");
    expect(email.html).toContain("<br>Thank you.");
    expect(email.html).not.toContain("<script>");
  });
});
