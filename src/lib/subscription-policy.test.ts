import { describe, expect, it } from "vitest";
import {
  getExtendedTrialEnd,
  getPermissionSubscriptionModule,
  subscriptionModules,
} from "./subscription-policy";

describe("subscription modules", () => {
  it("covers the school-facing features currently in the workspace", () => {
    const modules = new Map(subscriptionModules.map((module) => [module.key, module]));

    expect(modules.has("communications")).toBe(true);
    expect(modules.has("governance")).toBe(true);
    expect(modules.has("user-management")).toBe(true);
    expect(modules.get("students")?.description).toContain("Admissions");
    expect(modules.get("academics")?.description).toContain("calendar");
    expect(modules.get("examinations")?.description).toContain("analytics");
    expect(modules.get("fees")?.description).toContain("scholarships");
  });

  describe("trial extensions", () => {
    const now = new Date("2026-12-07T12:00:00.000Z");

    it("extends from the existing end when the trial is still active", () => {
      const trialEnd = new Date("2026-12-10T12:00:00.000Z");

      expect(getExtendedTrialEnd(trialEnd, 7, now)).toEqual(
        new Date("2026-12-17T12:00:00.000Z"),
      );
    });

    it("starts a fresh extension from now when the trial has already expired", () => {
      const trialEnd = new Date("2026-12-01T12:00:00.000Z");

      expect(getExtendedTrialEnd(trialEnd, 7, now)).toEqual(
        new Date("2026-12-14T12:00:00.000Z"),
      );
    });

    it("rejects invalid extension periods", () => {
      expect(() => getExtendedTrialEnd(now, 0, now)).toThrow(RangeError);
      expect(() => getExtendedTrialEnd(now, 366, now)).toThrow(RangeError);
    });
  });

  it("associates governance, communications, and role management with their plan modules", () => {
    expect(getPermissionSubscriptionModule("communications.manage")).toBe(
      "communications",
    );
    expect(getPermissionSubscriptionModule("governance.view")).toBe("governance");
    expect(getPermissionSubscriptionModule("governance.manage")).toBe("governance");
    expect(getPermissionSubscriptionModule("roles.manage")).toBe(
      "user-management",
    );
  });
});
