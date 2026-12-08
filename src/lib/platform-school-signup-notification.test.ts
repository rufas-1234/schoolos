import { afterEach, describe, expect, it, vi } from "vitest";

const { sendTransactionalEmail } = vi.hoisted(() => ({
  sendTransactionalEmail: vi.fn(),
}));

vi.mock("./email", () => ({ sendTransactionalEmail }));

import { sendPlatformSchoolSignupNotification } from "./platform-school-signup-notification";

describe("platform school signup notifications", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    sendTransactionalEmail.mockReset();
  });

  it("sends individual notifications to configured platform admin addresses", async () => {
    vi.stubEnv(
      "PLATFORM_ADMIN_EMAILS",
      " ADMIN@kamlytics.com, admin@kamlytics.com, review@kamlytics.com ",
    );
    vi.stubEnv("SMTP_FROM_EMAIL", "notifications@kamlytics.com");

    await sendPlatformSchoolSignupNotification({
      schoolName: "Example School",
      administratorName: "Taylor Smith",
      administratorEmail: "taylor@example.com",
    });

    expect(sendTransactionalEmail).toHaveBeenCalledTimes(2);
    expect(sendTransactionalEmail).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ to: "admin@kamlytics.com" }),
    );
    expect(sendTransactionalEmail).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ to: "review@kamlytics.com" }),
    );
  });

  it("falls back to the configured Hostinger sender mailbox", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "");
    vi.stubEnv("SMTP_FROM_EMAIL", " Notifications@Kamlytics.com ");

    await sendPlatformSchoolSignupNotification({
      schoolName: "Example School",
      administratorName: "Taylor Smith",
      administratorEmail: "taylor@example.com",
    });

    expect(sendTransactionalEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "notifications@kamlytics.com" }),
    );
  });

  it("sends a pending-approval alert and escapes applicant-controlled details", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "admin@kamlytics.com");

    await sendPlatformSchoolSignupNotification({
      schoolName: "<Example School>",
      schoolEmail: "office@example.com",
      administratorName: "Taylor Smith",
      administratorEmail: "taylor@example.com",
      planName: "Standard",
    });

    expect(sendTransactionalEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: "admin@kamlytics.com",
      replyTo: "taylor@example.com",
      subject: "New school approval request - Kamlytics SchoolOS",
      text: expect.stringContaining("pending platform approval"),
    }));
    expect(sendTransactionalEmail.mock.calls[0][0].html).toContain(
      "&lt;Example School&gt;",
    );
    expect(sendTransactionalEmail.mock.calls[0][0].html).not.toContain(
      "<Example School>",
    );
  });

  it("fails explicitly when neither an admin nor SMTP recipient is configured", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "");
    vi.stubEnv("SMTP_FROM_EMAIL", "");

    await expect(sendPlatformSchoolSignupNotification({
      schoolName: "Example School",
      administratorName: "Taylor Smith",
      administratorEmail: "taylor@example.com",
    })).rejects.toThrow("No valid platform signup notification recipients");
  });
});
