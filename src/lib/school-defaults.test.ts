import { describe, expect, it } from "vitest";
import { defaultRolePermissionKeys, schoolAdminPermissionKeys } from "./school-defaults";

describe("default school examination permissions", () => {
  it("separates approval and publication while preserving teacher mark-entry access", () => {
    const examinationPermissions = ["results.enter", "results.approve", "results.publish"];

    expect(schoolAdminPermissionKeys).toEqual(expect.arrayContaining(examinationPermissions));
    expect(defaultRolePermissionKeys.Principal).toEqual(expect.arrayContaining(examinationPermissions));
    expect(defaultRolePermissionKeys["Deputy principal"]).toEqual(expect.arrayContaining(examinationPermissions));
    expect(defaultRolePermissionKeys["Examinations coordinator"]).toContain("results.approve");
    expect(defaultRolePermissionKeys["Examinations coordinator"]).not.toContain("results.publish");
    expect(defaultRolePermissionKeys.Teacher).toContain("results.enter");
    expect(defaultRolePermissionKeys.Teacher).not.toContain("results.approve");
    expect(defaultRolePermissionKeys.Teacher).not.toContain("results.publish");
  });
});

describe("default staff payroll permissions", () => {
  it("allows Accountants to prepare and pay payroll without giving them general HR management", () => {
    expect(defaultRolePermissionKeys.Accountant).toContain("staff.payroll.manage");
    expect(defaultRolePermissionKeys.Accountant).toContain("staff.payroll.pay");
    expect(schoolAdminPermissionKeys).toContain("staff.payroll.pay");
    expect(defaultRolePermissionKeys.Accountant).not.toContain("staff.manage");
    expect(defaultRolePermissionKeys["Human resources officer"]).not.toContain("staff.payroll.pay");
  });
});

describe("default governance permissions", () => {
  it("grants governance access only to school leadership and governance roles", () => {
    expect(schoolAdminPermissionKeys).toEqual(expect.arrayContaining(["governance.view", "governance.manage"]));
    expect(defaultRolePermissionKeys.Principal).toContain("governance.manage");
    expect(defaultRolePermissionKeys["Governance secretary"]).toContain("governance.manage");
    expect(defaultRolePermissionKeys["Deputy principal"]).toContain("governance.view");
    expect(defaultRolePermissionKeys["Governing body member"]).toContain("governance.view");
    expect(defaultRolePermissionKeys["Governing body member"]).not.toContain("governance.manage");
    expect(defaultRolePermissionKeys.Teacher).not.toContain("governance.view");
  });
});
