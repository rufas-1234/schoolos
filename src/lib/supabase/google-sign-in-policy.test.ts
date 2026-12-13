import { describe, expect, it } from "vitest";
import { normalizeGoogleSignInEmail } from "./google-sign-in-policy";

describe("normalizeGoogleSignInEmail", () => {
  it("normalizes valid email addresses", () => {
    expect(normalizeGoogleSignInEmail("  User@Example.com ")).toBe("user@example.com");
  });

  it("rejects non-string, malformed, and oversized input", () => {
    expect(normalizeGoogleSignInEmail(null)).toBeNull();
    expect(normalizeGoogleSignInEmail("not-an-email")).toBeNull();
    expect(normalizeGoogleSignInEmail(`a${"x".repeat(320)}@example.com`)).toBeNull();
  });
});
