import { describe, expect, it } from "vitest";
import {
  buildTeacherPortalMobileNavigation,
  buildTeacherPortalNavigation,
  getTeacherPortalHomeHref,
} from "./teacher-portal-navigation";

describe("buildTeacherPortalNavigation", () => {
  it("shows assigned admin modules inside the teacher portal navigation", () => {
    const navigation = buildTeacherPortalNavigation(
      ["results.enter", "students.view", "library.manage"],
      "/portal/teacher",
      true,
    );
    const hrefs = navigation.map((item) => item.href);

    expect(hrefs).toContain("/admin/students");
    expect(hrefs).toContain("/admin/calendar");
    expect(hrefs).toContain("/admin/students/behavior");
    expect(hrefs).toContain("/admin/library");
    expect(hrefs).toContain("/admin/examinations");
    expect(hrefs).toContain("/portal/teacher?section=assessments");
    expect(hrefs).toContain("/portal/teacher?section=exam-attendance");
    expect(hrefs).toContain("/portal/staff/leave");
    expect(hrefs).not.toContain("/admin/inventory");
  });

  it("does not show module links or teacher-only sections without their permissions", () => {
    const navigation = buildTeacherPortalNavigation(
      ["dashboard.view"],
      "/admin/dashboard",
      false,
    );
    const hrefs = navigation.map((item) => item.href);

    expect(hrefs).toContain("/admin/dashboard");
    expect(hrefs).not.toContain("/admin/students");
    expect(hrefs).not.toContain("/admin/library");
    expect(hrefs).not.toContain("/portal/teacher?section=assessments");
    expect(hrefs).not.toContain("/portal/teacher?section=exam-attendance");
    expect(hrefs).not.toContain("/portal/staff/leave");
  });

  it("shows other school modules only when the teacher has their assigned permissions", () => {
    const navigation = buildTeacherPortalNavigation(
      [
        "communications.manage",
        "school.settings.manage",
        "staff.manage",
        "accounts.manage",
        "fees.manage",
        "payments.record",
        "academics.manage",
        "roles.manage",
      ],
      "/portal/teacher",
      false,
    );
    const hrefs = navigation.map((item) => item.href);

    expect(hrefs).toEqual(expect.arrayContaining([
      "/admin/events",
      "/admin/hr",
      "/admin/accounts?section=profit",
      "/admin/fees/overview",
      "/admin/certificates",
      "/admin/communications",
      "/admin/tools",
      "/admin/users/overview",
      "/admin/system/settings",
      "/admin/settings",
    ]));
  });

  it("uses the four teacher dashboard destinations for the mobile bottom bar", () => {
    const navigation = buildTeacherPortalMobileNavigation(
      ["dashboard.view", "academics.manage", "students.view", "results.enter"],
      "/portal/teacher",
    );

    expect(navigation.map((item) => [item.label, item.href])).toEqual([
      ["Overview", "/portal/teacher"],
      ["Academics", "/admin/academics/overview"],
      ["Students", "/admin/students"],
      ["Exams", "/portal/teacher?section=assessments"],
    ]);
  });

  it("uses the teacher dashboard only when the teacher can enter results", () => {
    expect(getTeacherPortalHomeHref(["results.enter", "dashboard.view"])).toBe("/portal/teacher");
    expect(getTeacherPortalHomeHref(["dashboard.view"])).toBe("/admin/dashboard");
  });
});
