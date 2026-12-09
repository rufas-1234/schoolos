import { describe, expect, it } from "vitest";
import {
  getDisabledFamilyPortal,
  getFamilyPortalTypeForLoginIdentifier,
  getFamilyPortalTypeForRoleName,
  isFamilyPortalEnabled,
} from "./family-portal-policy";

describe("family portal access policy", () => {
  it("keeps student and parent portal settings independent", () => {
    const settings = { studentPortalEnabled: false, parentPortalEnabled: true };

    expect(isFamilyPortalEnabled("student", settings)).toBe(false);
    expect(isFamilyPortalEnabled("parent", settings)).toBe(true);
  });

  it("recognizes student and parent login identifiers without classifying staff identifiers", () => {
    expect(getFamilyPortalTypeForLoginIdentifier("student_admission")).toBe("student");
    expect(getFamilyPortalTypeForLoginIdentifier("parent_email")).toBe("parent");
    expect(getFamilyPortalTypeForLoginIdentifier("staff_employee_code")).toBeNull();
  });

  it("recognizes standard family role labels and leaves other school roles unrestricted", () => {
    expect(getFamilyPortalTypeForRoleName(" Student ")).toBe("student");
    expect(getFamilyPortalTypeForRoleName("Parent / guardian")).toBe("parent");
    expect(getFamilyPortalTypeForRoleName("Teacher")).toBeNull();
  });

  it("blocks family-only accounts only when every linked family portal is disabled", () => {
    expect(getDisabledFamilyPortal([
      { portalType: "student", enabled: false },
      { portalType: "parent", enabled: false },
    ], false)).toBe("student");
    expect(getDisabledFamilyPortal([
      { portalType: "student", enabled: false },
      { portalType: "parent", enabled: true },
    ], false)).toBeNull();
    expect(getDisabledFamilyPortal([{ portalType: "parent", enabled: false }], true)).toBeNull();
  });
});
