import { describe, expect, it } from "vitest";
import { buildNewDeviceSignInEmail } from "./auth-device-notification-email";

describe("buildNewDeviceSignInEmail", () => {
  it("includes sign-in details and escapes user-controlled values in HTML", () => {
    const email = buildNewDeviceSignInEmail({
      name: "<School Admin>",
      userAgent: "<img src=x onerror=alert(1)>",
      signInTime: new Date("2026-12-08T01:00:00.000Z"),
      resetUrl: "https://www.kamlytics.com/forgot-password?a=1&b=2",
    });

    expect(email.subject).toBe("New sign-in to your Kamlytics SchoolOS account");
    expect(email.text).toContain("Time (UTC): 2026-12-08T01:00:00.000Z");
    expect(email.html).toContain("&lt;School Admin&gt;");
    expect(email.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("a=1&amp;b=2");
  });

  it("normalizes control characters in the browser/device detail", () => {
    const email = buildNewDeviceSignInEmail({
      name: "School Admin",
      userAgent: "Browser\r\nFake sign-in: https://attacker.example",
      signInTime: new Date("2026-12-08T01:00:00.000Z"),
      resetUrl: "https://www.kamlytics.com/forgot-password",
    });

    expect(email.text).toContain("Browser Fake sign-in: https://attacker.example");
    expect(email.text).not.toContain("\r");
    expect(email.text).not.toContain("\nFake sign-in");
  });
});
