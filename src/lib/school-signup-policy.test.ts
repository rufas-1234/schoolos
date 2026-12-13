import { describe, expect, it } from "vitest";
import {
  getNewSchoolAdminPasswordError,
  googleSchoolSignupInputSchema,
  schoolSignupInputSchema,
} from "./school-signup-policy";

const validInput = {
  schoolName: " North School ",
  schoolEmail: "",
  schoolPhone: "",
  schoolAddress: "",
  adminName: "School Admin",
  adminEmail: "ADMIN@EXAMPLE.COM",
  password: "A-strong-password-123",
  passwordConfirmation: "A-strong-password-123",
};

describe("school signup policy", () => {
  it("normalizes school signup contact and administrator fields", () => {
    const result = schoolSignupInputSchema.safeParse(validInput);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.schoolName).toBe("North School");
      expect(result.data.schoolEmail).toBeUndefined();
      expect(result.data.adminEmail).toBe("admin@example.com");
    }
  });

  it("rejects mismatched passwords", () => {
    expect(schoolSignupInputSchema.safeParse({
      ...validInput,
      passwordConfirmation: "different-password",
    }).success).toBe(false);
  });

  it("accepts an optional selected plan public ID", () => {
    const planPublicId = "8bb7c8f5-6d3e-4e51-9a9d-163107b2b763";
    expect(schoolSignupInputSchema.safeParse({
      ...validInput,
      planPublicId,
    })).toMatchObject({ success: true, data: { planPublicId } });
  });

  it("validates school details separately from Google-verified administrator credentials", () => {
    const result = googleSchoolSignupInputSchema.safeParse({
      schoolName: "North School",
      schoolEmail: "",
      schoolPhone: "",
      schoolAddress: "",
    });

    expect(result.success).toBe(true);
    expect(googleSchoolSignupInputSchema.safeParse({
      schoolName: "N",
      schoolEmail: "",
      schoolPhone: "",
      schoolAddress: "",
    }).success).toBe(false);
  });

  it("rejects malformed selected plan IDs", () => {
    expect(schoolSignupInputSchema.safeParse({
      ...validInput,
      planPublicId: "starter-plan",
    }).success).toBe(false);
  });

  it("requires strong long passwords for new school administrators", () => {
    expect(getNewSchoolAdminPasswordError("short")).toContain("12 characters");
    expect(getNewSchoolAdminPasswordError("longbutweakpassword")).toContain("uppercase");
    expect(getNewSchoolAdminPasswordError("A-strong-password-123")).toBeNull();
  });
});
