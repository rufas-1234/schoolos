import { describe, expect, it } from "vitest";
import { shouldSyncStudentLoginEmail } from "./student-profile-policy";

describe("student login email policy", () => {
  it("does not resync a legacy mismatch unless the student email changes", () => {
    expect(
      shouldSyncStudentLoginEmail(
        "parent@example.com",
        "parent@example.com",
        "student-login@example.com",
      ),
    ).toBe(false);
  });

  it("syncs a newly changed student email to a different linked login email", () => {
    expect(
      shouldSyncStudentLoginEmail(
        "old@example.com",
        "new@example.com",
        "student-login@example.com",
      ),
    ).toBe(true);
  });

  it("does not sync when only email casing or whitespace differs", () => {
    expect(
      shouldSyncStudentLoginEmail(
        "new@example.com",
        " New@Example.com ",
        "student-login@example.com",
      ),
    ).toBe(false);
  });
});
