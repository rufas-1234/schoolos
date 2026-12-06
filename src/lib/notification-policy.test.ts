import { describe, expect, it } from "vitest";
import { getVisibleNoticeAudiences } from "./notification-policy";

describe("getVisibleNoticeAudiences", () => {
  it("limits a member without portal identities to whole-school notices", () => {
    expect(getVisibleNoticeAudiences({
      isStaff: false,
      accessTypes: [],
      canManageCommunications: false,
    })).toEqual(["all"]);
  });

  it("includes only the audiences connected to a member's identities", () => {
    expect(getVisibleNoticeAudiences({
      isStaff: true,
      accessTypes: ["student", "parent"],
      canManageCommunications: false,
    })).toEqual(["all", "staff", "students", "parents"]);
  });

  it("lets communication managers see every published notice audience", () => {
    expect(getVisibleNoticeAudiences({
      isStaff: false,
      accessTypes: [],
      canManageCommunications: true,
    })).toEqual(["all", "staff", "students", "parents"]);
  });
});
