import { describe, expect, it } from "vitest";
import { buildSchoolApprovalEmail } from "./school-approval-email";

describe("buildSchoolApprovalEmail", () => {
  it("explains the approval and escapes the school name in HTML", () => {
    const email = buildSchoolApprovalEmail({ schoolName: "<Example & School>" });

    expect(email.subject).toBe("Your Kamlytics SchoolOS school workspace is approved");
    expect(email.text).toContain("Your Kamlytics SchoolOS school workspace, <Example & School>, has been approved.");
    expect(email.text).toContain("Sign in with the administrator email and password used during signup.");
    expect(email.html).toContain("&lt;Example &amp; School&gt;");
    expect(email.html).not.toContain("<Example & School>");
  });
});
