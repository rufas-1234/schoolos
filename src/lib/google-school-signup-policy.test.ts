import { describe, expect, it } from "vitest";
import {
  createGoogleSchoolSignupCookieValue,
  isGoogleProvider,
  parseGoogleSchoolSignupCookie,
} from "./google-school-signup-policy";

describe("Google school signup policy", () => {
  it("preserves only valid selected plan IDs in the short-lived flow cookie", () => {
    const planPublicId = "8bb7c8f5-6d3e-4e51-9a9d-163107b2b763";

    expect(createGoogleSchoolSignupCookieValue(planPublicId)).toBe(`v1.${planPublicId}`);
    expect(parseGoogleSchoolSignupCookie(`v1.${planPublicId}`)).toEqual({ planPublicId });
    expect(createGoogleSchoolSignupCookieValue("not-a-plan")).toBe("v1");
    expect(parseGoogleSchoolSignupCookie("forged")).toBeNull();
    expect(parseGoogleSchoolSignupCookie(undefined)).toBeNull();
  });

  it("recognizes Google identities and rejects other providers", () => {
    expect(isGoogleProvider({ provider: "google" })).toBe(true);
    expect(isGoogleProvider({ providers: ["email", "google"] })).toBe(true);
    expect(isGoogleProvider({ provider: "email" })).toBe(false);
    expect(isGoogleProvider(null)).toBe(false);
  });
});
