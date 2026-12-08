import { describe, expect, it } from "vitest";
import { buildSchoolAdministratorEmail } from "./school-administrator-email";

describe("buildSchoolAdministratorEmail", () => {
  it("includes the setup link and approval status while escaping HTML values", () => {
    const email = buildSchoolAdministratorEmail({
      schoolName: "<Koya & School>",
      setupUrl: "https://example.com/account/setup#user.secret&token",
      requiresApproval: true,
    });

    expect(email.subject).toBe("Kamlytics SchoolOS school administrator access");
    expect(email.text).toContain("This workspace is still awaiting platform approval");
    expect(email.text).toContain("https://example.com/account/setup#user.secret&token");
    expect(email.html).toContain("&lt;Koya &amp; School&gt;");
    expect(email.html).toContain("secret&amp;token");
    expect(email.html).not.toContain("<Koya & School>");
  });

  it("uses the existing password instructions without a setup link", () => {
    const email = buildSchoolAdministratorEmail({
      schoolName: "Koya Nursery School",
      setupUrl: null,
      requiresApproval: false,
    });

    expect(email.text).toContain("Sign in with your existing Kamlytics SchoolOS password.");
    expect(email.text).toContain("Your school workspace is active.");
    expect(email.html).not.toContain("Set your password");
  });
});
