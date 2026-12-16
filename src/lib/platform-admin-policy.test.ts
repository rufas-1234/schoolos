import { describe, expect, it } from "vitest";
import { isSchoolAdministrator, isSystemSuperAdmin } from "./platform-admin-policy";

describe("system superadmin policy", () => {
  it("recognizes the Super Admin role without granting access to ordinary admin roles", () => {
    expect(isSystemSuperAdmin(null, ["Super Admin"])).toBe(true);
    expect(isSystemSuperAdmin(null, ["System Administrator"])).toBe(true);
    expect(isSystemSuperAdmin(null, ["Administrator"])).toBe(false);
    expect(isSystemSuperAdmin(null, ["Examinations Manager"])).toBe(false);
  });
});

describe("school administrator role policy", () => {
  it("recognizes school administrator roles without treating general administrators as school admins", () => {
    expect(isSchoolAdministrator(["School administrator"])).toBe(true);
    expect(isSchoolAdministrator(["School Admin"])).toBe(true);
    expect(isSchoolAdministrator(["Administrator"])).toBe(false);
    expect(isSchoolAdministrator(["Accountant"])).toBe(false);
  });
});
