import { describe, expect, it } from "vitest";
import { buildAdminMobileNavigation } from "./admin-mobile-navigation";

describe("buildAdminMobileNavigation", () => {
  it("keeps a finance user's workspace, accounts, and linked leave on the phone bar", () => {
    const navigation = [
      { href: "/admin/dashboard" },
      { href: "/admin/calendar" },
      { href: "/admin/hr" },
      { href: "/admin/finance" },
      { href: "/admin/accounts?section=profit" },
      { href: "/admin/fees/overview" },
      { href: "/portal/staff/leave" },
    ];

    expect(buildAdminMobileNavigation(navigation, [
      "dashboard.view",
      "accounts.manage",
      "fees.manage",
    ]).map((item) => item.href)).toEqual([
      "/admin/dashboard",
      "/admin/finance",
      "/admin/accounts?section=profit",
      "/portal/staff/leave",
    ]);
  });

  it("preserves the existing first four destinations for non-finance roles", () => {
    const navigation = [
      { href: "/admin/dashboard" },
      { href: "/admin/calendar" },
      { href: "/admin/students" },
      { href: "/admin/examinations" },
      { href: "/admin/hr" },
    ];

    expect(buildAdminMobileNavigation(navigation, ["students.view"]).map((item) => item.href))
      .toEqual(navigation.slice(0, 4).map((item) => item.href));
  });
});
