import { afterEach, describe, expect, it, vi } from "vitest";

const { sendTransactionalEmail } = vi.hoisted(() => ({
  sendTransactionalEmail: vi.fn(),
}));

vi.mock("./email", () => ({ sendTransactionalEmail }));

import {
  buildSchoolApprovalRequestEmail,
  sendSchoolApprovalRequestEmail,
} from "./school-signup-email";

describe("school approval request email", () => {
  afterEach(() => {
    sendTransactionalEmail.mockReset();
  });

  it("explains that the school is awaiting platform review and escapes details", () => {
    const email = buildSchoolApprovalRequestEmail({
      adminName: "<Taylor>",
      schoolName: "St. Mary's <Academy>",
      planName: "Standard",
    });

    expect(email.subject).toBe("School approval request received - Kamlytics SchoolOS");
    expect(email.text).toContain(
      "The approval request for St. Mary's <Academy> has been submitted",
    );
    expect(email.text).toContain("Requested plan: Standard");
    expect(email.html).toContain("Hello &lt;Taylor&gt;");
    expect(email.html).toContain("St. Mary&#39;s &lt;Academy&gt;");
    expect(email.html).not.toContain("<Academy>");
  });

  it("sends the receipt to the school administrator", async () => {
    await sendSchoolApprovalRequestEmail({
      recipient: "admin@example.com",
      replyTo: "support@example.com",
      adminName: "Taylor Smith",
      schoolName: "Example School",
    });

    expect(sendTransactionalEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: "admin@example.com",
      replyTo: "support@example.com",
      subject: "School approval request received - Kamlytics SchoolOS",
    }));
  });
});
