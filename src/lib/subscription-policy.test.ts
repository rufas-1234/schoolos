import { describe, expect, it } from "vitest";
import {
  getPermissionSubscriptionModule,
  subscriptionModules,
} from "./subscription-policy";

describe("subscription modules", () => {
  it("covers the school-facing features currently in the workspace", () => {
    const modules = new Map(subscriptionModules.map((module) => [module.key, module]));

    expect(modules.has("communications")).toBe(true);
    expect(modules.has("user-management")).toBe(true);
    expect(modules.get("students")?.description).toContain("Admissions");
    expect(modules.get("academics")?.description).toContain("calendar");
    expect(modules.get("examinations")?.description).toContain("analytics");
    expect(modules.get("fees")?.description).toContain("scholarships");
  });

  it("associates communications and role management with their plan modules", () => {
    expect(getPermissionSubscriptionModule("communications.manage")).toBe(
      "communications",
    );
    expect(getPermissionSubscriptionModule("roles.manage")).toBe(
      "user-management",
    );
  });
});
